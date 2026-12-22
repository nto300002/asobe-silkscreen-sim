/**
 * Web Audio API procedural sound effects for Silkscreen Studio 3D (Silkscreen + DTF).
 * Synthesizes tactile workshop foley sounds without external audio assets.
 * Fails silently if browser autoplay is blocked or AudioContext is unavailable.
 */

let audioCtx = null;
let cachedNoiseBuffer = null;
let cachedClothNoiseBuffer = null;
let spraySfxState = null;
let uvLoopState = null;
let dryerLoopState = null;
let conveyorLoopState = null;
let dtfPrinterLoopState = null;
let powderShakeLoopState = null;
const lastThrottleMs = Object.create(null);

function ensureAudioContext() {
  if (typeof window === "undefined") return null;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;
  if (!audioCtx) audioCtx = new AudioContext();
  if (audioCtx.state === "suspended" && typeof audioCtx.resume === "function") {
    audioCtx.resume().catch?.(() => {});
  }
  return audioCtx;
}

function getNoiseBuffer(ctx) {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }
  const len = Math.floor(ctx.sampleRate * 2.0);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const out = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    out[i] = Math.random() * 2 - 1;
  }
  cachedNoiseBuffer = buf;
  return buf;
}

/**
 * Cached pink-weighted fibrous noise buffer (Paul Kellet filter + subtle fiber micro-grain)
 * for natural cloth-on-mesh wiping sounds without harsh white-noise static.
 */
function getClothNoiseBuffer(ctx) {
  if (cachedClothNoiseBuffer && cachedClothNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedClothNoiseBuffer;
  }
  const len = Math.floor(ctx.sampleRate * 2.5);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const out = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
    // Subtle fiber-catch micro-variation
    const grain = 0.85 + 0.15 * Math.sin(i * 0.017) * Math.cos(i * 0.043);
    out[i] = Math.max(-1, Math.min(1, pink * grain));
  }
  cachedClothNoiseBuffer = buf;
  return buf;
}

function allowThrottle(key, minGapMs) {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  const prev = lastThrottleMs[key] || 0;
  if (now - prev < minGapMs) return false;
  lastThrottleMs[key] = now;
  return true;
}

function stopLoopHandle(handle) {
  if (!handle || !handle.active) return;
  handle.active = false;
  if (handle.timerId) {
    clearInterval(handle.timerId);
    handle.timerId = null;
  }
  try {
    const now = audioCtx ? audioCtx.currentTime : 0;
    if (handle.gain) {
      handle.gain.gain.cancelScheduledValues(now);
      handle.gain.gain.setValueAtTime(Math.max(0.0001, handle.gain.gain.value || 0.001), now);
      handle.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    }
    const nodes = handle.nodes || [];
    setTimeout(() => {
      for (const n of nodes) {
        try {
          if (typeof n.stop === "function") n.stop();
          if (typeof n.disconnect === "function") n.disconnect();
        } catch {
          // ignore
        }
      }
    }, 105);
  } catch {
    // ignore
  }
}

export function stopAllLoopSfx() {
  stopSprayGlueSfx();
  stopUvExposureSfx(false);
  stopDryerLoopSfx();
  stopDtfPrinterLoopSfx();
  stopPowderShakeLoopSfx();
}

/* ============================================================================
 * UI / Milestone Chimes
 * ============================================================================ */

export function playReadyPing() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [659.25, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      gain.gain.setValueAtTime(0.001, now + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.06, now + i * 0.07 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.2);
    });
  } catch {
    // ignore audio restrictions
  }
}

export function playClearChime() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.001, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.055 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.24);
    });
  } catch {
    // ignore audio restrictions
  }
}

export function playUiFlipSfx() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.07);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  } catch {
    // ignore
  }
}

/* ============================================================================
 * Silkscreen: Spray Adhesive, UV Exposure, Dryers, Ink, Squeegee, Rag, Spatula
 * ============================================================================ */

export function startSprayGlueSfx() {
  try {
    if (spraySfxState && spraySfxState.active) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1400;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 3600;
    bp.Q.value = 0.85;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.075, now + 0.035);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);

    spraySfxState = { active: true, gain, nodes: [src, hp, bp, gain] };
  } catch {
    // ignore
  }
}

export function stopSprayGlueSfx() {
  if (!spraySfxState) return;
  const h = spraySfxState;
  spraySfxState = null;
  stopLoopHandle(h);
}

/**
 * UV Exposure Unit: relay clack + 60/120Hz ballast hum + subtle cooling fan air.
 */
export function startUvExposureSfx() {
  try {
    if (uvLoopState && uvLoopState.active) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Sharp relay switch click
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = "square";
    clickOsc.frequency.setValueAtTime(920, now);
    clickOsc.frequency.exponentialRampToValueAtTime(180, now + 0.025);
    clickGain.gain.setValueAtTime(0.06, now);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
    clickOsc.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.035);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.exponentialRampToValueAtTime(0.055, now + 0.14);
    masterGain.connect(ctx.destination);

    // 60Hz & 120Hz UV ballast hum
    const hum1 = ctx.createOscillator();
    hum1.type = "sine";
    hum1.frequency.value = 60;
    const hum1G = ctx.createGain();
    hum1G.gain.value = 0.45;
    hum1.connect(hum1G);
    hum1G.connect(masterGain);

    const hum2 = ctx.createOscillator();
    hum2.type = "triangle";
    hum2.frequency.value = 120;
    const hum2G = ctx.createGain();
    hum2G.gain.value = 0.28;
    hum2.connect(hum2G);
    hum2G.connect(masterGain);

    // Cooling fan gentle air noise
    const fanSrc = ctx.createBufferSource();
    fanSrc.buffer = getNoiseBuffer(ctx);
    fanSrc.loop = true;
    const fanLp = ctx.createBiquadFilter();
    fanLp.type = "lowpass";
    fanLp.frequency.value = 460;
    const fanG = ctx.createGain();
    fanG.gain.value = 0.5;
    fanSrc.connect(fanLp);
    fanLp.connect(fanG);
    fanG.connect(masterGain);

    hum1.start(now);
    hum2.start(now);
    fanSrc.start(now);

    uvLoopState = {
      active: true,
      gain: masterGain,
      nodes: [hum1, hum1G, hum2, hum2G, fanSrc, fanLp, fanG, masterGain],
    };
  } catch {
    // ignore
  }
}

export function stopUvExposureSfx(withBeep = true) {
  if (uvLoopState) {
    const h = uvLoopState;
    uvLoopState = null;
    stopLoopHandle(h);
  }
  if (!withBeep) return;
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [1760, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.001, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.055, now + i * 0.08 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.11);
    });
  } catch {
    // ignore
  }
}

/**
 * Dryers & Curing Machines:
 * - "hairdryer": warm mid-band airflow + 260Hz motor hum
 * - "heatgun": pressurized roaring hot air + 185Hz/370Hz blower + toggle click
 * - "flash": relay click + 100Hz infrared heater hum + quiet radiant convection
 * - "conveyor": 95Hz belt drive motor + 320Hz tunnel convection fan
 */
export function startDryerLoopSfx(type = "hairdryer") {
  if (type === "conveyor") {
    syncConveyorMachineSfx({ power: true, belt: true, heat: true, speed: "standard" });
    return;
  }
  try {
    if (dryerLoopState && dryerLoopState.active && dryerLoopState.type === type) return;
    stopDryerLoopSfx();
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const masterGain = ctx.createGain();
    const targetVol =
      type === "heatgun" ? 0.085 : type === "conveyor" ? 0.075 : type === "flash" ? 0.055 : 0.068;
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.exponentialRampToValueAtTime(targetVol, now + 0.12);
    masterGain.connect(ctx.destination);

    const nodes = [masterGain];

    // Airflow noise layer
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = getNoiseBuffer(ctx);
    airSrc.loop = true;
    const airFilter = ctx.createBiquadFilter();
    if (type === "heatgun") {
      airFilter.type = "bandpass";
      airFilter.frequency.value = 1550;
      airFilter.Q.value = 0.55;
    } else if (type === "conveyor") {
      airFilter.type = "lowpass";
      airFilter.frequency.value = 360;
    } else if (type === "flash") {
      airFilter.type = "lowpass";
      airFilter.frequency.value = 420;
    } else {
      airFilter.type = "bandpass";
      airFilter.frequency.value = 1150;
      airFilter.Q.value = 0.65;
    }
    const airG = ctx.createGain();
    airG.gain.value = type === "flash" ? 0.32 : 0.78;
    airSrc.connect(airFilter);
    airFilter.connect(airG);
    airG.connect(masterGain);
    airSrc.start(now);
    nodes.push(airSrc, airFilter, airG);

    // Motor / infrared hum layer
    const motor = ctx.createOscillator();
    motor.type = type === "heatgun" ? "sawtooth" : type === "flash" ? "sine" : "triangle";
    motor.frequency.value =
      type === "heatgun" ? 185 : type === "conveyor" ? 95 : type === "flash" ? 100 : 255;
    const motorLp = ctx.createBiquadFilter();
    motorLp.type = "lowpass";
    motorLp.frequency.value = type === "heatgun" ? 540 : 420;
    const motorG = ctx.createGain();
    motorG.gain.value = type === "flash" ? 0.55 : 0.28;
    motor.connect(motorLp);
    motorLp.connect(motorG);
    motorG.connect(masterGain);
    motor.start(now);
    nodes.push(motor, motorLp, motorG);

    dryerLoopState = { active: true, type, gain: masterGain, nodes };
  } catch {
    // ignore
  }
}

export function stopDryerLoopSfx() {
  if (dryerLoopState) {
    const h = dryerLoopState;
    dryerLoopState = null;
    stopLoopHandle(h);
  }
  if (conveyorLoopState) {
    const c = conveyorLoopState;
    conveyorLoopState = null;
    stopLoopHandle(c);
  }
}

/**
 * Industrial screen-printing conveyor dryer switch press + relay/contactor clunk.
 * @param {"power"|"belt"|"heat"|"speed"} kind
 */
export function playConveyorSwitchSfx(kind = "power") {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1) Tactile industrial rocker/push-button snap ("カチッ・パチンッ")
    const snapSrc = ctx.createBufferSource();
    snapSrc.buffer = getNoiseBuffer(ctx);
    const snapBp = ctx.createBiquadFilter();
    snapBp.type = "bandpass";
    snapBp.frequency.value = kind === "speed" ? 2650 : 1950;
    snapBp.Q.value = 2.4;
    const snapG = ctx.createGain();
    snapG.gain.setValueAtTime(0.001, now);
    snapG.gain.exponentialRampToValueAtTime(kind === "speed" ? 0.085 : 0.12, now + 0.003);
    snapG.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
    snapSrc.connect(snapBp);
    snapBp.connect(snapG);
    snapG.connect(ctx.destination);
    snapSrc.start(now, Math.random() * 1.2, 0.028);

    // Tactile switch bottom-out thock
    const thock = ctx.createOscillator();
    thock.type = "triangle";
    thock.frequency.setValueAtTime(kind === "speed" ? 520 : 340, now);
    thock.frequency.exponentialRampToValueAtTime(kind === "speed" ? 210 : 120, now + 0.024);
    const thockG = ctx.createGain();
    thockG.gain.setValueAtTime(0.001, now);
    thockG.gain.exponentialRampToValueAtTime(kind === "speed" ? 0.055 : 0.095, now + 0.004);
    thockG.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    thock.connect(thockG);
    thockG.connect(ctx.destination);
    thock.start(now);
    thock.stop(now + 0.035);

    if (kind === "speed") return;

    // 2) Electromagnetic contactor / SSR relay clunk inside metal control cabinet ("ガチャン・カコン")
    const relayDelay = 0.026;
    const clunk = ctx.createOscillator();
    clunk.type = "sine";
    clunk.frequency.setValueAtTime(kind === "power" ? 148 : 132, now + relayDelay);
    clunk.frequency.exponentialRampToValueAtTime(56, now + relayDelay + 0.065);
    const clunkG = ctx.createGain();
    clunkG.gain.setValueAtTime(0.001, now + relayDelay);
    clunkG.gain.exponentialRampToValueAtTime(kind === "power" ? 0.13 : 0.1, now + relayDelay + 0.006);
    clunkG.gain.exponentialRampToValueAtTime(0.001, now + relayDelay + 0.075);
    clunk.connect(clunkG);
    clunkG.connect(ctx.destination);
    clunk.start(now + relayDelay);
    clunk.stop(now + relayDelay + 0.085);

    // Metallic cabinet relay ping
    const ping = ctx.createOscillator();
    ping.type = "triangle";
    ping.frequency.setValueAtTime(kind === "heat" ? 640 : 540, now + relayDelay);
    ping.frequency.exponentialRampToValueAtTime(290, now + relayDelay + 0.04);
    const pingG = ctx.createGain();
    pingG.gain.setValueAtTime(0.001, now + relayDelay);
    pingG.gain.exponentialRampToValueAtTime(0.045, now + relayDelay + 0.004);
    pingG.gain.exponentialRampToValueAtTime(0.001, now + relayDelay + 0.045);
    ping.connect(pingG);
    pingG.connect(ctx.destination);
    ping.start(now + relayDelay);
    ping.stop(now + relayDelay + 0.05);

    // 3) Startup transient: belt gear-motor spool-up OR heater blower ignition bloom
    if (kind === "belt") {
      const spool = ctx.createOscillator();
      spool.type = "sawtooth";
      spool.frequency.setValueAtTime(48, now + 0.04);
      spool.frequency.exponentialRampToValueAtTime(108, now + 0.36);
      const spoolLp = ctx.createBiquadFilter();
      spoolLp.type = "lowpass";
      spoolLp.frequency.value = 320;
      const spoolG = ctx.createGain();
      spoolG.gain.setValueAtTime(0.001, now + 0.04);
      spoolG.gain.exponentialRampToValueAtTime(0.045, now + 0.12);
      spoolG.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      spool.connect(spoolLp);
      spoolLp.connect(spoolG);
      spoolG.connect(ctx.destination);
      spool.start(now + 0.04);
      spool.stop(now + 0.42);
    } else if (kind === "heat") {
      const bloomSrc = ctx.createBufferSource();
      bloomSrc.buffer = getClothNoiseBuffer(ctx);
      const bloomBp = ctx.createBiquadFilter();
      bloomBp.type = "bandpass";
      bloomBp.frequency.setValueAtTime(220, now + 0.04);
      bloomBp.frequency.exponentialRampToValueAtTime(640, now + 0.34);
      bloomBp.Q.value = 0.9;
      const bloomG = ctx.createGain();
      bloomG.gain.setValueAtTime(0.001, now + 0.04);
      bloomG.gain.exponentialRampToValueAtTime(0.085, now + 0.16);
      bloomG.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      bloomSrc.connect(bloomBp);
      bloomBp.connect(bloomG);
      bloomG.connect(ctx.destination);
      bloomSrc.start(now + 0.04, Math.random() * 1.2, 0.46);
    }
  } catch {
    // ignore
  }
}

/**
 * Live multi-layer industrial conveyor dryer loop.
 * Smoothly blends independent layers as switches are turned ON:
 *  - power: quiet 60Hz/120Hz control-box transformer hum
 *  - belt: induction gear-motor whir + rhythmic Teflon mesh belt / drive-roller circulation
 *  - heat: pressurized infrared curing chamber convection blower + 120Hz heater hum
 */
export function syncConveyorMachineSfx({ power = false, belt = false, heat = false, speed = "standard" } = {}) {
  try {
    if (!power && !belt && !heat) {
      if (conveyorLoopState) {
        const c = conveyorLoopState;
        conveyorLoopState = null;
        stopLoopHandle(c);
      }
      return;
    }
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const isSlow = speed === "slow";

    if (!conveyorLoopState || !conveyorLoopState.active) {
      // Stop any other dryer loop (e.g. flash/heatgun) cleanly
      if (dryerLoopState) {
        const h = dryerLoopState;
        dryerLoopState = null;
        stopLoopHandle(h);
      }
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.exponentialRampToValueAtTime(0.095, now + 0.12);
      masterGain.connect(ctx.destination);

      // --- Layer 1: Power control-cabinet transformer hum (60Hz) ---
      const pwrOsc = ctx.createOscillator();
      pwrOsc.type = "sine";
      pwrOsc.frequency.value = 60;
      const pwrGain = ctx.createGain();
      pwrGain.gain.value = 0.0001;
      pwrOsc.connect(pwrGain);
      pwrGain.connect(masterGain);
      pwrOsc.start(now);

      // --- Layer 2: Conveyor belt gear-motor + rhythmic mesh-roller glide ---
      const beltBus = ctx.createGain();
      beltBus.gain.value = 0.0001;
      beltBus.connect(masterGain);

      const motorOsc = ctx.createOscillator();
      motorOsc.type = "sawtooth";
      motorOsc.frequency.value = isSlow ? 86 : 108;
      const motorLp = ctx.createBiquadFilter();
      motorLp.type = "lowpass";
      motorLp.frequency.value = 310;
      const motorG = ctx.createGain();
      motorG.gain.value = 0.24;
      motorOsc.connect(motorLp);
      motorLp.connect(motorG);
      motorG.connect(beltBus);
      motorOsc.start(now);

      // Teflon mesh belt gliding over drive rollers (rhythmic subtle LFO cadence)
      const rollerSrc = ctx.createBufferSource();
      rollerSrc.buffer = getClothNoiseBuffer(ctx);
      rollerSrc.loop = true;
      const rollerBp = ctx.createBiquadFilter();
      rollerBp.type = "bandpass";
      rollerBp.frequency.value = 460;
      rollerBp.Q.value = 1.25;
      const rollerGain = ctx.createGain();
      rollerGain.gain.value = 0.56;
      const rollerLfo = ctx.createOscillator();
      rollerLfo.type = "sine";
      rollerLfo.frequency.value = isSlow ? 2.6 : 4.1;
      const rollerLfoDepth = ctx.createGain();
      rollerLfoDepth.gain.value = 0.18;
      rollerLfo.connect(rollerLfoDepth);
      rollerLfoDepth.connect(rollerGain.gain);

      rollerSrc.connect(rollerBp);
      rollerBp.connect(rollerGain);
      rollerGain.connect(beltBus);
      rollerSrc.start(now);
      rollerLfo.start(now);

      // --- Layer 3: Infrared chamber forced-air convection blower + 120Hz heater hum ---
      const heatBus = ctx.createGain();
      heatBus.gain.value = 0.0001;
      heatBus.connect(masterGain);

      const fanSrc = ctx.createBufferSource();
      fanSrc.buffer = getClothNoiseBuffer(ctx);
      fanSrc.loop = true;
      const fanBp = ctx.createBiquadFilter();
      fanBp.type = "bandpass";
      fanBp.frequency.value = 440;
      fanBp.Q.value = 0.72;
      const fanLp = ctx.createBiquadFilter();
      fanLp.type = "lowpass";
      fanLp.frequency.value = 1350;
      const fanG = ctx.createGain();
      fanG.gain.value = 0.92;
      fanSrc.connect(fanBp);
      fanBp.connect(fanLp);
      fanLp.connect(fanG);
      fanG.connect(heatBus);
      fanSrc.start(now);

      const heatHum = ctx.createOscillator();
      heatHum.type = "triangle";
      heatHum.frequency.value = 120;
      const heatHumLp = ctx.createBiquadFilter();
      heatHumLp.type = "lowpass";
      heatHumLp.frequency.value = 280;
      const heatHumG = ctx.createGain();
      heatHumG.gain.value = 0.22;
      heatHum.connect(heatHumLp);
      heatHumLp.connect(heatHumG);
      heatHumG.connect(heatBus);
      heatHum.start(now);

      conveyorLoopState = {
        active: true,
        gain: masterGain,
        pwrGain,
        beltBus,
        heatBus,
        motorOsc,
        rollerLfo,
        nodes: [
          pwrOsc, pwrGain,
          motorOsc, motorLp, motorG,
          rollerSrc, rollerBp, rollerGain, rollerLfo, rollerLfoDepth, beltBus,
          fanSrc, fanBp, fanLp, fanG,
          heatHum, heatHumLp, heatHumG, heatBus,
          masterGain,
        ],
      };
    }

    // Smoothly ramp each layer to its target state
    const st = conveyorLoopState;
    st.pwrGain.gain.setTargetAtTime(power ? 0.18 : 0.0001, now, 0.06);
    st.beltBus.gain.setTargetAtTime(belt ? 0.72 : 0.0001, now, 0.09);
    st.heatBus.gain.setTargetAtTime(heat ? 0.85 : 0.0001, now, 0.11);
    st.motorOsc.frequency.setTargetAtTime(isSlow ? 86 : 108, now, 0.12);
    st.rollerLfo.frequency.setTargetAtTime(isSlow ? 2.6 : 4.1, now, 0.12);
  } catch {
    // ignore
  }
}

/**
 * Viscous plastisol / silkscreen ink stirring & kneading ("ネチネチ・グニュ・ペチャッ").
 * Models thick sticky paste resistance in a tub with 3 physically-informed layers:
 *  1) Heavy paste slump & tub resonance (low-mid formant sweep + damped sub-mass thump)
 *  2) Sticky suction & peeling squelches (2-3 staggered high-Q upward formant whips + micro-bubble pops)
 *  3) Glossy wet spatula shear (creamy mid-band friction without dry hiss)
 */
export function playInkStirSfx(speed = 0.6) {
  if (!allowThrottle("ink_stir", 92)) return;
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sp = Math.max(0.25, Math.min(1.35, Number(speed) || 0.6));
    const jitter = 0.88 + Math.random() * 0.24;
    const dur = 0.17;

    // Master wet-bus with gentle high-cut so the paste sounds dense & glossy (never dry static)
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(0.11 + sp * 0.045, now + 0.022);
    masterGain.gain.setValueAtTime(0.095 + sp * 0.035, now + 0.09);
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    const masterLp = ctx.createBiquadFilter();
    masterLp.type = "lowpass";
    masterLp.frequency.value = 3800 + sp * 750;
    masterGain.connect(masterLp);
    masterLp.connect(ctx.destination);

    // 1) Heavy viscous paste mass & tub slump ("グニュ・ムニュ")
    const massSrc = ctx.createBufferSource();
    massSrc.buffer = getClothNoiseBuffer(ctx);
    const massBp = ctx.createBiquadFilter();
    massBp.type = "bandpass";
    massBp.frequency.setValueAtTime(195 * jitter, now);
    massBp.frequency.exponentialRampToValueAtTime((480 + sp * 210) * jitter, now + 0.068);
    massBp.frequency.exponentialRampToValueAtTime(220 * jitter, now + dur);
    massBp.Q.value = 4.6;
    const massG = ctx.createGain();
    massG.gain.value = 0.9;
    massSrc.connect(massBp);
    massBp.connect(massG);
    massG.connect(masterGain);
    massSrc.start(now, Math.random() * 1.6, dur + 0.02);

    // Subtle low-end tub body slump (heavy ink rolling against the container wall)
    const slumpOsc = ctx.createOscillator();
    slumpOsc.type = "sine";
    slumpOsc.frequency.setValueAtTime((108 + sp * 28) * jitter, now);
    slumpOsc.frequency.exponentialRampToValueAtTime(58 * jitter, now + 0.095);
    const slumpG = ctx.createGain();
    slumpG.gain.setValueAtTime(0.001, now);
    slumpG.gain.exponentialRampToValueAtTime(0.24, now + 0.018);
    slumpG.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    slumpOsc.connect(slumpG);
    slumpG.connect(masterGain);
    slumpOsc.start(now);
    slumpOsc.stop(now + 0.12);

    // 2) Sticky suction & peeling squelches ("ネチッ・ペチャッ" — rapid upward high-Q formant whips)
    const squelchCount = sp > 0.72 ? 3 : 2;
    for (let i = 0; i < squelchCount; i++) {
      const off = 0.008 + i * (0.044 + Math.random() * 0.018);
      const sDur = 0.036 + Math.random() * 0.02;
      const fStart = (360 + Math.random() * 240) * jitter;
      const fPeak = (1350 + sp * 680 + Math.random() * 520) * jitter;

      const sqSrc = ctx.createBufferSource();
      sqSrc.buffer = getNoiseBuffer(ctx);
      const sqBp = ctx.createBiquadFilter();
      sqBp.type = "bandpass";
      sqBp.frequency.setValueAtTime(fStart, now + off);
      sqBp.frequency.exponentialRampToValueAtTime(fPeak, now + off + sDur * 0.72);
      sqBp.frequency.exponentialRampToValueAtTime(fStart * 1.35, now + off + sDur);
      sqBp.Q.value = 8.8 + Math.random() * 2.8;

      const sqG = ctx.createGain();
      sqG.gain.setValueAtTime(0.001, now + off);
      sqG.gain.exponentialRampToValueAtTime(0.68 - i * 0.12, now + off + 0.009);
      sqG.gain.exponentialRampToValueAtTime(0.001, now + off + sDur);

      sqSrc.connect(sqBp);
      sqBp.connect(sqG);
      sqG.connect(masterGain);
      sqSrc.start(now + off, Math.random() * 1.4, sDur + 0.01);
    }

    // 3) Creamy wet spatula shear ("ヌルッ" mid-band viscous glide)
    const shearSrc = ctx.createBufferSource();
    shearSrc.buffer = getClothNoiseBuffer(ctx);
    const shearBp = ctx.createBiquadFilter();
    shearBp.type = "bandpass";
    shearBp.frequency.setValueAtTime((920 + sp * 340) * jitter, now);
    shearBp.frequency.exponentialRampToValueAtTime((1420 + sp * 420) * jitter, now + dur * 0.85);
    shearBp.Q.value = 2.4;
    const shearG = ctx.createGain();
    shearG.gain.value = 0.36;
    shearSrc.connect(shearBp);
    shearBp.connect(shearG);
    shearG.connect(masterGain);
    shearSrc.start(now, Math.random() * 1.6, dur + 0.02);

    // 4) Muffled spatula-on-ink-tub wall knock ("コツッ・コツコツ" damped through thick ink)
    if (Math.random() < 0.58 && allowThrottle("ink_tub_tap", 185)) {
      const tapCount = Math.random() < 0.35 ? 2 : 1;
      for (let tIdx = 0; tIdx < tapCount; tIdx++) {
        const tapOff = 0.018 + tIdx * (0.068 + Math.random() * 0.022);
        const tapPitch = (330 + Math.random() * 110) * jitter * (tIdx === 1 ? 0.92 : 1.0);
        const tapVol = (0.042 + sp * 0.022) * (tIdx === 1 ? 0.65 : 1.0);

        // Ink-muffled plastic container body knock (low-passed hollow thock)
        const tapOsc = ctx.createOscillator();
        tapOsc.type = "triangle";
        tapOsc.frequency.setValueAtTime(tapPitch, now + tapOff);
        tapOsc.frequency.exponentialRampToValueAtTime(tapPitch * 0.48, now + tapOff + 0.032);

        const tapLp = ctx.createBiquadFilter();
        tapLp.type = "lowpass";
        tapLp.frequency.value = 680;
        tapLp.Q.value = 1.4;

        const tapG = ctx.createGain();
        tapG.gain.setValueAtTime(0.0008, now + tapOff);
        tapG.gain.exponentialRampToValueAtTime(tapVol, now + tapOff + 0.004);
        tapG.gain.exponentialRampToValueAtTime(0.0008, now + tapOff + 0.038);

        tapOsc.connect(tapLp);
        tapLp.connect(tapG);
        tapG.connect(ctx.destination);
        tapOsc.start(now + tapOff);
        tapOsc.stop(now + tapOff + 0.044);

        // Submerged contact transient (softly damped click of spatula edge against tub wall)
        const clickSrc = ctx.createBufferSource();
        clickSrc.buffer = getNoiseBuffer(ctx);
        const clickBp = ctx.createBiquadFilter();
        clickBp.type = "bandpass";
        clickBp.frequency.value = 760 + Math.random() * 240;
        clickBp.Q.value = 3.2;
        const clickG = ctx.createGain();
        clickG.gain.setValueAtTime(0.0008, now + tapOff);
        clickG.gain.exponentialRampToValueAtTime(tapVol * 0.55, now + tapOff + 0.003);
        clickG.gain.exponentialRampToValueAtTime(0.0008, now + tapOff + 0.016);
        clickSrc.connect(clickBp);
        clickBp.connect(clickG);
        clickG.connect(ctx.destination);
        clickSrc.start(now + tapOff, Math.random() * 1.2, 0.022);
      }
    }
  } catch {
    // ignore
  }
}

/**
 * Thick glossy ink spreading / placing onto the screen with a spatula ("ヌル〜ッ・トロッ・ペタッ" thick-paint ASMR).
 * @param {number} speed - Normalized drag speed (0.2 ~ 1.35)
 * @param {"apply"|"scrape"} mode - "apply" for buttery thick-ink placement; "scrape" for cleanup blade recovery
 */
export function playSpatulaScrapeSfx(speed = 0.6, mode = "apply") {
  if (!allowThrottle("spatula_scrape", 56)) return;
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sp = Math.max(0.2, Math.min(1.35, Number(speed) || 0.6));
    const jitter = 0.92 + Math.random() * 0.16;
    const isScrape = mode === "scrape";
    const dur = isScrape ? 0.145 : 0.175;

    if (isScrape) {
      // Dedicated low-noise stainless-steel spatula scraping on taut silkscreen plate ("スッ・シャッ")
      const scrapeGain = ctx.createGain();
      const sPeak = 0.052 + sp * 0.03;
      scrapeGain.gain.setValueAtTime(0.0008, now);
      scrapeGain.gain.linearRampToValueAtTime(sPeak, now + 0.024);
      scrapeGain.gain.setValueAtTime(sPeak * 0.85, now + 0.075);
      scrapeGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

      const scrapeLp = ctx.createBiquadFilter();
      scrapeLp.type = "lowpass";
      scrapeLp.frequency.value = 2850 + sp * 650;
      scrapeGain.connect(scrapeLp);
      scrapeLp.connect(ctx.destination);

      // 1) Focused flat-blade friction across emulsion/mesh (low-noise mid resonance)
      const bladeSrc = ctx.createBufferSource();
      bladeSrc.buffer = getClothNoiseBuffer(ctx);
      const bladeBp = ctx.createBiquadFilter();
      bladeBp.type = "bandpass";
      bladeBp.frequency.setValueAtTime((820 + sp * 360) * jitter, now);
      bladeBp.frequency.exponentialRampToValueAtTime((1080 + sp * 420) * jitter, now + dur * 0.85);
      bladeBp.Q.value = 3.2;
      const bladeG = ctx.createGain();
      bladeG.gain.value = 0.92;
      bladeSrc.connect(bladeBp);
      bladeBp.connect(bladeG);
      bladeG.connect(scrapeGain);
      bladeSrc.start(now, Math.random() * 1.8, dur + 0.02);

      // 2) Thin steel spatula edge sheen (subtle high-Q tactile blade character, zero hiss)
      const metalSrc = ctx.createBufferSource();
      metalSrc.buffer = getClothNoiseBuffer(ctx);
      const metalBp = ctx.createBiquadFilter();
      metalBp.type = "bandpass";
      metalBp.frequency.value = (1680 + sp * 460) * jitter;
      metalBp.Q.value = 5.2;
      const metalG = ctx.createGain();
      metalG.gain.value = 0.3;
      metalSrc.connect(metalBp);
      metalBp.connect(metalG);
      metalG.connect(scrapeGain);
      metalSrc.start(now, Math.random() * 1.8, dur + 0.02);

      // 3) Warm taut-screen & residual ink contact body
      const plateSrc = ctx.createBufferSource();
      plateSrc.buffer = getClothNoiseBuffer(ctx);
      const plateBp = ctx.createBiquadFilter();
      plateBp.type = "bandpass";
      plateBp.frequency.value = (260 + sp * 110) * jitter;
      plateBp.Q.value = 2.6;
      const plateG = ctx.createGain();
      plateG.gain.value = 0.42;
      plateSrc.connect(plateBp);
      plateBp.connect(plateG);
      plateG.connect(scrapeGain);
      plateSrc.start(now, Math.random() * 1.8, dur + 0.02);
      return;
    }

    // Smooth overlapping envelope for a continuous, velvety thick-paint stroke ("apply")
    const masterGain = ctx.createGain();
    const peak = 0.095 + sp * 0.045;
    masterGain.gain.setValueAtTime(0.0008, now);
    masterGain.gain.linearRampToValueAtTime(peak, now + 0.03);
    masterGain.gain.setValueAtTime(peak * 0.88, now + 0.088);
    masterGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    // Silky low-pass ceiling so thick paint sounds creamy & glossy, never harsh static
    const masterLp = ctx.createBiquadFilter();
    masterLp.type = "lowpass";
    masterLp.frequency.value = 3500 + sp * 850;
    masterGain.connect(masterLp);
    masterLp.connect(ctx.destination);

    // 1) Creamy thick-paint spread body ("ヌル〜ッ・ス〜ッ" rich low-mid paste weight)
    const bodySrc = ctx.createBufferSource();
    bodySrc.buffer = getClothNoiseBuffer(ctx);
    const bodyBp = ctx.createBiquadFilter();
    bodyBp.type = "bandpass";
    bodyBp.frequency.setValueAtTime((340 + sp * 220) * jitter, now);
    bodyBp.frequency.exponentialRampToValueAtTime((620 + sp * 340) * jitter, now + dur * 0.85);
    bodyBp.Q.value = 1.55;
    const bodyG = ctx.createGain();
    bodyG.gain.value = 1.05;
    bodySrc.connect(bodyBp);
    bodyBp.connect(bodyG);
    bodyG.connect(masterGain);
    bodySrc.start(now, Math.random() * 1.8, dur + 0.02);

    // 2) Glossy wet-paint surface glide ("しっとり・ペタッ" smooth viscous formant)
    const wetSrc = ctx.createBufferSource();
    wetSrc.buffer = getClothNoiseBuffer(ctx);
    const wetBp = ctx.createBiquadFilter();
    wetBp.type = "bandpass";
    wetBp.frequency.setValueAtTime((1050 + sp * 480) * jitter, now);
    wetBp.frequency.exponentialRampToValueAtTime((1680 + sp * 620) * jitter, now + dur * 0.8);
    wetBp.Q.value = 2.85;
    const wetG = ctx.createGain();
    wetG.gain.value = 0.56;
    wetSrc.connect(wetBp);
    wetBp.connect(wetG);
    wetG.connect(masterGain);
    wetSrc.start(now, Math.random() * 1.8, dur + 0.02);

    // 3) Soft damp mesh cushion under thick paint
    const edgeSrc = ctx.createBufferSource();
    edgeSrc.buffer = getNoiseBuffer(ctx);
    const edgeBp = ctx.createBiquadFilter();
    edgeBp.type = "bandpass";
    edgeBp.frequency.value = (210 + sp * 65) * jitter;
    edgeBp.Q.value = 3.2;
    const edgeG = ctx.createGain();
    edgeG.gain.value = 0.28;
    edgeSrc.connect(edgeBp);
    edgeBp.connect(edgeG);
    edgeG.connect(masterGain);
    edgeSrc.start(now, Math.random() * 1.4, dur + 0.02);

    // 4) Occasional delicate wet tack micro-release ("ピタッ・チュルッ") for realistic thick-paint ASMR
    if (Math.random() < 0.55) {
      const tOff = 0.02 + Math.random() * 0.065;
      const tackOsc = ctx.createOscillator();
      tackOsc.type = "sine";
      const baseF = (480 + sp * 220 + Math.random() * 240) * jitter;
      tackOsc.frequency.setValueAtTime(baseF * 0.72, now + tOff);
      tackOsc.frequency.exponentialRampToValueAtTime(baseF * 1.55, now + tOff + 0.02);
      const tackG = ctx.createGain();
      tackG.gain.setValueAtTime(0.001, now + tOff);
      tackG.gain.exponentialRampToValueAtTime(0.11 + sp * 0.05, now + tOff + 0.005);
      tackG.gain.exponentialRampToValueAtTime(0.001, now + tOff + 0.024);
      tackOsc.connect(tackG);
      tackG.connect(masterGain);
      tackOsc.start(now + tOff);
      tackOsc.stop(now + tOff + 0.028);
    }
  } catch {
    // ignore
  }
}

/**
 * Squeegee flood stroke (smooth silky rubber glide coating the taut screen mesh: "サーーーッ").
 */
export function playSqueegeeFloodSfx() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.34;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0008, now);
    masterGain.gain.linearRampToValueAtTime(0.085, now + 0.055);
    masterGain.gain.setValueAtTime(0.078, now + 0.2);
    masterGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    masterGain.connect(ctx.destination);

    // Smooth airy mesh-slide ("サーーーッ")
    const slideSrc = ctx.createBufferSource();
    slideSrc.buffer = getClothNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 980;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 4600;
    const peak = ctx.createBiquadFilter();
    peak.type = "peaking";
    peak.frequency.value = 2150;
    peak.Q.value = 0.85;
    peak.gain.value = 3.5;

    slideSrc.connect(hp);
    hp.connect(lp);
    lp.connect(peak);
    peak.connect(masterGain);
    slideSrc.start(now, Math.random() * 1.4, dur + 0.03);

    // Soft rubber-on-ink warm under-glide
    const rubSrc = ctx.createBufferSource();
    rubSrc.buffer = getClothNoiseBuffer(ctx);
    const rubBp = ctx.createBiquadFilter();
    rubBp.type = "bandpass";
    rubBp.frequency.value = 420;
    rubBp.Q.value = 1.1;
    const rubG = ctx.createGain();
    rubG.gain.value = 0.34;
    rubSrc.connect(rubBp);
    rubBp.connect(rubG);
    rubG.connect(masterGain);
    rubSrc.start(now, Math.random() * 1.4, dur + 0.03);
  } catch {
    // ignore
  }
}

/**
 * Pressurized rubber squeegee pull gliding smoothly across the taut screen mesh ("サーーーーッ").
 * Uses wide-band overlapping pink-fibrous grains with zero pitch-chirp so dragging down
 * fuses into one seamless, airy silkscreen slide sound modulated by pull speed.
 */
export function playSqueegeePullSfx(speed = 0.5) {
  if (!allowThrottle("sq_pull", 52)) return;
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sp = Math.max(0.2, Math.min(1.4, Number(speed) || 0.5));
    const jitter = 0.96 + Math.random() * 0.08;
    const dur = 0.19;

    // Long, overlapping smooth bell envelope so consecutive grains fuse into a continuous "サーーーッ"
    const masterGain = ctx.createGain();
    const peakVol = 0.072 + sp * 0.042;
    masterGain.gain.setValueAtTime(0.0008, now);
    masterGain.gain.linearRampToValueAtTime(peakVol, now + 0.042);
    masterGain.gain.setValueAtTime(peakVol * 0.9, now + 0.098);
    masterGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    masterGain.connect(ctx.destination);

    // 1) Broad silky screen-surface slide ("サーーーーッ" — steady wide band, zero choppy chirp)
    const slideSrc = ctx.createBufferSource();
    slideSrc.buffer = getClothNoiseBuffer(ctx);
    const slideHp = ctx.createBiquadFilter();
    slideHp.type = "highpass";
    slideHp.frequency.value = 920 + sp * 220;
    const slideLp = ctx.createBiquadFilter();
    slideLp.type = "lowpass";
    slideLp.frequency.value = (4200 + sp * 1200) * jitter;
    const slidePeak = ctx.createBiquadFilter();
    slidePeak.type = "peaking";
    slidePeak.frequency.value = (1950 + sp * 550) * jitter;
    slidePeak.Q.value = 0.85;
    slidePeak.gain.value = 3.5;

    slideSrc.connect(slideHp);
    slideHp.connect(slideLp);
    slideLp.connect(slidePeak);
    slidePeak.connect(masterGain);
    slideSrc.start(now, Math.random() * 1.8, dur + 0.03);

    // 2) Smooth rubber blade pressing ink through the mesh ("スーーーッ" warm low-mid body)
    const rubSrc = ctx.createBufferSource();
    rubSrc.buffer = getClothNoiseBuffer(ctx);
    const rubBp = ctx.createBiquadFilter();
    rubBp.type = "bandpass";
    rubBp.frequency.value = (380 + sp * 190) * jitter;
    rubBp.Q.value = 1.1;
    const rubG = ctx.createGain();
    rubG.gain.value = 0.36;
    rubSrc.connect(rubBp);
    rubBp.connect(rubG);
    rubG.connect(masterGain);
    rubSrc.start(now, Math.random() * 1.8, dur + 0.03);

    // 3) Subtle crisp silk-mesh high sheen for airy sliding realism
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = getNoiseBuffer(ctx);
    const airBp = ctx.createBiquadFilter();
    airBp.type = "bandpass";
    airBp.frequency.value = (3200 + sp * 850) * jitter;
    airBp.Q.value = 1.25;
    const airG = ctx.createGain();
    airG.gain.value = 0.16 + sp * 0.05;
    airSrc.connect(airBp);
    airBp.connect(airG);
    airG.connect(masterGain);
    airSrc.start(now, Math.random() * 1.4, dur + 0.03);
  } catch {
    // ignore
  }
}

/**
 * Cloth wiping silk fabric ("布で絹素材を拭くような布と布の擦れ音: サラサラ・シュルシュル").
 * Pure fibrous cloth-on-silk synthesis with zero harsh hiss or buzzing modulation:
 *  1) Fine silk garment rustle (whispery mid-high woven sheen, 1.5-3.6kHz)
 *  2) Soft cotton rag body (warm fabric fold friction, 480-850Hz)
 *  3) Delicate silk overtone shimmer ("衣擦れ" breathy high-mid glide)
 */
export function playWetRagSwipeSfx(speed = 0.5) {
  if (!allowThrottle("wet_rag", 54)) return;
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sp = Math.max(0.15, Math.min(1.35, Number(speed) || 0.5));
    const jitter = 0.94 + Math.random() * 0.12;
    const dur = 0.175;

    // Silky smooth overlapping envelope so rubbing feels like continuous soft fabric gliding
    const masterGain = ctx.createGain();
    const peakGain = (0.072 + sp * 0.048) * (0.92 + Math.random() * 0.14);
    masterGain.gain.setValueAtTime(0.0008, now);
    masterGain.gain.linearRampToValueAtTime(peakGain, now + 0.038);
    masterGain.gain.setValueAtTime(peakGain * 0.86, now + 0.09);
    masterGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    // Soft natural ceiling so silk rustle stays delicate and warm
    const masterLp = ctx.createBiquadFilter();
    masterLp.type = "lowpass";
    masterLp.frequency.value = 5400 + sp * 900;
    masterGain.connect(masterLp);
    masterLp.connect(ctx.destination);

    // 1) Silk-to-cloth fine rustle ("シュルシュル・サラサラ" — airy woven silk friction)
    const silkSrc = ctx.createBufferSource();
    silkSrc.buffer = getClothNoiseBuffer(ctx);
    const silkHp = ctx.createBiquadFilter();
    silkHp.type = "highpass";
    silkHp.frequency.value = 920;
    const silkPeak = ctx.createBiquadFilter();
    silkPeak.type = "peaking";
    silkPeak.frequency.value = (2150 + sp * 750) * jitter;
    silkPeak.Q.value = 1.15;
    silkPeak.gain.value = 4.2;
    const silkG = ctx.createGain();
    silkG.gain.value = 0.78;
    silkSrc.connect(silkHp);
    silkHp.connect(silkPeak);
    silkPeak.connect(silkG);
    silkG.connect(masterGain);
    silkSrc.start(now, Math.random() * 1.8, dur + 0.02);

    // 2) Soft cotton rag body ("フワッ・スッ" — warm cloth-on-cloth mid warmth)
    const cottonSrc = ctx.createBufferSource();
    cottonSrc.buffer = getClothNoiseBuffer(ctx);
    const cottonBp = ctx.createBiquadFilter();
    cottonBp.type = "bandpass";
    cottonBp.frequency.value = (490 + sp * 260) * jitter;
    cottonBp.Q.value = 0.92;
    const cottonG = ctx.createGain();
    cottonG.gain.value = 0.68;
    cottonSrc.connect(cottonBp);
    cottonBp.connect(cottonG);
    cottonG.connect(masterGain);
    cottonSrc.start(now, Math.random() * 1.8, dur + 0.02);

    // 3) Delicate silk garment sheen ("絹の衣擦れ" fine high-thread shimmer)
    const sheenSrc = ctx.createBufferSource();
    sheenSrc.buffer = getClothNoiseBuffer(ctx);
    const sheenBp = ctx.createBiquadFilter();
    sheenBp.type = "bandpass";
    sheenBp.frequency.value = (3750 + sp * 1050) * jitter;
    sheenBp.Q.value = 1.65;
    const sheenG = ctx.createGain();
    sheenG.gain.value = 0.24 + sp * 0.08;
    sheenSrc.connect(sheenBp);
    sheenBp.connect(sheenG);
    sheenG.connect(masterGain);
    sheenSrc.start(now, Math.random() * 1.8, dur + 0.02);
  } catch {
    // ignore
  }
}

/**
 * Heat press heavy mechanical clamp + pneumatic hiss, and spring latch release.
 */
export function playHeatPressClampSfx() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Heavy thud
    const thud = ctx.createOscillator();
    const thudG = ctx.createGain();
    thud.type = "sine";
    thud.frequency.setValueAtTime(105, now);
    thud.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    thudG.gain.setValueAtTime(0.14, now);
    thudG.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    thud.connect(thudG);
    thudG.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.17);

    // Subtle steam / air hiss
    const hiss = ctx.createBufferSource();
    hiss.buffer = getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 2200;
    const hissG = ctx.createGain();
    hissG.gain.setValueAtTime(0.001, now + 0.04);
    hissG.gain.exponentialRampToValueAtTime(0.045, now + 0.08);
    hissG.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    hiss.connect(hp);
    hp.connect(hissG);
    hissG.connect(ctx.destination);
    hiss.start(now + 0.04, 0, 0.26);
  } catch {
    // ignore
  }
}

export function playHeatPressReleaseSfx() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.09);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  } catch {
    // ignore
  }
}

/**
 * Short, crisp paper masking-tape tear ("ビリッ！" — snappy dry rip with zero lingering tail).
 */
export function playMaskingTapeSfx() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;

    // 1) Main crisp paper-tape rip body ("ビリッ" — 78ms dry broadband tear)
    const ripSrc = ctx.createBufferSource();
    ripSrc.buffer = getClothNoiseBuffer(ctx);
    const ripHp = ctx.createBiquadFilter();
    ripHp.type = "highpass";
    ripHp.frequency.value = 950;
    const ripBp = ctx.createBiquadFilter();
    ripBp.type = "bandpass";
    ripBp.frequency.setValueAtTime(1650 * jitter, now);
    ripBp.frequency.exponentialRampToValueAtTime(3650 * jitter, now + 0.062);
    ripBp.Q.value = 1.15;
    const ripG = ctx.createGain();
    ripG.gain.setValueAtTime(0.001, now);
    ripG.gain.linearRampToValueAtTime(0.125, now + 0.005);
    ripG.gain.setValueAtTime(0.11, now + 0.042);
    ripG.gain.exponentialRampToValueAtTime(0.0008, now + 0.082);

    ripSrc.connect(ripHp);
    ripHp.connect(ripBp);
    ripBp.connect(ripG);
    ripG.connect(ctx.destination);
    ripSrc.start(now, Math.random() * 1.5, 0.09);

    // 2) Snappy paper-fiber tear edge (3 ultra-tight micro-snaps over 55ms for dry "ビリッ" grit)
    const offsets = [0, 0.016, 0.036];
    offsets.forEach((off, i) => {
      const snapSrc = ctx.createBufferSource();
      snapSrc.buffer = getNoiseBuffer(ctx);
      const snapBp = ctx.createBiquadFilter();
      snapBp.type = "bandpass";
      snapBp.frequency.value = (2400 + i * 750 + Math.random() * 320) * jitter;
      snapBp.Q.value = 1.8;
      const snapG = ctx.createGain();
      const peak = i === 2 ? 0.085 : 0.055;
      snapG.gain.setValueAtTime(0.001, now + off);
      snapG.gain.exponentialRampToValueAtTime(peak, now + off + 0.003);
      snapG.gain.exponentialRampToValueAtTime(0.0008, now + off + 0.026);
      snapSrc.connect(snapBp);
      snapBp.connect(snapG);
      snapG.connect(ctx.destination);
      snapSrc.start(now + off, Math.random() * 1.2, 0.032);
    });
  } catch {
    // ignore
  }
}

/**
 * Packaging foley: OPP bag crinkle, fabric fold, box thud, packing tape zip.
 */
export function playPackActionSfx(kind = "fold") {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (kind === "box") {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.11);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
      return;
    }

    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    if (kind === "tape") {
      // Choreographed cardboard flap folds + kraft packing tape unroll + crisp tear matching the 3D seal animation
      const foldThump = (offset, f0, f1, vol) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "triangle";
        o.frequency.setValueAtTime(f0, now + offset);
        o.frequency.exponentialRampToValueAtTime(f1, now + offset + 0.08);
        g.gain.setValueAtTime(0.001, now + offset);
        g.gain.exponentialRampToValueAtTime(vol, now + offset + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.095);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(now + offset);
        o.stop(now + offset + 0.11);
      };
      // Inner dust flaps + left & right outer flaps closing
      foldThump(0.14, 138, 62, 0.065);
      foldThump(0.46, 152, 68, 0.085);
      foldThump(0.60, 144, 64, 0.09);

      // Kraft tape roll unrolling across center seam (0.82s -> 1.32s)
      const tapeStart = now + 0.82;
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(2200, tapeStart);
      filter.frequency.exponentialRampToValueAtTime(4600, tapeStart + 0.44);
      filter.Q.value = 1.65;
      gain.gain.setValueAtTime(0.001, tapeStart);
      gain.gain.exponentialRampToValueAtTime(0.072, tapeStart + 0.04);
      gain.gain.setValueAtTime(0.064, tapeStart + 0.38);
      gain.gain.exponentialRampToValueAtTime(0.001, tapeStart + 0.49);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(tapeStart, 0, 0.52);

      // Final crisp tape cutter rip ("ビリッ") at 1.32s
      const ripStart = now + 1.32;
      const ripSrc = ctx.createBufferSource();
      ripSrc.buffer = getNoiseBuffer(ctx);
      const ripBp = ctx.createBiquadFilter();
      ripBp.type = "bandpass";
      ripBp.frequency.setValueAtTime(1900, ripStart);
      ripBp.frequency.exponentialRampToValueAtTime(4200, ripStart + 0.055);
      ripBp.Q.value = 1.3;
      const ripG = ctx.createGain();
      ripG.gain.setValueAtTime(0.001, ripStart);
      ripG.gain.exponentialRampToValueAtTime(0.085, ripStart + 0.005);
      ripG.gain.exponentialRampToValueAtTime(0.001, ripStart + 0.07);
      ripSrc.connect(ripBp);
      ripBp.connect(ripG);
      ripG.connect(ctx.destination);
      ripSrc.start(ripStart, Math.random() * 1.1, 0.08);
    } else if (kind === "open_bag" || kind === "slide") {
      filter.type = "highpass";
      filter.frequency.value = 2800;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.05, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now, Math.random() * 0.8, 0.18);
    } else {
      // Soft cotton fabric fold rustle
      filter.type = "bandpass";
      filter.frequency.value = 900;
      filter.Q.value = 0.9;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now, Math.random() * 0.8, 0.17);
    }
  } catch {
    // ignore
  }
}

/* ============================================================================
 * DTF Line: White Ink Bottle, Piezo Printer, Head Clean, Powder, Shaker, Peel
 * ============================================================================ */

/**
 * Shaking the 1000mL white pigment bottle (liquid slosh + mixing bead rattle).
 */
export function playBottleShakeSfx() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.085].forEach((offset, idx) => {
      const src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(idx === 0 ? 780 : 1250, now + offset);
      bp.frequency.exponentialRampToValueAtTime(idx === 0 ? 1550 : 880, now + offset + 0.06);
      bp.Q.value = 2.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.exponentialRampToValueAtTime(0.075, now + offset + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.075);
      src.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      src.start(now + offset, Math.random() * 1.0, 0.09);
    });
  } catch {
    // ignore
  }
}

/**
 * Realistic Wide-Format Piezo DTF Printer Loop (modeled after Epson i3200 acoustic profile).
 * Zero harsh/beepy oscillators: combines a soft vacuum-platen air bed with rhythmic
 * linear-rail & timing-belt glide passes, damped turnaround thumps, and micro-step PET film feed ticks.
 */
export function startDtfPrinterLoopSfx() {
  try {
    if (dtfPrinterLoopState && dtfPrinterLoopState.active) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.exponentialRampToValueAtTime(0.07, now + 0.14);
    masterGain.connect(ctx.destination);

    // 1) Quiet, warm vacuum-platen suction fan bed (non-fatiguing low-pass air cushion)
    const vacSrc = ctx.createBufferSource();
    vacSrc.buffer = getNoiseBuffer(ctx);
    vacSrc.loop = true;
    const vacLp = ctx.createBiquadFilter();
    vacLp.type = "lowpass";
    vacLp.frequency.value = 280;
    const vacG = ctx.createGain();
    vacG.gain.value = 0.24;
    vacSrc.connect(vacLp);
    vacLp.connect(vacG);
    vacG.connect(masterGain);
    vacSrc.start(now);

    // Trigger one realistic bidirectional carriage pass + damped turnaround + micro film-feed advance
    let passIdx = 0;
    const triggerCarriagePass = () => {
      if (!audioCtx || !dtfPrinterLoopState?.active) return;
      const t = audioCtx.currentTime;
      const forward = passIdx % 2 === 0;
      passIdx++;

      // 2) Linear rail & rubber timing-belt glide (warm filtered noise swell, zero beep!)
      const glideSrc = audioCtx.createBufferSource();
      glideSrc.buffer = getNoiseBuffer(ctx);
      const glideBp = audioCtx.createBiquadFilter();
      glideBp.type = "bandpass";
      glideBp.Q.value = 1.35;
      const startF = forward ? 430 : 470;
      const peakF = forward ? 860 : 810;
      const endF = forward ? 460 : 420;
      glideBp.frequency.setValueAtTime(startF, t);
      glideBp.frequency.exponentialRampToValueAtTime(peakF, t + 0.22);
      glideBp.frequency.exponentialRampToValueAtTime(endF, t + 0.46);

      const glideLp = audioCtx.createBiquadFilter();
      glideLp.type = "lowpass";
      glideLp.frequency.value = 1450;

      const glideG = audioCtx.createGain();
      glideG.gain.setValueAtTime(0.001, t);
      glideG.gain.exponentialRampToValueAtTime(0.62, t + 0.09);
      glideG.gain.setValueAtTime(0.56, t + 0.34);
      glideG.gain.exponentialRampToValueAtTime(0.001, t + 0.48);

      glideSrc.connect(glideBp);
      glideBp.connect(glideLp);
      glideLp.connect(glideG);
      glideG.connect(masterGain);
      glideSrc.start(t, Math.random() * 1.1, 0.5);

      // 3) Soft damped carriage turnaround thump at margin (t + 0.46s)
      const thumpOsc = audioCtx.createOscillator();
      thumpOsc.type = "sine";
      thumpOsc.frequency.setValueAtTime(108, t + 0.46);
      thumpOsc.frequency.exponentialRampToValueAtTime(54, t + 0.505);
      const thumpG = audioCtx.createGain();
      thumpG.gain.setValueAtTime(0.001, t + 0.46);
      thumpG.gain.exponentialRampToValueAtTime(0.28, t + 0.468);
      thumpG.gain.exponentialRampToValueAtTime(0.001, t + 0.51);
      thumpOsc.connect(thumpG);
      thumpG.connect(masterGain);
      thumpOsc.start(t + 0.46);
      thumpOsc.stop(t + 0.52);

      // 4) Subtle micro-step PET film feed roller advance (two soft mechanical ticks during turnaround)
      [0.51, 0.555].forEach((off, idx) => {
        const tickSrc = audioCtx.createBufferSource();
        tickSrc.buffer = getNoiseBuffer(ctx);
        const tickBp = audioCtx.createBiquadFilter();
        tickBp.type = "bandpass";
        tickBp.frequency.value = idx === 0 ? 1550 : 1780;
        tickBp.Q.value = 2.6;
        const tickG = audioCtx.createGain();
        tickG.gain.setValueAtTime(0.001, t + off);
        tickG.gain.exponentialRampToValueAtTime(0.22, t + off + 0.004);
        tickG.gain.exponentialRampToValueAtTime(0.001, t + off + 0.022);
        tickSrc.connect(tickBp);
        tickBp.connect(tickG);
        tickG.connect(masterGain);
        tickSrc.start(t + off, Math.random() * 1.2, 0.03);
      });
    };

    triggerCarriagePass();
    const timerId = setInterval(triggerCarriagePass, 660);

    dtfPrinterLoopState = {
      active: true,
      gain: masterGain,
      timerId,
      nodes: [vacSrc, vacLp, vacG, masterGain],
    };
  } catch {
    // ignore
  }
}

export function stopDtfPrinterLoopSfx() {
  if (!dtfPrinterLoopState) return;
  const h = dtfPrinterLoopState;
  dtfPrinterLoopState = null;
  stopLoopHandle(h);
}

/**
 * DTF Printhead vacuum cleaning pump cycle.
 */
export function playDtfHeadCleanSfx() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const pump = ctx.createOscillator();
    pump.type = "sawtooth";
    pump.frequency.setValueAtTime(160, now);
    pump.frequency.linearRampToValueAtTime(115, now + 0.65);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 360;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.055, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    pump.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    pump.start(now);
    pump.stop(now + 0.75);
  } catch {
    // ignore
  }
}

/**
 * Hot-melt adhesive powder sprinkling: silky dry-sand pouring sound ("sarasara").
 * Uses dual-band fine granular noise with smooth pour swell and subtle micro-grain shimmer.
 */
export function playPowderSprinkleSfx() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1) Continuous dry fine sand stream (silky 3.2–6.2 kHz granular shimmer over ~0.44s)
    const sandSrc = ctx.createBufferSource();
    sandSrc.buffer = getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 2600;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(4800, now);
    bp.frequency.exponentialRampToValueAtTime(3600, now + 0.42);
    bp.Q.value = 0.75;

    // Gentle amplitude shimmer LFO simulating falling sand grains
    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 26;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.014;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.068, now + 0.06);
    gain.gain.setValueAtTime(0.062, now + 0.24);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    sandSrc.connect(hp);
    hp.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);

    lfo.start(now);
    lfo.stop(now + 0.46);
    sandSrc.start(now, Math.random() * 1.0, 0.47);
  } catch {
    // ignore
  }
}

/**
 * Washing-machine-like mechanical rattling loop ("gatagata / gotogoto") for the 5-second DTF shaker.
 * Combines a low vibrating chassis rumble with rhythmic irregular hollow thumps and metallic panel clatter.
 */
export function startPowderShakeLoopSfx() {
  try {
    if (powderShakeLoopState && powderShakeLoopState.active) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.exponentialRampToValueAtTime(0.095, now + 0.1);
    masterGain.connect(ctx.destination);

    // 1) Low vibrating motor/chassis rumble (like an unbalanced washing machine spin)
    const rumbleOsc = ctx.createOscillator();
    rumbleOsc.type = "triangle";
    rumbleOsc.frequency.value = 56;
    const rumbleLp = ctx.createBiquadFilter();
    rumbleLp.type = "lowpass";
    rumbleLp.frequency.value = 150;
    const rumbleG = ctx.createGain();
    rumbleG.gain.value = 0.34;
    rumbleOsc.connect(rumbleLp);
    rumbleLp.connect(rumbleG);
    rumbleG.connect(masterGain);
    rumbleOsc.start(now);

    // 2) Continuous soft muffled body rattle noise
    const bodyNoise = ctx.createBufferSource();
    bodyNoise.buffer = getNoiseBuffer(ctx);
    bodyNoise.loop = true;
    const bodyLp = ctx.createBiquadFilter();
    bodyLp.type = "lowpass";
    bodyLp.frequency.value = 260;
    const bodyG = ctx.createGain();
    bodyG.gain.value = 0.28;
    bodyNoise.connect(bodyLp);
    bodyLp.connect(bodyG);
    bodyG.connect(masterGain);
    bodyNoise.start(now);

    // 3) Rhythmic irregular "gatagata / gotogoto" mechanical impacts
    let beat = 0;
    const triggerRattleHit = () => {
      if (!audioCtx || !powderShakeLoopState?.active) return;
      const t = audioCtx.currentTime;
      const accent = beat % 2 === 0 ? 1.0 : 0.76;
      const pitchJit = 0.88 + Math.random() * 0.24;
      beat++;

      // Hollow cabinet thump (goto)
      const thump = ctx.createOscillator();
      thump.type = "sine";
      thump.frequency.setValueAtTime(98 * pitchJit, t);
      thump.frequency.exponentialRampToValueAtTime(42 * pitchJit, t + 0.055);
      const thumpG = ctx.createGain();
      thumpG.gain.setValueAtTime(0.001, t);
      thumpG.gain.exponentialRampToValueAtTime(0.68 * accent, t + 0.008);
      thumpG.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      thump.connect(thumpG);
      thumpG.connect(masterGain);
      thump.start(t);
      thump.stop(t + 0.07);

      // Metallic panel clatter (gata)
      const clat = ctx.createBufferSource();
      clat.buffer = getNoiseBuffer(ctx);
      const clatBp = ctx.createBiquadFilter();
      clatBp.type = "bandpass";
      clatBp.frequency.value = (440 + Math.random() * 240) * pitchJit;
      clatBp.Q.value = 2.1;
      const clatG = ctx.createGain();
      clatG.gain.setValueAtTime(0.001, t + 0.004);
      clatG.gain.exponentialRampToValueAtTime(0.42 * accent, t + 0.012);
      clatG.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      clat.connect(clatBp);
      clatBp.connect(clatG);
      clatG.connect(masterGain);
      clat.start(t + 0.004, Math.random() * 1.1, 0.055);
    };

    triggerRattleHit();
    const timerId = setInterval(triggerRattleHit, 108);

    powderShakeLoopState = {
      active: true,
      gain: masterGain,
      timerId,
      nodes: [rumbleOsc, rumbleLp, rumbleG, bodyNoise, bodyLp, bodyG, masterGain],
    };
  } catch {
    // ignore
  }
}

export function stopPowderShakeLoopSfx() {
  if (!powderShakeLoopState) return;
  const h = powderShakeLoopState;
  powderShakeLoopState = null;
  stopLoopHandle(h);
}

/**
 * Short one-shot shaker burst (kept for compatibility).
 */
export function playPowderShakeSfx() {
  startPowderShakeLoopSfx();
  setTimeout(() => stopPowderShakeLoopSfx(), 360);
}

/**
 * Crisp PET film cold peel sound (high-frequency tactile rip-zipper release).
 */
export function playFilmPeelSfx(speed = 0.6) {
  if (!allowThrottle("film_peel", 80)) return;
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sp = Math.max(0.25, Math.min(1.4, Number(speed) || 0.6));

    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(3000 + sp * 1600, now);
    bp.frequency.exponentialRampToValueAtTime(5200 + sp * 1800, now + 0.085);
    bp.Q.value = 1.9;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.048 + sp * 0.025, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    src.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    src.start(now, Math.random() * 1.1, 0.11);
  } catch {
    // ignore
  }
}

/**
 * DTF Printhead capping station lock click.
 */
export function playHeadCapLockSfx() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.04);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  } catch {
    // ignore
  }
}
