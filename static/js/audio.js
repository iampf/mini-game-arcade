// 共用音效：全部用 WebAudio 即時合成，不需要音檔。
// 每個遊戲透過 ctx.audio.play("pop", ...) 使用，音效開關由 shell 控制。

let audioCtx = null;
let soundOn = true;

function ctx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function noiseBurst(duration, filterFreq, gainValue, type) {
  const ac = ctx();
  const buffer = ac.createBuffer(1, ac.sampleRate * duration, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = type || "bandpass";
  filter.frequency.value = filterFreq;
  filter.Q.value = 1.1;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(gainValue, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start();
}

function toneDrop(fromHz, toHz, duration, gainValue) {
  const ac = ctx();
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(fromHz, ac.currentTime);
  osc.frequency.exponentialRampToValueAtTime(toHz, ac.currentTime + duration);
  gain.gain.setValueAtTime(gainValue, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + duration);
}

const MATERIAL_PITCH = { classic: 1.0, pink: 1.25, mint: 0.85, gold: 1.5 };

const sounds = {
  pop(material) {
    const p = (MATERIAL_PITCH[material] || 1) * (0.92 + Math.random() * 0.16);
    noiseBurst(0.07, 1800 * p, 0.5);
    toneDrop(620 * p, 180 * p, 0.09, 0.35);
  },
  popit() {
    const p = 0.9 + Math.random() * 0.2;
    noiseBurst(0.05, 700 * p, 0.35, "lowpass");
    toneDrop(300 * p, 140 * p, 0.08, 0.3);
  },
  key() {
    const p = 0.9 + Math.random() * 0.25;
    noiseBurst(0.03, 3200 * p, 0.32, "highpass");
    toneDrop(220 * p, 110 * p, 0.05, 0.22);
  },
  toggle(on) {
    noiseBurst(0.025, on ? 2600 : 1900, 0.4, "highpass");
    setTimeout(() => noiseBurst(0.025, on ? 1700 : 1300, 0.3, "highpass"), 45);
  },
  bigRed() {
    toneDrop(880, 880, 0.16, 0.25);
    setTimeout(() => toneDrop(660, 660, 0.2, 0.25), 130);
  },
  ding() { toneDrop(1180, 1180, 0.18, 0.25); },
  buzz() { toneDrop(160, 110, 0.22, 0.3); },
};

export const audio = {
  get enabled() { return soundOn; },
  setEnabled(v) { soundOn = !!v; },
  play(name, arg) {
    if (!soundOn) return;
    try { sounds[name] && sounds[name](arg); } catch (e) { /* 音效失敗不影響玩法 */ }
    if (navigator.vibrate) navigator.vibrate(8);
  },
};
