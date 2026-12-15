/**
 * 自习室环境白噪音 Web Audio 程序化合成引擎（离线可用，零外部音频文件）
 * 支持：off（静音）、library（翻书与书写沙沙声）、rain（窗外细雨）、clock（石英秒表轻响）
 */

let ambientCtx = null;
let masterGain = null;
let activeNodes = [];
let activeIntervalId = null;
let currentMode = 'off';
let currentVolume = 0.25;

const AMBIENT_MODE_KEY = 'examcraft_ambient_sound_mode';
const AMBIENT_VOL_KEY = 'examcraft_ambient_sound_volume';

export const AMBIENT_MODES = [
  { id: 'off', label: '静音关闭', icon: 'volume_off', desc: '安静考场' },
  { id: 'library', label: '书桌沙沙', icon: 'menu_book', desc: '纸张翻动与自习底噪' },
  { id: 'rain', label: '窗外细雨', icon: 'rainy', desc: '温和雨声白噪音' },
  { id: 'clock', label: '秒表滴答', icon: 'timer', desc: '轻柔机械石英节奏' }
];

export function getSavedAmbientPrefs() {
  try {
    const mode = localStorage.getItem(AMBIENT_MODE_KEY) || 'off';
    const vol = Number(localStorage.getItem(AMBIENT_VOL_KEY));
    return {
      mode: AMBIENT_MODES.some((m) => m.id === mode) ? mode : 'off',
      volume: Number.isFinite(vol) ? Math.min(0.65, Math.max(0.05, vol)) : 0.25
    };
  } catch {
    return { mode: 'off', volume: 0.25 };
  }
}

function ensureContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!ambientCtx) {
    ambientCtx = new Ctx();
    masterGain = ambientCtx.createGain();
    masterGain.gain.value = currentVolume;
    masterGain.connect(ambientCtx.destination);
  }
  if (ambientCtx.state === 'suspended') {
    ambientCtx.resume().catch(() => {});
  }
  return ambientCtx;
}

function createNoiseBuffer(ctx, seconds = 3, pink = true) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const output = buffer.getChannelData(0);

  if (!pink) {
    for (let i = 0; i < length; i += 1) {
      output[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  let b0 = 0; let b1 = 0; let b2 = 0; let b3 = 0; let b4 = 0; let b5 = 0; let b6 = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
    b6 = white * 0.115926;
  }
  return buffer;
}

export function stopAmbientSound() {
  if (activeIntervalId) {
    window.clearInterval(activeIntervalId);
    activeIntervalId = null;
  }
  activeNodes.forEach((node) => {
    try { node.stop?.(); } catch {}
    try { node.disconnect?.(); } catch {}
  });
  activeNodes = [];
  currentMode = 'off';
}

export function setAmbientVolume(volume) {
  const clamped = Math.min(0.65, Math.max(0.05, Number(volume) || 0.25));
  currentVolume = clamped;
  try {
    localStorage.setItem(AMBIENT_VOL_KEY, String(clamped));
  } catch {}
  if (masterGain && ambientCtx) {
    masterGain.gain.setTargetAtTime(clamped, ambientCtx.currentTime, 0.05);
  }
}

export function startAmbientSound(mode = 'library', volume = currentVolume) {
  try {
    localStorage.setItem(AMBIENT_MODE_KEY, mode);
  } catch {}

  stopAmbientSound();
  if (!mode || mode === 'off') {
    currentMode = 'off';
    return;
  }

  const ctx = ensureContext();
  if (!ctx || !masterGain) return;

  setAmbientVolume(volume);
  currentMode = mode;

  if (mode === 'library') {
    // Warm soft room tone + subtle writing/paper brush texture
    const source = ctx.createBufferSource();
    source.buffer = createNoiseBuffer(ctx, 4, true);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.65;

    const gain = ctx.createGain();
    gain.gain.value = 0.55;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    source.start();
    activeNodes.push(source, filter, gain);
  } else if (mode === 'rain') {
    // Gentle rain wash through lowpass + soft high-frequency shimmer
    const source = ctx.createBufferSource();
    source.buffer = createNoiseBuffer(ctx, 4, true);
    source.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 1150;

    const gain = ctx.createGain();
    gain.gain.value = 0.85;

    source.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(masterGain);
    source.start();
    activeNodes.push(source, lowpass, gain);
  } else if (mode === 'clock') {
    // Gentle 1Hz analog desk-clock tick
    let odd = false;
    const playTick = () => {
      if (!ambientCtx || !masterGain || currentMode !== 'clock') return;
      try {
        const now = ambientCtx.currentTime;
        const osc = ambientCtx.createOscillator();
        const gain = ambientCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(odd ? 980 : 1220, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.024);

        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.035);
        odd = !odd;
      } catch {}
    };
    playTick();
    activeIntervalId = window.setInterval(playTick, 1000);
  }
}

export function getCurrentAmbientMode() {
  return currentMode;
}
