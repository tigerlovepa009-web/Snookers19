/**
 * src/render.js
 * วาดโต๊ะสนุกเกอร์ ลูกบอล และเล่น trace ซ้ำบน Canvas 2D (มุมมองจากด้านบน)
 * รองรับจอมือถือ (devicePixelRatio) ทั้งแนวตั้งและแนวนอน
 */

const BALL_COLORS = {
  white: { fill: '#f8fafc', rim: '#cbd5e1' },
  red: { fill: '#dc2626', rim: '#7f1d1d' },
  yellow: { fill: '#eab308', rim: '#854d0e' },
  green: { fill: '#16a34a', rim: '#14532d' },
  brown: { fill: '#92400e', rim: '#451a03' },
  blue: { fill: '#2563eb', rim: '#1e3a8a' },
  pink: { fill: '#ec4899', rim: '#831843' },
  black: { fill: '#1e293b', rim: '#020617' },
};

export function createRenderer(canvas, config) {
  const ctx = canvas.getContext('2d');
  const { width: W, height: H, baulkY, dCenter, dRadius, pockets, cornerPocketWidth, middlePocketWidth } = config.table;
  const R = config.ball.radius;

  let view = {
    dpr: 1,
    cssW: 300,
    cssH: 600,
    landscape: false,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(100, rect.width);
    const cssH = Math.max(100, rect.height);

    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    // ถ้าจอกว้างกว่าสูง (แนวนอน) หมุนโต๊ะ 90 องศาให้เต็มจอ
    const landscape = cssW > cssH;
    const pad = 120; // ขอบไม้รอบโต๊ะในหน่วย mm
    const totalW = W + pad * 2;
    const totalH = H + pad * 2;

    const scale = landscape
      ? Math.min(cssW / totalH, cssH / totalW)
      : Math.min(cssW / totalW, cssH / totalH);

    view = {
      dpr,
      cssW,
      cssH,
      landscape,
      scale,
      offsetX: cssW / 2,
      offsetY: cssH / 2,
    };
  }

  function draw(balls, aimState = null) {
    const { dpr, cssW, cssH, landscape, scale, offsetX, offsetY } = view;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    // แปลงพิกัดไปยังศูนย์กลางโต๊ะ (หน่วย mm, แกน y ชี้ขึ้นบน)
    ctx.translate(offsetX, offsetY);
    if (landscape) {
      ctx.rotate(-Math.PI / 2);
    }

    // ซูมอัตโนมัติรอบลูกขาวเมื่อเปิดโหมดซูม
    const cueBall = balls.find((b) => b.id === 'cue' && !b.pocketed);
    if (aimState?.zoom && cueBall) {
      const zoomFactor = 2.0;
      ctx.scale(scale * zoomFactor, -scale * zoomFactor);
      ctx.translate(-cueBall.x, -cueBall.y);
    } else {
      ctx.scale(scale, -scale);
      ctx.translate(-W / 2, -H / 2);
    }

    // 1. ขอบไม้รอบโต๊ะ
    const rail = 95;
    ctx.fillStyle = '#4a2511';
    ctx.beginPath();
    ctx.roundRect(-rail, -rail, W + rail * 2, H + rail * 2, 42);
    ctx.fill();

    // 2. ผ้าสักหลาดสีเขียว
    ctx.fillStyle = '#0f6b3a';
    ctx.fillRect(0, 0, W, H);

    // 3. ขอบยาง (cushions)
    const cOff = cornerPocketWidth / Math.SQRT2;
    const mHalf = middlePocketWidth / 2;
    ctx.strokeStyle = '#0a4f2a';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.beginPath();
    // ล่าง & บน
    ctx.moveTo(cOff, -11); ctx.lineTo(W - cOff, -11);
    ctx.moveTo(cOff, H + 11); ctx.lineTo(W - cOff, H + 11);
    // ซ้าย
    ctx.moveTo(-11, cOff); ctx.lineTo(-11, H / 2 - mHalf);
    ctx.moveTo(-11, H / 2 + mHalf); ctx.lineTo(-11, H - cOff);
    // ขวา
    ctx.moveTo(W + 11, cOff); ctx.lineTo(W + 11, H / 2 - mHalf);
    ctx.moveTo(W + 11, H / 2 + mHalf); ctx.lineTo(W + 11, H - cOff);
    ctx.stroke();

    // 4. เส้น baulk และครึ่งวงกลม D
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, baulkY);
    ctx.lineTo(W, baulkY);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(dCenter.x, dCenter.y, dRadius, Math.PI, 2 * Math.PI, false);
    ctx.stroke();

    // 5. หลุมทั้ง 6 หลุม
    for (const p of pockets) {
      const pr = (p.type === 'corner' ? cornerPocketWidth : middlePocketWidth) * 0.55;
      ctx.fillStyle = '#090d10';
      ctx.beginPath();
      ctx.arc(p.x, p.y, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. ลูกบอลทั้งหมด (ซ่อนลูกที่ลงหลุมแล้ว)
    for (const b of balls) {
      if (b.pocketed) continue;
      const palette = BALL_COLORS[b.color] || BALL_COLORS.red;

      // เงาใต้ลูก
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.arc(b.x + 5, b.y - 5, R, 0, Math.PI * 2);
      ctx.fill();

      // ตัวลูก
      ctx.fillStyle = palette.fill;
      ctx.beginPath();
      ctx.arc(b.x, b.y, R, 0, Math.PI * 2);
      ctx.fill();

      // ขอบเข้ม + ไฮไลต์
      ctx.strokeStyle = palette.rim;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.arc(b.x - R * 0.28, b.y + R * 0.28, R * 0.26, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. เส้นเล็งและไม้คิว (เมื่ออยู่ในโหมดเล็ง)
    if (aimState && cueBall) {
      const dirX = Math.cos(aimState.theta);
      const dirY = Math.sin(aimState.theta);

      // เส้นประเล็งไปข้างหน้า
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 4;
      ctx.setLineDash([18, 14]);
      ctx.beginPath();
      ctx.moveTo(cueBall.x, cueBall.y);
      ctx.lineTo(cueBall.x + dirX * 1400, cueBall.y + dirY * 1400);
      ctx.stroke();
      ctx.restore();

      // ไม้คิวด้านหลังลูกขาว (ถอยตามแรงที่ตั้งไว้)
      const pullback = 45 + (aimState.power ?? 0.5) * 140;
      const cueLen = 1100;
      ctx.save();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cueBall.x - dirX * pullback, cueBall.y - dirY * pullback);
      ctx.lineTo(cueBall.x - dirX * (pullback + cueLen), cueBall.y - dirY * (pullback + cueLen));
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  resize();
  return { resize, draw };
}
