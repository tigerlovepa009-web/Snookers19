/**
 * src/render3d.js
 * แสดงผล 3D ด้วย Three.js: โต๊ะ 3D, ลูกบอล 3D, ไม้คิว 3D, มุมกล้อง 3 มิติ และตัวละครนักกีฬา
 * มาตราส่วน: 1 Three.js unit = 100 mm (S = 0.01)
 */

import * as THREE from 'three';
import { createPlayerCharacter } from './character.js';

const S = 0.01; // 100 mm = 1 unit

const BALL_HEX = {
  white: 0xf8fafc,
  red: 0xdc2626,
  yellow: 0xeab308,
  green: 0x16a34a,
  brown: 0x92400e,
  blue: 0x2563eb,
  pink: 0xec4899,
  black: 0x111827,
};

export function createRenderer3D(container, config) {
  const { width: W, height: H, baulkY, dCenter, dRadius, pockets, cornerPocketWidth, middlePocketWidth } = config.table;
  const R = config.ball.radius;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0f14);
  scene.fog = new THREE.Fog(0x0b0f14, 45, 110);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'none';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);

  // แปลงพิกัดโต๊ะ (mm) -> พิกัด Three.js (ศูนย์กลางโต๊ะอยู่ที่ 0, 0, 0)
  const to3D = (x, y) => ({
    x: (x - W / 2) * S,
    z: -(y - H / 2) * S,
  });

  // ── แสงสว่าง ──
  scene.add(new THREE.AmbientLight(0xffffff, 0.55));
  const overhead = new THREE.DirectionalLight(0xfffbeb, 1.35);
  overhead.position.set(4, 28, 6);
  overhead.castShadow = true;
  overhead.shadow.mapSize.set(1024, 1024);
  overhead.shadow.camera.near = 5;
  overhead.shadow.camera.far = 60;
  overhead.shadow.camera.left = -22;
  overhead.shadow.camera.right = 22;
  overhead.shadow.camera.top = 24;
  overhead.shadow.camera.bottom = -24;
  scene.add(overhead);

  // ── โต๊ะสนุกเกอร์ 3D ──
  const tableGroup = new THREE.Group();
  scene.add(tableGroup);

  const feltMat = new THREE.MeshStandardMaterial({ color: 0x0f6b3a, roughness: 0.85, metalness: 0.02 });
  const felt = new THREE.Mesh(new THREE.BoxGeometry(W * S, 0.4, H * S), feltMat);
  felt.position.set(0, -0.2, 0);
  felt.receiveShadow = true;
  tableGroup.add(felt);

  // ขอบไม้รอบโต๊ะ
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a2511, roughness: 0.55 });
  const railW = 1.1;
  const railH = 0.75;
  const topBottomGeo = new THREE.BoxGeometry(W * S + railW * 2, railH, railW);
  const leftRightGeo = new THREE.BoxGeometry(railW, railH, H * S);

  const railBottom = new THREE.Mesh(topBottomGeo, woodMat);
  railBottom.position.set(0, railH * 0.25, (H * S) / 2 + railW / 2);
  tableGroup.add(railBottom);

  const railTop = new THREE.Mesh(topBottomGeo, woodMat);
  railTop.position.set(0, railH * 0.25, -(H * S) / 2 - railW / 2);
  tableGroup.add(railTop);

  const railLeft = new THREE.Mesh(leftRightGeo, woodMat);
  railLeft.position.set(-(W * S) / 2 - railW / 2, railH * 0.25, 0);
  tableGroup.add(railLeft);

  const railRight = new THREE.Mesh(leftRightGeo, woodMat);
  railRight.position.set((W * S) / 2 + railW / 2, railH * 0.25, 0);
  tableGroup.add(railRight);

  // เส้น baulk และครึ่งวงกลม D
  const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 });
  const baulkZ = -(baulkY - H / 2) * S;
  const baulkGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-(W * S) / 2, 0.015, baulkZ),
    new THREE.Vector3((W * S) / 2, 0.015, baulkZ),
  ]);
  tableGroup.add(new THREE.Line(baulkGeo, lineMat));

  const dPts = [];
  for (let i = 0; i <= 32; i++) {
    const ang = Math.PI + (i / 32) * Math.PI;
    const p = to3D(dCenter.x + Math.cos(ang) * dRadius, dCenter.y + Math.sin(ang) * dRadius);
    dPts.push(new THREE.Vector3(p.x, 0.015, p.z));
  }
  tableGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(dPts), lineMat));

  // หลุม 6 หลุม
  const pocketMat = new THREE.MeshBasicMaterial({ color: 0x050709 });
  for (const p of pockets) {
    const pr = (p.type === 'corner' ? cornerPocketWidth : middlePocketWidth) * 0.55 * S;
    const pMesh = new THREE.Mesh(new THREE.CircleGeometry(pr, 20), pocketMat);
    const pos = to3D(p.x, p.y);
    pMesh.rotation.x = -Math.PI / 2;
    pMesh.position.set(pos.x, 0.02, pos.z);
    tableGroup.add(pMesh);
  }

  // พื้นห้องใต้โต๊ะ
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 120),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -8.5;
  tableGroup.add(floor);

  // ── ลูกบอล 3D ──
  const ballGeo = new THREE.SphereGeometry(R * S, 24, 24);
  const ballMeshes = new Map();

  function getOrCreateBallMesh(ball) {
    let mesh = ballMeshes.get(ball.id);
    if (!mesh) {
      const mat = new THREE.MeshStandardMaterial({
        color: BALL_HEX[ball.color] ?? 0xdc2626,
        roughness: 0.18,
        metalness: 0.05,
      });
      mesh = new THREE.Mesh(ballGeo, mat);
      mesh.castShadow = true;
      scene.add(mesh);
      ballMeshes.set(ball.id, mesh);
    }
    return mesh;
  }

  // ── ไม้คิว 3D + เส้นเล็ง ──
  const cueStick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.15, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4 })
  );
  cueStick.rotation.x = Math.PI / 2;
  cueStick.castShadow = true;
  scene.add(cueStick);

  const aimLineMat = new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.35, gapSize: 0.25, transparent: true, opacity: 0.8 });
  const aimLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]);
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
      const mesh = getOrCreateBallMesh(b);
      mesh.visible = !b.pocketed;
      if (!b.pocketed) {
        const pos = to3D(b.x, b.y);
        mesh.position.set(pos.x, R * S, pos.z);
      }
    }

    const cueBall = balls.find((b) => b.id === 'cue' && !b.pocketed);
    const theta = aimState?.theta ?? Math.PI / 2;
    const dirX = Math.cos(theta);
    const dirZ = -Math.sin(theta);

    if (aimState && cueBall) {
      const cPos = to3D(cueBall.x, cueBall.y);
      const pullback = (45 + (aimState.power ?? 0.5) * 140) * S;

      cueStick.visible = true;
      cueStick.position.set(
        cPos.x - dirX * (pullback + 7),
        R * S + 0.35,
        cPos.z - dirZ * (pullback + 7)
      );
      cueStick.rotation.set(0, Math.atan2(-dirX, -dirZ), 0);
      cueStick.rotateX(Math.PI / 2 - 0.05);

      // เส้นเล็ง
      aimLine.visible = true;
      const pts = aimLine.geometry.attributes.position;
      pts.setXYZ(0, cPos.x, R * S, cPos.z);
      pts.setXYZ(1, cPos.x + dirX * 14, R * S, cPos.z + dirZ * 14);
      pts.needsUpdate = true;
      aimLine.computeLineDistances();

      // แสดงตัวละครเฉพาะมุมมองที่ไม่ได้ซูมเข้าใกล้ลูกขาว (orbit / top)
      character.group.visible = cameraMode !== 'aim';
      character.update(cPos.x, cPos.z, theta, true);
    } else {
      cueStick.visible = false;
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
      const camDist = 7.5;
      const camHeight = 2.6;
      camera.position.set(cPos.x - dirX * camDist, camHeight, cPos.z - dirZ * camDist);
      camera.lookAt(cPos.x + dirX * 10, R * S, cPos.z + dirZ * 10);
    } else if (cameraMode === 'orbit') {
      camera.position.set(22, 18, 22);
      camera.lookAt(0, 0, 0);
    } else {
      // 'top'
      camera.position.set(0, 46, 0.01);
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
