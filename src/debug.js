/**
 * src/debug.js
 * หน้า Debug สำหรับปรับค่าพารามิเตอร์ฟิสิกส์ใน config แบบเรียลไทม์ + รีเซ็ตช็อตเดิม
 */

const PARAMS = [
  { key: 'muSlide', label: 'μs (ไถล)', min: 0.05, max: 0.5, step: 0.01 },
  { key: 'muRoll', label: 'μr (กลิ้ง)', min: 0.002, max: 0.05, step: 0.002 },
  { key: 'muSpin', label: 'μsp (สลายสปิน)', min: 0.0005, max: 0.02, step: 0.0005 },
  { key: 'eBallBall', label: 'e_bb (คืนตัวลูก-ลูก)', min: 0.7, max: 1.0, step: 0.01 },
  { key: 'muBallBall', label: 'μ_bb (เสียดทานลูก-ลูก)', min: 0.0, max: 0.2, step: 0.01 },
  { key: 'eCushion', label: 'e_c (คืนตัวขอบยาง)', min: 0.4, max: 0.95, step: 0.01 },
  { key: 'muCushion', label: 'μ_c (เสียดทานขอบยาง)', min: 0.0, max: 0.5, step: 0.01 },
  { key: 'maxCueSpeed', label: 'ความเร็วสูงสุด (mm/s)', min: 4000, max: 12000, step: 250 },
];

export function createDebugPanel(config, onReplayReset) {
  const defaults = { ...config.physics };

  const btnToggle = document.getElementById('btn-debug');
  const panel = document.getElementById('debug-panel');
  const listEl = document.getElementById('debug-sliders');
  const btnReplay = document.getElementById('btn-replay-shot');
  const btnResetDefaults = document.getElementById('btn-debug-defaults');

  btnToggle.addEventListener('click', () => {
    panel.classList.toggle('open');
  });

  btnReplay.addEventListener('click', () => {
    onReplayReset?.();
  });

  function renderSliders() {
    listEl.innerHTML = '';
    for (const p of PARAMS) {
      const row = document.createElement('div');
      row.className = 'debug-row';
      const val = config.physics[p.key];
      row.innerHTML = `
        <div class="debug-label"><span>${p.label}</span><span id="dbg-val-${p.key}">${val}</span></div>
        <input type="range" min="${p.min}" max="${p.max}" step="${p.step}" value="${val}" data-key="${p.key}" />
      `;
      const slider = row.querySelector('input');
      const valSpan = row.querySelector(`#dbg-val-${p.key}`);
      slider.addEventListener('input', () => {
        const num = parseFloat(slider.value);
        config.physics[p.key] = num;
        valSpan.textContent = num;
      });
      listEl.appendChild(row);
    }
  }

  btnResetDefaults.addEventListener('click', () => {
    Object.assign(config.physics, defaults);
    renderSliders();
  });

  renderSliders();
}
