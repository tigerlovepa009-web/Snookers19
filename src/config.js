/**
 * src/config.js
 * ค่าคงที่ทั้งหมดของเกม (โต๊ะ ลูกบอล พารามิเตอร์ฟิสิกส์ กติกา)
 * อ้างอิงจาก SPEC.md (หน่วย: มิลลิเมตร mm, วินาที s, กิโลกรัม kg)
 */

export const CONFIG = {
  table: {
    width: 1778,
    height: 3569,
    baulkY: 737,
    dCenter: { x: 889, y: 737 },
    dRadius: 292,
    cornerPocketWidth: 85,
    middlePocketWidth: 98,
    cushionNoseHeight: 36,
    pockets: [
      { id: 'bl', x: 0, y: 0, type: 'corner' },
      { id: 'br', x: 1778, y: 0, type: 'corner' },
      { id: 'ml', x: 0, y: 1784.5, type: 'middle' },
      { id: 'mr', x: 1778, y: 1784.5, type: 'middle' },
      { id: 'tl', x: 0, y: 3569, type: 'corner' },
      { id: 'tr', x: 1778, y: 3569, type: 'corner' },
    ],
  },

  ball: {
    radius: 26.25,
    mass: 0.15,
    redCount: 15,
    rackGap: 0.1,
    spots: {
      yellow: { x: 889 + 292, y: 737, points: 2, color: 'yellow' },
      green: { x: 889 - 292, y: 737, points: 3, color: 'green' },
      brown: { x: 889, y: 737, points: 4, color: 'brown' },
      blue: { x: 889, y: 1784.5, points: 5, color: 'blue' },
      pink: { x: 889, y: 2676.75, points: 6, color: 'pink' },
      black: { x: 889, y: 3245, points: 7, color: 'black' },
    },
  },

  physics: {
    g: 9810, // mm/s^2 (9.81 m/s^2)
    muSlide: 0.2,
    muRoll: 0.01,
    muSpin: 0.002, // สลายสปินข้างช้ากว่าการกลิ้งมาก
    eBallBall: 0.95,
    muBallBall: 0.05,
    eCushion: 0.75,
    muCushion: 0.2,
    maxCueSpeed: 8500, // mm/s (≈ 8.5 m/s)
    maxTipOffsetRatio: 0.5, // จำกัดจุดกระทบไม่เกินครึ่งรัศมีลูก
    fixedDt: 1 / 240,
    traceDt: 1 / 60,
    slipEpsilon: 0.5,
    stopEpsilon: 0.5,
  },

  rules: {
    playerCount: 3,
    minFoulPoints: 4,
  },
};
