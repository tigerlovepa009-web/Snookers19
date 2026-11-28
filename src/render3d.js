/**
 * src/render3d.js  — Three.js 3D renderer (v3)
 * - Realistic table from table3d.js
 * - Ghost Ball + Tangent/Deflection line aiming system
 * - 3-camera modes: aim (Snooker-Star style), orbit, top
 * - Contact shadows on balls
 * - Character hidden in aim mode (never blocks camera)
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createPlayerCharacter } from './character.js';
import { createRealisticTable3D, createContactShadowTexture } from './table3d.js';

const S = 0.01; // 100 mm = 1 Three.js unit

const BALL_HEX = {
  white:  0xf4f8f8,
  red:    0xcc1818,
  yellow: 0xf5c800,
  green:  0x0e7a2e,
  brown:  0x7a3e0a,
  blue:   0x1545c8,
  pink:   0xee4a94,
  black:  0x101014,
};

export function createRenderer3D(container, config) {
  const { width: W, height: H } = config.table;
  const R = config.ball.radius;

  // ─── Scene ──────────────────────────────────────────────────────────────────
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2b090c);
  scene.fog = new THREE.FogExp2(0x2b090c, 0.0075);

  // ─── Camera ─────────────────────────────────────────────────────────────────
  // FOV=58° for a generous Snooker-Star-like perspective
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 240);
  // OrthographicCamera for true 2D top-down mode on the exact same 3D table
  const orthoCamera = new THREE.OrthographicCamera(-12, 12, 20, -20, 0.1, 240);
  orthoCamera.position.set(0, 50, 0);
  orthoCamera.lookAt(0, 0, 0);

  // ─── Renderer ───────────────────────────────────────────────────────────────
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  // Procedural arena/studio environment map for crisp reflections on balls, mahogany, and brass
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.45;
  pmrem.dispose();
  renderer.domElement.style.display = 'none';
  renderer.domElement.style.width  = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);

  // ─── Coordinate helper ──────────────────────────────────────────────────────
  const to3D = (x, y) => ({
    x: (x - W / 2) * S,
    z: -(y - H / 2) * S,
  });

  // ─── Lighting ───────────────────────────────────────────────────────────────
  // Ambient sky/ground + soft fill so mahogany rails and arena floor look bright
  scene.add(new THREE.AmbientLight(0xffffff, 0.65));
  scene.add(new THREE.HemisphereLight(0xeef6ff, 0x3a241a, 1.0));

  // Main overhead directional (casts shadows)
  const sun = new THREE.DirectionalLight(0xfff8ee, 1.35);
  sun.position.set(4, 32, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far  = 80;
  sun.shadow.camera.left = sun.shadow.camera.bottom = -26;
  sun.shadow.camera.right = sun.shadow.camera.top   =  26;
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  // Tournament canopy lights (2 overhead spots above table)
  for (const lz of [-10, 10]) {
    const canopy = new THREE.PointLight(0xfff9f0, 28, 55, 1.6);
    canopy.position.set(0, 16, lz);
    scene.add(canopy);
  }

  // Side/front fill light so mahogany rails & cabinet show rich wood grain
  const sideFill = new THREE.DirectionalLight(0xfff4e6, 0.55);
  sideFill.position.set(-14, 14, 18);
  scene.add(sideFill);

  // Subtle fill from below (warm bounce light off burgundy carpet)
  const fill = new THREE.PointLight(0x4a1216, 4, 30, 2);
  fill.position.set(0, -4, 0);
  scene.add(fill);

  // ─── Table ──────────────────────────────────────────────────────────────────
  const table3D = createRealisticTable3D(config, S);
  scene.add(table3D);

  // ─── Ball geometry & entries ─────────────────────────────────────────────────
  const ballGeo = new THREE.SphereGeometry(R * S, 32, 32);
  const shadowGeo = new THREE.PlaneGeometry(R * S * 2.8, R * S * 2.8);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    depthWrite: false,
  });

  const ballEntries = new Map();
  function getOrCreateBall(ball) {
    let entry = ballEntries.get(ball.id);
    if (!entry) {
      const mat = new THREE.MeshPhysicalMaterial({
        color:              BALL_HEX[ball.color] ?? 0xcc2020,
        roughness:          0.10,
        metalness:          0.02,
        clearcoat:          1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity:    0.6,
      });
      const mesh = new THREE.Mesh(ballGeo, mat);
      mesh.castShadow = true;
      scene.add(mesh);

      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      scene.add(shadow);

      entry = { mesh, shadow };
      ballEntries.set(ball.id, entry);
    }
    return entry;
  }

  // Ghost ball (shows where cue ball will hit)
  const ghostMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f8f8, roughness: 0.12, metalness: 0.0,
    clearcoat: 1.0, clearcoatRoughness: 0.08,
    transparent: true, opacity: 0.42,
    depthWrite: false,
  });
  const ghostBall = new THREE.Mesh(ballGeo, ghostMat);
  ghostBall.visible = false;
  scene.add(ghostBall);

  // ─── Cue stick ──────────────────────────────────────────────────────────────
  const cueGroup = new THREE.Group();

  // Shaft (light maple)
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.115, 13.5, 16),
    new THREE.MeshStandardMaterial({ color: 0xd4a85a, roughness: 0.30 })
  );
  shaft.rotation.x = Math.PI / 2;
  shaft.castShadow = true;
  cueGroup.add(shaft);

  // Butt (dark ebony wrap)
  const butt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.145, 4.5, 16),
    new THREE.MeshStandardMaterial({ color: 0x140e08, roughness: 0.28 })
  );
  butt.rotation.x = Math.PI / 2;
  butt.position.z = 5.5;
  butt.castShadow = true;
  cueGroup.add(butt);

  // Tip (blue leather)
  const tip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.038, 0.12, 12),
    new THREE.MeshStandardMaterial({ color: 0x1a4acc, roughness: 0.70 })
  );
  tip.rotation.x = Math.PI / 2;
  tip.position.z = -6.78;
  cueGroup.add(tip);

  scene.add(cueGroup);

  // ─── Aiming lines ───────────────────────────────────────────────────────────
  // Main aim line (cue ball → target, yellow dashed)
  const aimLineMat = new THREE.LineDashedMaterial({
    color: 0xffee55, dashSize: 0.28, gapSize: 0.18,
    transparent: true, opacity: 0.90,
  });
  const aimLineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(), new THREE.Vector3(0, 0, -1),
  ]);
  const aimLine = new THREE.Line(aimLineGeo, aimLineMat);
  scene.add(aimLine);

  // Deflection / tangent line (where cue ball goes after hit — orange)
  const deflLineMat = new THREE.LineDashedMaterial({
    color: 0xff8800, dashSize: 0.20, gapSize: 0.14,
    transparent: true, opacity: 0.72,
  });
  const deflLineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(), new THREE.Vector3(0, 0, -1),
  ]);
  const deflLine = new THREE.Line(deflLineGeo, deflLineMat);
  deflLine.visible = false;
  scene.add(deflLine);

  // Translucent aiming cone (fan-shaped plane)
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0x88ff88, transparent: true, opacity: 0.09,
    side: THREE.DoubleSide, depthWrite: false,
  });
  const coneGeo = new THREE.BufferGeometry();
  const coneVerts = new Float32Array(9); // 3 verts × 3 coords
  coneGeo.setAttribute('position', new THREE.BufferAttribute(coneVerts, 3));
  const coneMesh = new THREE.Mesh(coneGeo, coneMat);
  coneMesh.visible = false;
  scene.add(coneMesh);

  // ─── Character ──────────────────────────────────────────────────────────────
  const character = createPlayerCharacter();
  scene.add(character.group);

  // ─── Camera mode ────────────────────────────────────────────────────────────
  let cameraMode = 'aim'; // 'aim' | 'orbit' | 'top'
  let viewMode = '3d';    // '3d' | '2d'
  function setCameraMode(mode) { cameraMode = mode; }
  function setViewMode(mode) { viewMode = mode; }

  // ─── Resize ─────────────────────────────────────────────────────────────────
  function resize() {
    const rect = container.getBoundingClientRect();
    const w = Math.max(100, rect.width);
    const h = Math.max(100, rect.height);
    const aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    // Fit entire table (including rails) into OrthographicCamera for 2D mode
    const tw = W * S + 4.2;
    const th = H * S + 4.2;
    if (aspect >= tw / th) {
      // Wide screen: fit height, expand width
      const halfH = th / 2;
      const halfW = halfH * aspect;
      orthoCamera.left = -halfW;
      orthoCamera.right = halfW;
      orthoCamera.top = halfH;
      orthoCamera.bottom = -halfH;
    } else {
      // Tall screen: fit width, expand height
      const halfW = tw / 2;
      const halfH = halfW / aspect;
      orthoCamera.left = -halfW;
      orthoCamera.right = halfW;
      orthoCamera.top = halfH;
      orthoCamera.bottom = -halfH;
    }
    orthoCamera.updateProjectionMatrix();

    renderer.setSize(w, h, false);
  }

  // ─── Draw ───────────────────────────────────────────────────────────────────
  function draw(balls, aimState = null) {
    // Update ball positions
    for (const b of balls) {
      const { mesh, shadow } = getOrCreateBall(b);
      mesh.visible   = !b.pocketed;
      shadow.visible = !b.pocketed;
      if (!b.pocketed) {
        const pos = to3D(b.x, b.y);
        mesh.position.set(pos.x, R * S, pos.z);
        shadow.position.set(pos.x, 0.012, pos.z);
      }
    }

    const cueBall = balls.find(b => b.id === 'cue' && !b.pocketed);
    const theta   = aimState?.theta ?? Math.PI / 2;
    const dirX    = Math.cos(theta);
    const dirZ    = -Math.sin(theta);

    // ── Aim visuals ──────────────────────────────────────────────────────────
    if (aimState && cueBall) {
      const cPos   = to3D(cueBall.x, cueBall.y);
      const ballY  = R * S;
      const pullback = (42 + (aimState.power ?? 0.5) * 150) * S;

      // Cue stick
      cueGroup.visible = true;
      cueGroup.position.set(
        cPos.x - dirX * (pullback + 6.8),
        ballY + 0.28,
        cPos.z - dirZ * (pullback + 6.8)
      );
      cueGroup.rotation.set(0, Math.atan2(-dirX, -dirZ), 0);
      cueGroup.rotateX(-0.040);

      // ── Real 2D circle-raycast for Ghost Ball & Aim Line ──────────────────
      const ux = Math.cos(theta);
      const uy = Math.sin(theta);
      let bestT = Infinity;
      let hitBall = null;

      // 1. Check cushion bounds [R, W - R] x [R, H - R]
      if (ux > 1e-6)  bestT = Math.min(bestT, (W - R - cueBall.x) / ux);
      if (ux < -1e-6) bestT = Math.min(bestT, (R - cueBall.x) / ux);
      if (uy > 1e-6)  bestT = Math.min(bestT, (H - R - cueBall.y) / uy);
      if (uy < -1e-6) bestT = Math.min(bestT, (R - cueBall.y) / uy);
      if (!Number.isFinite(bestT) || bestT < 0) bestT = 1800;

      // 2. Check all active balls (radius sum = 2 * R)
      const hitRadiusSq = (2 * R) * (2 * R);
      for (const b of balls) {
        if (b.pocketed || b.id === 'cue') continue;
        const dx = b.x - cueBall.x;
        const dy = b.y - cueBall.y;
        const proj = dx * ux + dy * uy;
        if (proj <= 0) continue;
        const perpSq = dx * dx + dy * dy - proj * proj;
        if (perpSq >= hitRadiusSq) continue;
        const t = proj - Math.sqrt(hitRadiusSq - perpSq);
        if (t > 0 && t < bestT) {
          bestT = t;
          hitBall = b;
        }
      }

      const hitX = cueBall.x + ux * bestT;
      const hitY = cueBall.y + uy * bestT;
      const hPos = to3D(hitX, hitY);

      // Main aim line (from cue ball to exact hit point)
      const aimPts = aimLine.geometry.attributes.position;
      aimPts.setXYZ(0, cPos.x, ballY, cPos.z);
      aimPts.setXYZ(1, hPos.x, ballY, hPos.z);
      aimPts.needsUpdate = true;
      aimLine.computeLineDistances();
      aimLine.visible = true;

      if (hitBall) {
        ghostBall.position.set(hPos.x, ballY, hPos.z);
        ghostBall.visible = true;

        // Target ball direction line (from target ball center along impact normal)
        const tPos = to3D(hitBall.x, hitBall.y);
        const nx = tPos.x - hPos.x;
        const nz = tPos.z - hPos.z;
        const nLen = Math.hypot(nx, nz) || 1;
        const targetLen = 5.5;
        const defPts = deflLine.geometry.attributes.position;
        defPts.setXYZ(0, tPos.x, ballY, tPos.z);
        defPts.setXYZ(1, tPos.x + (nx / nLen) * targetLen, ballY, tPos.z + (nz / nLen) * targetLen);
        defPts.needsUpdate = true;
        deflLine.computeLineDistances();
        deflLine.visible = true;
      } else {
        ghostBall.visible = false;
        deflLine.visible  = false;
      }

      coneMesh.visible = false;

      // Character removed
      if (typeof character !== 'undefined' && character?.group) character.group.visible = false;
    } else {
      cueGroup.visible  = false;
      aimLine.visible   = false;
      deflLine.visible  = false;
      ghostBall.visible = false;
      coneMesh.visible  = false;
      if (typeof character !== 'undefined' && character?.group) character.group.visible = false;
    }

    // ── Camera positions ─────────────────────────────────────────────────────
    if (cameraMode === 'aim' && cueBall) {
      const cPos = to3D(cueBall.x, cueBall.y);
      // Snooker-Star style: high behind cue ball, looking forward over table
      // Distance from cue ball: ~20 units, height: ~12 units
      // This gives a wide, clear view of the entire table ahead
      const CAM_DIST   = 20;
      const CAM_HEIGHT = 13;
      camera.position.set(
        cPos.x - dirX * CAM_DIST,
        CAM_HEIGHT,
        cPos.z - dirZ * CAM_DIST
      );
      // Look at a point ahead of the cue ball (not at the cue ball itself)
      camera.lookAt(cPos.x + dirX * 6, 0, cPos.z + dirZ * 6);

    } else if (cameraMode === 'orbit') {
      // Angled overview — Snooker-Star default "play" camera
      camera.position.set(0, 28, 20);
      camera.lookAt(0, 0, 0);

    } else {
      // True top-down
      camera.position.set(0, 50, 0.001);
      camera.lookAt(0, 0, 0);
    }

    if (viewMode === '2d') {
      character.group.visible = false;
      renderer.render(scene, orthoCamera);
      return;
    }

    renderer.render(scene, camera);
  }

  resize();

  return {
    domElement: renderer.domElement,
    resize,
    draw,
    setCameraMode,
    setViewMode,
    setVisible(v) {
      renderer.domElement.style.display = v ? 'block' : 'none';
    },
  };
}
