const SOUND_PREF_KEY = 'examcraft_tactile_sound';

let sharedAudioCtx = null;

function runWithAudioContext(callback) {
  if (typeof window === 'undefined') return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new Ctx();
    }
    const ctx = sharedAudioCtx;
    if (ctx.state === 'suspended') {
      ctx.resume()
        .then(() => {
          try { callback(ctx); } catch {}
        })
        .catch(() => {});
    } else {
      callback(ctx);
    }
  } catch {}
}

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function isTactileSoundEnabled() {
  try {
    return localStorage.getItem(SOUND_PREF_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setTactileSoundEnabled(enabled) {
  try {
    localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false');
  } catch {}
}

/**
 * 轻量纸张滑动摩擦音（抽出试卷 / 翻开活页）
 */
export function playPaperSlideSound() {
  if (!isTactileSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const duration = 0.16;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.18;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(2800, ctx.currentTime + duration);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  } catch {}
}

/**
 * 物理印章落印声（艾宾浩斯评级 / 封卷盖章）
 */
export function playStampSound(pitch = 165) {
  if (!isTactileSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.09);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  } catch {}
}

/**
 * 书脊轻敲 / 翻卡清脆声
 */
export function playCardFlipSound() {
  if (!isTactileSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.065);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  } catch {}
}

/**
 * 轻量低通柔化辅助：消除纯合成音的尖锐毛刺，接近木琴/毛毡钢琴的温润听感
 */
function createWarmVoice(ctx, { freq, startTime, duration, peakGain = 0.12, cutoffHz = 1750, attack = 0.018 }) {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, startTime);

  // 极其轻微的八度柔泛音，增加质感而不刺耳
  const sub = ctx.createOscillator();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(freq * 0.5, startTime);
  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(0.18, startTime);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoffHz, startTime);
  filter.Q.value = 0.7;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(peakGain, startTime + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(filter);
  sub.connect(subGain);
  subGain.connect(filter);
  filter.connect(env);
  env.connect(ctx.destination);

  osc.start(startTime);
  sub.start(startTime);
  osc.stop(startTime + duration + 0.03);
  sub.stop(startTime + duration + 0.03);
}

/**
 * 答对/认识温润双音提示（木琴质感，随连胜微微升调，柔和不刺耳）
 */
export function playCorrectChime(combo = 1) {
  if (!isTactileSoundEnabled()) return;
  runWithAudioContext((ctx) => {
    const startBase = ctx.currentTime + 0.01;
    const shift = Math.pow(2, Math.min(Math.max(0, combo - 1), 5) / 12);
    // 温润中音区：F4 -> A4（纯净三度，不尖锐）
    createWarmVoice(ctx, { freq: 349.23 * shift, startTime: startBase, duration: 0.28, peakGain: 0.11, cutoffHz: 1450 });
    createWarmVoice(ctx, { freq: 440.0 * shift, startTime: startBase + 0.09, duration: 0.42, peakGain: 0.13, cutoffHz: 1600 });
  });
}

/**
 * 答错/忘记柔和闷音提示（毛毡轻敲感，温和不刺耳）
 */
export function playWrongThud() {
  if (!isTactileSoundEnabled()) return;
  runWithAudioContext((ctx) => {
    const t0 = ctx.currentTime + 0.01;
    createWarmVoice(ctx, { freq: 196.0, startTime: t0, duration: 0.18, peakGain: 0.11, cutoffHz: 680, attack: 0.015 });
    createWarmVoice(ctx, { freq: 164.81, startTime: t0 + 0.11, duration: 0.24, peakGain: 0.1, cutoffHz: 560, attack: 0.018 });
  });
}

/**
 * 完成本组背诵的温润和弦庆祝音（C4-E4-G4-B4-C5 柔美琶音）
 */
export function playVictoryFanfare() {
  if (!isTactileSoundEnabled()) return;
  runWithAudioContext((ctx) => {
    const startBase = ctx.currentTime + 0.01;
    const notes = [261.63, 329.63, 392.0, 493.88, 523.25];
    notes.forEach((freq, idx) => {
      const isLast = idx === notes.length - 1;
      createWarmVoice(ctx, {
        freq,
        startTime: startBase + idx * 0.095,
        duration: isLast ? 0.85 : 0.45,
        peakGain: isLast ? 0.13 : 0.09,
        cutoffHz: isLast ? 1850 : 1550,
        attack: 0.022
      });
    });
  });
}
