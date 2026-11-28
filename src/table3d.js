/**
 * src/table3d.js  — Single-Source-of-Truth Snooker Table (v3)
 *
 * ทุกมิติอิงจาก config (mm → Three.js units, S = 0.01)
 *
 * Table layout (top view, Z increases toward camera bottom of table):
 *   -hw …… +hw   (width)
 *   -hh …… +hh   (length)
 *
 * Heights:
 *   y = 0           → top surface of felt (play surface)
 *   y = -RAIL_H     → bottom of rail
 *   y = CUSH_TOP    → top of cushion nose
 *
 * Cushion cross-section (looking from side):
 *   The nose protrudes 0 above felt level (y=0 → y=CUSH_TOP)
 *   depth: CUSH_D units into the rail area
 *
 * Pocket wells are holes (radius = pocketR) cut at the 6 pocket positions,
 * represented by a black cylinder below y=0.
 */

import * as THREE from 'three';

// ─────────────────────────── Texture helpers ──────────────────────────────────

function feltTexture() {
  const W = 512, H = 1024;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  // Tournament green baize base (rich Snooker Star emerald)
  const g = ctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 620);
  g.addColorStop(0,   '#168a32');
  g.addColorStop(0.5, '#0e6923');
  g.addColorStop(1,   '#094f19');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // Fine directional cloth nap (deterministic)
  let seed = 1337;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 36000; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.020)' : 'rgba(0,0,0,0.024)';
    ctx.fillRect(rnd() * W, rnd() * H, 1, rnd() > 0.65 ? 3 : 2);
  }

  // Subtle ambient occlusion under cushion noses at all 4 edges
  const edges = [
    { x1: 0, y1: H / 2, x2: 32, y2: H / 2 },
    { x1: W, y1: H / 2, x2: W - 32, y2: H / 2 },
    { x1: W / 2, y1: 0, x2: W / 2, y2: 32 },
    { x1: W / 2, y1: H, x2: W / 2, y2: H - 32 },
  ];
  for (const e of edges) {
    const eg = ctx.createLinearGradient(e.x1, e.y1, e.x2, e.y2);
    eg.addColorStop(0, 'rgba(0,0,0,0.42)');
    eg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = eg;
    ctx.fillRect(0, 0, W, H);
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function feltBumpTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 4242;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 16000; i++) {
    const v = Math.floor(110 + rnd() * 36);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rnd() * 256, rnd() * 256, 1, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(8, 16);
  return t;
}

function woodTexture() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  // Deep dark espresso mahogany base gradient
  const base = ctx.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0,   '#4a1d10');
  base.addColorStop(0.5, '#38140a');
  base.addColorStop(1,   '#260c05');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  let seed = 7777;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  // Organic wavy mahogany grain lines
  for (let i = 0; i < 420; i++) {
    const y0 = rnd() * H;
    const amp = 2 + rnd() * 7;
    const freq = 0.004 + rnd() * 0.010;
    const phase = rnd() * Math.PI * 2;
    const alpha = 0.09 + rnd() * 0.18;
    ctx.strokeStyle = rnd() > 0.38
      ? `rgba(38,10,3,${alpha})`
      : `rgba(215,120,70,${alpha * 0.55})`;
    ctx.lineWidth = 0.8 + rnd() * 2.4;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 24) {
      const y = y0 + Math.sin(x * freq + phase) * amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Fine wood pores
  for (let i = 0; i < 3500; i++) {
    ctx.fillStyle = 'rgba(25,6,2,0.16)';
    ctx.fillRect(rnd() * W, rnd() * H, 4 + rnd() * 10, 1);
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function woodBumpTexture() {
  const W = 512, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, W, H);
  let seed = 8888;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 240; i++) {
    const y = rnd() * H;
    const v = rnd() > 0.5 ? 105 : 148;
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(0, y, W, 1 + rnd() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function leatherTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  // Warm cream-tan tournament pocket leather
  ctx.fillStyle = '#c9a97c';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 5150;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 6000; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 0.8 + rnd() * 1.6;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,250,240,0.16)' : 'rgba(120,95,65,0.12)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function carpetTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(256, 256, 20, 256, 256, 340);
  g.addColorStop(0, '#8e262d'); g.addColorStop(0.65, '#69181e'); g.addColorStop(1, '#3d0b0f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
  let seed = 9001;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 14000; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(rnd() * 512, rnd() * 512, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 4);
  return t;
}

export function createContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  g.addColorStop(0,    'rgba(0,0,0,0.60)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.26)');
  g.addColorStop(1,    'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// ─────────────────────────── Cushion builder ──────────────────────────────────

/**
 * Build one cushion segment as a Shape-ExtrudeGeometry.
 * The shape is a trapezoid (looking top-down) that narrows at both ends (pocket jaws).
 *
 * @param {number} len      Total length of the segment (along its local X axis)
 * @param {number} d        Cushion depth (from face toward rail) in Three.js units
 * @param {number} h        Cushion height above felt in Three.js units
 * @param {number} jawL     Bevel amount at the left (start) end, in Three.js units
 * @param {number} jawR     Bevel amount at the right (end) end, in Three.js units
 * @param {THREE.Material} mat
 */
function makeCushion(len, d, h, jawL, jawR, mat) {
  // Shape in XY plane (we'll rotate so Y→up after extrude):
  // face of cushion at y=0 (facing the playing area)
  // back of cushion at y=d (against the rail)
  // Smoothly curved pocket jaws at both ends (like real snooker cushions)
  const shape = new THREE.Shape();
  shape.moveTo(jawL,       0);       // face-start
  shape.lineTo(len - jawR, 0);       // face-end
  shape.quadraticCurveTo(len - jawR * 0.22, d * 0.15, len, d); // curved right jaw
  shape.lineTo(0,          d);       // back-start
  shape.quadraticCurveTo(jawL * 0.22, d * 0.15, jawL, 0);      // curved left jaw
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 4,
  });
  // Extrude goes +Z; rotate so it lies in the XZ plane and stands up in Y
  geo.rotateX(-Math.PI / 2);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ─────────────────────────── Main export ──────────────────────────────────────

export function createRealisticTable3D(config, S = 0.01) {
  const {
    width: W, height: H,
    baulkY, dCenter, dRadius,
    pockets, cornerPocketWidth, middlePocketWidth,
  } = config.table;
  const R = config.ball.radius;

  // Three.js world dimensions
  const tw = W * S;   // table width  (X axis)
  const th = H * S;   // table height (Z axis)
  const hw = tw / 2;  // half-width
  const hh = th / 2;  // half-length

  // Pocket opening radii (3D units)
  const cpR = cornerPocketWidth  * 0.52 * S;   // corner pocket radius
  const mpR = middlePocketWidth  * 0.52 * S;   // middle pocket radius

  // Cushion geometry constants
  const CUSH_D    = 0.46;   // cushion depth (rail-to-face)
  const CUSH_H    = 0.38;   // cushion height above felt (y=0 → y=0.38)
  const RAIL_W    = 1.10;   // wooden rail width (outside cushion)
  const RAIL_H    = 0.60;   // wooden rail height

  // Pocket jaw bevel amounts (Three.js units) for corners and middles
  const JAW_CORNER = cpR * 0.9;
  const JAW_MIDDLE = mpR * 0.95;

  // Offset from edge to pocket jaw start (how far from corner the cushion starts)
  // For corners: opening is at 45°, so offset = pocketR * sqrt(2) / 2 ≈ pocketR * 0.72
  const CORNER_OFF = cpR * 1.32;    // along each axis from corner
  const MID_OFF    = mpR * 1.0;     // along Z from table center

  // Helper: convert config mm coords → Three.js XZ
  const to3D = (x, y) => ({ x: (x - W / 2) * S, z: -(y - H / 2) * S });

  const group = new THREE.Group();

  // ─── Materials ───────────────────────────────────────────────────────────────
  const feltTex     = feltTexture();
  const feltBumpTex = feltBumpTexture();
  const woodTex     = woodTexture();
  const woodBumpTex = woodBumpTexture();
  const leatherTex  = leatherTexture();
  const carpetTex   = carpetTexture();

  const matFelt = new THREE.MeshPhysicalMaterial({
    map: feltTex,
    bumpMap: feltBumpTex,
    bumpScale: 0.004,
    roughness: 0.86,
    metalness: 0.0,
    sheen: 0.45,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0x38d454),
  });
  const matCushion = new THREE.MeshPhysicalMaterial({
    color: 0x168a2e,
    roughness: 0.76,
    metalness: 0.02,
    sheen: 0.35,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0x38d454),
  });
  const matRail = new THREE.MeshPhysicalMaterial({
    map: woodTex,
    bumpMap: woodBumpTex,
    bumpScale: 0.010,
    color: 0xffffff,
    roughness: 0.18,
    metalness: 0.04,
    clearcoat: 0.92,
    clearcoatRoughness: 0.06,
    envMapIntensity: 0.95,
  });
  const matLeather = new THREE.MeshStandardMaterial({
    map: leatherTex,
    color: 0xffffff,
    roughness: 0.48,
    metalness: 0.02,
  });
  const matPocketWell = new THREE.MeshBasicMaterial({ color: 0x010101, side: THREE.BackSide });
  const matNet = new THREE.MeshBasicMaterial({
    color: 0xb89f78, transparent: true, opacity: 0.65, side: THREE.DoubleSide,
  });
  const matCabinet = new THREE.MeshStandardMaterial({ color: 0x3b1609, roughness: 0.42 });
  const matBrass = new THREE.MeshStandardMaterial({
    color: 0xd8b448, roughness: 0.22, metalness: 0.82, envMapIntensity: 1.0,
  });

  // ─── 1. SLATE BED + FELT ─────────────────────────────────────────────────────
  // The playing surface is at y=0. The slate slab sits below it.
  const slateSlab = new THREE.Mesh(
    new THREE.BoxGeometry(tw, 0.30, th),
    new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.95 })
  );
  slateSlab.position.set(0, -0.15, 0);
  group.add(slateSlab);

  // Felt surface (play area only, pocket holes will be visually below)
  const feltSurface = new THREE.Mesh(
    new THREE.PlaneGeometry(tw, th),
    matFelt
  );
  feltSurface.rotation.x = -Math.PI / 2;
  feltSurface.position.y = 0.001;
  feltSurface.receiveShadow = true;
  group.add(feltSurface);

  // ─── 2. BAULK LINE + D-ZONE ─────────────────────────────────────────────────
  const lineMat = new THREE.LineBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.50,
  });
  const baulkZ = -(baulkY - H / 2) * S;

  // Baulk line
  group.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-hw, 0.012, baulkZ),
      new THREE.Vector3( hw, 0.012, baulkZ),
    ]), lineMat
  ));

  // D semicircle
  const dPts = [];
  for (let i = 0; i <= 48; i++) {
    const ang = Math.PI + (i / 48) * Math.PI;
    const p = to3D(
      dCenter.x + Math.cos(ang) * dRadius,
      dCenter.y + Math.sin(ang) * dRadius,
    );
    dPts.push(new THREE.Vector3(p.x, 0.012, p.z));
  }
  group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(dPts), lineMat));

  // Spot dots
  const spotGeo = new THREE.CircleGeometry(0.048, 20);
  spotGeo.rotateX(-Math.PI / 2);
  const spotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42 });
  for (const spot of Object.values(config.ball.spots)) {
    const sp = to3D(spot.x, spot.y);
    const dot = new THREE.Mesh(spotGeo, spotMat);
    dot.position.set(sp.x, 0.012, sp.z);
    group.add(dot);
  }
  // Also add pink spot explicitly (from ball.spots.pink)
  // (it's already included in spots loop above)

  // ─── 3. CUSHIONS — 6 segments, properly bounded within the rails ─────────────
  //
  // Coordinate system for cushion placement:
  //   End cushions (top/bottom): run along X, face toward center (inward in Z)
  //   Side cushions (left/right): run along Z, face toward center (inward in X)
  //   Each segment starts and ends at pocket jaw positions.
  //
  // End cushions (bottom: z=+hh, top: z=-hh)
  //   Start x = -hw + CORNER_OFF
  //   End   x = +hw - CORNER_OFF
  //   The face of end cushion is at z = ±(hh - CUSH_D) inward from the rail edge
  //
  // But in our extrudeGeometry approach:
  //   The shape face (y=0) is against the playing area
  //   The shape back (y=d) is against the rail
  //   We position and rotate each segment so the face aligns with the felt edge.

  const endLen  = tw - CORNER_OFF * 2;   // length of top/bottom cushion
  const sideLen = hh - CORNER_OFF - MID_OFF; // length of each side cushion half

  // ── Bottom cushion (z = +hh, face points toward -Z / table center)
  const cBot = makeCushion(endLen, CUSH_D, CUSH_H, JAW_CORNER, JAW_CORNER, matCushion);
  // mesh origin is at local (0,0,0) → shape X goes from 0→endLen
  // Position so local X=0 aligns with world X = -hw + CORNER_OFF
  // Face (y=0 in shape = z-direction face) must be at z = hh
  // After rotateX(-PI/2): shape X→world X, shape Y→world Z (negated), shape Z→world Y
  // So face (shape y=0) → world z = position.z + 0 (shape y=0 → no displacement yet)
  // The mesh is rotated 180° Y so the face points away from center (+Z)
  cBot.rotation.y = Math.PI;
  cBot.position.set(hw - CORNER_OFF, 0, hh);
  group.add(cBot);

  // ── Top cushion (z = -hh, face points toward +Z / table center)
  const cTop = makeCushion(endLen, CUSH_D, CUSH_H, JAW_CORNER, JAW_CORNER, matCushion);
  cTop.position.set(-hw + CORNER_OFF, 0, -hh);
  group.add(cTop);

  // ── Left side cushions (x = -hw, face points toward +X / table center)
  //    Left-Top: from z=-MID_OFF going toward z=-hh+CORNER_OFF
  //    Left-Bot: from z=+MID_OFF going toward z=+hh-CORNER_OFF

  // Left-Top segment: z goes from -hh+CORNER_OFF → -MID_OFF  (runs in +Z direction)
  const cLT = makeCushion(sideLen, CUSH_D, CUSH_H, JAW_CORNER, JAW_MIDDLE, matCushion);
  cLT.rotation.y = -Math.PI / 2;
  cLT.position.set(-hw - CUSH_D, 0, -hh + CORNER_OFF);
  group.add(cLT);

  // Left-Bottom segment: z goes from +MID_OFF → +hh-CORNER_OFF
  const cLB = makeCushion(sideLen, CUSH_D, CUSH_H, JAW_MIDDLE, JAW_CORNER, matCushion);
  cLB.rotation.y = -Math.PI / 2;
  cLB.position.set(-hw - CUSH_D, 0, MID_OFF);
  group.add(cLB);

  // Right-Top segment: z goes from -hh+CORNER_OFF → -MID_OFF
  const cRT = makeCushion(sideLen, CUSH_D, CUSH_H, JAW_MIDDLE, JAW_CORNER, matCushion);
  cRT.rotation.y = Math.PI / 2;
  cRT.position.set(hw + CUSH_D, 0, -MID_OFF);
  group.add(cRT);

  // Right-Bottom segment: z goes from +MID_OFF → +hh-CORNER_OFF
  const cRB = makeCushion(sideLen, CUSH_D, CUSH_H, JAW_CORNER, JAW_MIDDLE, matCushion);
  cRB.rotation.y = Math.PI / 2;
  cRB.position.set(hw + CUSH_D, 0, hh - CORNER_OFF);
  group.add(cRB);

  // ─── 4. WOODEN RAILS (beveled mahogany with 45° mitered corners) ──────────────
  const railFaceX = hw + CUSH_D;   // inner face of side rail
  const railFaceZ = hh + CUSH_D;   // inner face of end rail

  function makeBeveledRail(innerLen, outerLen, width, height, miterStart, miterEnd) {
    // Shape in XY: y=0 is inner edge, y=-width is outer edge.
    // After rotateX(-PI/2), y=-width maps to +Z (outward from table).
    const shape = new THREE.Shape();
    const x0 = miterStart ? -width : 0;
    const x1 = miterEnd ? innerLen + width : innerLen;
    shape.moveTo(0, 0);
    shape.lineTo(innerLen, 0);
    shape.lineTo(x1, -width);
    shape.lineTo(x0, -width);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height - 0.04,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, matRail);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // End rails (top and bottom) — mitered at both ends
  const endInnerLen = tw + CUSH_D * 2;
  for (const sz of [-1, 1]) {
    const r = makeBeveledRail(endInnerLen, endInnerLen + RAIL_W * 2, RAIL_W, RAIL_H, true, true);
    if (sz > 0) {
      r.position.set(-railFaceX, -0.30, railFaceZ);
    } else {
      r.rotation.y = Math.PI;
      r.position.set(railFaceX, -0.30, -railFaceZ);
    }
    group.add(r);
  }

  // Side rails — 2 halves each side (mitered at corner pocket, straight at middle pocket)
  const sideInnerLen = hh + CUSH_D - MID_OFF;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      // sz = -1: upper half (from corner-top to middle pocket)
      // sz = +1: lower half (from middle pocket to corner-bottom)
      const r = makeBeveledRail(
        sideInnerLen,
        sideInnerLen + RAIL_W,
        RAIL_W,
        RAIL_H,
        sz < 0, // miter at start if upper half
        sz > 0  // miter at end if lower half
      );
      if (sx < 0) {
        r.rotation.y = -Math.PI / 2;
        r.position.set(-railFaceX, -0.30, sz < 0 ? -railFaceZ : MID_OFF);
      } else {
        r.rotation.y = Math.PI / 2;
        r.position.set(railFaceX, -0.30, sz < 0 ? -MID_OFF : railFaceZ);
      }
      group.add(r);
    }
  }

  // ─── 5. POCKET WELLS + U-SHAPED LEATHER PLATES ──────────────────────────────
  const matPocketBlack = new THREE.MeshBasicMaterial({ color: 0x020203 });

  function makePocketPlate(innerR, outerR, arcAngle, height, mat) {
    const shape = new THREE.Shape();
    const half = arcAngle / 2;
    // Outer arc
    shape.absarc(0, 0, outerR, -half, half, false);
    // Inner arc (reverse)
    shape.absarc(0, 0, innerR, half, -half, true);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height - 0.08,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.05,
      bevelSegments: 5,
    });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  for (const p of pockets) {
    const pos = to3D(p.x, p.y);
    const pR  = p.type === 'corner' ? cpR : mpR;

    // ── Curved felt lip that dips INTO the pocket opening ──────────────────────
    // Build a LatheGeometry profile: flat from pR*1.6 inward, then curves down
    // into the hole like real baize wrapping over the pocket edge.
    const lipPts = [];
    const lipSegs = 20;
    for (let i = 0; i <= lipSegs; i++) {
      const t = i / lipSegs;
      // r goes from pR*1.5 (outer flat) to pR*0.85 (inner edge of hole)
      const r = pR * 1.5 - t * (pR * 0.65);
      // y dips from 0 (felt level) down to -pR*0.55 (inside of hole)
      const y = -t * t * pR * 0.55;
      lipPts.push(new THREE.Vector2(r, y));
    }
    const lipGeo = new THREE.LatheGeometry(lipPts, 40);
    const lipMesh = new THREE.Mesh(lipGeo, matFelt);
    lipMesh.position.set(pos.x, 0.002, pos.z);
    lipMesh.receiveShadow = true;
    group.add(lipMesh);

    // Black hole disc just below the lip tip
    const holeDisc = new THREE.Mesh(new THREE.CircleGeometry(pR * 0.88, 32), matPocketBlack);
    holeDisc.rotation.x = -Math.PI / 2;
    holeDisc.position.set(pos.x, -pR * 0.52, pos.z);
    group.add(holeDisc);

    // Black pocket well (cylinder going down)
    const well = new THREE.Mesh(
      new THREE.CylinderGeometry(pR * 0.88, pR * 0.68, 1.4, 32),
      matPocketWell
    );
    well.position.set(pos.x, -0.72, pos.z);
    group.add(well);

    // Pocket net (simple disc)
    const netMesh = new THREE.Mesh(
      new THREE.CircleGeometry(pR * 0.68, 20),
      matNet
    );
    netMesh.rotation.x = -Math.PI / 2;
    netMesh.position.set(pos.x, -1.10, pos.z);
    group.add(netMesh);

    // Leather pocket plate (cream/ivory, sits at rail level, wraps outside the hole)
    if (p.type === 'corner') {
      const ax = pos.x < 0 ? -1 : 1;
      const az = pos.z < 0 ? -1 : 1;
      const plate = makePocketPlate(pR * 1.0, pR + 0.62, Math.PI * 0.92, RAIL_H, matLeather);
      plate.position.set(pos.x + ax * 0.20, -0.28, pos.z + az * 0.20);
      plate.rotation.y = Math.atan2(ax, az) - Math.PI / 2;
      group.add(plate);
    } else {
      const ax = pos.x < 0 ? -1 : 1;
      const plate = makePocketPlate(pR * 1.0, pR + 0.36, Math.PI * 0.92, RAIL_H, matLeather);
      plate.position.set(pos.x + ax * 0.24, -0.28, pos.z);
      plate.rotation.y = ax > 0 ? 0 : Math.PI;
      group.add(plate);
    }

    // No brass rim — matches Snooker Star style (leather flush, no metallic ring)
  }

  // ─── 6. TABLE CABINET + LEGS ─────────────────────────────────────────────────
  const cabinetW = tw + (CUSH_D + RAIL_W) * 2;
  const cabinetH = th + (CUSH_D + RAIL_W) * 2;

  // Cabinet skirt below the rails
  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(cabinetW * 0.98, 2.4, cabinetH * 0.98),
    matCabinet
  );
  cabinet.position.set(0, -1.5, 0);
  cabinet.castShadow = true;
  group.add(cabinet);

  // Brass trim strip at bottom edge of rails (tucked under cabinet, never peeking between cushion & rail)
  const brassTrim = new THREE.Mesh(
    new THREE.BoxGeometry(cabinetW - 0.6, 0.08, cabinetH - 0.6),
    matBrass
  );
  brassTrim.position.set(0, -0.36, 0);
  group.add(brassTrim);

  // 6 Legs
  for (const [lx, lz] of [
    [-hw * 0.86, -hh * 0.86],
    [ hw * 0.86, -hh * 0.86],
    [-hw * 0.86,  0],
    [ hw * 0.86,  0],
    [-hw * 0.86,  hh * 0.86],
    [ hw * 0.86,  hh * 0.86],
  ]) {
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.36, 7.0, 16),
      matRail
    );
    leg.position.set(lx, -5.6, lz);
    leg.castShadow = true;
    group.add(leg);
  }

  // ─── 7. ARENA CARPET ─────────────────────────────────────────────────────────
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 180),
    new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.95, metalness: 0.0 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -10;
  floor.receiveShadow = true;
  group.add(floor);

  return group;
}
