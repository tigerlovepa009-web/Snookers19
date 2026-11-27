/**
 * src/physics/geometry.js
 * สร้างเส้นขอบยาง (cushions), ปลายขอบยางโค้งมน (knuckles), ผนังหลุมเฉียง และเขตลงหลุม
 */

/**
 * สร้างเรขาคณิตของโต๊ะจาก config
 * @param {object} config
 * @returns {{ segments: Array, knuckles: Array, pocketZones: Array }}
 */
export function buildTableGeometry(config) {
  const { width: W, height: H, cornerPocketWidth, middlePocketWidth } = config.table;
  const R = config.ball.radius;

  // ระยะเปิดปากหลุมบนขอบโต๊ะ
  const cOff = cornerPocketWidth / Math.SQRT2; // ระยะจากมุมตามแกน x, y
  const mHalf = middlePocketWidth / 2;
  const jawDepth = R * 2.2;
  const knuckleR = 12; // รัศมีความโค้งปลายขอบยาง (mm)

  const segments = [];
  const knuckles = [];

  const addSeg = (x1, y1, x2, y2, nx, ny, kind = 'cushion') => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 1e-6) return;
    segments.push({ x1, y1, x2, y2, nx, ny, kind });
  };

  const addKnuckle = (x, y) => {
    knuckles.push({ x, y, r: knuckleR });
  };

  // ขอบล่าง (y = 0, normal ชี้ขึ้น +y)
  addSeg(cOff, 0, W - cOff, 0, 0, 1, 'cushion');
  // ขอบบน (y = H, normal ชี้ลง -y)
  addSeg(W - cOff, H, cOff, H, 0, -1, 'cushion');

  // ขอบซ้าย (x = 0, normal ชี้ขวา +x) แบ่งเป็นล่างและบนหลุมกลาง
  addSeg(0, cOff, 0, H / 2 - mHalf, 1, 0, 'cushion');
  addSeg(0, H / 2 + mHalf, 0, H - cOff, 1, 0, 'cushion');

  // ขอบขวา (x = W, normal ชี้ซ้าย -x) แบ่งเป็นล่างและบนหลุมกลาง
  addSeg(W, H - cOff, W, H / 2 + mHalf, -1, 0, 'cushion');
  addSeg(W, H / 2 - mHalf, W, cOff, -1, 0, 'cushion');

  // Knuckles ที่ปลายขอบยางทุกจุด
  const knucklePts = [
    [cOff, 0], [W - cOff, 0],
    [cOff, H], [W - cOff, H],
    [0, cOff], [0, H - cOff],
    [W, cOff], [W, H - cOff],
    [0, H / 2 - mHalf], [0, H / 2 + mHalf],
    [W, H / 2 - mHalf], [W, H / 2 + mHalf],
  ];
  for (const [kx, ky] of knucklePts) {
    addKnuckle(kx, ky);
  }

  // ผนังหลุมเฉียง (pocket jaws) สำหรับหลุมมุมทั้ง 4
  const addCornerJaws = (cx, cy, sx, sy) => {
    // sx, sy คือทิศจากมุมเข้าสู่กลางโต๊ะ (+1 หรือ -1)
    const p1x = cx + sx * cOff;
    const p1y = cy;
    const j1x = cx - sx * jawDepth * 0.35;
    const j1y = cy - sy * jawDepth * 0.7;
    const n1len = Math.hypot(j1y - p1y, -(j1x - p1x));
    addSeg(p1x, p1y, j1x, j1y, -(j1y - p1y) * sy / n1len, (j1x - p1x) * sx / n1len, 'jaw');

    const p2x = cx;
    const p2y = cy + sy * cOff;
    const j2x = cx - sx * jawDepth * 0.7;
    const j2y = cy - sy * jawDepth * 0.35;
    const n2len = Math.hypot(j2y - p2y, -(j2x - p2x));
    addSeg(p2x, p2y, j2x, j2y, (j2y - p2y) * sy / n2len, -(j2x - p2x) * sx / n2len, 'jaw');
  };

  addCornerJaws(0, 0, 1, 1);
  addCornerJaws(W, 0, -1, 1);
  addCornerJaws(0, H, 1, -1);
  addCornerJaws(W, H, -1, -1);

  // เขตลงหลุม (pocketZones): เมื่อจุดศูนย์กลางลูกเข้าสู่เขตด้านในของหลุม ถือว่าลงหลุม
  const pocketZones = config.table.pockets.map((p) => {
    const captureR = p.type === 'corner' ? cornerPocketWidth * 0.52 : middlePocketWidth * 0.48;
    return {
      id: p.id,
      x: p.x,
      y: p.y,
      type: p.type,
      captureR,
    };
  });

  return { segments, knuckles, pocketZones };
}
