/**
 * src/table3d.js
 * โต๊ะสนุกเกอร์ 3D สมจริง (Clean-room tournament style):
 * - ผ้าสักหลาดมีลายขน + เงาใต้ขอบชิ่ง + แสงสปอตไลต์กลางโต๊ะ
 * - ชิ่งยางหุ้มผ้า 6 ชิ้น แยกชิ้นชัดเจน พร้อมมุมตัดเฉียงปากหลุม
 * - แผ่นหุ้มปากหลุมหนังสีครีม-แทน 4 มุม + 2 หลุมกลาง + บ่อหลุมลึก
 * - ขอบไม้มะฮอกกานีขัดเงา โครงตู้ และขาโต๊ะบนพื้นพรมสนามแข่งสีน้ำเงิน
 */

import * as THREE from 'three';

function createFeltTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const ctx = c.getContext('2d');

  // พื้นเขียวทัวร์นาเมนต์ + ไล่แสงสปอตไลต์จากเหนือโต๊ะ
  const grad = ctx.createRadialGradient(256, 512, 40, 256, 512, 560);
  grad.addColorStop(0, '#128232');
  grad.addColorStop(0.55, '#0c6b27');
  grad.addColorStop(1, '#084f1c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 1024);

  // ลายขนสักหลาดละเอียดแบบ deterministic
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 18000; i++) {
    const x = rand() * 512;
    const y = rand() * 1024;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(x, y, 2, 1);
  }

  // เงานุ่มๆ ตามขอบทั้ง 4 ด้านใต้ชิ่ง
  const edgeFade = 28;
  const leftG = ctx.createLinearGradient(0, 0, edgeFade, 0);
  leftG.addColorStop(0, 'rgba(0,0,0,0.38)');
  leftG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = leftG;
  ctx.fillRect(0, 0, edgeFade, 1024);

  const rightG = ctx.createLinearGradient(512, 0, 512 - edgeFade, 0);
  rightG.addColorStop(0, 'rgba(0,0,0,0.38)');
  rightG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rightG;
  ctx.fillRect(512 - edgeFade, 0, edgeFade, 1024);

  const topG = ctx.createLinearGradient(0, 0, 0, edgeFade);
  topG.addColorStop(0, 'rgba(0,0,0,0.38)');
  topG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topG;
  ctx.fillRect(0, 0, 512, edgeFade);

  const botG = ctx.createLinearGradient(0, 1024, 0, 1024 - edgeFade);
  botG.addColorStop(0, 'rgba(0,0,0,0.38)');
  botG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = botG;
  ctx.fillRect(0, 1024 - edgeFade, 512, edgeFade);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#3e180d';
  ctx.fillRect(0, 0, 512, 512);

  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 420; i++) {
    const y = rand() * 512;
    const h = 1 + rand() * 4;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(90, 35, 18, 0.25)' : 'rgba(22, 7, 3, 0.28)';
    ctx.fillRect(0, y, 512, h);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createCarpetTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 340);
  grad.addColorStop(0, '#2a448c');
  grad.addColorStop(0.6, '#1f336b');
  grad.addColorStop(1, '#121e42');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  let seed = 9001;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 12000; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export function createContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/**
 * สร้างชิ่งยางหุ้มผ้า (รูปสี่เหลี่ยมคางหมูตัดเฉียงปลาย)
 */
function buildCushionMesh(length, depth, height, bevelStart, bevelEnd, mat) {
  const shape = new THREE.Shape();
  // พิกัด 2D บนระนาบ XZ: หน้าชิ่งอยู่ที่ y=0, หลังชิ่งอยู่ที่ y=depth
  shape.moveTo(bevelStart, 0);
  shape.lineTo(length - bevelEnd, 0);
  shape.lineTo(length, depth);
  shape.lineTo(0, depth);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  // หมุนให้นอนราบกับพื้นโต๊ะ (แกน Z ของ Extrude เป็นความสูง +Y)
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createRealisticTable3D(config, S = 0.01) {
  const {
    width: W,
    height: H,
    baulkY,
    dCenter,
    dRadius,
    pockets,
    cornerPocketWidth,
    middlePocketWidth,
  } = config.table;

  const w3 = W * S;
  const h3 = H * S;
  const hw = w3 / 2;
  const hh = h3 / 2;

  const to3D = (x, y) => ({
    x: (x - W / 2) * S,
    z: -(y - H / 2) * S,
  });

  const group = new THREE.Group();

  // ── วัสดุหลัก ──
  const feltTex = createFeltTexture();
  const woodTex = createWoodTexture();
  const carpetTex = createCarpetTexture();

  const feltMat = new THREE.MeshStandardMaterial({
    map: feltTex,
    roughness: 0.88,
    metalness: 0.02,
  });
  const cushionMat = new THREE.MeshStandardMaterial({
    color: 0x0e732a,
    roughness: 0.82,
    metalness: 0.02,
  });
  const woodMat = new THREE.MeshPhysicalMaterial({
    map: woodTex,
    color: 0x5c2414,
    roughness: 0.28,
    metalness: 0.06,
    clearcoat: 0.75,
    clearcoatRoughness: 0.18,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0xd9a870,
    roughness: 0.42,
    metalness: 0.08,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc9a24d,
    roughness: 0.28,
    metalness: 0.78,
  });
  const pocketWellMat = new THREE.MeshBasicMaterial({ color: 0x040507 });

  // ── 1. พื้นหินชนวน + ผ้าสักหลาด (ขยายคลุมใต้ชิ่งด้วย) ──
  const cushDepth = 0.48;
  const railWidth = 1.15;
  const railHeight = 0.62;
  const cushHeight = 0.40;

  const bed = new THREE.Mesh(
    new THREE.BoxGeometry(w3 + cushDepth * 2, 0.5, h3 + cushDepth * 2),
    feltMat
  );
  bed.position.set(0, -0.25, 0);
  bed.receiveShadow = true;
  group.add(bed);

  // ── 2. เส้น Baulk และครึ่งวงกลม D ──
  const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42 });
  const baulkZ = -(baulkY - H / 2) * S;
  group.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-hw, 0.012, baulkZ),
        new THREE.Vector3(hw, 0.012, baulkZ),
      ]),
      lineMat
    )
  );

  const dPts = [];
  for (let i = 0; i <= 40; i++) {
    const ang = Math.PI + (i / 40) * Math.PI;
    const p = to3D(dCenter.x + Math.cos(ang) * dRadius, dCenter.y + Math.sin(ang) * dRadius);
    dPts.push(new THREE.Vector3(p.x, 0.012, p.z));
  }
  group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(dPts), lineMat));

  // จุดตั้งลูกสีเล็กๆ บนผ้า (spots)
  const spotGeo = new THREE.CircleGeometry(0.055, 16);
  spotGeo.rotateX(-Math.PI / 2);
  const spotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 });
  for (const spot of Object.values(config.ball.spots)) {
    const sp = to3D(spot.x, spot.y);
    const dot = new THREE.Mesh(spotGeo, spotMat);
    dot.position.set(sp.x, 0.012, sp.z);
    group.add(dot);
  }

  // ── 3. ชิ่งยางหุ้มผ้า 6 ชิ้น (มีมุมเฉียงเข้าปากหลุม) ──
  const cOff = (cornerPocketWidth / Math.SQRT2) * S;
  const mHalf = (middlePocketWidth / 2) * S;
  const jawBevel = 0.28;

  // ชิ่งล่าง (z = +hh, ยื่นออกไป +Z)
  const cBotLen = w3 - cOff * 2;
  const cBot = buildCushionMesh(cBotLen, cushDepth, cushHeight, jawBevel, jawBevel, cushionMat);
  cBot.position.set(-hw + cOff, 0, hh);
  group.add(cBot);

  // ชิ่งบน (z = -hh, ยื่นออกไป -Z)
  const cTop = buildCushionMesh(cBotLen, cushDepth, cushHeight, jawBevel, jawBevel, cushionMat);
  cTop.rotation.y = Math.PI;
  cTop.position.set(hw - cOff, 0, -hh);
  group.add(cTop);

  // ชิ่งด้านข้าง 4 ชิ้น (แบ่งที่หลุมกลาง)
  const sideLen = hh - cOff - mHalf;
  // ซ้ายบน (z จาก -mHalf ถึง -hh + cOff)
  const cLeftTop = buildCushionMesh(sideLen, cushDepth, cushHeight, jawBevel * 0.7, jawBevel, cushionMat);
  cLeftTop.rotation.y = -Math.PI / 2;
  cLeftTop.position.set(-hw, 0, -mHalf);
  group.add(cLeftTop);

  // ซ้ายล่าง (z จาก +hh - cOff ถึง +mHalf)
  const cLeftBot = buildCushionMesh(sideLen, cushDepth, cushHeight, jawBevel, jawBevel * 0.7, cushionMat);
  cLeftBot.rotation.y = -Math.PI / 2;
  cLeftBot.position.set(-hw, 0, hh - cOff);
  group.add(cLeftBot);

  // ขวาบน (z จาก -hh + cOff ถึง -mHalf)
  const cRightTop = buildCushionMesh(sideLen, cushDepth, cushHeight, jawBevel, jawBevel * 0.7, cushionMat);
  cRightTop.rotation.y = Math.PI / 2;
  cRightTop.position.set(hw, 0, -hh + cOff);
  group.add(cRightTop);

  // ขวาล่าง (z จาก +mHalf ถึง +hh - cOff)
  const cRightBot = buildCushionMesh(sideLen, cushDepth, cushHeight, jawBevel * 0.7, jawBevel, cushionMat);
  cRightBot.rotation.y = Math.PI / 2;
  cRightBot.position.set(hw, 0, mHalf);
  group.add(cRightBot);

  // ── 4. ขอบไม้มะฮอกกานี (เว้นช่วงหัวมุมและหลุมกลางให้แผ่นหนังครอบพอดี) ──
  const outerW = hw + cushDepth + railWidth;
  const outerH = hh + cushDepth + railWidth;
  const cornerInset = 1.25;
  const midInset = 0.85;

  // ขอบไม้ล่าง & บน
  const tbRailLen = (hw + cushDepth) * 2 - cornerInset * 0.8;
  const tbGeo = new THREE.BoxGeometry(tbRailLen, railHeight, railWidth);
  const railBot = new THREE.Mesh(tbGeo, woodMat);
  railBot.position.set(0, railHeight * 0.12, hh + cushDepth + railWidth / 2);
  railBot.castShadow = true;
  railBot.receiveShadow = true;
  group.add(railBot);

  const railTop = new THREE.Mesh(tbGeo, woodMat);
  railTop.position.set(0, railHeight * 0.12, -(hh + cushDepth + railWidth / 2));
  railTop.castShadow = true;
  railTop.receiveShadow = true;
  group.add(railTop);

  // ขอบไม้ซ้าย & ขวา (4 ชิ้น แบ่งที่หลุมกลาง)
  const lrRailLen = hh + cushDepth - cornerInset * 0.4 - midInset;
  const lrGeo = new THREE.BoxGeometry(railWidth, railHeight, lrRailLen);
  const sideZOffset = midInset + lrRailLen / 2;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const r = new THREE.Mesh(lrGeo, woodMat);
      r.position.set(sx * (hw + cushDepth + railWidth / 2), railHeight * 0.12, sz * sideZOffset);
      r.castShadow = true;
      r.receiveShadow = true;
      group.add(r);
    }
  }

  // คิ้วตกแต่งขอบล่าง + ป้ายโลหะเรียบด้านหน้า (ไม่มีโลโก้แบรนด์)
  const trimGeo = new THREE.BoxGeometry(outerW * 2 - 0.6, 0.12, outerH * 2 - 0.6);
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x260e07, roughness: 0.55 });
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(outerW * 1.92, 2.2, outerH * 1.92), skirtMat);
  cabinet.position.set(0, -1.4, 0);
  cabinet.castShadow = true;
  group.add(cabinet);

  const brassTrim = new THREE.Mesh(trimGeo, brassMat);
  brassTrim.position.set(0, -0.32, 0);
  group.add(brassTrim);

  // ขาโต๊ะ 6 ขา
  const legGeo = new THREE.CylinderGeometry(0.55, 0.38, 6.2, 16);
  const legPositions = [
    [-hw * 0.88, -hh * 0.88],
    [hw * 0.88, -hh * 0.88],
    [-hw * 0.88, 0],
    [hw * 0.88, 0],
    [-hw * 0.88, hh * 0.88],
    [hw * 0.88, hh * 0.88],
  ];
  for (const [lx, lz] of legPositions) {
    const leg = new THREE.Mesh(legGeo, woodMat);
    leg.position.set(lx, -5.4, lz);
    leg.castShadow = true;
    group.add(leg);
  }

  // ── 5. ปากหลุม + แผ่นครอบหนังสีครีม-แทน (4 มุม + 2 กลาง) ──
  const cornerPlateGeo = new THREE.CylinderGeometry(1.18, 1.24, railHeight * 1.04, 24, 1, false, 0, Math.PI * 1.25);
  const midPlateGeo = new THREE.CylinderGeometry(0.88, 0.92, railHeight * 1.04, 20, 1, false, 0, Math.PI);

  for (const p of pockets) {
    const pos = to3D(p.x, p.y);
    const pr = (p.type === 'corner' ? cornerPocketWidth : middlePocketWidth) * 0.56 * S;

    // บ่อหลุมลึกสีดำสนิท
    const well = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr * 0.85, 0.9, 24), pocketWellMat);
    well.position.set(pos.x, -0.32, pos.z);
    group.add(well);

    // วงแหวนปากหลุม
    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(pr * 0.98, 0.055, 8, 24),
      leatherMat
    );
    lip.rotation.x = Math.PI / 2;
    lip.position.set(pos.x, 0.02, pos.z);
    group.add(lip);

    if (p.type === 'corner') {
      const sx = pos.x < 0 ? -1 : 1;
      const sz = pos.z < 0 ? -1 : 1;
      const plate = new THREE.Mesh(cornerPlateGeo, leatherMat);
      plate.position.set(pos.x + sx * 0.42, railHeight * 0.13, pos.z + sz * 0.42);
      // หมุนโค้งครอบมุมโต๊ะให้หันเข้าหาบ่อหลุมพอดี
      const angleToCenter = Math.atan2(-sx, -sz);
      plate.rotation.y = angleToCenter + Math.PI * 0.375;
      plate.castShadow = true;
      group.add(plate);
    } else {
      const sx = pos.x < 0 ? -1 : 1;
      const plate = new THREE.Mesh(midPlateGeo, leatherMat);
      plate.position.set(pos.x + sx * 0.52, railHeight * 0.13, pos.z);
      plate.rotation.y = sx < 0 ? -Math.PI : 0;
      plate.castShadow = true;
      group.add(plate);
    }
  }

  // ── 6. พื้นพรมสนามแข่งสีน้ำเงินเข้ม ──
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 140),
    new THREE.MeshStandardMaterial({
      map: carpetTex,
      roughness: 0.95,
      metalness: 0.02,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -8.5;
  floor.receiveShadow = true;
  group.add(floor);

  return group;
}
