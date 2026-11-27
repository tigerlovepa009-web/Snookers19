/**
 * src/render3d.js
 * แสดงผล 3D ด้วย Three.js: ใช้โต๊ะสมจริงจาก table3d.js, ลูกบอลเงาวับพร้อม Contact Shadow,
 * ไม้คิว 3D, มุมกล้อง 3 มิติ และตัวละครนักกีฬา
 */

import * as THREE from 'three';
import { createPlayerCharacter } from './character.js';
import { createRealisticTable3D, createContactShadowTexture } from './table3d.js';

const S = 0.01; // 100 mm = 1 unit

const BALL_HEX = {
  white: 0xf8fafc,
  red: 0xd41c1c,
  yellow: 0xfacc15,
  green: 0x15803d,
  brown: 0x854d0e,
  blue: 0x1d4ed8,
  pink: 0xf472b6,
  black: 0x0f172a,
};

export function createRenderer3D(container, config) {
  const { width: W, height: H } = config.table;
  const R = config.ball.radius;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);
  scene.fog = new THREE.Fog(0x0b1020, 48, 120);

  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 220);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.domElement.style.display = 'none';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);

  const to3D = (x, y) => ({
    x: (x - W / 2) * S,
    z: -(y - H / 2) * S,
  });

  // ── แสงสว่างสไตล์สนามแข่ง (โคมไฟคู่เหนือโต๊ะ + แสงหลัก) ──
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.65));

  const overhead = new THREE.DirectionalLight(0xfffbeb, 1.45);
  overhead.position.set(3, 30, 5);
  overhead.castShadow = true;
  overhead.shadow.mapSize.set(1024, 1024);
  overhead.shadow.camera.near = 5;
  overhead.shadow.camera.far = 65;
  overhead.shadow.camera.left = -24;
  overhead.shadow.camera.right = 24;
  overhead.shadow.camera.top = 26;
  overhead.shadow.camera.bottom = -26;
  scene.add(overhead);

  // ไฟโคมสนามแข่ง 2 ดวงเหนือโต๊ะเพื่อให้ลูกบอลและขอบไม้มะฮอกกานีมีประกายเงาสวย
  for (const lz of [-9, 9]) {
    const canopy = new THREE.PointLight(0xfffdf5, 22, 45, 1.4);
    canopy.position.set(0, 14, lz);
    scene.add(canopy);
  }

  // ── โต๊ะสนุกเกอร์ 3D สมจริง ──
  const table3D = createRealisticTable3D(config, S);
  scene.add(table3D);

  // ── ลูกบอล 3D + Contact Shadow บนผ้า ──
  const ballGeo = new THREE.SphereGeometry(R * S, 28, 28);
  const shadowGeo = new THREE.PlaneGeometry(R * S * 2.7, R * S * 2.7);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    depthWrite: false,
  });

  const ballEntries = new Map();

  function getOrCreateBallEntry(ball) {
    let entry = ballEntries.get(ball.id);
    if (!entry) {
      const mat = new THREE.MeshPhysicalMaterial({
        color: BALL_HEX[ball.color] ?? 0xd41c1c,
        roughness: 0.14,
        metalness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      });
      const mesh = new THREE.Mesh(ballGeo, mat);
      mesh.castShadow = true;
      scene.add(mesh);

      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.position.y = 0.009;
      scene.add(shadow);

      entry = { mesh, shadow };
      ballEntries.set(ball.id, entry);
    }
    return entry;
  }

  // ── ไม้คิว 3D (ด้ามไม้ + ปลายคิว) + เส้นเล็ง ──
  const cueGroup = new THREE.Group();
  const cueShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.135, 14, 14),
    new THREE.MeshStandardMaterial({ color: 0xe2b16e, roughness: 0.35 })
  );
  cueShaft.rotation.x = Math.PI / 2;
  cueShaft.castShadow = true;
  cueGroup.add(cueShaft);

  const cueButt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.145, 4.2, 14),
    new THREE.MeshStandardMaterial({ color: 0x1e1410, roughness: 0.3 })
  );
  cueButt.rotation.x = Math.PI / 2;
  cueButt.position.z = 4.9;
  cueGroup.add(cueButt);
  scene.add(cueGroup);

  const aimLineMat = new THREE.LineDashedMaterial({
    color: 0xfef08a,
    dashSize: 0.32,
    gapSize: 0.22,
    transparent: true,
    opacity: 0.82,
  });
  const aimLineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(),
    new THREE.Vector3(0, 0, -1),
  ]);
  const aimLine = new THREE.Line(aimLineGeo, aimLineMat);
  scene.add(aimLine);

  // ── ตัวละครนักกีฬา 3D ──
  const character = createPlayerCharacter();
  scene.add(character.group);

  let cameraMode = 'aim'; // 'aim' | 'orbit' | 'top'

  function setCameraMode(mode) {
    cameraMode = mode;
  }

  function resize() {
    const rect = container.getBoundingClientRect();
    const w = Math.max(100, rect.width);
    const h = Math.max(100, rect.height);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function draw(balls, aimState = null) {
    for (const b of balls) {
      const { mesh, shadow } = getOrCreateBallEntry(b);
      mesh.visible = !b.pocketed;
      shadow.visible = !b.pocketed;
      if (!b.pocketed) {
        const pos = to3D(b.x, b.y);
        mesh.position.set(pos.x, R * S, pos.z);
        shadow.position.set(pos.x, 0.009, pos.z);
      }
    }

    const cueBall = balls.find((b) => b.id === 'cue' && !b.pocketed);
    const theta = aimState?.theta ?? Math.PI / 2;
    const dirX = Math.cos(theta);
    const dirZ = -Math.sin(theta);

    if (aimState && cueBall) {
      const cPos = to3D(cueBall.x, cueBall.y);
      const pullback = (45 + (aimState.power ?? 0.5) * 140) * S;

      cueGroup.visible = true;
      cueGroup.position.set(
        cPos.x - dirX * (pullback + 7),
        R * S + 0.32,
        cPos.z - dirZ * (pullback + 7)
      );
      cueGroup.rotation.set(0, Math.atan2(-dirX, -dirZ), 0);
      cueGroup.rotateX(-0.045);

      aimLine.visible = true;
      const pts = aimLine.geometry.attributes.position;
      pts.setXYZ(0, cPos.x, R * S, cPos.z);
      pts.setXYZ(1, cPos.x + dirX * 16, R * S, cPos.z + dirZ * 16);
      pts.needsUpdate = true;
      aimLine.computeLineDistances();

      character.group.visible = cameraMode !== 'aim';
      character.update(cPos.x, cPos.z, theta, true);
    } else {
      cueGroup.visible = false;
      aimLine.visible = false;
      if (cueBall) {
        const cPos = to3D(cueBall.x, cueBall.y);
        character.group.visible = cameraMode !== 'aim';
        character.update(cPos.x, cPos.z, theta, false);
      }
    }

    // อัปเดตมุมกล้อง 3 มิติ
    if (cameraMode === 'aim' && cueBall) {
      const cPos = to3D(cueBall.x, cueBall.y);
      // กล้อง aim สไตล์ Snooker Star: สูง+ถอยหลัง มองเห็นโต๊ะทั้งหมด + เส้นเล็ง
      const camDist = 18;
      const camHeight = 11;
      camera.position.set(cPos.x - dirX * camDist, camHeight, cPos.z - dirZ * camDist);
      // lookAt ที่ตัวลูกขาวเองแล้วมองผ่านไปข้างหน้าเล็กน้อย (ไม่ชนตัวละคร)
      camera.lookAt(cPos.x + dirX * 4, 0, cPos.z + dirZ * 4);
    } else if (cameraMode === 'orbit') {
      // orbit: มุมสูงมองเห็นโต๊ะทั้งใบสไตล์ Snooker Star
      camera.position.set(0, 32, 20);
      camera.lookAt(0, 0, 0);
    } else {
      // top: มุมบนสุด
      camera.position.set(0, 50, 0.01);
      camera.lookAt(0, 0, 0);
    }

    renderer.render(scene, camera);
  }

  resize();

  return {
    domElement: renderer.domElement,
    resize,
    draw,
    setCameraMode,
    setVisible(v) {
      renderer.domElement.style.display = v ? 'block' : 'none';
    },
  };
}
