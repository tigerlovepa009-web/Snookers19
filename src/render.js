/**
 * src/render.js  — 2D Canvas top-down renderer (v3)
 * Realistic tournament table: mahogany rails, 6 cushions, 6 pockets,
 * baulk line + D semicircle, ball spots, glossy balls with highlight.
 * Aiming: Ghost Ball + tangent deflection line + translucent cone.
 */

const BALL_COLORS = {
  white:  { fill: '#f4f8f8', rim: '#a8b8b8' },
  red:    { fill: '#d41818', rim: '#6e0a0a' },
  yellow: { fill: '#f5c800', rim: '#8a7000' },
  green:  { fill: '#0e7a2e', rim: '#063c17' },
  brown:  { fill: '#7a3e0a', rim: '#3a1a02' },
  blue:   { fill: '#1545c8', rim: '#0a2470' },
  pink:   { fill: '#ee4a94', rim: '#7a1448' },
  black:  { fill: '#16181c', rim: '#000000' },
};

export function createRenderer(canvas, config) {
  const ctx = canvas.getContext('2d');
  const { width: W, height: H, baulkY, dCenter, dRadius,
          pockets, cornerPocketWidth, middlePocketWidth } = config.table;
  const R = config.ball.radius;

  let view = { dpr: 1, cssW: 300, cssH: 600, landscape: false, scale: 1, offsetX: 0, offsetY: 0 };

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr  = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(100, rect.width);
    const cssH = Math.max(100, rect.height);
    canvas.width  = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    const landscape = cssW > cssH;
    const pad = 110;
    const scale = landscape
      ? Math.min(cssW / (H + pad * 2), cssH / (W + pad * 2))
      : Math.min(cssW / (W + pad * 2), cssH / (H + pad * 2));

    view = { dpr, cssW, cssH, landscape, scale, offsetX: cssW / 2, offsetY: cssH / 2 };
  }

  function draw(balls, aimState = null) {
    const { dpr, cssW, cssH, landscape, scale, offsetX, offsetY } = view;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    ctx.translate(offsetX, offsetY);
    if (landscape) ctx.rotate(-Math.PI / 2);

    const cueBall = balls.find(b => b.id === 'cue' && !b.pocketed);
    if (aimState?.zoom && cueBall) {
      ctx.scale(scale * 2.0, -scale * 2.0);
      ctx.translate(-cueBall.x, -cueBall.y);
    } else {
      ctx.scale(scale, -scale);
      ctx.translate(-W / 2, -H / 2);
    }

    // ── 1. Dark background behind rail ──────────────────────────────────────
    const RAIL = 95;
    ctx.fillStyle = '#0a0a0e';
    ctx.fillRect(-RAIL - 20, -RAIL - 20, W + (RAIL + 20) * 2, H + (RAIL + 20) * 2);

    // ── 2. Mahogany wooden rail (rounded rect) ───────────────────────────────
    const woodGrad = ctx.createLinearGradient(-RAIL, 0, 0, 0);
    woodGrad.addColorStop(0,   '#1a0806');
    woodGrad.addColorStop(0.3, '#4e1e0e');
    woodGrad.addColorStop(0.7, '#5c2414');
    woodGrad.addColorStop(1,   '#3a1008');
    ctx.fillStyle = woodGrad;
    ctx.beginPath();
    ctx.roundRect(-RAIL, -RAIL, W + RAIL * 2, H + RAIL * 2, 36);
    ctx.fill();

    // Rail inner bevel (lighter highlight edge)
    ctx.strokeStyle = 'rgba(200,110,50,0.22)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(-RAIL + 4, -RAIL + 4, W + (RAIL - 4) * 2, H + (RAIL - 4) * 2, 32);
    ctx.stroke();

    // ── 3. Felt surface ──────────────────────────────────────────────────────
    // Radial gradient for spotlight effect
    const feltGrad = ctx.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, Math.max(W, H) * 0.72);
    feltGrad.addColorStop(0,   '#1a7a3c');
    feltGrad.addColorStop(0.5, '#0d6530');
    feltGrad.addColorStop(1,   '#0a5c2b');
    ctx.fillStyle = feltGrad;
    ctx.fillRect(0, 0, W, H);

    // ── 4. Cushions (6 segments, beveled ends) ───────────────────────────────
    const cOff  = cornerPocketWidth / Math.SQRT2;
    const mHalf = middlePocketWidth / 2;
    const CUSH  = 48;  // cushion visual width in mm

    ctx.fillStyle = '#0d6b2a';
    ctx.lineWidth = 0;

    function drawCushion(x1, y1, x2, y2, bevel1, bevel2, axis) {
      // axis: 'h' = horizontal cushion, 'v' = vertical cushion
      ctx.beginPath();
      if (axis === 'h') {
        // Horizontal: y1 is the near edge (felt side), y2 is far edge (rail side)
        const nearY = y1, farY  = y2;
        ctx.moveTo(x1 + bevel1, nearY);
        ctx.lineTo(x2 - bevel2, nearY);
        ctx.lineTo(x2,          farY);
        ctx.lineTo(x1,          farY);
        ctx.closePath();
      } else {
        // Vertical: x1 is the near edge (felt side), x2 is far edge (rail side)
        const nearX = x1, farX = x2;
        ctx.moveTo(nearX, y1 + bevel1);
        ctx.lineTo(nearX, y2 - bevel2);
        ctx.lineTo(farX,  y2);
        ctx.lineTo(farX,  y1);
        ctx.closePath();
      }
      ctx.fill();
      // Cushion highlight edge
      ctx.strokeStyle = 'rgba(40,160,70,0.60)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Bottom cushion (y near = 0, y far = -CUSH)
    drawCushion(cOff, 0, W - cOff, -CUSH, cOff * 0.6, cOff * 0.6, 'h');
    // Top cushion (y near = H, y far = H+CUSH)
    drawCushion(cOff, H + CUSH, W - cOff, H, cOff * 0.6, cOff * 0.6, 'h');
    // Left cushions (x near = 0, x far = -CUSH)
    drawCushion(-CUSH, 0,            cOff,       H / 2 - mHalf, cOff * 0.6, mHalf * 0.5, 'v');
    drawCushion(-CUSH, H / 2 + mHalf, cOff,     H - cOff,       mHalf * 0.5, cOff * 0.6, 'v');
    // Right cushions
    drawCushion(W,     0,            W + CUSH,   H / 2 - mHalf, cOff * 0.6, mHalf * 0.5, 'v');
    drawCushion(W,     H / 2 + mHalf, W + CUSH, H - cOff,       mHalf * 0.5, cOff * 0.6, 'v');

    // ── 5. Baulk line + D semicircle ─────────────────────────────────────────
    ctx.strokeStyle = 'rgba(255,255,255,0.48)';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(0, baulkY); ctx.lineTo(W, baulkY);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(dCenter.x, dCenter.y, dRadius, Math.PI, 2 * Math.PI);
    ctx.stroke();

    // Ball spot dots
    ctx.fillStyle = 'rgba(255,255,255,0.40)';
    for (const spot of Object.values(config.ball.spots)) {
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // ── 6. Pockets ───────────────────────────────────────────────────────────
    for (const p of pockets) {
      const pr = (p.type === 'corner' ? cornerPocketWidth : middlePocketWidth) * 0.56;

      // Black well
      ctx.fillStyle = '#040608';
      ctx.beginPath(); ctx.arc(p.x, p.y, pr, 0, Math.PI * 2); ctx.fill();

      // Leather pocket plate ring (tan-brown)
      ctx.strokeStyle = p.type === 'corner' ? '#b87838' : '#c88040';
      ctx.lineWidth   = 9;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pr + 5, 0, Math.PI * 2);
      ctx.stroke();

      // Inner net/shadow ring
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth   = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pr * 0.7, 0, Math.PI * 2);
      ctx.stroke();
    }

    // ── 7. Balls ─────────────────────────────────────────────────────────────
    for (const b of balls) {
      if (b.pocketed) continue;
      const pal = BALL_COLORS[b.color] || BALL_COLORS.red;

      // Drop shadow
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath(); ctx.arc(b.x + 7, b.y - 7, R, 0, Math.PI * 2); ctx.fill();

      // Ball body (radial gradient for 3D look)
      const bg = ctx.createRadialGradient(b.x - R * 0.3, b.y + R * 0.3, R * 0.05, b.x, b.y, R);
      bg.addColorStop(0, lighten(pal.fill, 0.35));
      bg.addColorStop(0.65, pal.fill);
      bg.addColorStop(1, darken(pal.fill, 0.35));
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(b.x, b.y, R, 0, Math.PI * 2); ctx.fill();

      // Rim
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth   = 1.8;
      ctx.stroke();

      // Specular highlight
      ctx.fillStyle = 'rgba(255,255,255,0.46)';
      ctx.beginPath();
      ctx.arc(b.x - R * 0.30, b.y + R * 0.30, R * 0.24, 0, Math.PI * 2);
      ctx.fill();
    }

    // ── 8. Aiming visuals ────────────────────────────────────────────────────
    if (aimState && cueBall) {
      const dirX = Math.cos(aimState.theta);
      const dirY = Math.sin(aimState.theta);

      // Ghost ball (where cue ball will reach)
      const ghostDist = 800; // mm — simplified straight shot distance
      const gx = cueBall.x + dirX * ghostDist;
      const gy = cueBall.y + dirY * ghostDist;

      // Translucent aim cone
      ctx.fillStyle = 'rgba(100,220,120,0.08)';
      ctx.beginPath();
      const spread = 0.22; // radians
      ctx.moveTo(cueBall.x, cueBall.y);
      ctx.lineTo(cueBall.x + Math.cos(aimState.theta + spread) * ghostDist * 1.4,
                 cueBall.y + Math.sin(aimState.theta + spread) * ghostDist * 1.4);
      ctx.lineTo(cueBall.x + Math.cos(aimState.theta - spread) * ghostDist * 1.4,
                 cueBall.y + Math.sin(aimState.theta - spread) * ghostDist * 1.4);
      ctx.closePath();
      ctx.fill();

      // Main aim dashed line
      ctx.save();
      ctx.strokeStyle = 'rgba(255,238,80,0.88)';
      ctx.lineWidth = 4;
      ctx.setLineDash([22, 16]);
      ctx.beginPath();
      ctx.moveTo(cueBall.x, cueBall.y);
      ctx.lineTo(cueBall.x + dirX * 1600, cueBall.y + dirY * 1600);
      ctx.stroke();
      ctx.restore();

      // Ghost ball (outline at ~half-distance)
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.strokeStyle = '#f4f8f8';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.arc(gx, gy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();

      // Deflection/tangent line from ghost ball (90° perpendicular)
      ctx.save();
      ctx.strokeStyle = 'rgba(255,140,0,0.78)';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([14, 10]);
      const tanX = -dirY; const tanY = dirX;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + tanX * 500, gy + tanY * 500);
      ctx.stroke();
      ctx.restore();

      // Cue stick
      ctx.save();
      const pullback = 45 + (aimState.power ?? 0.5) * 160;
      const cueLen = 1200;
      ctx.setLineDash([]);
      // Butt (dark)
      ctx.strokeStyle = '#1a0e06';
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cueBall.x - dirX * (pullback + cueLen * 0.35),
                 cueBall.y - dirY * (pullback + cueLen * 0.35));
      ctx.lineTo(cueBall.x - dirX * (pullback + cueLen),
                 cueBall.y - dirY * (pullback + cueLen));
      ctx.stroke();
      // Shaft (maple)
      ctx.strokeStyle = '#c8923a';
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(cueBall.x - dirX * pullback,
                 cueBall.y - dirY * pullback);
      ctx.lineTo(cueBall.x - dirX * (pullback + cueLen * 0.65),
                 cueBall.y - dirY * (pullback + cueLen * 0.65));
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  resize();
  return { resize, draw };
}

// ── Color helpers ─────────────────────────────────────────────────────────────
function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function toHex(r, g, b) {
  return '#' + [r, g, b].map(v => Math.min(255, Math.max(0, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
function lighten(hex, t) {
  const [r, g, b] = hexToRgb(hex);
  return toHex(r + (255 - r) * t, g + (255 - g) * t, b + (255 - b) * t);
}
function darken(hex, t) {
  const [r, g, b] = hexToRgb(hex);
  return toHex(r * (1 - t), g * (1 - t), b * (1 - t));
}
