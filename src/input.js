/**
 * src/input.js
 * ควบคุมแบบสัมผัสบนมือถือ: ลากเล็งบนโต๊ะ + แถบปรับมุมละเอียด + สไลเดอร์แรง + จุดสปิน
 */

export function createInput(canvas, config, callbacks) {
  const fineAngleEl = document.getElementById('fine-angle');
  const angleValEl = document.getElementById('angle-val');
  const powerEl = document.getElementById('power-slider');
  const powerValEl = document.getElementById('power-val');
  const spinPad = document.getElementById('spin-pad');
  const spinDot = document.getElementById('spin-dot');
  const btnShoot = document.getElementById('btn-shoot');
  const btnZoom = document.getElementById('btn-zoom');
  const cueTrack = document.getElementById('cue-power-track');
  const cueStick = document.getElementById('cue-power-stick');
  const cueFill = document.getElementById('cue-power-fill');
  const cuePct = document.getElementById('cue-power-pct');

  const R = config.ball.radius;
  const maxOffset = config.physics.maxTipOffsetRatio * R;

  let baseTheta = Math.PI / 2; // เล็งขึ้นบนเป็นค่าเริ่มต้น
  let fineDeg = 0;
  let power = 0.5;
  let a = 0;
  let b = 0;
  let zoom = false;
  let enabled = true;
  let placingMode = false;

  let draggingAim = false;
  let movedInPlaceMode = false;
  let lastPointerX = 0;
  let lastPointerY = 0;

  function getTheta() {
    return baseTheta + (fineDeg * Math.PI) / 180;
  }

  function emitChange() {
    const theta = getTheta();
    const deg = (((theta * 180) / Math.PI) % 360 + 360) % 360;
    angleValEl.textContent = `${deg.toFixed(1)}°`;
    powerValEl.textContent = `${Math.round(power * 100)}%`;
    callbacks.onAimChange?.({ theta, power, a, b, zoom });
  }

  // 1. ลากบนโต๊ะเพื่อเล็ง (หรือเลื่อนลูกขาวใน D เมื่อ placingMode เปิด)
  canvas.addEventListener('pointerdown', (e) => {
    if (!enabled) return;
    draggingAim = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!enabled || !draggingAim) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    if (placingMode) {
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) movedInPlaceMode = true;
      callbacks.onMoveCue?.(dx, dy);
    } else {
      baseTheta -= dx * 0.006;
      emitChange();
    }
  });

  canvas.addEventListener('pointerup', () => {
    draggingAim = false;
    if (placingMode && movedInPlaceMode) {
      movedInPlaceMode = false;
      callbacks.onMoveCueEnd?.();
    }
  });
  canvas.addEventListener('pointercancel', () => {
    draggingAim = false;
  });

  // 2. แถบปรับมุมละเอียด
  fineAngleEl.addEventListener('input', () => {
    fineDeg = parseFloat(fineAngleEl.value) || 0;
    emitChange();
  });

  // 3. สไลเดอร์แรง
  powerEl.addEventListener('input', () => {
    power = (parseFloat(powerEl.value) || 50) / 100;
    emitChange();
  });

  // 4. วงกลมจุดกระทบลูกขาว (สปิน)
  function updateSpinFromPointer(e) {
    const rect = spinPad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const padR = rect.width / 2 - 4;
    let nx = (e.clientX - cx) / padR;
    let ny = -(e.clientY - cy) / padR; // แกน y ชี้ขึ้น
    const mag = Math.hypot(nx, ny);
    if (mag > 1) {
      nx /= mag;
      ny /= mag;
    }
    a = nx * maxOffset;
    b = ny * maxOffset;
    spinDot.style.left = `${50 + nx * 38}%`;
    spinDot.style.top = `${50 - ny * 38}%`;
    emitChange();
  }

  let draggingSpin = false;
  spinPad.addEventListener('pointerdown', (e) => {
    if (!enabled) return;
    draggingSpin = true;
    spinPad.setPointerCapture(e.pointerId);
    updateSpinFromPointer(e);
  });
  spinPad.addEventListener('pointermove', (e) => {
    if (!enabled || !draggingSpin) return;
    updateSpinFromPointer(e);
  });
  spinPad.addEventListener('pointerup', () => {
    draggingSpin = false;
  });

  // 5. ปุ่มซูมและปุ่มแทง
  btnZoom.addEventListener('click', () => {
    zoom = !zoom;
    btnZoom.textContent = zoom ? 'ซูม: เปิด' : 'ซูม: ปิด';
    emitChange();
  });

  btnShoot.addEventListener('click', () => {
    if (!enabled) return;
    callbacks.onShoot?.({ theta: getTheta(), power, a, b });
  });

  // 6. ลากไม้คิวด้านขวาลงแล้วปล่อยเพื่อแทง (Pull-back & Release)
  if (cueTrack && cueStick && cueFill && cuePct) {
    let pullingCue = false;
    let pullStartY = 0;
    let pullPower = 0;

    const resetCueUI = () => {
      cueStick.style.transform = 'translateY(0px)';
      cueFill.style.height = '0%';
      cuePct.textContent = '0%';
    };

    cueTrack.addEventListener('pointerdown', (e) => {
      if (!enabled) return;
      pullingCue = true;
      pullStartY = e.clientY;
      pullPower = 0;
      cueStick.style.transition = 'none';
      cueTrack.setPointerCapture(e.pointerId);
    });

    cueTrack.addEventListener('pointermove', (e) => {
      if (!enabled || !pullingCue) return;
      const dy = Math.max(0, e.clientY - pullStartY);
      const maxPull = 140;
      pullPower = Math.min(1, dy / maxPull);
      power = Math.max(0.05, pullPower);
      powerEl.value = Math.round(power * 100);
      cueStick.style.transform = `translateY(${Math.round(pullPower * 120)}px)`;
      cueFill.style.height = `${Math.round(pullPower * 100)}%`;
      cuePct.textContent = `${Math.round(pullPower * 100)}%`;
      emitChange();
    });

    const releaseCue = () => {
      if (!pullingCue) return;
      pullingCue = false;
      cueStick.style.transition = 'transform 0.08s ease-out';
      const shotPower = pullPower;
      resetCueUI();
      if (enabled && shotPower >= 0.05) {
        callbacks.onShoot?.({ theta: getTheta(), power: shotPower, a, b });
      }
    };

    cueTrack.addEventListener('pointerup', releaseCue);
    cueTrack.addEventListener('pointercancel', () => {
      pullingCue = false;
      cueStick.style.transition = 'transform 0.08s ease-out';
      resetCueUI();
    });
  }

  emitChange();

  return {
    setEnabled(val) {
      enabled = val;
      btnShoot.disabled = !val;
    },
    setPlacingMode(val) {
      placingMode = val;
    },
    getAimState() {
      return { theta: getTheta(), power, a, b, zoom };
    },
  };
}
