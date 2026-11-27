/**
 * src/table.js
 * คำนวณจุดวางลูกทั้งหมด (แดง 15 ลูกเรียงสามเหลี่ยม + สี 6 ลูก + ขาว) จาก config
 */

import { CONFIG } from './config.js';

/**
 * สร้างสถานะเริ่มต้นของลูกบอลทั้งหมดบนโต๊ะ
 * @param {object} config - ค่าคงที่ของเกม (ค่าเริ่มต้นคือ CONFIG)
 * @returns {Array<object>} รายการลูกบอลพร้อม id, color, points, x, y, vx, vy, wx, wy, wz, pocketed
 */
export function createInitialBalls(config = CONFIG) {
  const { radius, rackGap, spots } = config.ball;
  const balls = [];

  const createBall = (id, color, points, x, y) => ({
    id,
    color,
    points,
    x,
    y,
    vx: 0,
    vy: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    pocketed: false,
  });

  // 1. ลูกสี 6 ลูกตามจุดวาง
  for (const [color, spot] of Object.entries(spots)) {
    balls.push(createBall(color, color, spot.points, spot.x, spot.y));
  }

  // 2. ลูกแดง 15 ลูกเรียงสามเหลี่ยม 5 แถว (1, 2, 3, 4, 5)
  // ลูกหัวสามเหลี่ยมอยู่เหนือลูกชมพู: y = pink.y + 2R + rackGap
  const apexX = spots.pink.x;
  const apexY = spots.pink.y + 2 * radius + rackGap;
  const rowDy = (radius + rackGap * 0.5) * Math.sqrt(3);
  const colDx = 2 * radius + rackGap;

  let redIndex = 1;
  for (let row = 0; row < 5; row++) {
    const count = row + 1;
    const y = apexY + row * rowDy;
    const startX = apexX - (row * colDx) / 2;

    for (let col = 0; col < count; col++) {
      const x = startX + col * colDx;
      balls.push(createBall(`red_${redIndex}`, 'red', 1, x, y));
      redIndex++;
    }
  }

  // 3. ลูกขาว (วางเริ่มต้นในครึ่งวงกลม D)
  const { dCenter, dRadius } = config.table;
  balls.push(createBall('cue', 'white', 0, dCenter.x, dCenter.y - dRadius * 0.5));

  return balls;
}
