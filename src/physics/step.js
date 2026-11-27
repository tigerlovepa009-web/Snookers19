/**
 * src/physics/step.js
 * อินทิเกรตการเคลื่อนที่ (ไถล/กลิ้ง) และตรวจชนแบบต่อเนื่อง (CCD) ภายใน 1 สเต็ปเวลา
 */

/**
 * อัปเดตความเร็วและความเร็วเชิงมุมของลูกเดียวในช่วงเวลา dt (ไม่มีการชน)
 */
export function integrateBallMotion(ball, dt, config) {
  if (ball.pocketed || dt <= 0) return;

  const R = config.ball.radius;
  const { g, muSlide, muRoll, muSpin, slipEpsilon, stopEpsilon } = config.physics;

  // ความเร็วจุดสัมผัสกับผ้า: u = (vx - R*wy, vy + R*wx)
  const ux = ball.vx - R * ball.wy;
  const uy = ball.vy + R * ball.wx;
  const uMag = Math.hypot(ux, uy);

  if (uMag > slipEpsilon) {
    // ช่วงไถล: a = -muSlide * g * u_hat
    // dωx/dt = (5 * g * muSlide * uy) / (2 * R * uMag) ... จาก I = (2/5)mR^2
    const invU = 1 / uMag;
    const uHatX = ux * invU;
    const uHatY = uy * invU;

    // เวลาที่จะเปลี่ยนจากไถลเป็นกลิ้ง: t_roll = (2 * uMag) / (7 * muSlide * g)
    const tRoll = (2 * uMag) / (7 * muSlide * g);

    if (dt <= tRoll) {
      const dv = muSlide * g * dt;
      const dw = (5 * muSlide * g * dt) / (2 * R);
      ball.vx -= dv * uHatX;
      ball.vy -= dv * uHatY;
      ball.wx -= dw * uHatY;
      ball.wy += dw * uHatX;
    } else {
      // ไถลจนถึง tRoll แล้วกลิ้งต่อในช่วงเวลาที่เหลือ
      const dv = muSlide * g * tRoll;
      const dw = (5 * muSlide * g * tRoll) / (2 * R);
      ball.vx -= dv * uHatX;
      ball.vy -= dv * uHatY;
      ball.wx -= dw * uHatY;
      ball.wy += dw * uHatX;
      integrateRolling(ball, dt - tRoll, R, g, muRoll, stopEpsilon);
    }
  } else {
    integrateRolling(ball, dt, R, g, muRoll, stopEpsilon);
  }

  // สปินข้าง ωz สลายตัวอย่างช้าๆ
  if (Math.abs(ball.wz) > 1e-6) {
    const sign = Math.sign(ball.wz);
    const dwz = (muSpin * g * dt) / R;
    if (Math.abs(ball.wz) <= dwz) {
      ball.wz = 0;
    } else {
      ball.wz -= sign * dwz;
    }
  }
}

function integrateRolling(ball, dt, R, g, muRoll, stopEpsilon) {
  if (dt <= 0) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed <= stopEpsilon) {
    ball.vx = 0;
    ball.vy = 0;
    ball.wx = 0;
    ball.wy = 0;
    return;
  }

  const dv = muRoll * g * dt;
  if (speed <= dv) {
    ball.vx = 0;
    ball.vy = 0;
    ball.wx = 0;
    ball.wy = 0;
  } else {
    const scale = (speed - dv) / speed;
    ball.vx *= scale;
    ball.vy *= scale;
    // คงความสัมพันธ์การกลิ้ง u ≈ 0
    ball.wy = ball.vx / R;
    ball.wx = -ball.vy / R;
  }
}

/**
 * หาเวลาชนระหว่างลูกบอลสองลูกใน [0, maxDt]
 */
function toiBallBall(a, b, R, maxDt) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dvx = b.vx - a.vx;
  const dvy = b.vy - a.vy;

  const minDist = 2 * R;
  const c = dx * dx + dy * dy - minDist * minDist;
  if (c <= 0) {
    // ซ้อนกันอยู่แล้ว: ชนทันทีถ้ากำลังเข้าหากัน
    const dot = dx * dvx + dy * dvy;
    return dot < 0 ? 0 : null;
  }

  const aCoef = dvx * dvx + dvy * dvy;
  if (aCoef < 1e-12) return null;

  const bCoef = dx * dvx + dy * dvy;
  if (bCoef >= 0) return null; // กำลังแยกออกจากกัน

  const disc = bCoef * bCoef - aCoef * c;
  if (disc < 0) return null;

  const t = (-bCoef - Math.sqrt(disc)) / aCoef;
  if (t >= 0 && t <= maxDt) return t;
  return null;
}

/**
 * หาเวลาชนระหว่างลูกบอลกับเส้นขอบยาง (segment) ใน [0, maxDt]
 */
function toiBallSegment(ball, seg, R, maxDt) {
  const vn = ball.vx * seg.nx + ball.vy * seg.ny;
  if (vn >= 0) return null; // กำลังเคลื่อนที่ออกจากผนัง

  const dist = (ball.x - seg.x1) * seg.nx + (ball.y - seg.y1) * seg.ny;
  const t = (R - dist) / vn;
  if (t < 0 || t > maxDt) return null;

  // เช็กว่าจุดชนอยู่บนช่วงความยาวของ segment หรือไม่
  const cx = ball.x + ball.vx * t;
  const cy = ball.y + ball.vy * t;
  const sx = seg.x2 - seg.x1;
  const sy = seg.y2 - seg.y1;
  const lenSq = sx * sx + sy * sy;
  const proj = ((cx - seg.x1) * sx + (cy - seg.y1) * sy) / lenSq;
  if (proj >= 0 && proj <= 1) return t;
  return null;
}

/**
 * หาเวลาชนระหว่างลูกบอลกับจุดโค้งปลายขอบยาง (knuckle) ใน [0, maxDt]
 */
function toiBallKnuckle(ball, kn, R, maxDt) {
  const dx = kn.x - ball.x;
  const dy = kn.y - ball.y;
  const dvx = -ball.vx;
  const dvy = -ball.vy;

  const minDist = R + kn.r;
  const c = dx * dx + dy * dy - minDist * minDist;
  if (c <= 0) {
    const dot = dx * dvx + dy * dvy;
    return dot < 0 ? 0 : null;
  }

  const aCoef = dvx * dvx + dvy * dvy;
  if (aCoef < 1e-12) return null;

  const bCoef = dx * dvx + dy * dvy;
  if (bCoef >= 0) return null;

  const disc = bCoef * bCoef - aCoef * c;
  if (disc < 0) return null;

  const t = (-bCoef - Math.sqrt(disc)) / aCoef;
  if (t >= 0 && t <= maxDt) return t;
  return null;
}

/**
 * แก้ไขการชนระหว่างลูกบอลสองลูก (มีค่าคืนตัว e_bb และแรงเสียดทาน μ_bb)
 */
function resolveBallBall(a, b, config) {
  const { eBallBall, muBallBall } = config.physics;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-9) return;

  const nx = dx / dist;
  const ny = dy / dist;
  const tx = -ny;
  const ty = nx;

  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return;

  // แรงดลตามแนวตั้งฉาก (มวลเท่ากัน)
  const jn = -(1 + eBallBall) * vn * 0.5;
  a.vx -= jn * nx;
  a.vy -= jn * ny;
  b.vx += jn * nx;
  b.vy += jn * ny;

  // แรงเสียดทานตามแนวสัมผัส (throw + ถ่ายโอนสปินข้างเล็กน้อย)
  const vt = rvx * tx + rvy * ty;
  const jtMax = muBallBall * jn;
  const jt = Math.max(-jtMax, Math.min(jtMax, -vt * 0.5));
  a.vx -= jt * tx;
  a.vy -= jt * ty;
  b.vx += jt * tx;
  b.vy += jt * ty;
}

/**
 * แก้ไขการชนขอบยาง (มีค่าคืนตัว e_c ลดตามความเร็ว และแรงเสียดทาน μ_c จากสปินข้าง)
 */
function resolveBallWall(ball, nx, ny, config) {
  const R = config.ball.radius;
  const { eCushion, muCushion } = config.physics;
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn >= 0) return;

  // ค่าคืนตัวลดลงเล็กน้อยเมื่อชนแรง
  const speedFactor = Math.min(1, Math.abs(vn) / 8000);
  const e = Math.max(0.5, eCushion - 0.15 * speedFactor);

  const tx = -ny;
  const ty = nx;
  const vt = ball.vx * tx + ball.vy * ty + R * ball.wz;

  ball.vx -= (1 + e) * vn * nx;
  ball.vy -= (1 + e) * vn * ny;

  // ผลของสปินข้างต่อมุมสะท้อน
  const jn = -(1 + e) * vn;
  const jt = Math.max(-muCushion * jn, Math.min(muCushion * jn, -vt * 0.35));
  ball.vx += jt * tx;
  ball.vy += jt * ty;
  ball.wz -= (jt / R) * 0.5;
}

/**
 * ดำเนินฟิสิกส์ 1 สเต็ปเวลา dt พร้อม CCD และบันทึก events
 */
export function stepPhysics(balls, geometry, dt, currentTime, config, events) {
  const R = config.ball.radius;
  let remaining = dt;
  let iter = 0;

  while (remaining > 1e-9 && iter < 32) {
    iter++;
    let earliestT = remaining;
    let earliestEvent = null;

    // 1. ตรวจลูกชนลูก
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.pocketed) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.pocketed) continue;
        const t = toiBallBall(a, b, R, earliestT);
        if (t !== null && t < earliestT) {
          earliestT = t;
          earliestEvent = { type: 'ball-ball', a, b };
        }
      }
    }

    // 2. ตรวจลูกชนขอบยางและผนังหลุม
    for (const ball of balls) {
      if (ball.pocketed) continue;
      for (const seg of geometry.segments) {
        const t = toiBallSegment(ball, seg, R, earliestT);
        if (t !== null && t < earliestT) {
          earliestT = t;
          earliestEvent = { type: 'wall', ball, nx: seg.nx, ny: seg.ny, kind: seg.kind };
        }
      }
      for (const kn of geometry.knuckles) {
        const t = toiBallKnuckle(ball, kn, R, earliestT);
        if (t !== null && t < earliestT) {
          earliestT = t;
          earliestEvent = { type: 'knuckle', ball, kn };
        }
      }
    }

    // เลื่อนลูกทุกลูกไปข้างหน้า earliestT
    for (const ball of balls) {
      if (ball.pocketed) continue;
      ball.x += ball.vx * earliestT;
      ball.y += ball.vy * earliestT;
    }

    // อัปเดตความเร็วจากแรงเสียดทานบนผ้าในช่วง earliestT
    for (const ball of balls) {
      if (!ball.pocketed) {
        integrateBallMotion(ball, earliestT, config);
      }
    }

    // แก้ไขเหตุการณ์ที่เกิดขึ้น (ถ้ามี)
    const eventTime = currentTime + (dt - remaining) + earliestT;
    if (earliestEvent) {
      if (earliestEvent.type === 'ball-ball') {
        resolveBallBall(earliestEvent.a, earliestEvent.b, config);
        events.push({
          type: 'collision',
          time: eventTime,
          ballA: earliestEvent.a.id,
          ballB: earliestEvent.b.id,
        });
      } else if (earliestEvent.type === 'wall') {
        resolveBallWall(earliestEvent.ball, earliestEvent.nx, earliestEvent.ny, config);
        events.push({
          type: 'cushion',
          time: eventTime,
          ball: earliestEvent.ball.id,
          kind: earliestEvent.kind,
        });
      } else if (earliestEvent.type === 'knuckle') {
        const dx = earliestEvent.ball.x - earliestEvent.kn.x;
        const dy = earliestEvent.ball.y - earliestEvent.kn.y;
        const dist = Math.hypot(dx, dy) || 1;
        resolveBallWall(earliestEvent.ball, dx / dist, dy / dist, config);
        events.push({
          type: 'cushion',
          time: eventTime,
          ball: earliestEvent.ball.id,
          kind: 'knuckle',
        });
      }
    }

    // ตรวจการลงหลุม
    for (const ball of balls) {
      if (ball.pocketed) continue;
      for (const pz of geometry.pocketZones) {
        if (Math.hypot(ball.x - pz.x, ball.y - pz.y) <= pz.captureR) {
          ball.pocketed = true;
          ball.vx = 0;
          ball.vy = 0;
          ball.wx = 0;
          ball.wy = 0;
          ball.wz = 0;
          events.push({
            type: 'pocketed',
            time: eventTime,
            ball: ball.id,
            pocket: pz.id,
          });
          break;
        }
      }
    }

    remaining -= earliestT;
  }
}
