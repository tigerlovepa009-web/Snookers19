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

  // Tournament green base
  const g = ctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 600);
  g.addColorStop(0,   '#1a7a3c');
  g.addColorStop(0.5, '#0d6530');
  g.addColorStop(1,   '#0a5c2b');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // Cloth nap (deterministic)
  let seed = 1337;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 22000; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.028)';
    ctx.fillRect(rnd() * W, rnd() * H, rnd() > 0.7 ? 3 : 2, 1);
  }

  // Shadow from cushions at all 4 edges
  for (const [x0, y0, x1, y1] of [
    [0, 0, 36, 0, 0, H],           // left
    [W, 0, W - 36, 0, 0, H],       // right (overridden below)
    [0, 0, 0, 36, W, 0],           // top
    [0, H, 0, H - 36, W, H],       // bottom (overridden below)
  ]) { void x0; }

  const edges = [
    { x1: 0, y1: H / 2, x2: 36, y2: H / 2 },   // left
    { x1: W, y1: H / 2, x2: W - 36, y2: H / 2 }, // right
    { x1: W / 2, y1: 0, x2: W / 2, y2: 36 },     // top
    { x1: W / 2, y1: H, x2: W / 2, y2: H - 36 }, // bottom
  ];
  for (const e of edges) {
    const eg = ctx.createLinearGradient(e.x1, e.y1, e.x2, e.y2);
    eg.addColorStop(0, 'rgba(0,0,0,0.44)');
    eg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = eg;
    ctx.fillRect(0, 0, W, H);
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function woodTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2b1109'; ctx.fillRect(0, 0, 512, 256);
  let seed = 7777;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  // Mahogany grain lines
  for (let i = 0; i < 320; i++) {
    const y = rnd() * 256;
    const h = 1 + rnd() * 3;
    const alpha = 0.12 + rnd() * 0.22;
    ctx.fillStyle = rnd() > 0.4
      ? `rgba(80,22,8,${alpha})`
      : `rgba(10,2,0,${alpha})`;
    ctx.fillRect(0, y, 512, h);
  }
  // Gloss highlight
  const gl = ctx.createLinearGradient(0, 0, 0, 256);
  gl.addColorStop(0,   'rgba(255,160,80,0.08)');
  gl.addColorStop(0.5, 'rgba(255,160,80,0)');
  gl.addColorStop(1,   'rgba(255,160,80,0.05)');
  ctx.fillStyle = gl; ctx.fillRect(0, 0, 512, 256);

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
  g.addColorStop(0, '#2a448c'); g.addColorStop(0.65, '#1c2f6a'); g.addColorStop(1, '#111d41');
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
  // trapezoid: face is shorter (beveled at both ends), back is full length
  const shape = new THREE.Shape();
  shape.moveTo(jawL,       0);       // face-start
  shape.lineTo(len - jawR, 0);       // face-end
  shape.lineTo(len,        d);       // back-end
  shape.lineTo(0,          d);       // back-start
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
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
  const feltTex = feltTexture();
  const woodTex = woodTexture();
  const carpetTex = carpetTexture();

  const matFelt = new THREE.MeshStandardMaterial({
    map: feltTex, roughness: 0.90, metalness: 0.0,
  });
  const matCushion = new THREE.MeshStandardMaterial({
    color: 0x0d6b2a, roughness: 0.80, metalness: 0.02,
    // slight normal-map look via roughnessMap would be ideal but keep it procedural
  });
  const matRail = new THREE.MeshStandardMaterial({
    map: woodTex, color: 0x7c3018,
    roughness: 0.32, metalness: 0.08,
  });
  const matLeather = new THREE.MeshStandardMaterial({
    color: 0xd69e5c, roughness: 0.45, metalness: 0.05,
  });
  const matPocketWell = new THREE.MeshBasicMaterial({ color: 0x010101, side: THREE.BackSide });
  const matNet = new THREE.MeshBasicMaterial({
    color: 0x111111, transparent: true, opacity: 0.55, side: THREE.DoubleSide,
  });
  const matCabinet = new THREE.MeshStandardMaterial({ color: 0x1a0804, roughness: 0.60 });
  const matBrass = new THREE.MeshStandardMaterial({ color: 0xb8903a, roughness: 0.30, metalness: 0.80 });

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
  cLT.position.set(-hw, 0, -hh + CORNER_OFF);
  group.add(cLT);

  // Left-Bottom segment: z goes from +MID_OFF → +hh-CORNER_OFF
  const cLB = makeCushion(sideLen, CUSH_D, CUSH_H, JAW_MIDDLE, JAW_CORNER, matCushion);
  cLB.rotation.y = -Math.PI / 2;
  cLB.position.set(-hw, 0, MID_OFF);
  group.add(cLB);

  // Right-Top segment: z goes from -hh+CORNER_OFF → -MID_OFF
  const cRT = makeCushion(sideLen, CUSH_D, CUSH_H, JAW_MIDDLE, JAW_CORNER, matCushion);
  cRT.rotation.y = Math.PI / 2;
  cRT.position.set(hw, 0, -MID_OFF);
  group.add(cRT);

  // Right-Bottom segment: z goes from +MID_OFF → +hh-CORNER_OFF
  const cRB = makeCushion(sideLen, CUSH_D, CUSH_H, JAW_CORNER, JAW_MIDDLE, matCushion);
  cRB.rotation.y = Math.PI / 2;
  cRB.position.set(hw, 0, hh - CORNER_OFF);
  group.add(cRB);

  // ─── 4. WOODEN RAILS (4 sides, split at middle pockets) ─────────────────────
  //
  // Each rail is a BoxGeometry, positioned just outside the cushion back.
  // The rail face is at cushion back position: hw+CUSH_D (or hh+CUSH_D for ends).
  // Rails do NOT cover pocket openings (they stop at CORNER_OFF / MID_OFF from each pocket).

  const railFaceX = hw + CUSH_D;   // inner face of side rail
  const railFaceZ = hh + CUSH_D;   // inner face of end rail
  const railCenterX = railFaceX + RAIL_W / 2;
  const railCenterZ = railFaceZ + RAIL_W / 2;

  // End rails (top and bottom) — single piece each, full width
  const endRailW = tw + CUSH_D * 2 + RAIL_W * 2;  // spans the whole width
  for (const sz of [-1, 1]) {
    const r = new THREE.Mesh(
      new THREE.BoxGeometry(endRailW, RAIL_H, RAIL_W),
      matRail
    );
    r.position.set(0, RAIL_H * 0.5 - 0.3, sz * railCenterZ);
    r.castShadow = true; r.receiveShadow = true;
    group.add(r);
  }

  // Side rails — 2 halves each side (split at middle pocket gap)
  // Each half: from CORNER_OFF → MID_OFF  (measuring from table end)
  const sideRailLen = sideLen;  // same as cushion segment
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      // sz=-1: upper half (from corner-top pocket to middle pocket)
      // sz=+1: lower half (from middle pocket to corner-bottom pocket)
      const centerZ = sz < 0
        ? -(hh - CORNER_OFF) + sideLen / 2        // upper half center
        : (MID_OFF) + sideLen / 2;                // lower half center
      const r = new THREE.Mesh(
        new THREE.BoxGeometry(RAIL_W, RAIL_H, sideRailLen),
        matRail
      );
      r.position.set(sx * railCenterX, RAIL_H * 0.5 - 0.3, centerZ);
      r.castShadow = true; r.receiveShadow = true;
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
      depth: height,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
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

    // Visible black pocket opening flush above felt
    const holeDisc = new THREE.Mesh(new THREE.CircleGeometry(pR, 32), matPocketBlack);
    holeDisc.rotation.x = -Math.PI / 2;
    holeDisc.position.set(pos.x, 0.006, pos.z);
    group.add(holeDisc);

    // Black pocket well (cylinder going down)
    const well = new THREE.Mesh(
      new THREE.CylinderGeometry(pR, pR * 0.78, 1.2, 28),
      matPocketWell
    );
    well.position.set(pos.x, -0.6, pos.z);
    group.add(well);

    // Pocket net (simple disc)
    const netMesh = new THREE.Mesh(
      new THREE.CircleGeometry(pR * 0.80, 20),
      matNet
    );
    netMesh.rotation.x = -Math.PI / 2;
    netMesh.position.set(pos.x, -0.90, pos.z);
    group.add(netMesh);

    // Flush leather pocket plates matching Snooker 19 rail silhouette
    if (p.type === 'corner') {
      const ax = pos.x < 0 ? -1 : 1;
      const az = pos.z < 0 ? -1 : 1;
      const plate = makePocketPlate(pR * 0.95, pR + 0.58, Math.PI * 0.95, RAIL_H, matLeather);
      plate.position.set(pos.x + ax * 0.18, -0.3, pos.z + az * 0.18);
      // Orient the solid back of the U-shape directly toward the outer corner (ax, az)
      plate.rotation.y = Math.atan2(ax, az) - Math.PI / 2;
      group.add(plate);
    } else {
      const ax = pos.x < 0 ? -1 : 1;
      const plate = makePocketPlate(pR * 0.95, pR + 0.32, Math.PI * 0.95, RAIL_H, matLeather);
      plate.position.set(pos.x + ax * 0.22, -0.3, pos.z);
      // Orient the solid back directly toward the outer side rail (+X or -X)
      plate.rotation.y = ax > 0 ? 0 : Math.PI;
      group.add(plate);
    }

    // Brass rim ring around pocket opening
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(pR, 0.035, 8, 28),
      matBrass
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(pos.x, 0.015, pos.z);
    group.add(rim);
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

  // Brass trim strip at top of cabinet
  const brassTrim = new THREE.Mesh(
    new THREE.BoxGeometry(cabinetW - 0.2, 0.08, cabinetH - 0.2),
    matBrass
  );
  brassTrim.position.set(0, -0.28, 0);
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
