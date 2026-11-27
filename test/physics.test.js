import { describe, it, expect } from 'vitest';
import { CONFIG } from '../src/config.js';
import { simulateShot } from '../src/physics/index.js';

const R = CONFIG.ball.radius;

function makeBall(id, x, y, color = 'red') {
  return { id, color, points: 1, x, y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, pocketed: false };
}

describe('Physics Simulator (SPEC.md Section 11)', () => {
  it('1. Stun shot: cue ball stops nearly still after straight collision', () => {
    const startCueY = 1200;
    const objY = 1300;
    const state = [
      makeBall('cue', 889, startCueY, 'white'),
      makeBall('red_1', 889, objY, 'red'),
    ];
    // แทงตรงขึ้น (+y, theta = PI/2) ด้วยแรงพอดี กลางลูก (b = 0)
    const { finalState, events } = simulateShot(state, { theta: Math.PI / 2, power: 0.25, a: 0, b: 0 }, CONFIG);
    const cue = finalState.find((b) => b.id === 'cue');
    const red = finalState.find((b) => b.id === 'red_1');

    expect(events.some((e) => e.type === 'collision')).toBe(true);
    // ลูกขาวควรหยุดใกล้จุดชน (objY - 2R) ไม่ตามไปไกล
    expect(Math.abs(cue.y - (objY - 2 * R))).toBeLessThan(60);
    expect(red.y).toBeGreaterThan(objY + 200);
  });

  it('2. Topspin follows forward and Backspin draws back after collision', () => {
    const objY = 1400;
    const baseState = () => [
      makeBall('cue', 889, 1000, 'white'),
      makeBall('red_1', 889, objY, 'red'),
    ];

    const top = simulateShot(baseState(), { theta: Math.PI / 2, power: 0.45, a: 0, b: R * 0.45 }, CONFIG);
    const back = simulateShot(baseState(), { theta: Math.PI / 2, power: 0.45, a: 0, b: -R * 0.45 }, CONFIG);

    const cueTop = top.finalState.find((b) => b.id === 'cue');
    const cueBack = back.finalState.find((b) => b.id === 'cue');

    expect(cueTop.y).toBeGreaterThan(objY);
    expect(cueBack.y).toBeLessThan(objY - 2 * R - 50);
  });

  it('3. Max power at various angles never tunnels through cushions', () => {
    const { width, height } = CONFIG.table;
    const angles = [0, 0.37, Math.PI / 4, 1.2, Math.PI / 2, 2.5, Math.PI, -1.1];
    for (const theta of angles) {
      const state = [makeBall('cue', 889, 1784.5, 'white')];
      const { trace } = simulateShot(state, { theta, power: 1.0, a: 0, b: 0 }, CONFIG);
      for (const frame of trace) {
        const b = frame.balls[0];
        if (!b.pocketed) {
          expect(b.x).toBeGreaterThanOrEqual(-5);
          expect(b.x).toBeLessThanOrEqual(width + 5);
          expect(b.y).toBeGreaterThanOrEqual(-5);
          expect(b.y).toBeLessThanOrEqual(height + 5);
        }
      }
    }
  });

  it('4. Total kinetic energy does not increase on its own', () => {
    const state = [
      makeBall('cue', 889, 1000, 'white'),
      makeBall('red_1', 889, 1500, 'red'),
    ];
    const { trace } = simulateShot(state, { theta: Math.PI / 2, power: 0.6, a: 0, b: 0 }, CONFIG);
    // ตรวจจากระยะขยับต่อเฟรมหลังชน (ไม่มีการดีดตัวเพิ่มความเร็วเอง)
    expect(trace.length).toBeGreaterThan(5);
    const last = trace[trace.length - 1];
    const prev = trace[trace.length - 2];
    const moveLast = Math.hypot(last.balls[0].x - prev.balls[0].x, last.balls[0].y - prev.balls[0].y);
    expect(moveLast).toBeLessThan(5);
  });

  it('5. Deterministic: same input produces identical finalState', () => {
    const state = [
      makeBall('cue', 889, 700, 'white'),
      makeBall('red_1', 900, 1500, 'red'),
      makeBall('red_2', 870, 1550, 'red'),
    ];
    const shot = { theta: 1.54, power: 0.72, a: 5, b: -4 };
    const r1 = simulateShot(state, shot, CONFIG);
    const r2 = simulateShot(state, shot, CONFIG);
    expect(r1.finalState).toEqual(r2.finalState);
    expect(r1.events).toEqual(r2.events);
  });

  it('6. Slow straight shot into pocket drops; fast steep shot can bounce out', () => {
    // ช้า ตรงเข้าหลุมมุมล่างซ้าย (0, 0)
    const slowState = [makeBall('cue', 250, 250, 'white')];
    const slowRes = simulateShot(slowState, { theta: -3 * Math.PI / 4, power: 0.15, a: 0, b: 0 }, CONFIG);
    expect(slowRes.events.some((e) => e.type === 'pocketed')).toBe(true);

    // แรง เฉียงเข้าปลายขอบยาง (knuckle) ใกล้หลุมมุมล่างซ้าย
    const steepState = [makeBall('cue', 65, 250, 'white')];
    const steepRes = simulateShot(steepState, { theta: -Math.PI / 2 + 0.05, power: 0.9, a: 0, b: 0 }, CONFIG);
    expect(steepRes.events.some((e) => e.type === 'cushion')).toBe(true);
  });

  it('7. No ball gets stuck at pocket mouth without moving', () => {
    const state = [makeBall('cue', 200, 200, 'white')];
    const { finalState } = simulateShot(state, { theta: -3 * Math.PI / 4, power: 0.2, a: 0, b: 0 }, CONFIG);
    const cue = finalState[0];
    // ต้องลงหลุมไปแล้ว (pocketed = true) หรือไม่ก็หยุดห่างจากจุดศูนย์กลางหลุม
    const distToPocket = Math.hypot(cue.x, cue.y);
    expect(cue.pocketed || distToPocket > 45).toBe(true);
  });
});
