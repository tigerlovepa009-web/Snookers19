/**
 * src/audio.js
 * เสียงสำหรับเกมสนุกเกอร์ สร้างด้วย Web Audio API (ไม่ต้องโหลดไฟล์เสียง)
 * - ลูกกระทบลูก (hit)
 * - ลูกกระทบขอบยาง (cushion)
 * - ลูกลงหลุม (pocket)
 * - ไม้คิวแทงลูกขาว (cue strike)
 */

let ctx = null;

function getCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function playNoise(duration, freq, decay, gainVal = 0.4, type = 'sine') {
  const ac = getCtx();
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.connect(gain);
  gain.connect(ac.destination);

  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.5, ac.currentTime + duration);

  gain.gain.setValueAtTime(gainVal, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + decay);

  osc.start(ac.currentTime);
  osc.stop(ac.currentTime + decay + 0.01);
}

function playClick(freq, decay, gainVal) {
  const ac = getCtx();
  const bufSize = Math.floor(ac.sampleRate * 0.03);
  const buffer = ac.createBuffer(1, bufSize, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 8);
  }
  const source = ac.createBufferSource();
  source.buffer = buffer;

  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 2;

  const gain = ac.createGain();
  gain.gain.setValueAtTime(gainVal, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + decay);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  source.start(ac.currentTime);
}

export const audio = {
  /** ลูกกระทบลูก — ความดังขึ้นกับความเร็ว (0–1) */
  ballHit(speed = 0.5) {
    const g = Math.min(1, speed) * 0.6;
    const freq = 800 + speed * 400;
    playClick(freq, 0.08, g);
    playNoise(0.03, freq * 0.5, 0.06, g * 0.3, 'triangle');
  },

  /** ลูกกระทบขอบยาง */
  cushion(speed = 0.5) {
    const g = Math.min(1, speed) * 0.5;
    playClick(400 + speed * 300, 0.12, g);
    playNoise(0.05, 180, 0.15, g * 0.4, 'sawtooth');
  },

  /** ลูกลงหลุม */
  pocket() {
    const ac = getCtx();
    // เสียงตก: sweeping down
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, ac.currentTime);
    osc.frequency.exponentialRampToValueAtTime(80, ac.currentTime + 0.25);
    gain.gain.setValueAtTime(0.5, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.3);
    osc.start(ac.currentTime);
    osc.stop(ac.currentTime + 0.35);

    // ติ๊งเบาๆ
    setTimeout(() => playNoise(0.02, 220, 0.12, 0.25, 'sine'), 180);
  },

  /** ไม้คิวแทงลูกขาว */
  cueStrike(power = 0.5) {
    const g = 0.15 + power * 0.5;
    playClick(1200 + power * 800, 0.06, g);
  },
};
