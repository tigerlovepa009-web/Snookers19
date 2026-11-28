/**
 * src/main.js
 * ต่อทุกโมดูลเข้าด้วยกัน: โต๊ะ, ฟิสิกส์, กติกา, วาด Canvas, ควบคุมด้วยนิ้ว, Debug, Online
 */

import { CONFIG } from './config.js';
import { createInitialBalls } from './table.js';
import { simulateShot } from './physics/index.js';
import { createRenderer } from './render.js';
import { createRenderer3D } from './render3d.js';
import { createInput } from './input.js';
import { createDebugPanel } from './debug.js';
import { createRulesState, evaluateShot } from './rules.js';
import { createHost, joinRoom } from './net.js';
import { audio } from './audio.js';

// ── DOM refs ──────────────────────────────────────────────────────────────────
const canvas = document.getElementById('table-canvas');
const canvasWrap = document.getElementById('canvas-wrap');
const lobbyEl = document.getElementById('lobby');
const roomInputEl = document.getElementById('room-input');
const lobbyStatus = document.getElementById('lobby-status');
const netBadge = document.getElementById('net-badge');
const btnLocal = document.getElementById('btn-local');
const btnHost = document.getElementById('btn-host');
const btnJoin = document.getElementById('btn-join');
const btnReset = document.getElementById('btn-reset');
const btnView = document.getElementById('btn-view');
const btnCam = document.getElementById('btn-cam');
const scoresListEl = document.getElementById('scores-list');
const turnStatusEl = document.getElementById('turn-status');

// ── Game state ────────────────────────────────────────────────────────────────
const renderer2D = createRenderer(canvas, CONFIG);
const renderer3D = createRenderer3D(canvasWrap, CONFIG);
let use3D = true;
const CAM_MODES = ['aim', 'orbit', 'top'];
const CAM_LABELS = { aim: 'เล็ง', orbit: 'รอบโต๊ะ', top: 'บน' };
let camIdx = 0;

function syncRendererVisibility() {
  canvas.style.display = 'none';
  renderer3D.setVisible(true);
  renderer3D.setViewMode(use3D ? '3d' : '2d');
  btnView.textContent = use3D ? '3D ✓' : '2D ✓';
  btnView.className = use3D ? '' : 'secondary';
  btnCam.style.display = use3D ? 'inline-block' : 'none';
}

const renderer = {
  resize() {
    renderer3D.resize();
  },
  draw(b, aim) {
    renderer3D.draw(b, aim);
  },
};
syncRendererVisibility();
let balls = createInitialBalls(CONFIG);
let rulesState = createRulesState(CONFIG);
let lastShotBalls = balls.map((b) => ({ ...b }));
let lastRulesState = { ...rulesState, scores: [...rulesState.scores] };
let isPlaying = false;

// ── Online state ──────────────────────────────────────────────────────────────
let myPlayerIndex = 0;   // 0 = host / 1,2 = guest
let isHost = false;
let net = null;           // createHost | joinRoom instance
let placingCue = false;
const SAVE_KEY = 'snooker_room_state';

// ── PHASE label ───────────────────────────────────────────────────────────────
const PHASE_LABEL = {
  red: 'แดง', color: 'สี', colors_sequence: 'ลำดับสี',
  respotted_black: 'ดำตัดสิน', finished: 'จบเกม',
};

// ── Helpers ───────────────────────────────────────────────────────────────────
function updateScoreboard(message = '') {
  scoresListEl.innerHTML = rulesState.scores
    .map((s, i) =>
      `<span class="player-score ${i === rulesState.currentPlayer && rulesState.phase !== 'finished' ? 'active' : ''}">P${i + 1}: ${s}</span>`
    ).join('');
  if (rulesState.phase === 'finished') {
    turnStatusEl.textContent = `🏆 P${rulesState.winner + 1} ชนะ!`;
  } else {
    const target = rulesState.targetColor || PHASE_LABEL[rulesState.phase] || '';
    turnStatusEl.textContent = `ตา P${rulesState.currentPlayer + 1} • เป้า: ${target}${message ? ` (${message})` : ''}`;
  }
  const canPlace = rulesState.cueInD && !isPlaying && isMyTurn() && rulesState.phase !== 'finished';
  // ไม่มีปุ่ม btn-place-cue อีกต่อไป — placing mode เปิดอัตโนมัติ
  if (canPlace && !placingCue) setPlacingCue(true);
  if (!canPlace && placingCue) setPlacingCue(false);
}

function setPlacingCue(val) {
  placingCue = val;
  input.setPlacingMode(val);
  // แสดง cursor มือเมื่อวางลูกขาว (คงมุมกล้องเดิม ไม่สลับเป็นมุมสูง)
  if (val) {
    canvasWrap.classList.add('placing-cue');
  } else {
    canvasWrap.classList.remove('placing-cue');
  }
  renderer.draw(balls, isPlaying ? null : input.getAimState());
}

function moveCueInD(dxPx, dyPx) {
  const cue = balls.find((b) => b.id === 'cue' && !b.pocketed);
  if (!cue) return;
  const { dCenter, dRadius } = CONFIG.table;
  const R = CONFIG.ball.radius;
  const sensitivity = 3.5; // mm per pixel
  let nx = cue.x + dxPx * sensitivity;
  let ny = cue.y - dyPx * sensitivity;

  // จำกัดให้อยู่ในครึ่งวงกลม D (y <= dCenter.y)
  if (ny > dCenter.y) ny = dCenter.y;
  const ox = nx - dCenter.x;
  const oy = ny - dCenter.y;
  const dist = Math.hypot(ox, oy);
  if (dist > dRadius) {
    nx = dCenter.x + (ox / dist) * dRadius;
    ny = dCenter.y + (oy / dist) * dRadius;
  }

  // ห้ามซ้อนกับลูกอื่น
  const overlaps = balls.some(
    (b) => !b.pocketed && b.id !== 'cue' && Math.hypot(b.x - nx, b.y - ny) < 2 * R
  );
  if (!overlaps) {
    cue.x = nx;
    cue.y = ny;
    renderer.draw(balls, input.getAimState());
  }
}

function applyRespot(targetBalls, respotColors, cueInD) {
  const R = CONFIG.ball.radius;
  const spots = CONFIG.ball.spots;
  const isFree = (x, y, excl) =>
    targetBalls.every((b) => b.pocketed || b.id === excl || Math.hypot(b.x - x, b.y - y) >= 2 * R - 0.5);

  for (const col of respotColors) {
    const ball = targetBalls.find((b) => b.id === col);
    const spot = spots[col];
    if (ball && spot) {
      ball.pocketed = false;
      ball.vx = 0; ball.vy = 0; ball.wx = 0; ball.wy = 0; ball.wz = 0;
      ball.x = spot.x;
      ball.y = isFree(spot.x, spot.y, ball.id) ? spot.y : spot.y - 2.1 * R;
    }
  }
  if (cueInD) {
    const cue = targetBalls.find((b) => b.id === 'cue');
    if (cue) {
      const { dCenter, dRadius } = CONFIG.table;
      cue.pocketed = false; cue.vx = 0; cue.vy = 0; cue.wx = 0; cue.wy = 0; cue.wz = 0;
      cue.x = dCenter.x; cue.y = dCenter.y - dRadius * 0.5;
    }
  }
}

function isMyTurn() {
  return !net || myPlayerIndex === rulesState.currentPlayer;
}

// ── Playback ─────────────────────────────────────────────────────────────────
function playTrace(trace, events, finalState) {
  isPlaying = true;
  input.setEnabled(false);
  const startTime = performance.now();
  let idx = 0;

  function frame(now) {
    const elapsed = (now - startTime) / 1000;
    while (idx + 1 < trace.length && trace[idx + 1].time <= elapsed) idx++;

    const snap = trace[idx].balls;
    const renderBalls = balls.map((b, i) => ({ ...b, x: snap[i].x, y: snap[i].y, pocketed: snap[i].pocketed }));
    renderer.draw(renderBalls, null);

    // จบทันทีเมื่อทุกลูกหยุดนิ่งใกล้ตำแหน่งสุดท้าย (ไม่ต้องรอหาง trace ที่ขยับน้อยกว่า 0.15 mm)
    const visuallyStopped = snap.every((b, i) =>
      b.pocketed === finalState[i].pocketed &&
      Math.hypot(b.x - finalState[i].x, b.y - finalState[i].y) < 0.15
    );

    if (idx < trace.length - 1 && !visuallyStopped) {
      requestAnimationFrame(frame);
    } else {
      balls = finalState;
      const evalRes = evaluateShot(rulesState, events, null, CONFIG);
      rulesState = evalRes.nextState;
      applyRespot(balls, evalRes.respotColors, evalRes.cueInD);

      // เสียงลงหลุม (ถ้ามี)
      if (events.some((e) => e.type === 'pocketed')) audio.pocket();

      // Host: บันทึกสถานะและแจก state ให้ guests
      if (isHost && net) {
        const snapshot = { balls: balls.map((b) => ({ ...b })), rulesState: { ...rulesState, scores: [...rulesState.scores] } };
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot)); } catch {}
        net.sendToAll('state', snapshot);
      }

      isPlaying = false;
      updateScoreboard(evalRes.message);
      input.setEnabled(isMyTurn() && rulesState.phase !== 'finished');
      renderer.draw(balls, input.getAimState());
    }
  }
  requestAnimationFrame(frame);
}

// ── Shot execution (host runs physics) ───────────────────────────────────────
function executeShot(shot) {
  if (isPlaying || rulesState.phase === 'finished') return;
  if (shot.cueX !== undefined && shot.cueY !== undefined) {
    const cue = balls.find((b) => b.id === 'cue');
    if (cue) { cue.x = shot.cueX; cue.y = shot.cueY; }
  }
  lastShotBalls = balls.map((b) => ({ ...b }));
  lastRulesState = { ...rulesState, scores: [...rulesState.scores] };

  audio.cueStrike(shot.power ?? 0.5);

  if (isHost) {
    const { trace, events, finalState } = simulateShot(balls, shot, CONFIG);
    // เสียงตามลูกชนครั้งแรก
    const firstHit = events.find((e) => e.type === 'collision');
    if (firstHit) audio.ballHit(shot.power ?? 0.5);
    const firstCushion = events.find((e) => e.type === 'cushion');
    if (firstCushion) setTimeout(() => audio.cushion(shot.power * 0.6), 150);
    // แจก trace ให้ guests ก่อนเล่น
    if (net) net.sendToAll('trace', { trace, events, finalState: finalState.map((b) => ({ ...b })) });
    playTrace(trace, events, finalState);
  } else {
    // Guest: ส่ง shot ให้ host แล้วรอ trace กลับ
    if (net) net.send('shot', shot);
  }
}

// ── Input & Debug setup ───────────────────────────────────────────────────────
createDebugPanel(CONFIG, () => {
  if (isPlaying) return;
  balls = lastShotBalls.map((b) => ({ ...b }));
  rulesState = { ...lastRulesState, scores: [...lastRulesState.scores] };
  updateScoreboard('รีเซ็ตช็อตเดิม');
  renderer.draw(balls, input.getAimState());
});

const input = createInput(canvasWrap, CONFIG, {
  onAimChange(aimState) { if (!isPlaying) renderer.draw(balls, aimState); },
  onMoveCue(dx, dy) { if (placingCue && !isPlaying) moveCueInD(dx, dy); },
  onMoveCueEnd() { if (placingCue) setPlacingCue(false); },
  onShoot(shot) {
    if (!isMyTurn() && net) return; // online: เฉพาะตาของตัวเอง
    if (placingCue) setPlacingCue(false);
    // แนบตำแหน่งลูกขาวกรณีวางใน D (สำหรับซิงค์ออนไลน์)
    const cue = balls.find((b) => b.id === 'cue');
    executeShot(rulesState.cueInD && cue ? { ...shot, cueX: cue.x, cueY: cue.y } : shot);
  },
});

window.addEventListener('resize', () => {
  renderer.resize();
  if (!isPlaying) renderer.draw(balls, input.getAimState());
});

btnView.addEventListener('click', () => {
  use3D = !use3D;
  syncRendererVisibility();
  renderer.resize();
  renderer.draw(balls, isPlaying ? null : input.getAimState());
});

btnCam.addEventListener('click', () => {
  camIdx = (camIdx + 1) % CAM_MODES.length;
  const mode = CAM_MODES[camIdx];
  renderer3D.setCameraMode(mode);
  btnCam.textContent = `กล้อง: ${CAM_LABELS[mode]}`;
  renderer.draw(balls, isPlaying ? null : input.getAimState());
});

btnReset.addEventListener('click', () => {
  if (isPlaying || (net && !isHost)) return; // guest ไม่รีเซ็ตเองได้
  balls = createInitialBalls(CONFIG);
  rulesState = createRulesState(CONFIG);
  updateScoreboard();
  if (net) net.sendToAll('state', { balls: balls.map((b) => ({ ...b })), rulesState: { ...rulesState, scores: [...rulesState.scores] } });
  input.setEnabled(isMyTurn());
  renderer.draw(balls, input.getAimState());
});

// ── Lobby ─────────────────────────────────────────────────────────────────────
function startGame() {
  lobbyEl.classList.add('hidden');
  updateScoreboard();
  input.setEnabled(isMyTurn());
  renderer.draw(balls, input.getAimState());
}

btnLocal.addEventListener('click', () => {
  myPlayerIndex = 0; isHost = true;
  netBadge.textContent = 'offline';
  startGame();
});

btnHost.addEventListener('click', () => {
  const code = roomInputEl.value.trim().toUpperCase() || randomCode();
  roomInputEl.value = code;
  lobbyStatus.textContent = 'กำลังสร้างห้อง…';
  btnHost.disabled = true;

  net = createHost(code, { maxPlayers: CONFIG.rules.playerCount });
  isHost = true; myPlayerIndex = 0;

  net.events.on('ready', ({ roomCode }) => {
    lobbyStatus.textContent = `ห้อง ${roomCode} พร้อมแล้ว! รอเพื่อน…`;
    netBadge.textContent = `host: ${roomCode}`;
    netBadge.classList.add('online');
  });

  net.events.on('player-joined', ({ playerIndex }) => {
    lobbyStatus.textContent = `P${playerIndex + 1} เข้าร่วมแล้ว (${net.getPeerCount()} คน)`;
    if (net.getPeerCount() >= 2) {
      net.sendToAll('start', { balls: balls.map((b) => ({ ...b })), rulesState: { ...rulesState, scores: [...rulesState.scores] } });
      startGame();
    }
  });

  net.events.on('message', ({ msg, playerIndex }) => {
    try {
      const { type, data } = JSON.parse(msg);
      if (type === 'shot' && rulesState.currentPlayer === playerIndex) {
        executeShot(data);
      }
    } catch {}
  });

  net.events.on('player-left', ({ playerIndex }) => {
    turnStatusEl.textContent += ` ⚠ P${playerIndex + 1} หลุดออก`;
  });

  net.events.on('error', (err) => {
    lobbyStatus.textContent = `Error: ${err.message ?? err}`;
    btnHost.disabled = false;
  });
});

btnJoin.addEventListener('click', () => {
  const code = roomInputEl.value.trim().toUpperCase();
  if (!code) { lobbyStatus.textContent = 'กรอกรหัสห้องก่อน'; return; }
  lobbyStatus.textContent = 'กำลังเชื่อมต่อ…';
  btnJoin.disabled = true;

  net = joinRoom(code);
  isHost = false;

  net.events.on('connected', () => {
    lobbyStatus.textContent = `เชื่อมต่อห้อง ${code} สำเร็จ รอ host…`;
    netBadge.textContent = `guest: ${code}`;
    netBadge.classList.add('online');
  });

  net.events.on('message', ({ type, data }) => {
    if (type === 'start' || type === 'state') {
      balls = data.balls;
      rulesState = data.rulesState;
      if (!myPlayerIndex) myPlayerIndex = rulesState.currentPlayer; // กำหนดครั้งแรก
      updateScoreboard();
      if (lobbyEl && type === 'start') startGame();
      else renderer.draw(balls, input.getAimState());
    } else if (type === 'lobby') {
      myPlayerIndex = data.playerCount - 1;
      lobbyStatus.textContent = `ห้อง ${code}: ${data.playerCount}/${data.maxPlayers} คน`;
    } else if (type === 'trace') {
      playTrace(data.trace, data.events, data.finalState);
    }
  });

  net.events.on('disconnected', () => {
    netBadge.textContent = 'offline (หลุด)';
    netBadge.classList.remove('online');
    turnStatusEl.textContent += ' ⚠ host หลุดออก';
  });

  net.events.on('error', (err) => {
    lobbyStatus.textContent = `Error: ${err.message ?? err}`;
    btnJoin.disabled = false;
  });
});

function randomCode() {
  return Math.random().toString(36).substring(2, 6).toUpperCase();
}

// ── PWA Service Worker registration ──────────────────────────────────────────
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
