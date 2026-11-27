/**
 * src/physics/index.js
 * เครื่องจำลองฟิสิกส์ (บริสุทธิ์ ไม่ผูกกับ DOM, ไม่ใช้ Math.random หรือ Date.now)
 * ฟังก์ชันหลัก: simulateShot(state, shot, config) -> { trace, events, finalState }
 */

import { CONFIG } from '../config.js';
import { buildTableGeometry } from './geometry.js';
import { stepPhysics } from './step.js';

function cloneBalls(balls) {
  return balls.map((b) => ({ ...b }));
}

function snapshotBalls(balls) {
  return balls.map((b) => ({
    id: b.id,
    x: b.x,
    y: b.y,
    pocketed: b.pocketed,
  }));
}

function isAnyBallMoving(balls, stopEpsilon) {
  for (const b of balls) {
    if (b.pocketed) continue;
    if (Math.hypot(b.vx, b.vy) > stopEpsilon || Math.abs(b.wz) > 1e-2) {
      return true;
    }
  }
  return false;
}

/**
 * จำลองการแทง 1 ช็อตจนลูกทุกลูกหยุดนิ่ง
 * @param {Array<object>} state - สถานะลูกบอลทั้งหมด
 * @param {{ theta: number, power: number, a?: number, b?: number }} shot - ข้อมูลการแทง
 * @param {object} config - ค่าคงที่ของเกม
 * @returns {{ trace: Array, events: Array, finalState: Array }}
 */
export function simulateShot(state, shot, config = CONFIG) {
  const balls = cloneBalls(Array.isArray(state) ? state : state.balls);
  const geometry = buildTableGeometry(config);
  const R = config.ball.radius;
  const { fixedDt, traceDt, maxCueSpeed, maxTipOffsetRatio, stopEpsilon } = config.physics;

  // หาลูกขาวและใส่ความเร็ว/สปินเริ่มต้นจากการแทง
  const cue = balls.find((b) => b.id === 'cue');
  if (cue && !cue.pocketed) {
    const power = Math.max(0, Math.min(1, shot.power ?? 0));
    const v = power * maxCueSpeed;
    const dirX = Math.cos(shot.theta);
    const dirY = Math.sin(shot.theta);

    const maxOffset = maxTipOffsetRatio * R;
    const a = Math.max(-maxOffset, Math.min(maxOffset, shot.a ?? 0));
    const b = Math.max(-maxOffset, Math.min(maxOffset, shot.b ?? 0));

    cue.vx = v * dirX;
    cue.vy = v * dirY;

    const omegaRoll = (5 * v * b) / (2 * R * R);
    cue.wx = -omegaRoll * dirY;
    cue.wy = omegaRoll * dirX;
    cue.wz = -(5 * v * a) / (2 * R * R);
  }

  const trace = [{ time: 0, balls: snapshotBalls(balls) }];
  const events = [];

  let time = 0;
  let nextTraceTime = traceDt;
  const maxSimTime = 30; // ป้องกันวนลูปไม่รู้จบ

  while (time < maxSimTime && isAnyBallMoving(balls, stopEpsilon)) {
    stepPhysics(balls, geometry, fixedDt, time, config, events);
    time += fixedDt;

    if (time + 1e-9 >= nextTraceTime) {
      trace.push({ time: nextTraceTime, balls: snapshotBalls(balls) });
      nextTraceTime += traceDt;
    }
  }

  // บันทึกเฟรมสุดท้ายเมื่อลูกหยุดนิ่ง
  trace.push({ time, balls: snapshotBalls(balls) });

  return {
    trace,
    events,
    finalState: balls,
  };
}
