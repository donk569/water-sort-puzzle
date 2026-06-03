// Water Sort Puzzle — Game Logic
'use strict';

// ── Game State ──
const gameState = {
  tubes: [],
  selected: null,
  history: [],
  moves: 0,
  levelId: 1,
  status: 'playing', // 'playing' | 'won' | 'idle' | 'menu'
  shakeTubeId: null,
  shakeStart: 0
};

let levelConfigs = [];
let animFrameId = null;

// ── DOM refs ──
const $ = (sel) => document.querySelector(sel);
// Main menu
const mainMenuDiv = $('#main-menu');
// Instructions
const instructionsModal = $('#instructions-modal');
// Log
const logModal = $('#log-modal');
const logTbody = $('#log-tbody');
const logEmpty = $('#log-empty');
// Level select
const levelSelectDiv = $('#level-select');
const levelGrid = $('#level-grid');
// Game
const gameScreenDiv = $('#game-screen');
const canvas = $('#game-canvas');
const ctx = canvas.getContext('2d');
const levelName = $('#level-name');
const moveCount = $('#move-count');
const btnUndo = $('#btn-undo');
// Victory
const victoryModal = $('#victory-modal');
const victoryMoves = $('#victory-moves');
const victoryBest = $('#victory-best');
// Reset confirm
const resetConfirmModal = $('#reset-confirm-modal');

// ── Initialization ──
async function init() {
  const resp = await fetch('levels.json');
  levelConfigs = (await resp.json()).levels;
  goToMainMenu();
  startRenderLoop();
}

function startRenderLoop() {
  if (animFrameId) cancelAnimationFrame(animFrameId);
  function loop() {
    if (gameState.status === 'playing') {
      render();
    }
    animFrameId = requestAnimationFrame(loop);
  }
  loop();
}

// ═══════════════════════════════════════════
// Navigation
// ═══════════════════════════════════════════
function goToMainMenu() {
  hideAll();
  mainMenuDiv.style.display = 'flex';
  gameState.status = 'menu';
}

function goToLevelSelect() {
  hideAll();
  levelSelectDiv.style.display = 'flex';
  gameState.status = 'idle';
  renderLevelSelect();
}

function hideAll() {
  mainMenuDiv.style.display = 'none';
  instructionsModal.style.display = 'none';
  logModal.style.display = 'none';
  levelSelectDiv.style.display = 'none';
  gameScreenDiv.style.display = 'none';
  victoryModal.style.display = 'none';
  resetConfirmModal.style.display = 'none';
}

// ═══════════════════════════════════════════
// Level Loading
// ═══════════════════════════════════════════
function loadLevel(id) {
  const config = levelConfigs.find(l => l.id === id);
  if (!config) return;

  const tubes = config.tubes.map((colors, i) => ({
    id: i,
    colors: [...colors],
    capacity: config.layers,
    get isEmpty() { return this.colors.length === 0; }
  }));

  for (let i = 0; i < config.emptyTubes; i++) {
    tubes.push({
      id: tubes.length,
      colors: [],
      capacity: config.layers,
      get isEmpty() { return this.colors.length === 0; }
    });
  }

  gameState.tubes = tubes;
  gameState.selected = null;
  gameState.history = [];
  gameState.moves = 0;
  gameState.levelId = id;
  gameState.status = 'playing';
  gameState.shakeTubeId = null;
  gameState.shakeStart = 0;

  levelName.textContent = `第${id}关 — ${config.name}`;
  moveCount.textContent = '步数: 0';
  btnUndo.disabled = true;

  // Apply level theme
  gameScreenDiv.className = '';
  gameScreenDiv.classList.add('theme-l' + id);

  hideAll();
  gameScreenDiv.style.display = 'flex';
  victoryModal.style.display = 'none';

  resizeCanvas();
  render();
}

// ═══════════════════════════════════════════
// Rendering
// ═══════════════════════════════════════════
function render() {
  const cw = logicalW();
  const ch = logicalH();
  ctx.clearRect(0, 0, cw, ch);
  // Transparent — CSS handles background

  for (const tube of gameState.tubes) {
    drawTube(tube);
  }
}

function drawTube(tube) {
  const { x, y, w, h } = getTubeLayout(tube);
  const isSelected = gameState.selected === tube.id;

  const shakeX = getShakeOffset(tube.id);
  const drawX = x + shakeX;

  // --- Shadow under tube ---
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.1)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = tube.isEmpty ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.5)';
  roundRect(drawX, y, w, h, w * 0.25, false, true);
  ctx.restore();

  // --- Selection glow ---
  const bodyY = isSelected ? y - 4 : y;
  const bodyH = h;

  if (isSelected) {
    ctx.save();
    ctx.shadowColor = '#4488FF';
    ctx.shadowBlur = 12 + Math.sin(Date.now() / 300) * 4;
    ctx.strokeStyle = '#4488FF';
    ctx.lineWidth = 3;
    roundRect(drawX, bodyY, w, bodyH, w * 0.25, true, false);
    ctx.restore();
  }

  const r = w * 0.25;

  // Tube glass background
  ctx.fillStyle = tube.isEmpty ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.45)';
  roundRect(drawX, bodyY, w, bodyH, r, false, true);

  // Liquid layers (bottom to top)
  if (!tube.isEmpty) {
    const margin = w * 0.12;
    const layerH = (h * 0.82) / tube.capacity;
    const bottomY = bodyY + h - margin;
    for (let i = 0; i < tube.colors.length; i++) {
      const ly = bottomY - (i + 1) * layerH;
      ctx.fillStyle = tube.colors[i];
      ctx.fillRect(drawX + margin, ly, w - margin * 2, layerH);
    }
  }

  // --- Tube outline ---
  ctx.strokeStyle = isSelected ? '#4488FF' : (tube.isEmpty ? 'rgba(150,150,150,0.5)' : 'rgba(120,120,120,0.6)');
  ctx.lineWidth = isSelected ? 3 : 2;
  ctx.setLineDash(tube.isEmpty && !isSelected ? [4, 4] : []);
  roundRect(drawX, bodyY, w, bodyH, r, true, false);
  ctx.setLineDash([]);
}

function roundRect(x, y, w, h, r, strokeOnly, fillOnly) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  if (strokeOnly) ctx.stroke();
  if (fillOnly) ctx.fill();
}

// ═══════════════════════════════════════════
// Tube Layout — FIXED: no overlap between rows
// ═══════════════════════════════════════════
function getTubeLayout(tube) {
  const cw = logicalW();
  const ch = logicalH();

  const filledTubes = gameState.tubes.filter(t => !t.isEmpty);
  const emptyTubes = gameState.tubes.filter(t => t.isEmpty);
  const hasEmpty = emptyTubes.length > 0;
  const hasFilled = filledTubes.length > 0;

  // Determine tube size based on row count
  const maxInRow = Math.max(filledTubes.length, emptyTubes.length, 1);
  let w = cw * 0.085;
  const gap = w * 0.4;
  let totalW = maxInRow * w + (maxInRow - 1) * gap;
  if (totalW > cw * 0.92) {
    const scale = (cw * 0.92) / totalW;
    w *= scale;
  }
  const scaledGap = w * 0.4;

  // Height: use 35% of canvas — compact to avoid overlap
  let h = ch * 0.35;

  // Position Y: single-row if no empty tubes, two well-separated rows otherwise
  const isFilled = !tube.isEmpty;
  let rowY;

  if (!hasEmpty) {
    // Only filled tubes: center them
    rowY = ch * 0.30;
  } else if (!hasFilled) {
    // Only empty tubes (shouldn't happen): center them
    rowY = ch * 0.30;
  } else {
    // Both exist: filled top, empty bottom with clear gap
    // Filled bottom = 0.25 + 0.35 = 0.60, Empty top = 0.64, gap = 4%
    rowY = isFilled ? ch * 0.22 : ch * 0.62;
  }

  const row = isFilled ? filledTubes : emptyTubes;
  const idx = row.indexOf(tube);
  const rowCount = row.length;
  const rowTotalW = rowCount * w + (rowCount - 1) * scaledGap;
  const startX = (cw - rowTotalW) / 2;

  return { x: startX + idx * (w + scaledGap), y: rowY, w, h };
}

// ═══════════════════════════════════════════
// Canvas sizing
// ═══════════════════════════════════════════
function resizeCanvas() {
  const header = $('#game-header');
  const headerH = header ? header.offsetHeight : 48;
  const containerW = gameScreenDiv.clientWidth;
  const containerH = gameScreenDiv.clientHeight - headerH;

  const aspectRatio = 3 / 4;
  let w, h;

  if (containerW / containerH > aspectRatio) {
    h = containerH * 0.9;
    w = h * aspectRatio;
  } else {
    w = containerW * 0.95;
    h = w / aspectRatio;
  }

  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = Math.floor(w) + 'px';
  canvas.style.height = Math.floor(h) + 'px';

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(dpr, dpr);

  canvas._logicalW = Math.floor(w);
  canvas._logicalH = Math.floor(h);
}

function logicalW() { return canvas._logicalW || canvas.width; }
function logicalH() { return canvas._logicalH || canvas.height; }

window.addEventListener('resize', () => {
  if (gameState.status !== 'playing') return;
  resizeCanvas();
  render();
});

// ═══════════════════════════════════════════
// Level Select
// ═══════════════════════════════════════════
function renderLevelSelect() {
  const maxUnlocked = getMaxUnlocked();
  levelGrid.innerHTML = '';

  if (levelConfigs.length === 0) {
    levelGrid.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:#999;">暂无关卡</p>';
    return;
  }

  const bestScores = getBestScores();

  levelConfigs.forEach(config => {
    const card = document.createElement('div');
    card.className = 'level-card';

    // Number
    const numSpan = document.createElement('span');
    numSpan.textContent = config.id;

    if (config.id < maxUnlocked) {
      card.classList.add('completed');
    } else if (config.id === maxUnlocked) {
      card.classList.add('current');
    } else {
      card.classList.add('locked');
      numSpan.textContent = '🔒';
    }

    card.appendChild(numSpan);

    // Best score badge
    if (bestScores[config.id]) {
      const badge = document.createElement('span');
      badge.className = 'best-badge';
      badge.textContent = bestScores[config.id] + '步';
      card.appendChild(badge);
    }

    if (config.id <= maxUnlocked) {
      card.addEventListener('click', () => loadLevel(config.id));
    }

    levelGrid.appendChild(card);
  });
}

// ═══════════════════════════════════════════
// Progress & Scores (localStorage)
// ═══════════════════════════════════════════
function getMaxUnlocked() {
  try {
    return parseInt(localStorage.getItem('waterSort_maxUnlocked') || '1', 10);
  } catch { return 1; }
}

function unlockNext(completedLevelId) {
  const current = getMaxUnlocked();
  if (completedLevelId >= current && completedLevelId < levelConfigs.length) {
    localStorage.setItem('waterSort_maxUnlocked', completedLevelId + 1);
  }
}

function getBestScores() {
  try {
    return JSON.parse(localStorage.getItem('waterSort_bestScores') || '{}');
  } catch { return {}; }
}

function saveBestScore(levelId, moves) {
  const scores = getBestScores();
  if (!scores[levelId] || moves < scores[levelId]) {
    scores[levelId] = moves;
    localStorage.setItem('waterSort_bestScores', JSON.stringify(scores));
    return true; // new record
  }
  return false; // not a record
}

function resetAllProgress() {
  localStorage.removeItem('waterSort_maxUnlocked');
  localStorage.removeItem('waterSort_bestScores');
  resetConfirmModal.style.display = 'none';
  goToLevelSelect();
}

// ═══════════════════════════════════════════
// Completion Log
// ═══════════════════════════════════════════
function showLog() {
  const bestScores = getBestScores();
  const maxUnlocked = getMaxUnlocked();
  logTbody.innerHTML = '';

  let hasAny = false;
  levelConfigs.forEach(config => {
    const tr = document.createElement('tr');
    const score = bestScores[config.id];
    const cleared = config.id < maxUnlocked;

    tr.innerHTML =
      '<td>' + config.id + '</td>' +
      '<td>' + config.name + '</td>' +
      '<td class="' + (score ? 'best-record' : 'not-cleared') + '">' + (score ? score + ' 步 ⭐' : '—') + '</td>' +
      '<td>' + (cleared ? '✅' : '🔒') + '</td>';

    logTbody.appendChild(tr);
    if (score) hasAny = true;
  });

  logEmpty.style.display = hasAny ? 'none' : 'block';
  logModal.style.display = 'flex';
}

// ═══════════════════════════════════════════
// Victory
// ═══════════════════════════════════════════
function showVictory() {
  const levelConfig = levelConfigs.find(l => l.id === gameState.levelId);
  unlockNext(gameState.levelId);

  const isNewRecord = saveBestScore(gameState.levelId, gameState.moves);
  const bestScores = getBestScores();
  const best = bestScores[gameState.levelId];

  victoryMoves.textContent = `用了 ${gameState.moves} 步完成「${levelConfig.name}」`;
  victoryBest.textContent = isNewRecord ? '🏆 新纪录！' : `最佳记录: ${best} 步`;
  victoryBest.style.display = best ? 'block' : 'none';

  victoryModal.style.display = 'flex';

  const nextId = gameState.levelId + 1;
  const hasNext = levelConfigs.find(l => l.id === nextId);
  $('#btn-next-level').style.display = hasNext ? 'block' : 'none';
}

// ═══════════════════════════════════════════
// Input
// ═══════════════════════════════════════════
function hitTest(x, y) {
  let hit = null;
  for (const tube of gameState.tubes) {
    const layout = getTubeLayout(tube);
    const bodyY = gameState.selected === tube.id ? layout.y - 4 : layout.y;
    if (
      x >= layout.x && x <= layout.x + layout.w &&
      y >= bodyY && y <= bodyY + layout.h
    ) {
      hit = tube;
    }
  }
  return hit ? hit.id : null;
}

// ═══════════════════════════════════════════
// Game Logic
// ═══════════════════════════════════════════
function canPour(from, to) {
  if (from.isEmpty) return false;
  if (from.id === to.id) return false;
  if (to.colors.length >= to.capacity) return false;
  if (to.isEmpty) return true;
  return from.colors[from.colors.length - 1] === to.colors[to.colors.length - 1];
}

function pour(from, to) {
  const topColor = from.colors[from.colors.length - 1];
  while (
    from.colors.length > 0 &&
    from.colors[from.colors.length - 1] === topColor &&
    to.colors.length < to.capacity
  ) {
    to.colors.push(from.colors.pop());
  }
}

function pushHistory() {
  gameState.history.push({
    tubes: gameState.tubes.map(t => ({ id: t.id, colors: [...t.colors], capacity: t.capacity })),
    selected: gameState.selected,
    moves: gameState.moves
  });
}

function cloneTubes(tubesData) {
  return tubesData.map(t => ({
    id: t.id,
    colors: [...t.colors],
    capacity: t.capacity,
    get isEmpty() { return this.colors.length === 0; }
  }));
}

function checkWin() {
  return gameState.tubes.every(t => {
    if (t.colors.length === 0) return true;
    if (t.colors.length !== t.capacity) return false;
    return t.colors.every(c => c === t.colors[0]);
  });
}

// Shake
const SHAKE_DURATION = 300;
const SHAKE_AMPLITUDE = 4;

function triggerShake(tubeId) {
  gameState.shakeTubeId = tubeId;
  gameState.shakeStart = performance.now();
}

function getShakeOffset(tubeId) {
  if (gameState.shakeTubeId !== tubeId) return 0;
  const elapsed = performance.now() - gameState.shakeStart;
  if (elapsed > SHAKE_DURATION) {
    gameState.shakeTubeId = null;
    return 0;
  }
  const t = elapsed / SHAKE_DURATION;
  return Math.sin(t * Math.PI * 6) * SHAKE_AMPLITUDE * (1 - t);
}

function undo() {
  if (gameState.history.length === 0) return;
  const snapshot = gameState.history.pop();
  gameState.tubes = cloneTubes(snapshot.tubes);
  gameState.selected = snapshot.selected;
  gameState.moves = snapshot.moves;

  if (gameState.status === 'won') {
    gameState.status = 'playing';
    victoryModal.style.display = 'none';
  }

  moveCount.textContent = `步数: ${gameState.moves}`;
  btnUndo.disabled = gameState.history.length === 0;
  render();
}

// ═══════════════════════════════════════════
// Tap Handler
// ═══════════════════════════════════════════
function handleTap(logicalX, logicalY) {
  const targetId = hitTest(logicalX, logicalY);

  if (targetId === null) {
    gameState.selected = null;
    render();
    return;
  }

  const target = gameState.tubes.find(t => t.id === targetId);

  if (gameState.selected === null) {
    if (target.isEmpty) return;
    gameState.selected = targetId;
    render();
    return;
  }

  if (targetId === gameState.selected) {
    gameState.selected = null;
    render();
    return;
  }

  const from = gameState.tubes.find(t => t.id === gameState.selected);

  if (!canPour(from, target)) {
    triggerShake(target.id);
    gameState.selected = null;
    render();
    return;
  }

  pushHistory();
  pour(from, target);
  gameState.moves++;
  gameState.selected = null;

  moveCount.textContent = `步数: ${gameState.moves}`;
  btnUndo.disabled = gameState.history.length === 0;

  if (checkWin()) {
    gameState.status = 'won';
    showVictory();
  }

  render();
}

// ═══════════════════════════════════════════
// Event Listeners
// ═══════════════════════════════════════════

// --- Main Menu ---
$('#btn-start').addEventListener('click', goToLevelSelect);
$('#btn-instructions').addEventListener('click', () => {
  instructionsModal.style.display = 'flex';
});
$('#btn-instructions-close').addEventListener('click', () => {
  instructionsModal.style.display = 'none';
});

// Log from menu
$('#btn-log-menu').addEventListener('click', showLog);
$('#btn-log-close').addEventListener('click', () => {
  logModal.style.display = 'none';
});

// --- Level Select ---
$('#btn-select-back').addEventListener('click', goToMainMenu);
$('#btn-select-log').addEventListener('click', showLog);

// Reset
$('#btn-reset-all').addEventListener('click', () => {
  resetConfirmModal.style.display = 'flex';
});
$('#btn-reset-confirm').addEventListener('click', resetAllProgress);
$('#btn-reset-cancel').addEventListener('click', () => {
  resetConfirmModal.style.display = 'none';
});

// --- Game ---
$('#btn-back').addEventListener('click', goToLevelSelect);
$('#btn-undo').addEventListener('click', undo);

// --- Victory ---
$('#btn-next-level').addEventListener('click', () => {
  const nextId = gameState.levelId + 1;
  if (levelConfigs.find(l => l.id === nextId)) loadLevel(nextId);
});
$('#btn-retry').addEventListener('click', () => {
  loadLevel(gameState.levelId);
});
$('#btn-level-select').addEventListener('click', goToLevelSelect);

// --- Canvas ---
canvas.addEventListener('click', (e) => {
  if (gameState.status !== 'playing') return;
  const rect = canvas.getBoundingClientRect();
  const scaleX = logicalW() / rect.width;
  const scaleY = logicalH() / rect.height;
  handleTap((e.clientX - rect.left) * scaleX, (e.clientY - rect.top) * scaleY);
});

canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  if (gameState.status !== 'playing') return;
  const touch = e.touches[0];
  const rect = canvas.getBoundingClientRect();
  const scaleX = logicalW() / rect.width;
  const scaleY = logicalH() / rect.height;
  handleTap((touch.clientX - rect.left) * scaleX, (touch.clientY - rect.top) * scaleY);
}, { passive: false });

// --- Keyboard ---
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
    e.preventDefault();
    if (gameState.status === 'playing' || gameState.status === 'won') {
      undo();
    }
  }
  if (e.key === 'Escape') {
    if (instructionsModal.style.display === 'flex') {
      instructionsModal.style.display = 'none';
    } else if (logModal.style.display === 'flex') {
      logModal.style.display = 'none';
    } else if (resetConfirmModal.style.display === 'flex') {
      resetConfirmModal.style.display = 'none';
    }
  }
});

// ═══════════════════════════════════════════
// Start
// ═══════════════════════════════════════════
init();
