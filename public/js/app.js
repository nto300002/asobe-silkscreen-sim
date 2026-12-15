import { StudioScene } from "./scene.js";
import {
  ART_SIZE,
  drawDesignMotif,
  drawCenterRegistrationMarks,
  createClientRasterCanvas,
  buildVectorizedStencil,
  buildPrintableStencil,
} from "./artwork.js";
import { ORDERS, INK_PALETTE, DRYER_TYPES, evaluateQuote } from "./orders.js";
import { fetchLeaderboard, submitScore } from "./api.js";

const STEPS = ["quote", "vector", "emulsion", "exposure", "washout", "print", "cleanup", "result"];

const canvas = document.getElementById("studio-canvas");
const panelWrap = document.getElementById("stage-panel");
const panel = document.getElementById("stage-panel-body");
const titleOverlay = document.getElementById("title-overlay");
const orderGrid = document.getElementById("order-grid");
const orderBadge = document.getElementById("order-badge");
const canvasHint = document.getElementById("canvas-hint");
const flipSquareGroup = document.getElementById("flip-square-group");
const btnFlipSquareX = document.getElementById("btn-flip-square-x");
const btnFlipSquareY = document.getElementById("btn-flip-square-y");
const stirArrowOverlay = document.getElementById("stir-arrow-overlay");
const stirOverlayLabel = document.getElementById("stir-overlay-label");
const btnRunTutorial = document.getElementById("btn-run-tutorial");
const btnHideGuide = document.getElementById("btn-hide-guide");
const btnShowGuide = document.getElementById("btn-show-guide");
const miniStatus = document.getElementById("mini-status");
const miniStatusText = document.getElementById("mini-status-text");
const tutOverlay = document.getElementById("tutorial-overlay");
const tutGestureStage = document.getElementById("tut-gesture-stage");
const tutTitle = document.getElementById("tut-title");
const tutDesc = document.getElementById("tut-desc");
const btnTutFinish = document.getElementById("btn-tut-finish");
const stepClearFx = document.getElementById("step-clear-fx");
const clearFxBurst = document.getElementById("clear-fx-burst");
const clearFxLabel = document.getElementById("clear-fx-label");
const psModal = document.getElementById("ps-modal");
const studioNameInput = document.getElementById("studio-name-input");
const lbModal = document.getElementById("leaderboard-modal");
const lbList = document.getElementById("lb-list");
const lbSource = document.getElementById("lb-source");

const studio = new StudioScene(canvas);

const game = {
  studioName: localStorage.getItem("silkscreen_studio_name") || "アソベ印刷工房",
  order: null,
  step: null,
  rasterCanvas: null,
  stencilCanvas: null,
  printableStencil: null,
  scores: {
    quote: 0,
    vector: 0,
    emulsion: 0,
    exposure: 0,
    washout: 0,
    print: 0,
    cleanup: 0,
  },
  profit: 0,
  totalQuote: 0,

  pointerDown: false,
  lastPointerX: 0,
  lastPointerY: 0,
  lastClientX: 0,
  lastClientY: 0,
  lastPointerTime: 0,

  // Step 3: 22.5cm marker marks & film mounting (replaces emulsion coating)
  mountSubstep: "mark", // mark | tape
  topMarkCm: null,
  bottomMarkCm: null,
  filmOffsetX: 0,
  filmOffsetY: 0,
  filmTaped: false,

  exposureRunning: false,
  exposureSec: 0,
  exposureTimerId: null,

  washMask: null,
  washTargetCells: 0,
  washClearedCells: 0,

  // Real studio rotary press workflow
  // reg -> glue -> fabric -> ink -> squeegee -> dry
  printSubstep: "reg",
  screenRegX: 0,
  screenRegY: 0,
  screenRegScore: 100,
  gluePct: 0,
  glueGrid: new Uint8Array(144),
  glueCovered: 0,
  garmentX: 0,
  garmentY: 0,
  garmentAlignScore: 100,
  fabricTool: "square", // square | fabric
  squareChecked: false,
  squareX: -0.45,
  squareY: -0.35,
  squareFlipped: false,
  squareFlippedY: false,
  selectedInkId: null,
  inkMode: "preset", // preset | mix
  inkPhase: "select", // select | stir | apply
  activeInkHex: "#1d3557",
  mixCounts: { blue: 2, red: 0, yellow: 0, black: 1, white: 0 },
  inkStirPct: 0,
  inkStirAngle: 0,
  lastStirPointerAngle: null,
  inkEdgeSegments: new Float32Array(10),
  inkEdgePct: 0,
  printedCount: 0,
  squeegeeMaxV: 0,
  squeegeeSamples: [],
  printQualityList: [],
  selectedDryerId: null,
  dryerBonus: 0,
  dryerAnimId: null,

  // Cleanup state
  cleanupSubstep: "scrape",
  inkScraped: 0,
  inkWashGrid: null,
  inkWashRemaining: 0,
  inkWashTotal: 0,
  screenRacked: false,
  jarClosed: false,
  guideHidden: false,
  currentHint: "",
  tutorialMode: false,
  lastStageKey: "",
  seenTutorials: new Set(),
};

studioNameInput.value = game.studioName;
studioNameInput.addEventListener("input", () => {
  game.studioName = studioNameInput.value.trim() || "アソベ印刷工房";
  localStorage.setItem("silkscreen_studio_name", game.studioName);
});

/* ---------------- Helpers ---------------- */

function setHint(text) {
  game.currentHint = text || "";
  if (!text || game.guideHidden) {
    canvasHint.classList.add("hidden");
  } else {
    canvasHint.textContent = text;
    canvasHint.classList.remove("hidden");
  }
}

function setGuideHidden(hidden) {
  game.guideHidden = hidden;
  const inGame = titleOverlay.classList.contains("hidden");
  const devBarEl = document.getElementById("dev-bar");
  if (!inGame) {
    panelWrap.classList.add("hidden");
    miniStatus.classList.add("hidden");
    if (devBarEl) devBarEl.classList.add("hidden");
    return;
  }
  panelWrap.classList.toggle("hidden", hidden);
  canvasHint.classList.toggle("hidden", hidden || !game.currentHint);
  miniStatus.classList.toggle("hidden", !hidden);
  if (devBarEl && devTestActive) {
    devBarEl.classList.toggle("hidden", hidden);
  }
  updateMiniStatus();
}

function updateMiniStatus() {
  if (!game.guideHidden || !game.order) return;
  if (game.step === "emulsion" && game.mountSubstep === "tape") {
    const targetX = (((game.topMarkCm ?? 22.5) + (game.bottomMarkCm ?? 22.5)) / 2 - 22.5) / 8;
    const errXmm = Math.round(Math.abs(game.filmOffsetX - targetX) * 32);
    const errYmm = Math.round(Math.abs(game.filmOffsetY) * 24);
    const score = Math.max(40, Math.min(100, 100 - errXmm * 4 - errYmm * 2));
    miniStatusText.textContent = `フィルム合わせ: 左右 ${errXmm}mm / 上下 ${errYmm}mm (${score}%) • ドラッグ/矢印移動 • Enter貼付`;
  } else if (game.step === "print" && game.printSubstep === "reg") {
    const errXmm = Math.round(Math.abs(game.screenRegX) * 32);
    const errYmm = Math.round(Math.abs(game.screenRegY) * 24);
    const score = Math.max(40, Math.min(100, 100 - errXmm * 4 - errYmm * 2));
    miniStatusText.textContent = `版位置: 左右 ${errXmm}mm / 上下 ${errYmm}mm (${score}%) • ドラッグ/矢印移動 • Enter確定`;
  } else if (game.step === "print" && game.printSubstep === "fabric") {
    const errMm = Math.round(Math.hypot(game.garmentX, game.garmentY) * 28);
    const score = Math.max(40, Math.min(100, 100 - errMm * 3));
    const modeLabel = game.fabricTool === "square" ? "📐曲尺で確認中" : "✋生地を移動中";
    const measureStr = game.squareChecked ? `ズレ ${errMm}mm (${score}%)` : "曲尺を動かして確認しよう";
    miniStatusText.textContent = `${modeLabel} • ${measureStr} • ドラッグ/矢印移動 • Space切替 • Enter確定`;
  } else if (game.step === "print" && game.printSubstep === "ink" && game.inkPhase === "stir") {
    const pct = Math.round(game.inkStirPct);
    miniStatusText.textContent = `インク練り具合: ${pct}%${pct >= 95 ? "（完了！ガイドを開いて次へ）" : " • 矢印に沿ってぐるぐるドラッグ"}`;
  } else {
    miniStatusText.textContent = "ガイド非表示中";
  }
}

function updateStepper(activeStep) {
  const idx = STEPS.indexOf(activeStep);
  document.querySelectorAll(".step-pill").forEach((pill) => {
    const sIdx = STEPS.indexOf(pill.dataset.step);
    pill.classList.remove("active", "done");
    if (sIdx === idx) pill.classList.add("active");
    else if (sIdx >= 0 && sIdx < idx) pill.classList.add("done");
  });
}

function renderOrderSelection() {
  orderGrid.innerHTML = "";
  for (const order of ORDERS) {
    const card = document.createElement("div");
    card.className = "order-card";
    card.innerHTML = `
      <div class="order-head">
        <div class="order-avatar">${order.clientAvatar}</div>
        <div>
          <div class="order-title">${order.title}</div>
          <div class="order-meta">${order.clientName}</div>
        </div>
      </div>
      <div class="order-tags">
        <span class="tag">${order.garmentLabel}</span>
        <span class="tag">${order.inkTypeLabel} / ${order.inkName}</span>
        <span class="tag">${order.quantity}枚</span>
        <span class="tag">予算目安 ¥${order.budget.toLocaleString()}</span>
      </div>
    `;
    card.addEventListener("click", () => startOrder(order));
    orderGrid.appendChild(card);
  }
}

function startOrder(order, isTutorialMode = false) {
  game.order = order;
  game.tutorialMode = isTutorialMode;
  game.lastStageKey = "";
  game.seenTutorials = new Set();
  game.scores = { quote: 0, vector: 0, emulsion: 0, exposure: 0, washout: 0, print: 0, cleanup: 0 };
  game.profit = 0;

  game.rasterCanvas = createClientRasterCanvas(order.designId);
  game.stencilCanvas = buildVectorizedStencil(game.rasterCanvas, {
    threshold: 160,
    smooth: 0,
    regMarks: false,
  });
  game.printableStencil = buildPrintableStencil(game.stencilCanvas);

  studio.setOrderItem(order.garmentType, order.garmentColor, order.inkColor);
  studio.setTidyState({ screenOnRack: false, jarClosed: false });
  studio.setInkBead(false, 1);
  studio.setScreenArmDown(false);
  studio.setGarmentOnPlaten(false);
  studio.setGarmentOffset(0, 0);
  studio.setScreenRegOffset(0, 0);
  studio.resetPlatenTexture(0);
  studio.setDryerAnimation(null, 0);

  orderBadge.textContent = `${order.clientAvatar} ${order.title}（${order.inkTypeLabel} / ${order.thicknessLabel}）`;
  titleOverlay.classList.add("hidden");
  setGuideHidden(false);

  goToStep("quote");
}

function stopDryerTimer() {
  if (game.dryerAnimId) {
    clearInterval(game.dryerAnimId);
    game.dryerAnimId = null;
  }
  studio.setDryerAnimation(null, 0);
}

/* ---------------- STEP CLEAR CELEBRATION EFFECT ---------------- */

let clearFxLocked = false;
let audioCtx = null;

function playClearChime() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!audioCtx) audioCtx = new AudioContext();
    if (audioCtx.state === "suspended") audioCtx.resume();

    const now = audioCtx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.001, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.055 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.22);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.24);
    });
  } catch {
    // ignore audio restrictions
  }
}

function playStepClearEffect(label, nextFn) {
  if (clearFxLocked) return;
  clearFxLocked = true;

  playClearChime();
  clearFxLabel.textContent = label;
  clearFxBurst.innerHTML = "";

  const colors = ["#4ade80", "#fbbf24", "#38bdf8", "#a78bfa", "#fb7185", "#ffffff"];
  const count = 18;
  for (let i = 0; i < count; i++) {
    const sp = document.createElement("span");
    sp.className = "clear-fx-spark";
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
    const dist = 95 + Math.random() * 90;
    sp.style.setProperty("--dx", `${Math.round(Math.cos(angle) * dist)}px`);
    sp.style.setProperty("--dy", `${Math.round(Math.sin(angle) * dist)}px`);
    sp.style.background = colors[i % colors.length];
    clearFxBurst.appendChild(sp);
  }

  // Restart CSS animations cleanly
  stepClearFx.classList.add("hidden");
  void stepClearFx.offsetWidth;
  stepClearFx.classList.remove("hidden");

  setTimeout(() => {
    stepClearFx.classList.add("hidden");
    clearFxLocked = false;
    nextFn();
  }, 760);
}

const BASE_PIGMENTS = [
  { key: "blue", name: "青", hex: "#1d4ed8", rgb: [29, 78, 216] },
  { key: "red", name: "赤", hex: "#dc2626", rgb: [220, 38, 38] },
  { key: "yellow", name: "黄", hex: "#eab308", rgb: [234, 179, 8] },
  { key: "black", name: "黒", hex: "#111827", rgb: [17, 24, 39] },
  { key: "white", name: "白", hex: "#f8fafc", rgb: [248, 250, 252] },
];

function hexToRgb(hex) {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r, g, b) {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
  );
}

function computeMixedHex(counts) {
  let total = 0;
  let r = 0;
  let g = 0;
  let b = 0;
  for (const p of BASE_PIGMENTS) {
    const c = counts[p.key] || 0;
    total += c;
    r += p.rgb[0] * c;
    g += p.rgb[1] * c;
    b += p.rgb[2] * c;
  }
  if (total <= 0) return "#1d3557";
  return rgbToHex(r / total, g / total, b / total);
}

function computeColorMatchPct(hexA, hexB) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const dist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  return Math.max(0, Math.min(100, Math.round(100 - (dist / 441.67) * 145)));
}

function resetInkStageState() {
  game.inkMode = "preset";
  game.inkPhase = "select";
  game.selectedInkId = INK_PALETTE[0].id;
  game.activeInkHex = INK_PALETTE[0].hex;
  game.mixCounts = { blue: 1, red: 0, yellow: 0, black: 0, white: 0 };
  game.inkStirPct = 0;
  game.inkStirAngle = 0;
  game.inkEdgeSegments.fill(0);
  game.inkEdgePct = 0;
  studio.setActiveInkColor(game.activeInkHex);
  studio.setInkBeadSegments(game.inkEdgeSegments);
}

function getCurrentStageKey() {
  if (game.step === "emulsion") return `emulsion:${game.mountSubstep}`;
  if (game.step === "print") return `print:${game.printSubstep}`;
  if (game.step === "cleanup") return `cleanup:${game.cleanupSubstep}`;
  return game.step || "";
}

const TUTORIAL_GUIDES = {
  quote: {
    title: "① 顧客ヒアリング & 簡易見積もり",
    desc: "お客様への返信メッセージを選び、製版代・印刷単価スライダーを予算に合わせて調整して「見積もりを提示して受注する」を押します。",
    gesture: "click",
  },
  vector: {
    title: "② PC画面クリック → 輪郭クリックでベクター化",
    desc: "3Dデスク上のPCモニター画面をクリックしてPhotoshop風エディタを開き、ぼやけたデザインの青い丸をクリックして輪郭を鮮明にします。最後に上下中央トンボを打って確定します。",
    gesture: "click",
  },
  "emulsion:mark": {
    title: "③-1 版の上下フチ中央（22.5cm）にマジック印",
    desc: "版の上と下の木枠フチにある赤い「22.5cm」目盛り付近をクリックして、黒マジックで印をつけます。",
    gesture: "click",
  },
  "emulsion:tape": {
    title: "③-2 マジック印 × トンボ縦線を合わせてフィルム貼付",
    desc: "矢印 / WASDキー（Shiftで微調整）で半透明フィルムを動かし、上下の黒マジック印とトンボの縦線を一直線に合わせて Enter でテープ貼り付けします。",
    gesture: "keys",
  },
  exposure: {
    title: "④ 机の下から重しをセット → 88秒〜92秒でUV露光",
    desc: "机の下にある ①スポンジ → ②おもりの鉄板 → ③水入りポリタンク を順にクリックして版の上に置き、露光スタート後 92.0秒（緑ゾーン）を狙ってストップします。",
    gesture: "click",
  },
  washout: {
    title: "⑤ 濡れ雑巾で乳剤を擦り落とす",
    desc: "版の上をクリック＆ドラッグで左右にゴシゴシ擦り、絵柄と上下トンボ部分の未露光乳剤を洗い落とします。",
    gesture: "drag_side",
  },
  "print:reg": {
    title: "⑥-1 プラテン黒縦線 × 版のトンボ合わせ",
    desc: "矢印 / WASDキー（Shiftで微調整）で版を動かし、白いプラテン中央の黒い縦線と版の上下トンボを一直線に合わせて Enter で固定します。",
    gesture: "keys",
  },
  "print:glue": {
    title: "⑥-2 スプレー糊をプラテン全体（80%以上）に塗布",
    desc: "腕で斜めに持ったスプレー糊をクリック＆ドラッグでプラテン全体にまんべんなく動かして吹きかけます（80%以上でクリア）。",
    gesture: "drag_side",
  },
  "print:fabric": {
    title: "⑥-3 曲尺で確認 → ズレていれば生地を手で動かす",
    desc: "曲尺をドラッグしてズレを確認（←/→・A/D・左ボタンで曲尺を反転）。生地をクリックすると曲尺が薄い残像で残り、両手で生地を動かして補正できます。残像の曲尺クリックで再確認も可能です。",
    gesture: "keys",
  },
  "print:ink": {
    title: "⑥-4 指定インクを選んで版に載せる",
    desc: "お客様指定のインク色を選び、「インクを載せてアームを生地に密着させる」を押します。",
    gesture: "click",
  },
  "print:squeegee": {
    title: "⑥-5 スキージを上から下へ一定速度で引く",
    desc: "版の上端から下端へ、一定のスピードでまっすぐ下にドラッグしてインクを生地へ刷り込みます。",
    gesture: "drag_down",
  },
  "print:dry": {
    title: "⑥-6 インク種別・厚みに合う乾燥機を選ぶ",
    desc: "水性インク→ドライヤー、油性×薄手〜標準→青いコンベアドライヤー、油性×厚手→黒いスタンド式乾燥機を選んで乾燥させます。",
    gesture: "click",
  },
  "cleanup:scrape": {
    title: "⑦-1 ヘラで余剰インクを回収する",
    desc: "版の上を左右にドラッグして、余ったインクをヘラで容器へ回収します。",
    gesture: "drag_side",
  },
  "cleanup:wash": {
    title: "⑦-2 濡れ雑巾で版のインク汚れを拭き取る",
    desc: "版の上をクリック＆ドラッグでまんべんなく擦り、インク汚れを綺麗に落とします。",
    gesture: "drag_side",
  },
  "cleanup:tidy": {
    title: "⑦-3 乾燥ラック収納 & インク容器のフタ閉め",
    desc: "洗った版を乾燥ラックに収納し、インク容器のフタを閉めて片付け完了です。",
    gesture: "click",
  },
  result: {
    title: "⑧ 納品 & スコア保存",
    desc: "完成した3D作品と評価内訳を確認し、Cloudflareにスコアを保存してランキングに記録しましょう！",
    gesture: "click",
  },
};

function renderTutorialGesture(type) {
  if (type === "drag_down") {
    tutGestureStage.innerHTML = `<div class="tut-track-vert"><span class="tut-hand">👆</span></div>`;
  } else if (type === "drag_side") {
    tutGestureStage.innerHTML = `<div class="tut-track-horiz"><span class="tut-hand">👆</span></div>`;
  } else if (type === "keys") {
    tutGestureStage.innerHTML = `
      <div class="tut-keys-demo">
        <div class="key-row"><kbd class="keycap">↑</kbd></div>
        <div class="key-row"><kbd class="keycap">←</kbd><kbd class="keycap">↓</kbd><kbd class="keycap">→</kbd></div>
        <div class="key-sub">矢印 / WASD・Enter確定</div>
      </div>
    `;
  } else {
    tutGestureStage.innerHTML = `<div class="tut-ring"><span class="tut-hand" style="left:22px;top:24px;">👆</span></div>`;
  }
}

let tutorialNeedsReset = false;

function openStageTutorial(fromAutoMode = false) {
  const key = getCurrentStageKey();
  const info = TUTORIAL_GUIDES[key];
  if (!info) return;

  tutorialNeedsReset = !fromAutoMode;
  setGuideHidden(true);
  tutTitle.textContent = info.title;
  tutDesc.textContent = info.desc;
  btnTutFinish.textContent = tutorialNeedsReset ? "OK！リセットして実践する" : "OK！操作を始める";
  renderTutorialGesture(info.gesture);
  tutOverlay.classList.remove("hidden");
}

function resetCurrentStageForPractice() {
  const step = game.step;
  if (step === "vector") renderVectorStep();
  else if (step === "emulsion") {
    if (game.mountSubstep === "mark") {
      game.topMarkCm = null;
      game.bottomMarkCm = null;
      drawFilmMountSubstep();
    } else {
      game.filmOffsetX = 0.32;
      game.filmOffsetY = -0.12;
      game.filmTaped = false;
      drawFilmMountSubstep();
    }
  } else if (step === "exposure") renderExposureStep();
  else if (step === "washout") renderWashoutStep();
  else if (step === "print") {
    if (game.printSubstep === "reg") {
      game.screenRegX = 0.32;
      game.screenRegY = -0.1;
      studio.setScreenRegOffset(game.screenRegX, game.screenRegY);
      drawPrintSubstep();
    } else if (game.printSubstep === "glue") {
      game.gluePct = 0;
      game.glueGrid.fill(0);
      game.glueCovered = 0;
      studio.resetPlatenTexture(0);
      drawPrintSubstep();
    } else if (game.printSubstep === "fabric") {
      game.garmentX = -0.28;
      game.garmentY = 0.18;
      game.fabricTool = "square";
      game.squareChecked = false;
      game.squareX = -0.45;
      game.squareY = -0.35;
      studio.setGarmentOffset(game.garmentX, game.garmentY);
      drawPrintSubstep();
    } else if (game.printSubstep === "squeegee") {
      game.squeegeeMaxV = 0;
      game.squeegeeSamples = [];
      studio.resetGarmentTexture(game.order.garmentColor);
      studio.setSqueegeeProgress(0);
      drawPrintSubstep();
    }
  } else if (step === "cleanup") {
    if (game.cleanupSubstep === "scrape") renderCleanupStep();
    else if (game.cleanupSubstep === "wash") {
      const G = 10;
      game.inkWashGrid = new Uint8Array(G * G).fill(1);
      game.inkWashTotal = G * G;
      game.inkWashRemaining = G * G;
      drawCleanupSubstep();
    }
  }
}

function onStageChanged() {
  const key = getCurrentStageKey();
  if (!key || key === game.lastStageKey) return;
  game.lastStageKey = key;

  // Automatically show guide when advancing to the next stage!
  setGuideHidden(false);

  // In default Tutorial Mode, automatically display on-screen visual aid on each new stage
  if (game.tutorialMode && !game.seenTutorials.has(key) && key !== "quote" && key !== "result") {
    game.seenTutorials.add(key);
    openStageTutorial(true);
  }
}

function updateFlipSquareBtn() {
  const show =
    titleOverlay.classList.contains("hidden") &&
    game.step === "print" &&
    game.printSubstep === "fabric" &&
    game.fabricTool === "square";
  flipSquareGroup.classList.toggle("hidden", !show);

  const showStir =
    titleOverlay.classList.contains("hidden") &&
    game.step === "print" &&
    game.printSubstep === "ink" &&
    game.inkPhase === "stir";
  stirArrowOverlay.classList.toggle("hidden", !showStir);
}

function flipCarpenterSquareX() {
  game.squareFlipped = !game.squareFlipped;
  studio.setSquareFlipped(game.squareFlipped, game.squareFlippedY);
}

function flipCarpenterSquareY() {
  game.squareFlippedY = !game.squareFlippedY;
  studio.setSquareFlipped(game.squareFlipped, game.squareFlippedY);
}

function goToStep(step) {
  stopExposureTimer();
  stopDryerTimer();
  game.step = step;
  game.pointerDown = false;
  studio.setRagUV(0.5, 0.5, false);
  updateStepper(step);
  updateFlipSquareBtn();

  if (step === "quote") renderQuoteStep();
  else if (step === "vector") renderVectorStep();
  else if (step === "emulsion") renderEmulsionStep();
  else if (step === "exposure") renderExposureStep();
  else if (step === "washout") renderWashoutStep();
  else if (step === "print") renderPrintStep();
  else if (step === "cleanup") renderCleanupStep();
  else if (step === "result") renderResultStep();
  onStageChanged();
}

/* ---------------- STEP 1: CLIENT CHAT & QUOTE (20%) ---------------- */

function renderQuoteStep() {
  studio.setStation("overview");
  setHint("");
  const o = game.order;
  let dialogueBonus = null;
  let clientReplyText = "";
  const defaultPlate = 8000;
  const defaultUnit = Math.round((o.idealQuote - defaultPlate) / o.quantity / 50) * 50;

  let plateFee = defaultPlate;
  let unitPrice = defaultUnit;

  function draw() {
    const total = plateFee + unitPrice * o.quantity;
    const estProfit = total - o.materialCost;

    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 1 / 8 • 顧客対応 & 見積もり</div>
      <h2>${o.clientAvatar} ${o.clientName}</h2>
      <div class="chat-bubble">
        <div class="chat-client">依頼メッセージ（${o.inkTypeLabel} / ${o.thicknessLabel}）</div>
        ${o.greeting}
      </div>

      <div class="card-box">
        <div class="meter-label"><strong>① 返信を選んでヒアリング</strong></div>
        <div id="dialogue-choices" style="display:flex;flex-direction:column;gap:6px;"></div>
        ${clientReplyText ? `<div class="chat-bubble" style="border-left:3px solid #22c55e;">${clientReplyText}</div>` : ""}
      </div>

      <div class="card-box">
        <div class="meter-label"><strong>② 簡易見積もりを作成</strong><span>予算目安: ¥${o.budget.toLocaleString()}</span></div>
        <div class="slider-group">
          <div class="meter-label"><span>製版代</span><strong>¥${plateFee.toLocaleString()}</strong></div>
          <input id="q-plate" type="range" min="4000" max="15000" step="500" value="${plateFee}" />
        </div>
        <div class="slider-group">
          <div class="meter-label"><span>1枚あたり印刷単価 (×${o.quantity}枚)</span><strong>¥${unitPrice.toLocaleString()}</strong></div>
          <input id="q-unit" type="range" min="300" max="1800" step="50" value="${unitPrice}" />
        </div>
        <div class="score-grid" style="padding-top:6px;border-top:1px solid rgba(255,255,255,0.1);">
          <span>見積合計</span><strong>¥${total.toLocaleString()}</strong>
          <span>原価（ボディ・資材）</span><span>¥${o.materialCost.toLocaleString()}</span>
          <span>見込み粗利</span><strong style="color:${estProfit > 5000 ? "#86efac" : "#fca5a5"}">¥${estProfit.toLocaleString()}</strong>
        </div>
        <div id="quote-feedback" style="font-size:12px;color:#fde68a;"></div>
        <button class="btn btn-primary btn-full" id="btn-send-quote" ${dialogueBonus === null ? "disabled" : ""}>
          見積もりを提示して受注する
        </button>
      </div>
    `;

    const choiceWrap = panel.querySelector("#dialogue-choices");
    o.dialogueChoices.forEach((c) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-btn" + (dialogueBonus === c.bonus && clientReplyText === c.clientReply ? " selected" : "");
      btn.textContent = c.text;
      btn.addEventListener("click", () => {
        dialogueBonus = c.bonus;
        clientReplyText = c.clientReply;
        draw();
      });
      choiceWrap.appendChild(btn);
    });

    panel.querySelector("#q-plate").addEventListener("input", (e) => {
      plateFee = Number(e.target.value);
      draw();
    });
    panel.querySelector("#q-unit").addEventListener("input", (e) => {
      unitPrice = Number(e.target.value);
      draw();
    });

    panel.querySelector("#btn-send-quote").addEventListener("click", () => {
      const result = evaluateQuote(o, plateFee, unitPrice, dialogueBonus ?? 10);
      const fb = panel.querySelector("#quote-feedback");
      fb.textContent = result.message;
      if (result.accepted) {
        game.scores.quote = result.quoteScore;
        game.profit = result.profit;
        game.totalQuote = result.totalQuote;
        playStepClearEffect("見積り・受注完了！", () => goToStep("vector"));
      }
    });
  }

  draw();
}

/* ---------------- STEP 2: PC CLICK -> PHOTOSHOP-STYLE VECTOR EDITOR ---------------- */

let openPsEditorFn = null;

function renderVectorStep() {
  studio.setStation("desk");

  // Prepare an obviously blurry, low-res raster image vs. razor-sharp vector art
  const blurryCanvas = document.createElement("canvas");
  blurryCanvas.width = ART_SIZE;
  blurryCanvas.height = ART_SIZE;
  const bctx = blurryCanvas.getContext("2d");
  bctx.fillStyle = "#ece9e2";
  bctx.fillRect(0, 0, ART_SIZE, ART_SIZE);
  bctx.save();
  bctx.filter = "blur(6.5px)";
  bctx.globalAlpha = 0.72;
  bctx.drawImage(game.rasterCanvas, 0, 0, ART_SIZE, ART_SIZE);
  bctx.restore();

  const sharpCanvas = document.createElement("canvas");
  sharpCanvas.width = ART_SIZE;
  sharpCanvas.height = ART_SIZE;
  const shCtx = sharpCanvas.getContext("2d", { willReadFrequently: true });
  drawDesignMotif(shCtx, game.order.designId, ART_SIZE);

  // Build 12x12 contour tracking cells from sharpCanvas
  const G = 12;
  const shImg = shCtx.getImageData(0, 0, ART_SIZE, ART_SIZE).data;
  const cells = new Uint8Array(G * G);
  let totalCells = 0;
  let clearedCells = 0;
  const cellPx = ART_SIZE / G;
  for (let gy = 0; gy < G; gy++) {
    for (let gx = 0; gx < G; gx++) {
      let hasArt = false;
      for (let py = 0; py < cellPx && !hasArt; py += 4) {
        for (let px = 0; px < cellPx; px += 4) {
          const x = Math.floor(gx * cellPx + px);
          const y = Math.floor(gy * cellPx + py);
          if (shImg[(y * ART_SIZE + x) * 4 + 3] > 100) {
            hasArt = true;
            break;
          }
        }
      }
      if (hasArt) {
        cells[gy * G + gx] = 1;
        totalCells++;
      }
    }
  }

  // Mask canvas storing revealed sharp-vector regions
  const revealMask = document.createElement("canvas");
  revealMask.width = ART_SIZE;
  revealMask.height = ART_SIZE;
  const maskCtx = revealMask.getContext("2d");

  const tempSharp = document.createElement("canvas");
  tempSharp.width = ART_SIZE;
  tempSharp.height = ART_SIZE;
  const tsCtx = tempSharp.getContext("2d");

  // Show blurry design on the 3D PC monitor initially
  studio.updateFilmCanvas(blurryCanvas, true);
  setHint("3Dデスク上のPC画面（デザイン）をクリックして、ぼやけた輪郭を鮮明にベクター化しよう！");

  let sharpnessPct = 0;
  let regMarks = false;
  let editorCommitted = false;
  const ripples = []; // { x, y, born }

  function buildFinalStencil() {
    const out = document.createElement("canvas");
    out.width = ART_SIZE;
    out.height = ART_SIZE;
    const octx = out.getContext("2d");
    octx.drawImage(sharpCanvas, 0, 0);
    if (regMarks) drawCenterRegistrationMarks(octx, ART_SIZE);
    game.stencilCanvas = out;
    game.printableStencil = buildPrintableStencil(out);
  }

  function drawPanel() {
    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 2 / 8 • PCで画像ベクター処理</div>
      <h2>PC上で輪郭を鮮明にベクター化</h2>
      <p>3Dの<strong>PCモニター上のデザインをクリック</strong>して編集画面を開き、ぼやけた輪郭をクリックでくっきり鮮明なベクターに変換しましょう。</p>

      <div class="card-box">
        <div class="meter-label"><span>作業ステータス</span><strong style="color:${editorCommitted ? "#86efac" : "#fde68a"}">${editorCommitted ? "ベクター化＋トンボ完了" : "PCで編集待ち"}</strong></div>
        <div class="meter-label"><span>輪郭の鮮明化</span><strong>${sharpnessPct}%</strong></div>
        <div class="meter-track"><div class="meter-fill" style="width:${sharpnessPct}%"></div></div>
        <button class="btn btn-uv btn-full" id="btn-open-ps">
          ${editorCommitted ? "Photoshop風エディタで確認する" : "PCでPhotoshop風エディタを開く"}
        </button>
      </div>

      <button class="btn btn-primary btn-full" id="btn-export-film" ${editorCommitted ? "" : "disabled"}>
        ${editorCommitted ? "フィルム出力して製版へ進む" : "PCで輪郭の鮮明化＆トンボ打ちを完了してください"}
      </button>
    `;

    panel.querySelector("#btn-open-ps").addEventListener("click", openPsEditor);
    panel.querySelector("#btn-export-film").addEventListener("click", () => {
      playStepClearEffect("ベクター版下出力完了！", () => goToStep("emulsion"));
    });
  }

  function openPsEditor() {
    psModal.classList.remove("hidden");
    const psCanvas = document.getElementById("ps-canvas");
    const psCtx = psCanvas.getContext("2d");
    const valVq = document.getElementById("ps-val-vq");
    const barVq = document.getElementById("ps-bar-vq");
    const badge = document.getElementById("ps-click-badge");
    const btnTombo = document.getElementById("ps-btn-tombo");
    const btnApply = document.getElementById("ps-btn-apply");
    const btnClose = document.getElementById("ps-btn-close");
    const docTitle = document.getElementById("ps-doc-title");

    docTitle.textContent = `${game.order.designId}_artwork.psd @ 100%`;

    function sharpenAt(x, y) {
      // Paint reveal circle into mask
      maskCtx.fillStyle = "#ffffff";
      maskCtx.beginPath();
      maskCtx.arc(x, y, 92, 0, Math.PI * 2);
      maskCtx.fill();

      // Mark contour cells inside radius
      const rCells = 2.35;
      const gxC = (x / ART_SIZE) * G;
      const gyC = (y / ART_SIZE) * G;
      for (let gy = 0; gy < G; gy++) {
        for (let gx = 0; gx < G; gx++) {
          const idx = gy * G + gx;
          if (cells[idx] === 1 && Math.hypot(gx + 0.5 - gxC, gy + 0.5 - gyC) <= rCells) {
            cells[idx] = 2;
            clearedCells++;
          }
        }
      }

      const rawPct = totalCells > 0 ? Math.round((clearedCells / totalCells) * 100) : 100;
      if (rawPct >= 90) {
        // Snap remaining tiny fragments cleanly to 100%
        sharpnessPct = 100;
        maskCtx.fillStyle = "#ffffff";
        maskCtx.fillRect(0, 0, ART_SIZE, ART_SIZE);
      } else {
        sharpnessPct = rawPct;
      }

      ripples.push({ x, y, born: performance.now() });
      game.scores.vector = Math.min(100, Math.round(sharpnessPct * 0.85 + (regMarks ? 15 : 0)));
      renderPsCanvas();
    }

    function renderPsCanvas() {
      psCtx.clearRect(0, 0, ART_SIZE, ART_SIZE);

      // 1) Blurry raster background
      psCtx.drawImage(blurryCanvas, 0, 0, ART_SIZE, ART_SIZE);

      // 2) Crisp pure-white + razor-sharp black vector layer masked by revealMask
      tsCtx.clearRect(0, 0, ART_SIZE, ART_SIZE);
      tsCtx.fillStyle = "#ffffff";
      tsCtx.fillRect(0, 0, ART_SIZE, ART_SIZE);
      tsCtx.drawImage(sharpCanvas, 0, 0, ART_SIZE, ART_SIZE);
      tsCtx.globalCompositeOperation = "destination-in";
      tsCtx.drawImage(revealMask, 0, 0, ART_SIZE, ART_SIZE);
      tsCtx.globalCompositeOperation = "source-over";
      psCtx.drawImage(tempSharp, 0, 0, ART_SIZE, ART_SIZE);

      // 3) Subtle guide dots on still-blurry contour zones so user immediately sees where to click
      if (sharpnessPct < 100) {
        psCtx.save();
        psCtx.strokeStyle = "rgba(49, 168, 255, 0.72)";
        psCtx.fillStyle = "rgba(49, 168, 255, 0.14)";
        psCtx.lineWidth = 2;
        let shown = 0;
        for (let gy = 0; gy < G && shown < 6; gy += 2) {
          for (let gx = 0; gx < G && shown < 6; gx += 2) {
            if (cells[gy * G + gx] === 1) {
              const cx = (gx + 0.5) * cellPx;
              const cy = (gy + 0.5) * cellPx;
              psCtx.beginPath();
              psCtx.arc(cx, cy, 14, 0, Math.PI * 2);
              psCtx.fill();
              psCtx.stroke();
              shown++;
            }
          }
        }
        psCtx.restore();
      }

      // 4) Cyan vector-path ripple + anchor nodes on recent clicks
      const now = performance.now();
      let hasActiveRipples = false;
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        const age = (now - rp.born) / 420;
        if (age >= 1) {
          ripples.splice(i, 1);
          continue;
        }
        hasActiveRipples = true;
        const r = 24 + age * 72;
        psCtx.save();
        psCtx.strokeStyle = `rgba(49, 168, 255, ${(1 - age).toFixed(2)})`;
        psCtx.lineWidth = 3;
        psCtx.beginPath();
        psCtx.arc(rp.x, rp.y, r, 0, Math.PI * 2);
        psCtx.stroke();

        // 4 small Photoshop anchor-point squares around the ring
        psCtx.fillStyle = `rgba(255, 255, 255, ${(1 - age).toFixed(2)})`;
        for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
          psCtx.fillRect(rp.x + dx - 4, rp.y + dy - 4, 8, 8);
          psCtx.strokeRect(rp.x + dx - 4, rp.y + dy - 4, 8, 8);
        }
        psCtx.restore();
      }

      // 5) Top/Bottom registration marks (トンボ)
      if (regMarks) {
        drawCenterRegistrationMarks(psCtx, ART_SIZE);
      }

      // Update UI indicators
      valVq.textContent = `${sharpnessPct}%`;
      barVq.style.width = `${sharpnessPct}%`;

      if (sharpnessPct < 100) {
        badge.classList.remove("hidden");
        badge.textContent = "青い丸のぼやけた輪郭をクリックして鮮明にしよう！";
      } else if (!regMarks) {
        badge.classList.remove("hidden");
        badge.textContent = "くっきりベクター化完了！右の「トンボを打つ」を押そう";
      } else {
        badge.classList.add("hidden");
      }

      btnTombo.className = regMarks ? "btn btn-ok btn-full" : "btn btn-ghost btn-full";
      btnTombo.textContent = regMarks ? "✓ 上下中央トンボ配置済み" : "✚ 上下中央にトンボを打つ";

      const ready = sharpnessPct >= 100 && regMarks;
      btnApply.disabled = !ready;
      btnApply.textContent = ready
        ? "ベクター版下を確定して閉じる"
        : sharpnessPct < 100
          ? `輪郭をすべて鮮明にしよう (${sharpnessPct}%)`
          : "上下中央トンボを打ってから確定";

      if (hasActiveRipples && !psModal.classList.contains("hidden")) {
        requestAnimationFrame(renderPsCanvas);
      }
    }

    let psDragging = false;
    function canvasCoords(e) {
      const rect = psCanvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * ART_SIZE,
        y: ((e.clientY - rect.top) / rect.height) * ART_SIZE,
      };
    }

    psCanvas.onpointerdown = (e) => {
      psDragging = true;
      const { x, y } = canvasCoords(e);
      sharpenAt(x, y);
    };
    psCanvas.onpointermove = (e) => {
      if (!psDragging) return;
      const { x, y } = canvasCoords(e);
      sharpenAt(x, y);
    };
    window.addEventListener("pointerup", () => {
      psDragging = false;
    });

    btnTombo.onclick = () => {
      regMarks = true;
      game.scores.vector = Math.min(100, Math.round(sharpnessPct * 0.85 + 15));
      renderPsCanvas();
    };

    psModal.querySelectorAll(".ps-tool").forEach((toolBtn) => {
      toolBtn.onclick = () => {
        psModal.querySelectorAll(".ps-tool").forEach((b) => b.classList.remove("active"));
        toolBtn.classList.add("active");
        if (toolBtn.dataset.tool === "tombo") {
          regMarks = true;
          game.scores.vector = Math.min(100, Math.round(sharpnessPct * 0.85 + 15));
          renderPsCanvas();
        }
      };
    });

    btnApply.onclick = () => {
      editorCommitted = true;
      buildFinalStencil();
      studio.updateFilmCanvas(game.stencilCanvas, true);
      psModal.classList.add("hidden");
      drawPanel();
    };

    btnClose.onclick = () => {
      psModal.classList.add("hidden");
      drawPanel();
    };

    renderPsCanvas();
  }

  openPsEditorFn = openPsEditor;
  drawPanel();
}

/* ---------------- STEP 3: 22.5cm MARKER & FILM MOUNTING (NO EMULSION COATING) ---------------- */

function renderEmulsionStep() {
  game.mountSubstep = "mark";
  game.topMarkCm = null;
  game.bottomMarkCm = null;
  game.filmOffsetX = (Math.random() > 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.18);
  game.filmOffsetY = (Math.random() > 0.5 ? 1 : -1) * 0.14;
  game.filmTaped = false;

  studio.resetMeshTexture("coated");
  studio.updateMountFilmTexture(game.stencilCanvas);
  studio.setMountFilmState({ visible: false });
  studio.drawFrameEdgeMarks({ showRuler: true, topCm: null, bottomCm: null });

  drawFilmMountSubstep();
}

function drawFilmMountSubstep() {
  onStageChanged();
  if (game.mountSubstep === "mark") {
    studio.setStation("film_mark");
    studio.drawFrameEdgeMarks({ showRuler: true, topCm: game.topMarkCm, bottomCm: game.bottomMarkCm });
    studio.setMountFilmState({ visible: false });
    setHint("版の上下の木枠フチ中央（22.5cmの赤い目盛り）をクリックして、マジックで印をつけよう！");

    const topDone = game.topMarkCm !== null;
    const botDone = game.bottomMarkCm !== null;
    const bothDone = topDone && botDone;

    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 3 / 8 • 製版① フチ中央（22.5cm）印つけ</div>
      <h2>上下フチの中央にマジックで印をつけよう</h2>
      <p>感光乳剤は塗布済みの版を使います。版の上下の木枠フチ中央（<strong>22.5cm</strong>）をクリックして、黒マジックで位置合わせの印をつけてください。</p>

      <div class="card-box">
        <div class="meter-label">
          <span>上のフチ（目標 22.5cm）</span>
          <strong style="color:${topDone ? "#86efac" : "#fde68a"}">${topDone ? `✓ ${game.topMarkCm.toFixed(1)} cm` : "未記入（上フチをクリック）"}</strong>
        </div>
        <div class="meter-label">
          <span>下のフチ（目標 22.5cm）</span>
          <strong style="color:${botDone ? "#86efac" : "#fde68a"}">${botDone ? `✓ ${game.bottomMarkCm.toFixed(1)} cm` : "未記入（下フチをクリック）"}</strong>
        </div>
      </div>

      <button class="btn btn-primary btn-full" id="btn-to-film-tape" ${bothDone ? "" : "disabled"}>
        ${bothDone ? "印つけ完了！フィルムを載せてトンボ合わせへ" : "上下両方のフチにマジックで印をつけてください"}
      </button>
    `;

    panel.querySelector("#btn-to-film-tape").addEventListener("click", () => {
      playStepClearEffect("22.5cm マジック印つけ完了！", () => {
        game.mountSubstep = "tape";
        drawFilmMountSubstep();
      });
    });
  } else {
    studio.setStation("film_tape");
    studio.drawFrameEdgeMarks({ showRuler: false, topCm: game.topMarkCm, bottomCm: game.bottomMarkCm });
    studio.setMountFilmState({
      visible: true,
      offsetX: game.filmOffsetX,
      offsetY: game.filmOffsetY,
      taped: game.filmTaped,
    });
    setHint("ドラッグ または 矢印/WASDキーでフィルムを動かし、上下のマジック印とトンボの縦線を一直線に合わせて貼ろう");

    const targetX = (((game.topMarkCm ?? 22.5) + (game.bottomMarkCm ?? 22.5)) / 2 - 22.5) / 8;
    const errXmm = Math.round(Math.abs(game.filmOffsetX - targetX) * 32);
    const errYmm = Math.round(Math.abs(game.filmOffsetY) * 24);
    const alignScore = Math.max(40, Math.min(100, 100 - errXmm * 4 - errYmm * 2));

    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 3 / 8 • 製版② フィルム貼り付け</div>
      <h2>マジック印にトンボ縦線を合わせて貼ろう</h2>
      <p>上下の木枠につけた<strong>黒マジックの印</strong>と、フィルムの<strong>トンボの縦線</strong>が一直線に合うようキーボードで位置合わせし、テープで貼り付けます。</p>

      <div class="card-box">
        <div class="meter-label"><span>マジック印とのズレ</span><strong id="mount-readout">左右 ${errXmm}mm / 上下 ${errYmm}mm（精度 ${alignScore}%）</strong></div>
        <div class="key-guide" aria-label="キーボード操作ガイド">
          <div class="key-row"><kbd class="keycap" data-key="up">↑</kbd></div>
          <div class="key-row">
            <kbd class="keycap" data-key="left">←</kbd>
            <kbd class="keycap" data-key="down">↓</kbd>
            <kbd class="keycap" data-key="right">→</kbd>
          </div>
          <div class="key-sub">ドラッグ / 矢印・WASD で移動・Shift併用で微調整・Enterでテープ貼り付け</div>
        </div>
      </div>

      <button class="btn btn-primary btn-full" id="btn-tape-film">
        ${game.filmTaped ? "貼り付け済み！UV露光機へ進む" : "テープでフィルムを貼り付けてUV露光へ (Enter)"}
      </button>
    `;

    panel.querySelector("#btn-tape-film").addEventListener("click", confirmFilmMount);
    updateMiniStatus();
  }
}

function confirmFilmMount() {
  if (game.filmTaped) {
    goToStep("exposure");
    return;
  }
  const topErr = Math.abs((game.topMarkCm ?? 22.5) - 22.5);
  const botErr = Math.abs((game.bottomMarkCm ?? 22.5) - 22.5);
  const markScore = Math.max(45, Math.min(100, Math.round(100 - (topErr + botErr) * 18)));

  const targetX = (((game.topMarkCm ?? 22.5) + (game.bottomMarkCm ?? 22.5)) / 2 - 22.5) / 8;
  const errXmm = Math.round(Math.abs(game.filmOffsetX - targetX) * 32);
  const errYmm = Math.round(Math.abs(game.filmOffsetY) * 24);
  const alignScore = Math.max(40, Math.min(100, 100 - errXmm * 4 - errYmm * 2));

  game.scores.emulsion = Math.round(markScore * 0.45 + alignScore * 0.55);
  game.filmTaped = true;
  studio.setMountFilmState({
    visible: true,
    offsetX: game.filmOffsetX,
    offsetY: game.filmOffsetY,
    taped: true,
  });
  playStepClearEffect("フィルム貼り付け完了！", () => goToStep("exposure"));
}

/* ---------------- STEP 4: UV EXPOSURE ---------------- */

function stopExposureTimer() {
  if (game.exposureTimerId) {
    clearInterval(game.exposureTimerId);
    game.exposureTimerId = null;
  }
  game.exposureRunning = false;
  studio.state.uvIntensity = 0;
  studio.state.lidClosed = false;
}

let handleExposureWeightClickFn = null;

function renderExposureStep() {
  studio.setStation("exposure_weights");
  studio.resetMeshTexture("coated");
  studio.updateMountFilmTexture(game.stencilCanvas);
  studio.setMountFilmState({ visible: true, offsetX: 0, offsetY: 0, taped: true });
  studio.setExposureWeights({ sponge: false, ironPlate: false, waterTank: false }, true);

  const startSec = 88.0;
  const targetSec = 92.0;
  const maxSec = 96.0;
  const spanSec = maxSec - startSec; // 8.0s window (88.0s -> 96.0s)
  const sweetLeft = ((targetSec - 0.6 - startSec) / spanSec) * 100;
  const sweetWidth = (1.2 / spanSec) * 100;

  let hasSponge = false;
  let hasIron = false;
  let hasTank = false;
  let finished = false;
  let resultMsg = "";

  game.exposureSec = startSec;
  game.exposureRunning = false;

  function placeWeight(key) {
    if (key === "sponge" && !hasSponge) {
      hasSponge = true;
    } else if (key === "ironPlate" && hasSponge && !hasIron) {
      hasIron = true;
    } else if (key === "waterTank" && hasIron && !hasTank) {
      hasTank = true;
    } else {
      return;
    }
    studio.setExposureWeights({ sponge: hasSponge, ironPlate: hasIron, waterTank: hasTank }, false);
    if (hasSponge && hasIron && hasTank) {
      setTimeout(() => {
        if (game.step === "exposure") studio.setStation("exposure");
      }, 600);
    }
    drawExposureUI();
  }

  handleExposureWeightClickFn = placeWeight;

  function drawExposureUI() {
    const allWeightsPlaced = hasSponge && hasIron && hasTank;

    if (!allWeightsPlaced) {
      studio.setStation("exposure_weights");
      setHint("机の下にある①スポンジ → ②おもりの鉄板 → ③水の入ったポリタンクをクリック（またはボタン）で順に取り出して版の上に置こう！");
      panel.innerHTML = `
        <div class="panel-eyebrow">STEP 4 / 8 • 製版③ 机の下から重しをセット</div>
        <h2>机の下から取り出して版の上に置こう</h2>
        <p>机の下に置いてある<strong>①スポンジ → ②おもりの鉄板 → ③水の入ったポリタンク</strong>をクリック（または下のボタン）で順に取り出して版の上に載せてください。</p>

        <div class="card-box">
          <button class="btn ${hasSponge ? "btn-ok" : "btn-primary"} btn-full" id="btn-w-sponge" ${hasSponge ? "disabled" : ""}>
            ${hasSponge ? "✓ ① スポンジを机の下から取り出して置いた" : "① 机の下からスポンジを取り出して置く"}
          </button>
          <button class="btn ${hasIron ? "btn-ok" : hasSponge ? "btn-primary" : "btn-ghost"} btn-full" id="btn-w-iron" ${!hasSponge || hasIron ? "disabled" : ""}>
            ${hasIron ? "✓ ② おもりの鉄板を机の下から取り出して置いた" : "② 机の下からおもりの鉄板を取り出して置く"}
          </button>
          <button class="btn ${hasTank ? "btn-ok" : hasIron ? "btn-primary" : "btn-ghost"} btn-full" id="btn-w-tank" ${!hasIron || hasTank ? "disabled" : ""}>
            ${hasTank ? "✓ ③ 水の入ったポリタンクを置いた" : "③ 机の下から水入りポリタンクを取り出して置く"}
          </button>
        </div>
      `;

      panel.querySelector("#btn-w-sponge").addEventListener("click", () => placeWeight("sponge"));
      panel.querySelector("#btn-w-iron").addEventListener("click", () => placeWeight("ironPlate"));
      panel.querySelector("#btn-w-tank").addEventListener("click", () => placeWeight("waterTank"));
      return;
    }

    setHint("88.0秒から露光開始！緑ゾーン（92.0秒）を狙ってストップしよう！");
    const pct = Math.min(100, Math.max(0, ((game.exposureSec - startSec) / spanSec) * 100));

    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 4 / 8 • 製版③ UV露光</div>
      <h2>適正時間でUV露光しよう</h2>
      <p>スポンジ・鉄板・ポリタンクで密着完了！<strong>88.0秒</strong>からカウントが始まるので、<strong>92.0秒前後（緑ゾーン）</strong>で露光を止めてください。</p>

      <div class="card-box">
        <div class="meter-label"><span>露光タイマー</span><strong id="exp-sec">${game.exposureSec.toFixed(1)} 秒</strong></div>
        <div class="meter-track">
          <div class="meter-sweetspot" style="left:${sweetLeft}%;width:${sweetWidth}%;"></div>
          <div class="meter-fill" id="bar-exp" style="width:${pct}%;background:#8b5cf6;"></div>
        </div>
        <div id="exp-result" style="font-size:12px;color:#fde68a;">${resultMsg}</div>
      </div>

      <button class="btn ${game.exposureRunning ? "btn-primary" : "btn-uv"} btn-full ${finished ? "hidden" : ""}" id="btn-exp-toggle">
        ${game.exposureRunning ? "ここでUV露光をストップ！" : "UV露光スタート (88.0秒〜)"}
      </button>
      <button class="btn btn-primary btn-full ${finished ? "" : "hidden"}" id="btn-to-washout">濡れ雑巾での現像作業へ進む</button>
    `;

    const btnToggle = panel.querySelector("#btn-exp-toggle");
    const btnNext = panel.querySelector("#btn-to-washout");

    btnToggle.addEventListener("click", () => {
      if (!game.exposureRunning) {
        game.exposureRunning = true;
        game.exposureSec = startSec;
        studio.state.lidClosed = false;
        studio.state.uvIntensity = 1;
        btnToggle.textContent = "ここでUV露光をストップ！";
        btnToggle.className = "btn btn-primary btn-full";

        game.exposureTimerId = setInterval(() => {
          game.exposureSec += 0.05;
          const p = Math.min(100, ((game.exposureSec - startSec) / spanSec) * 100);
          const secEl = panel.querySelector("#exp-sec");
          if (secEl) {
            secEl.textContent = `${game.exposureSec.toFixed(1)} 秒`;
            panel.querySelector("#bar-exp").style.width = `${p}%`;
          }
          if (game.exposureSec >= maxSec) finishExposure();
        }, 50);
      } else {
        finishExposure();
      }
    });

    btnNext.addEventListener("click", () => {
      playStepClearEffect("UV露光完了！", () => goToStep("washout"));
    });
  }

  function finishExposure() {
    stopExposureTimer();
    finished = true;
    const diff = Math.abs(game.exposureSec - targetSec);
    const score = Math.max(35, Math.min(100, Math.round(100 - diff * 28)));
    game.scores.exposure = score;

    if (diff <= 0.6) {
      resultMsg = `パーフェクト露光！（${game.exposureSec.toFixed(1)}秒 / スコア ${score}点）`;
    } else if (game.exposureSec < targetSec) {
      resultMsg = `やや露光不足（${game.exposureSec.toFixed(1)}秒 / スコア ${score}点）`;
    } else {
      resultMsg = `やや露光オーバー（${game.exposureSec.toFixed(1)}秒 / スコア ${score}点）`;
    }
    drawExposureUI();
  }

  drawExposureUI();
}

/* ---------------- STEP 5: WET-RAG RUBBING WASHOUT (NO WATER JET!) ---------------- */

function renderWashoutStep() {
  studio.setStation("washout");
  studio.resetMeshTexture("coated");

  // Faint latent image of stencil + tombo so player sees where to rub
  const mctx = studio.meshCanvas.getContext("2d");
  mctx.save();
  mctx.globalAlpha = 0.28;
  mctx.drawImage(game.stencilCanvas, 0, 0, ART_SIZE, ART_SIZE);
  mctx.restore();
  studio.refreshMeshTexture();

  const G = 16;
  const sctx = game.stencilCanvas.getContext("2d", { willReadFrequently: true });
  const img = sctx.getImageData(0, 0, ART_SIZE, ART_SIZE).data;
  game.washMask = new Uint8Array(G * G);
  game.washTargetCells = 0;
  game.washClearedCells = 0;

  const cellPx = ART_SIZE / G;
  for (let gy = 0; gy < G; gy++) {
    for (let gx = 0; gx < G; gx++) {
      let hasInk = false;
      for (let py = 0; py < cellPx && !hasInk; py += 4) {
        for (let px = 0; px < cellPx; px += 4) {
          const x = Math.floor(gx * cellPx + px);
          const y = Math.floor(gy * cellPx + py);
          if (img[(y * ART_SIZE + x) * 4 + 3] > 120) {
            hasInk = true;
            break;
          }
        }
      }
      if (hasInk) {
        game.washMask[gy * G + gx] = 1;
        game.washTargetCells++;
      }
    }
  }

  setHint("水を含ませた雑巾で3Dの版をゴシゴシ擦って、絵柄と上下トンボを洗い落とそう！");

  panel.innerHTML = `
    <div class="panel-eyebrow">STEP 5 / 8 • 製版③ 濡れ雑巾で洗い落とし</div>
    <h2>濡れ雑巾で乳剤を擦り落とそう</h2>
    <p>工房では水流を使えないため、バケツの水を含ませた<strong>濡れ雑巾</strong>で版の上を<strong>クリック＆ドラッグ</strong>して優しく擦り、絵柄と上下トンボの未露光乳剤を洗い落とします。</p>

    <div class="card-box">
      <div class="meter-label"><span>洗い落とし進捗</span><strong id="wo-pct">0%</strong></div>
      <div class="meter-track"><div class="meter-fill" id="bar-wo"></div></div>
    </div>

    <button class="btn btn-primary btn-full" id="btn-to-print" disabled>版を乾かして回転台へセットする</button>
  `;

  panel.querySelector("#btn-to-print").addEventListener("click", () => {
    playStepClearEffect("現像・シルク版完成！", () => goToStep("print"));
  });
}

function handleWetRagWashout(hit) {
  studio.setRagUV(hit.u, hit.v, true);

  const mctx = studio.meshCanvas.getContext("2d");
  const cx = hit.u * ART_SIZE;
  const cy = hit.v * ART_SIZE;
  const radius = 56;

  mctx.save();
  mctx.beginPath();
  mctx.arc(cx, cy, radius, 0, Math.PI * 2);
  mctx.clip();
  mctx.globalCompositeOperation = "destination-out";
  mctx.drawImage(game.stencilCanvas, 0, 0, ART_SIZE, ART_SIZE);
  mctx.restore();

  mctx.save();
  mctx.globalCompositeOperation = "destination-over";
  mctx.fillStyle = "rgba(245, 246, 240, 0.22)";
  mctx.fillRect(0, 0, ART_SIZE, ART_SIZE);
  mctx.restore();
  studio.refreshMeshTexture();

  const G = 16;
  const rCells = 2.0;
  const gxCenter = hit.u * G;
  const gyCenter = hit.v * G;
  for (let gy = 0; gy < G; gy++) {
    for (let gx = 0; gx < G; gx++) {
      const idx = gy * G + gx;
      if (game.washMask[idx] === 1 && Math.hypot(gx + 0.5 - gxCenter, gy + 0.5 - gyCenter) <= rCells) {
        game.washMask[idx] = 2;
        game.washClearedCells++;
      }
    }
  }

  const pct = game.washTargetCells > 0 ? Math.min(100, Math.round((game.washClearedCells / game.washTargetCells) * 100)) : 100;
  game.scores.washout = pct;
  const pctEl = panel.querySelector("#wo-pct");
  if (pctEl) {
    pctEl.textContent = `${pct}%`;
    panel.querySelector("#bar-wo").style.width = `${pct}%`;
    if (pct >= 88) {
      panel.querySelector("#btn-to-print").disabled = false;
    }
  }
}

/* ---------------- STEP 6: PAT ROTARY PRESS PRINTING ---------------- */
// Sequence: reg (黒縦線×トンボ) -> glue (スプレー糊) -> fabric (被せ＆曲尺) -> ink -> squeegee -> dry (乾燥機選択)

function renderPrintStep() {
  game.printSubstep = "reg";
  // Start screen slightly off-center horizontally so player aligns tombo to the black vertical platen line!
  game.screenRegX = (Math.random() > 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.2);
  game.screenRegY = (Math.random() > 0.5 ? 1 : -1) * 0.12;
  game.gluePct = 0;
  game.glueGrid.fill(0);
  game.glueCovered = 0;
  game.garmentX = (Math.random() > 0.5 ? 1 : -1) * (0.26 + Math.random() * 0.18);
  game.garmentY = (Math.random() > 0.5 ? 1 : -1) * (0.22 + Math.random() * 0.16);
  game.selectedInkId = INK_PALETTE[0].id;
  game.printedCount = 0;
  game.printQualityList = [];
  game.selectedDryerId = null;

  studio.setGarmentOnPlaten(false);
  studio.resetPlatenTexture(0);
  studio.setScreenRegOffset(game.screenRegX, game.screenRegY);
  studio.setScreenArmDown(true);
  studio.setInkBead(false, 1);

  drawPrintSubstep();
}

function drawPrintSubstep() {
  const o = game.order;
  updateFlipSquareBtn();
  onStageChanged();

  if (game.printSubstep === "reg") {
    studio.setStation("press_reg");
    studio.setScreenArmDown(true);
    setHint("ドラッグ または 矢印/WASDキーで版を動かし、プラテン黒縦線と上下トンボを合わせよう");

    const errXmm = Math.round(Math.abs(game.screenRegX) * 32);
    const errYmm = Math.round(Math.abs(game.screenRegY) * 24);
    const regScore = Math.max(40, Math.min(100, 100 - errXmm * 4 - errYmm * 2));

    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 6 / 8 • 印刷① 回転台 版の位置合わせ</div>
      <h2>プラテン黒縦線 × トンボ合わせ</h2>
      <p>PAT回転台の白いプラテン中央に入っている<strong>黒い縦線</strong>と、版の上下中央に打った<strong>トンボ</strong>が重なるよう<strong>キーボード操作</strong>で調整します。</p>

      <div class="card-box">
        <div class="meter-label"><span>中心線とのズレ</span><strong id="reg-readout">左右 ${errXmm}mm / 上下 ${errYmm}mm（精度 ${regScore}%）</strong></div>
        <div class="key-guide" aria-label="キーボード操作ガイド">
          <div class="key-row"><kbd class="keycap" data-key="up">↑</kbd></div>
          <div class="key-row">
            <kbd class="keycap" data-key="left">←</kbd>
            <kbd class="keycap" data-key="down">↓</kbd>
            <kbd class="keycap" data-key="right">→</kbd>
          </div>
          <div class="key-sub">ドラッグ / 矢印・WASD で移動・Shift併用で微調整・Enterで確定</div>
        </div>
      </div>

      <button class="btn btn-primary btn-full" id="btn-reg-lock">クランプ固定！アームを上げて糊付けへ (Enter)</button>
    `;

    panel.querySelector("#btn-reg-lock").addEventListener("click", confirmScreenReg);
    updateMiniStatus();
  } else if (game.printSubstep === "glue") {
    studio.setStation("press_glue");
    studio.setScreenArmDown(false);
    studio.setSprayMist(false);
    setHint("腕で斜めに持ったスプレー糊をドラッグで動かして、プラテン全体の80%以上に吹きかけよう！");

    const pct = Math.round(game.gluePct);
    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 6 / 8 • 印刷② スプレー糊塗布</div>
      <h2>プラテンにスプレー糊をかけよう</h2>
      <p>斜めに持ったスプレー缶を<strong>クリック＆ドラッグ</strong>して、白いプラテン全体にまんべんなく糊を吹きかけます。<strong>全体の80%以上</strong>に糊付けするとクリアです。</p>

      <div class="card-box">
        <div class="meter-label"><span>プラテン糊付けカバー率（目標 80%以上）</span><strong id="gl-pct">${pct}%</strong></div>
        <div class="meter-track">
          <div class="meter-sweetspot" style="left:80%;width:20%;"></div>
          <div class="meter-fill" id="bar-gl" style="width:${pct}%"></div>
        </div>
      </div>

      <button class="btn btn-primary btn-full" id="btn-glue-done" ${pct < 80 ? "disabled" : ""}>
        ${pct >= 80 ? "糊付け完了！生地をプラテンに被せて曲尺調整へ" : `プラテン全体の80%以上に糊付けしてください (${pct}%)`}
      </button>
    `;

    panel.querySelector("#btn-glue-done").addEventListener("click", () => {
      studio.setSprayMist(false);
      playStepClearEffect("スプレー糊塗布完了！", () => {
        studio.setGarmentOnPlaten(true);
        studio.setGarmentOffset(game.garmentX, game.garmentY);
        game.fabricTool = "square";
        game.squareChecked = false;
        game.squareX = -0.45;
        game.squareY = -0.35;
        game.printSubstep = "fabric";
        drawPrintSubstep();
      });
    });
  } else if (game.printSubstep === "fabric") {
    studio.setStation("press_fabric");
    studio.setScreenArmDown(false);
    studio.setFabricToolMode(game.fabricTool);
    if (game.fabricTool === "square") {
      studio.setSquareOffset(game.squareX, game.squareY);
      studio.setSquareFlipped(game.squareFlipped, game.squareFlippedY);
    }

    const errXmm = Math.round(game.garmentX * 28);
    const errYmm = Math.round(game.garmentY * 28);
    const errMm = Math.round(Math.hypot(game.garmentX, game.garmentY) * 28);
    const alignScore = Math.max(40, Math.min(100, 100 - errMm * 3));

    const statusText = !game.squareChecked
      ? "まず曲尺を生地に当ててズレを確認しよう"
      : errMm <= 2
        ? `✓ ズレなし！ぴったり揃っています（精度 ${alignScore}%）`
        : `ズレ検出: 左右 ${errXmm >= 0 ? "+" : ""}${errXmm}mm / 上下 ${errYmm >= 0 ? "+" : ""}${errYmm}mm（精度 ${alignScore}%）`;

    setHint(
      game.fabricTool === "square"
        ? "曲尺を手で持ってドラッグ（または矢印/WASD）し、生地がズレていないか確認しよう（Spaceで生地持ちへ切替）"
        : "生地を両手で持ってドラッグ（または矢印/WASD）し、ズレを直そう（Spaceで曲尺へ切替 / Enter確定）"
    );

    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 6 / 8 • 印刷③ 曲尺確認 & 生地合わせ</div>
      <h2>曲尺で確認 → ズレていれば生地を手で動かそう</h2>
      <p><strong>曲尺（さしがね）</strong>を手で持って生地に当ててズレを確認し、ズレていた場合は<strong>生地を手で持って</strong>中央へ揃えます。</p>

      <div class="card-box">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <button class="btn ${game.fabricTool === "square" ? "btn-primary" : "btn-ghost"}" id="btn-mode-square" type="button">📐 曲尺を手で持つ</button>
          <button class="btn ${game.fabricTool === "fabric" ? "btn-primary" : "btn-ghost"}" id="btn-mode-fabric" type="button">✋ 生地を手で持つ</button>
        </div>
        <div class="meter-label"><span>確認結果</span><strong id="fabric-readout" style="color:${game.squareChecked && errMm <= 2 ? "#86efac" : "#fde68a"}">${statusText}</strong></div>
        <div class="key-guide" aria-label="キーボード操作ガイド">
          <div class="key-row"><kbd class="keycap" data-key="up">↑</kbd></div>
          <div class="key-row">
            <kbd class="keycap" data-key="left">←</kbd>
            <kbd class="keycap" data-key="down">↓</kbd>
            <kbd class="keycap" data-key="right">→</kbd>
          </div>
          <div class="key-sub">ドラッグ / 矢印・WASD で移動 • Space で「曲尺 ⇄ 生地」切替 • Enter で確定</div>
        </div>
      </div>

      <button class="btn btn-primary btn-full" id="btn-fabric-ok" ${game.squareChecked ? "" : "disabled"}>
        ${game.squareChecked ? "生地セット完了！インク準備へ (Enter)" : "まず曲尺を動かしてズレを確認してください"}
      </button>
    `;

    panel.querySelector("#btn-mode-square").addEventListener("click", () => {
      game.fabricTool = "square";
      drawPrintSubstep();
    });
    panel.querySelector("#btn-mode-fabric").addEventListener("click", () => {
      game.fabricTool = "fabric";
      drawPrintSubstep();
    });
    panel.querySelector("#btn-fabric-ok").addEventListener("click", confirmFabricAlign);
    updateMiniStatus();
  } else if (game.printSubstep === "ink") {
    studio.setStation("press_ink");
    studio.setScreenArmDown(true); // Arm stays lowered on top of the aligned garment!
    studio.setActiveInkColor(game.activeInkHex);
    studio.setInkBeadSegments(game.inkEdgeSegments);

    if (game.inkPhase === "select") {
      setHint(`アームを下ろした状態でインク準備！既製色または混色で「${o.inkName}」を作ろう`);
      const matchPct = computeColorMatchPct(game.activeInkHex, o.inkColor);

      panel.innerHTML = `
        <div class="panel-eyebrow">STEP 6 / 8 • 印刷④-1 インクの色選び・調合</div>
        <h2>インクを選ぶ / 混ぜて作ろう</h2>
        <p>アームを下ろして版を密着させました。指定色 <strong>${o.inkTypeLabel}・${o.inkName}</strong> を既製色から取るか、複数色を混ぜて調合します。</p>

        <div class="card-box">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <button class="btn ${game.inkMode === "preset" ? "btn-primary" : "btn-ghost"}" id="btn-ink-preset" type="button">既製色を取る</button>
            <button class="btn ${game.inkMode === "mix" ? "btn-primary" : "btn-ghost"}" id="btn-ink-mix" type="button">複数色を混ぜる</button>
          </div>
          <div id="ink-picker-area"></div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.1);font-size:12px;">
            <span style="display:flex;align-items:center;gap:6px;">目標 <i style="display:inline-block;width:16px;height:16px;border-radius:4px;background:${o.inkColor};border:1px solid #fff;"></i></span>
            <span style="display:flex;align-items:center;gap:6px;">現在 <i id="cur-ink-dot" style="display:inline-block;width:16px;height:16px;border-radius:4px;background:${game.activeInkHex};border:1px solid #fff;"></i></span>
            <strong id="ink-match-pct" style="color:${matchPct >= 82 ? "#86efac" : "#fde68a"}">一致度 ${matchPct}%</strong>
          </div>
        </div>

        <button class="btn btn-primary btn-full" id="btn-ink-to-stir">この色でヘラ練り（混ぜる）へ進む</button>
      `;

      const area = panel.querySelector("#ink-picker-area");
      if (game.inkMode === "preset") {
        area.innerHTML = `<div class="swatch-row" id="swatch-row"></div><div id="ink-chosen-label" style="font-size:12px;color:#e5e7eb;margin-top:6px;"></div>`;
        const row = area.querySelector("#swatch-row");
        const lbl = area.querySelector("#ink-chosen-label");
        for (const ink of INK_PALETTE) {
          const sw = document.createElement("button");
          sw.type = "button";
          sw.className = "swatch" + (game.selectedInkId === ink.id ? " selected" : "");
          sw.style.background = ink.hex;
          sw.title = ink.name;
          sw.addEventListener("click", () => {
            game.selectedInkId = ink.id;
            game.activeInkHex = ink.hex;
            studio.setActiveInkColor(ink.hex);
            drawPrintSubstep();
          });
          row.appendChild(sw);
        }
        const cur = INK_PALETTE.find((i) => i.id === game.selectedInkId) || INK_PALETTE[0];
        lbl.textContent = `選択中: ${o.inkTypeLabel}・${cur.name}`;
      } else {
        area.innerHTML = `
          <div style="display:flex;flex-wrap:wrap;gap:6px;" id="mix-btns"></div>
          <button class="btn btn-ghost btn-sm" id="btn-mix-reset" type="button" style="margin-top:6px;">調合をリセット</button>
        `;
        const wrap = area.querySelector("#mix-btns");
        for (const p of BASE_PIGMENTS) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "btn btn-ghost btn-sm";
          b.innerHTML = `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${p.hex};margin-right:4px;border:1px solid rgba(255,255,255,0.5);"></span>${p.name} +1 (${game.mixCounts[p.key] || 0})`;
          b.addEventListener("click", () => {
            game.mixCounts[p.key] = (game.mixCounts[p.key] || 0) + 1;
            game.activeInkHex = computeMixedHex(game.mixCounts);
            studio.setActiveInkColor(game.activeInkHex);
            drawPrintSubstep();
          });
          wrap.appendChild(b);
        }
        area.querySelector("#btn-mix-reset").addEventListener("click", () => {
          game.mixCounts = { blue: 0, red: 0, yellow: 0, black: 0, white: 0 };
          game.activeInkHex = "#f8fafc";
          studio.setActiveInkColor(game.activeInkHex);
          drawPrintSubstep();
        });
      }

      panel.querySelector("#btn-ink-preset").addEventListener("click", () => {
        game.inkMode = "preset";
        const cur = INK_PALETTE.find((i) => i.id === game.selectedInkId) || INK_PALETTE[0];
        game.activeInkHex = cur.hex;
        studio.setActiveInkColor(game.activeInkHex);
        drawPrintSubstep();
      });
      panel.querySelector("#btn-ink-mix").addEventListener("click", () => {
        game.inkMode = "mix";
        game.activeInkHex = computeMixedHex(game.mixCounts);
        studio.setActiveInkColor(game.activeInkHex);
        drawPrintSubstep();
      });
      panel.querySelector("#btn-ink-to-stir").addEventListener("click", () => {
        game.inkMatchBonus = Math.round((computeColorMatchPct(game.activeInkHex, o.inkColor) / 100) * 10);
        game.inkPhase = "stir";
        game.inkStirPct = 0;
        studio.setSpatulaStir(0);
        drawPrintSubstep();
      });
    } else if (game.inkPhase === "stir") {
      studio.setStation("press_ink_stir");
      studio.setTidyState({ jarClosed: false });
      studio.setSpatulaStir(game.inkStirAngle);
      setHint("キャップを外したインク容器の中へヘラを沈め、黄色い矢印に沿ってぐるぐるドラッグして混ぜよう！");
      const pct = Math.round(game.inkStirPct);
      if (stirOverlayLabel) {
        stirOverlayLabel.textContent =
          pct >= 95
            ? `✓ 練り完了 (${pct}%)！「ガイドを表示」から次へ進めます`
            : `矢印に沿ってぐるぐるドラッグ！（練り具合: ${pct}%）`;
      }
      panel.innerHTML = `
        <div class="panel-eyebrow">STEP 6 / 8 • 印刷④-2 ヘラでインクを混ぜる</div>
        <h2>矢印に沿ってぐるぐる混ぜよう</h2>
        <p>キャップを外したインク容器にヘラが沈んでいます。画面中央の<strong>円形矢印に沿って時計回りにドラッグ</strong>して、インクを均一に練り混ぜてください。</p>

        <div class="card-box">
          <div class="meter-label"><span>インク練り具合</span><strong id="ink-stir-pct">${pct}%</strong></div>
          <div class="meter-track"><div class="meter-fill" id="bar-ink-stir" style="width:${pct}%"></div></div>
        </div>

        <button class="btn btn-primary btn-full" id="btn-ink-to-apply" ${pct < 95 ? "disabled" : ""}>
          ${pct >= 95 ? "ヘラでインクを取ってデザインの上端へ塗る" : `矢印に沿ってぐるぐる混ぜてください (${pct}%)`}
        </button>
      `;

      panel.querySelector("#btn-ink-to-apply").addEventListener("click", () => {
        game.inkPhase = "apply";
        game.inkEdgeSegments.fill(0);
        game.inkEdgePct = 0;
        studio.setStation("press_ink");
        studio.setInkBeadSegments(game.inkEdgeSegments);
        studio.setSpatulaInkEdge(0.15, true);
        drawPrintSubstep();
      });
    } else {
      studio.setSpatulaInkEdge(0.5, true);
      setHint("ヘラに取ったインクを、版の上端（デザインの端）に沿って左右にドラッグして厚く塗ろう！");
      const pct = Math.round(game.inkEdgePct);
      panel.innerHTML = `
        <div class="panel-eyebrow">STEP 6 / 8 • 印刷④-3 デザイン端にインクを厚く塗る</div>
        <h2>ヘラでデザインの端に厚く塗ろう</h2>
        <p>ヘラにたっぷりのインクを取りました。<strong>版の上端（デザインの端）に沿って左右にドラッグ</strong>して、インクの土手を厚く並べてください。</p>

        <div class="card-box">
          <div class="meter-label"><span>デザイン端のインク塗布量</span><strong id="ink-edge-pct">${pct}%</strong></div>
          <div class="meter-track"><div class="meter-fill" id="bar-ink-edge" style="width:${pct}%"></div></div>
        </div>

        <button class="btn btn-primary btn-full" id="btn-load-ink" ${pct < 90 ? "disabled" : ""}>
          ${pct >= 90 ? "インク載せ完了！スキージ手刷りへ進む" : `デザインの端に端から端まで厚く塗ってください (${pct}%)`}
        </button>
      `;

      panel.querySelector("#btn-load-ink").addEventListener("click", () => {
        playStepClearEffect("インク調合・塗布完了！", () => {
          studio.setScreenArmDown(true);
          studio.setInkBead(true, 1.0);
          studio.setSqueegeeProgress(0);
          game.squeegeeMaxV = 0;
          game.squeegeeSamples = [];
          game.printSubstep = "squeegee";
          drawPrintSubstep();
        });
      });
    }
  } else if (game.printSubstep === "squeegee") {
    studio.setStation("press_print");
    studio.setScreenArmDown(true);
    setHint("アームを生地に密着させた状態で、上から下へ一定速度でドラッグしてスキージ印刷！");

    const pct = Math.round(game.squeegeeMaxV * 100);
    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 6 / 8 • 印刷⑤ アーム密着スキージ手刷り</div>
      <h2>スキージを引いて刷ろう (${game.printedCount + 1} / ${o.interactiveBatch}枚目)</h2>
      <p>版をセットしたアームを生地に密着させた状態です。上から下へ<strong>まっすぐドラッグ</strong>してインクを刷り込んでください。</p>

      <div class="card-box">
        <div class="meter-label"><span>ストローク進捗</span><strong id="sq-pct">${pct}%</strong></div>
        <div class="meter-track"><div class="meter-fill" id="bar-sq" style="width:${pct}%"></div></div>
      </div>

      <button class="btn btn-primary btn-full" id="btn-next-piece" ${pct < 92 ? "disabled" : ""}>
        ${game.printedCount + 1 < o.interactiveBatch ? "アームを上げて次の1枚をセット" : "全枚数刷り完了！乾燥工程へ進む"}
      </button>
    `;

    panel.querySelector("#btn-next-piece").addEventListener("click", () => {
      const avgSpeed =
        game.squeegeeSamples.length > 0
          ? game.squeegeeSamples.reduce((a, b) => a + b, 0) / game.squeegeeSamples.length
          : 0.75;
      const pullScore = Math.max(55, Math.min(100, Math.round(98 - Math.abs(avgSpeed - 0.85) * 28)));
      game.printQualityList.push(pullScore);
      game.printedCount++;

      if (game.printedCount < o.interactiveBatch) {
        playStepClearEffect(`${game.printedCount}枚目 印刷完了！`, () => {
          studio.resetGarmentTexture(o.garmentColor);
          game.squeegeeMaxV = 0;
          game.squeegeeSamples = [];
          studio.setSqueegeeProgress(0);
          drawPrintSubstep();
        });
      } else {
        studio.setScreenArmDown(false);
        playStepClearEffect("スキージ手刷り完了！", () => {
          game.printSubstep = "dry";
          drawPrintSubstep();
        });
      }
    });
  } else if (game.printSubstep === "dry") {
    setHint("インクの種類（水性/油性）と生地の厚みに合った乾燥機を選んで定着させよう！");

    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 6 / 8 • 印刷⑥ インク別・厚み別の乾燥</div>
      <h2>適切な乾燥機を選んで乾燥させよう</h2>
      <div class="chat-bubble">
        <div class="chat-client">今回の仕様チェック</div>
        インク種別：<strong>${o.inkTypeLabel}</strong><br />
        生地の厚み：<strong>${o.thicknessLabel}</strong>
      </div>

      <div class="card-box" id="dryer-choices"></div>

      <div class="card-box hidden" id="dryer-progress-box">
        <div class="meter-label"><span id="dryer-running-label">乾燥中...</span><strong id="dry-pct">0%</strong></div>
        <div class="meter-track"><div class="meter-fill" id="bar-dry"></div></div>
        <div id="dryer-feedback" style="font-size:12px;color:#fde68a;"></div>
      </div>

      <button class="btn btn-ok btn-full hidden" id="btn-to-cleanup">乾燥完了！片付け工程へ進む</button>
    `;

    const wrap = panel.querySelector("#dryer-choices");
    DRYER_TYPES.forEach((d) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-btn";
      btn.innerHTML = `<strong>${d.name}</strong><br /><span style="color:#9ca3af;font-size:11px;">${d.desc}</span>`;
      btn.addEventListener("click", () => runDryer(d));
      wrap.appendChild(btn);
    });

    function runDryer(dryer) {
      wrap.querySelectorAll("button").forEach((b) => (b.disabled = true));
      game.selectedDryerId = dryer.id;
      const isRight = dryer.id === o.recommendedDryer;
      game.dryerBonus = isRight ? 15 : 0;

      // Focus camera on the chosen 3D drying machine!
      studio.setStation(`dry_${dryer.id}`);

      const progBox = panel.querySelector("#dryer-progress-box");
      const labelEl = panel.querySelector("#dryer-running-label");
      const pctEl = panel.querySelector("#dry-pct");
      const barEl = panel.querySelector("#bar-dry");
      const fbEl = panel.querySelector("#dryer-feedback");
      progBox.classList.remove("hidden");
      labelEl.textContent = `${dryer.name}で乾燥中...`;

      let progress = 0;
      studio.setDryerAnimation(dryer.id, 0);
      game.dryerAnimId = setInterval(() => {
        progress += 0.04;
        const pct = Math.min(100, Math.round(progress * 100));
        studio.setDryerAnimation(dryer.id, Math.min(1, progress));
        pctEl.textContent = `${pct}%`;
        barEl.style.width = `${pct}%`;

        if (progress >= 1) {
          stopDryerTimer();
          const rightName = DRYER_TYPES.find((x) => x.id === o.recommendedDryer).name;
          fbEl.textContent = isRight
            ? `大正解！${o.inkTypeLabel}（${o.thicknessLabel}）に最適な「${dryer.name}」で完璧に定着しました！（+15点）`
            : `乾燥は完了しましたが、${o.inkTypeLabel}（${o.thicknessLabel}）には「${rightName}」が最適です。`;

          const avgPull =
            game.printQualityList.reduce((a, b) => a + b, 0) / Math.max(1, game.printQualityList.length);
          game.scores.print = Math.min(
            100,
            Math.round(
              avgPull * 0.4 +
                game.screenRegScore * 0.2 +
                game.garmentAlignScore * 0.15 +
                (game.inkMatchBonus || 0) +
                game.dryerBonus
            )
          );
          panel.querySelector("#btn-to-cleanup").classList.remove("hidden");
        }
      }, 80);
    }

    panel.querySelector("#btn-to-cleanup").addEventListener("click", () => {
      playStepClearEffect("乾燥・熱定着完了！", () => goToStep("cleanup"));
    });
  }
}

function handleGlueSprayDrag(hit) {
  studio.setSprayCanUV(hit.u, hit.v, true);
  studio.paintPlatenGlueAt(hit.u, hit.v);

  // Spatial 12x12 grid coverage across the entire platen
  const G = 12;
  const rCells = 1.65;
  const gxC = hit.u * G;
  const gyC = hit.v * G;
  for (let gy = 0; gy < G; gy++) {
    for (let gx = 0; gx < G; gx++) {
      const idx = gy * G + gx;
      if (game.glueGrid[idx] === 0 && Math.hypot(gx + 0.5 - gxC, gy + 0.5 - gyC) <= rCells) {
        game.glueGrid[idx] = 1;
        game.glueCovered++;
      }
    }
  }

  game.gluePct = Math.min(100, Math.round((game.glueCovered / (G * G)) * 100));
  const pct = game.gluePct;
  const el = panel.querySelector("#gl-pct");
  if (el) {
    el.textContent = `${pct}%`;
    panel.querySelector("#bar-gl").style.width = `${pct}%`;
    const btn = panel.querySelector("#btn-glue-done");
    if (pct >= 80) {
      btn.disabled = false;
      btn.textContent = "糊付け完了！生地をプラテンに被せて曲尺調整へ";
    } else {
      btn.textContent = `プラテン全体の80%以上に糊付けしてください (${pct}%)`;
    }
  }
}

function handleSqueegeeDrag(hit, now) {
  const dt = Math.max(16, now - (game.lastPointerTime || now));
  const v = Math.max(0, Math.min(1, hit.v));
  if (v > game.squeegeeMaxV) {
    const dv = v - game.squeegeeMaxV;
    const speed = dv / (dt / 1000);
    game.squeegeeSamples.push(speed);

    const inkHex = game.activeInkHex || game.order.inkColor;
    const gctx = studio.garmentCanvas.getContext("2d");

    const temp = document.createElement("canvas");
    temp.width = ART_SIZE;
    temp.height = ART_SIZE;
    const tctx = temp.getContext("2d");
    // Print without tombo marks (taped off in real printing)
    tctx.drawImage(game.printableStencil, 0, 0, ART_SIZE, ART_SIZE);
    tctx.globalCompositeOperation = "source-in";
    tctx.fillStyle = inkHex;
    tctx.fillRect(0, 0, ART_SIZE, ART_SIZE);

    const yStart = Math.floor(game.squeegeeMaxV * ART_SIZE);
    const yEnd = Math.ceil(v * ART_SIZE);
    const sliceH = Math.max(2, yEnd - yStart);
    const offsetPxX = Math.round((game.screenRegX - game.garmentX) * 65);
    const offsetPxY = Math.round((game.screenRegY - game.garmentY) * 65);

    gctx.save();
    gctx.globalAlpha = speed > 2.2 ? 0.65 : 0.96;
    gctx.drawImage(temp, 0, yStart, ART_SIZE, sliceH, offsetPxX, yStart + offsetPxY, ART_SIZE, sliceH);
    gctx.restore();
    studio.refreshGarmentTexture();

    const mctx = studio.meshCanvas.getContext("2d");
    mctx.fillStyle = inkHex;
    mctx.globalAlpha = 0.5;
    mctx.fillRect(28, yStart, ART_SIZE - 56, sliceH + 6);
    mctx.globalAlpha = 1;
    studio.refreshMeshTexture();

    game.squeegeeMaxV = v;
    studio.setSqueegeeProgress(v);

    const pct = Math.round(v * 100);
    const sqEl = panel.querySelector("#sq-pct");
    if (sqEl) {
      sqEl.textContent = `${pct}%`;
      panel.querySelector("#bar-sq").style.width = `${pct}%`;
      if (pct >= 92) {
        panel.querySelector("#btn-next-piece").disabled = false;
      }
    }
  }
  game.lastPointerTime = now;
}

/* ---------------- STEP 7: CLEANUP (SCRAPE -> WET-RAG WASH -> TIDY) ---------------- */

function renderCleanupStep() {
  game.cleanupSubstep = "scrape";
  game.inkScraped = 0;
  game.screenRacked = false;
  game.jarClosed = false;
  studio.setStation("cleanup_scrape");
  studio.setScreenArmDown(true);
  studio.setInkBead(true, 1.0);
  drawCleanupSubstep();
}

function drawCleanupSubstep() {
  onStageChanged();
  if (game.cleanupSubstep === "scrape") {
    setHint("3Dの版の上をドラッグして、ヘラで余ったインクを容器に回収しよう！");
    const pct = Math.round(game.inkScraped);
    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 7 / 8 • 片付け① インク回収</div>
      <h2>余剰インクをヘラで回収しよう</h2>
      <p>印刷が終わったらすぐ片付け！版の上を<strong>左右にドラッグ</strong>して余ったインクを容器へ戻します。</p>

      <div class="card-box">
        <div class="meter-label"><span>インク回収率</span><strong id="cl-scrape">${pct}%</strong></div>
        <div class="meter-track"><div class="meter-fill" id="bar-cl-scrape" style="width:${pct}%"></div></div>
      </div>

      <button class="btn btn-primary btn-full" id="btn-to-wash-ink" ${pct < 90 ? "disabled" : ""}>版を外して濡れ雑巾で拭き洗いへ</button>
    `;

    panel.querySelector("#btn-to-wash-ink").addEventListener("click", () => {
      playStepClearEffect("余剰インク回収完了！", () => {
        const G = 10;
        game.inkWashGrid = new Uint8Array(G * G).fill(1);
        game.inkWashTotal = G * G;
        game.inkWashRemaining = G * G;
        game.cleanupSubstep = "wash";
        studio.setScreenArmDown(false);
        studio.setStation("cleanup_wash");
        drawCleanupSubstep();
      });
    });
  } else if (game.cleanupSubstep === "wash") {
    setHint("水を含ませた雑巾で版を擦って、残ったインク汚れを綺麗に拭き落とそう！");
    const cleanPct = Math.round(((game.inkWashTotal - game.inkWashRemaining) / game.inkWashTotal) * 100);
    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 7 / 8 • 片付け② 濡れ雑巾で版洗い</div>
      <h2>濡れ雑巾でインクを拭き取ろう</h2>
      <p>バケツの水を含ませた<strong>濡れ雑巾</strong>で版全体を<strong>クリック＆ドラッグ</strong>して擦り、メッシュの目詰まりを防ぎましょう。</p>

      <div class="card-box">
        <div class="meter-label"><span>拭き上げピカピカ度</span><strong id="cl-wash">${cleanPct}%</strong></div>
        <div class="meter-track"><div class="meter-fill" id="bar-cl-wash" style="width:${cleanPct}%"></div></div>
      </div>

      <button class="btn btn-primary btn-full" id="btn-to-tidy" ${cleanPct < 90 ? "disabled" : ""}>乾燥ラックと道具の片付けへ</button>
    `;

    panel.querySelector("#btn-to-tidy").addEventListener("click", () => {
      playStepClearEffect("版の拭き洗い完了！", () => {
        game.cleanupSubstep = "tidy";
        studio.setStation("cleanup_tidy");
        drawCleanupSubstep();
      });
    });
  } else if (game.cleanupSubstep === "tidy") {
    setHint("洗った版を乾燥ラックに収納し、インク容器のフタを閉めて作業完了！");
    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 7 / 8 • 片付け③ 乾燥＆収納</div>
      <h2>工房をピカピカに整えよう</h2>
      <p>最後の仕上げです。洗った版を乾燥ラックに置き、インク容器のフタをしっかり閉めましょう。</p>

      <div class="card-box">
        <button class="btn ${game.screenRacked ? "btn-ok" : "btn-ghost"} btn-full" id="btn-rack">
          ${game.screenRacked ? "✓ 版を乾燥ラックに収納済み" : "版を乾燥ラックに置く"}
        </button>
        <button class="btn ${game.jarClosed ? "btn-ok" : "btn-ghost"} btn-full" id="btn-jar">
          ${game.jarClosed ? "✓ インク容器のフタを閉めた" : "インク容器のフタを閉める"}
        </button>
      </div>

      <button class="btn btn-primary btn-full" id="btn-finish-job" ${game.screenRacked && game.jarClosed ? "" : "disabled"}>
        片付け完了！お客様へ納品する
      </button>
    `;

    panel.querySelector("#btn-rack").addEventListener("click", () => {
      game.screenRacked = true;
      studio.setTidyState({ screenOnRack: true });
      drawCleanupSubstep();
    });
    panel.querySelector("#btn-jar").addEventListener("click", () => {
      game.jarClosed = true;
      studio.setTidyState({ jarClosed: true });
      drawCleanupSubstep();
    });
    panel.querySelector("#btn-finish-job").addEventListener("click", () => {
      const washPct = Math.round(((game.inkWashTotal - game.inkWashRemaining) / game.inkWashTotal) * 100);
      game.scores.cleanup = Math.min(100, Math.round(game.inkScraped * 0.35 + washPct * 0.45 + 20));
      playStepClearEffect("片付け・工房整理完了！", () => goToStep("result"));
    });
  }
}

function handleScrapeDrag(hit) {
  studio.setSpatulaUV(hit.u, hit.v);
  game.inkScraped = Math.min(100, game.inkScraped + 2.8);
  studio.setInkBead(true, Math.max(0.05, 1 - game.inkScraped / 105));

  const mctx = studio.meshCanvas.getContext("2d");
  mctx.save();
  mctx.globalCompositeOperation = "destination-out";
  mctx.fillStyle = "rgba(0,0,0,0.12)";
  mctx.beginPath();
  mctx.arc(hit.u * ART_SIZE, hit.v * ART_SIZE, 48, 0, Math.PI * 2);
  mctx.fill();
  mctx.restore();
  studio.refreshMeshTexture();

  const pct = Math.round(game.inkScraped);
  const el = panel.querySelector("#cl-scrape");
  if (el) {
    el.textContent = `${pct}%`;
    panel.querySelector("#bar-cl-scrape").style.width = `${pct}%`;
    if (pct >= 90) {
      panel.querySelector("#btn-to-wash-ink").disabled = false;
    }
  }
}

function handleCleanupRagWash(hit) {
  studio.setRagUV(hit.u, hit.v, true);

  const mctx = studio.meshCanvas.getContext("2d");
  mctx.save();
  mctx.globalCompositeOperation = "source-atop";
  mctx.fillStyle = "rgba(244, 246, 240, 0.38)";
  mctx.beginPath();
  mctx.arc(hit.u * ART_SIZE, hit.v * ART_SIZE, 64, 0, Math.PI * 2);
  mctx.fill();
  mctx.restore();
  studio.refreshMeshTexture();

  const G = 10;
  const gxC = hit.u * G;
  const gyC = hit.v * G;
  for (let gy = 0; gy < G; gy++) {
    for (let gx = 0; gx < G; gx++) {
      const idx = gy * G + gx;
      if (game.inkWashGrid[idx] === 1 && Math.hypot(gx + 0.5 - gxC, gy + 0.5 - gyC) <= 1.8) {
        game.inkWashGrid[idx] = 0;
        game.inkWashRemaining--;
      }
    }
  }

  const cleanPct = Math.round(((game.inkWashTotal - game.inkWashRemaining) / game.inkWashTotal) * 100);
  const el = panel.querySelector("#cl-wash");
  if (el) {
    el.textContent = `${cleanPct}%`;
    panel.querySelector("#bar-cl-wash").style.width = `${cleanPct}%`;
    if (cleanPct >= 90) {
      panel.querySelector("#btn-to-tidy").disabled = false;
    }
  }
}

/* ---------------- STEP 8: DELIVERY & CLOUDFLARE SCORE SAVE ---------------- */

function renderResultStep() {
  studio.setStation("showcase");
  setHint("完成作品を3D展示中！スコアをCloudflareに記録してランキングを確認しよう");

  const plateScore = Math.round((game.scores.emulsion + game.scores.exposure + game.scores.washout) / 3);
  const totalScore = Math.round(
    game.scores.quote * 0.2 +
      game.scores.vector * 0.15 +
      plateScore * 0.25 +
      game.scores.print * 0.25 +
      game.scores.cleanup * 0.15
  );
  const stars = totalScore >= 90 ? 5 : totalScore >= 78 ? 4 : totalScore >= 64 ? 3 : totalScore >= 48 ? 2 : 1;
  const starStr = "★".repeat(stars) + "☆".repeat(5 - stars);

  const clientComment =
    stars >= 5
      ? "「想像以上のくっきりした仕上がりです！位置もドンピシャで最高！また次も必ずお願いします！」"
      : stars >= 4
        ? "「すごく綺麗に刷れていますね！スタッフ全員で喜んで使います。ありがとうございました！」"
        : stars >= 3
          ? "「概ねイメージ通りに仕上がりました！次はさらにエッジと位置が揃うと嬉しいです。」"
          : "「少し滲みやズレが気になりましたが、納期通りにありがとうございます。」";

  panel.innerHTML = `
    <div class="panel-eyebrow">STEP 8 / 8 • 納品 & 顧客評価</div>
    <h2>納品完了！総合 ${totalScore} 点</h2>
    <div class="stars">${starStr}</div>
    <div class="chat-bubble">
      <div class="chat-client">${game.order.clientAvatar} ${game.order.clientName}</div>
      ${clientComment}
    </div>

    <div class="card-box">
      <div class="score-grid">
        <span>見積もり・接客 (20%)</span><strong>${game.scores.quote} 点</strong>
        <span>ベクター版下・トンボ (15%)</span><strong>${game.scores.vector} 点</strong>
        <span>製版（フィルム貼り・露光・雑巾現像 25%）</span><strong>${plateScore} 点</strong>
        <span>回転台印刷・乾燥定着 (25%)</span><strong>${game.scores.print} 点</strong>
        <span>片付け・雑巾版洗い (15%)</span><strong>${game.scores.cleanup} 点</strong>
        <span style="padding-top:6px;border-top:1px solid rgba(255,255,255,0.1);">獲得粗利</span>
        <strong style="padding-top:6px;border-top:1px solid rgba(255,255,255,0.1);color:#86efac;">¥${game.profit.toLocaleString()}</strong>
      </div>
    </div>

    <button class="btn btn-ok btn-full" id="btn-save-score">スコアをCloudflareに保存する</button>
    <div id="save-status" style="font-size:12px;color:#86efac;text-align:center;"></div>
    <button class="btn btn-primary btn-full" id="btn-next-order">別の案件に挑戦する</button>
  `;

  panel.querySelector("#btn-save-score").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = "保存中...";
    const res = await submitScore({
      studioName: game.studioName,
      orderId: game.order.id,
      orderTitle: game.order.title,
      profit: game.profit,
      quoteScore: game.scores.quote,
      vectorScore: game.scores.vector,
      plateScore,
      printScore: game.scores.print,
      cleanupScore: game.scores.cleanup,
    });
    const statusEl = panel.querySelector("#save-status");
    if (res.ok) {
      btn.textContent = "✓ 保存完了！";
      statusEl.textContent =
        res.source === "cloudflare"
          ? "Cloudflare Worker (D1) にスコアを保存しました！"
          : "ローカルに保存しました（Worker接続時に同期されます）";
    }
  });

  panel.querySelector("#btn-next-order").addEventListener("click", () => {
    showTitleOverlay();
  });
}

/* ---------------- POINTER INTERACTION ON 3D CANVAS ---------------- */

function handlePointerAction(clientX, clientY) {
  const now = performance.now();

  if (game.step === "print" && game.printSubstep === "glue") {
    const platenHit = studio.raycastPlaten(clientX, clientY);
    if (platenHit) handleGlueSprayDrag(platenHit);
    return;
  }

  if (game.step === "print" && game.printSubstep === "fabric") {
    if (game.fabricTool === "square") {
      const planeHit = studio.raycastPlatenPlane(clientX, clientY);
      if (!planeHit) return;
      game.squareX = planeHit.normX;
      game.squareY = planeHit.normY;
      studio.setSquareOffset(game.squareX, game.squareY);
      if (!game.squareChecked) {
        game.squareChecked = true;
        drawPrintSubstep();
      }
    } else {
      const platenHit = studio.raycastPlaten(clientX, clientY);
      if (!platenHit) return;
      game.garmentX = Math.max(-0.65, Math.min(0.65, (platenHit.u - 0.5) * 1.4));
      game.garmentY = Math.max(-0.65, Math.min(0.65, (platenHit.v - 0.5) * 1.4));
      studio.setGarmentOffset(game.garmentX, game.garmentY);
      updateFabricReadout();
    }
    return;
  }

  if (game.step === "print" && game.printSubstep === "ink") {
    if (game.inkPhase === "stir") {
      // Compute true circular rotation around the center of the stirring arrow!
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      const ang = Math.atan2(clientY - cy, clientX - cx);
      if (game.lastStirPointerAngle !== null) {
        let delta = ang - game.lastStirPointerAngle;
        if (delta > Math.PI) delta -= Math.PI * 2;
        if (delta < -Math.PI) delta += Math.PI * 2;
        // Follow clockwise arrow direction (positive delta in screen coords)
        if (delta > 0.01 && delta < 1.2) {
          game.inkStirAngle += delta;
          game.inkStirPct = Math.min(100, game.inkStirPct + (delta / (Math.PI * 2)) * 34);
          studio.setSpatulaStir(game.inkStirAngle);
        }
      }
      game.lastStirPointerAngle = ang;

      const pct = Math.round(game.inkStirPct);
      if (stirOverlayLabel) {
        stirOverlayLabel.textContent =
          pct >= 95
            ? `✓ 練り完了 (${pct}%)！「ガイドを表示」から次へ進めます`
            : `矢印に沿ってぐるぐるドラッグ！（練り具合: ${pct}%）`;
      }
      updateMiniStatus();
      const el = panel.querySelector("#ink-stir-pct");
      if (el) {
        el.textContent = `${pct}%`;
        panel.querySelector("#bar-ink-stir").style.width = `${pct}%`;
        const btn = panel.querySelector("#btn-ink-to-apply");
        if (pct >= 95) {
          btn.disabled = false;
          btn.textContent = "ヘラでインクを取ってデザインの上端へ塗る";
        } else {
          btn.textContent = `矢印に沿ってぐるぐる混ぜてください (${pct}%)`;
        }
      }
      return;
    }
    if (game.inkPhase === "apply") {
      const hit = studio.raycastScreen(clientX, clientY);
      if (!hit) return;
      studio.setSpatulaInkEdge(hit.u, true);
      const idx = Math.max(0, Math.min(9, Math.floor(hit.u * 10)));
      game.inkEdgeSegments[idx] = Math.min(1, game.inkEdgeSegments[idx] + 0.55);
      if (idx > 0) game.inkEdgeSegments[idx - 1] = Math.min(1, game.inkEdgeSegments[idx - 1] + 0.25);
      if (idx < 9) game.inkEdgeSegments[idx + 1] = Math.min(1, game.inkEdgeSegments[idx + 1] + 0.25);
      studio.setInkBeadSegments(game.inkEdgeSegments);

      let sum = 0;
      for (let i = 0; i < 10; i++) sum += game.inkEdgeSegments[i];
      game.inkEdgePct = Math.min(100, Math.round((sum / 10) * 100));
      const pct = game.inkEdgePct;
      const el = panel.querySelector("#ink-edge-pct");
      if (el) {
        el.textContent = `${pct}%`;
        panel.querySelector("#bar-ink-edge").style.width = `${pct}%`;
        const btn = panel.querySelector("#btn-load-ink");
        if (pct >= 90) {
          btn.disabled = false;
          btn.textContent = "インク載せ完了！スキージ手刷りへ進む";
        } else {
          btn.textContent = `デザインの端に端から端まで厚く塗ってください (${pct}%)`;
        }
      }
      return;
    }
  }

  const hit = studio.raycastScreen(clientX, clientY);
  if (!hit) {
    studio.setRagUV(0.5, 0.5, false);
    return;
  }

  if (game.step === "washout") {
    handleWetRagWashout(hit);
  } else if (game.step === "print" && game.printSubstep === "squeegee") {
    handleSqueegeeDrag(hit, now);
  } else if (game.step === "cleanup" && game.cleanupSubstep === "scrape") {
    handleScrapeDrag(hit);
  } else if (game.step === "cleanup" && game.cleanupSubstep === "wash") {
    handleCleanupRagWash(hit);
  }
}

canvas.addEventListener("pointerdown", (e) => {
  // Clicking outside the guide panel (on the 3D canvas) automatically closes the guide!
  if (!game.guideHidden && titleOverlay.classList.contains("hidden")) {
    setGuideHidden(true);
  }
  if (game.step === "vector" && openPsEditorFn) {
    const pcHit = studio.raycastPC(e.clientX, e.clientY);
    if (pcHit) {
      openPsEditorFn();
      return;
    }
  }
  if (game.step === "emulsion" && game.mountSubstep === "mark") {
    const edgeHit = studio.raycastFrameEdge(e.clientX, e.clientY);
    if (edgeHit) {
      studio.setMarkerPenPos(edgeHit.edge, edgeHit.u);
      if (edgeHit.edge === "top") game.topMarkCm = edgeHit.cm;
      else game.bottomMarkCm = edgeHit.cm;
      drawFilmMountSubstep();
      return;
    }
  }
  if (game.step === "exposure" && handleExposureWeightClickFn) {
    const wKey = studio.raycastExposureWeight(e.clientX, e.clientY);
    if (wKey) {
      handleExposureWeightClickFn(wKey);
      return;
    }
  }
  if (game.step === "print" && game.printSubstep === "fabric") {
    const hitSquare = studio.raycastSquare(e.clientX, e.clientY);
    if (game.fabricTool === "fabric" && hitSquare) {
      game.fabricTool = "square";
      drawPrintSubstep();
      game.pointerDown = true;
      handlePointerAction(e.clientX, e.clientY);
      return;
    }
    if (game.fabricTool === "square" && !hitSquare && studio.raycastGarment(e.clientX, e.clientY)) {
      game.squareChecked = true;
      game.fabricTool = "fabric";
      drawPrintSubstep();
      game.pointerDown = true;
      handlePointerAction(e.clientX, e.clientY);
      return;
    }
  }
  game.pointerDown = true;
  game.lastClientX = e.clientX;
  game.lastClientY = e.clientY;
  game.lastPointerTime = performance.now();
  const hit = studio.raycastScreen(e.clientX, e.clientY);
  if (hit) game.lastPointerY = hit.v;
  handlePointerAction(e.clientX, e.clientY);
});

window.addEventListener("pointermove", (e) => {
  if (game.step === "emulsion" && game.mountSubstep === "mark") {
    const edgeHit = studio.raycastFrameEdge(e.clientX, e.clientY);
    if (edgeHit) studio.setMarkerPenPos(edgeHit.edge, edgeHit.u);
    return;
  }
  if (game.step === "print" && game.printSubstep === "glue" && !game.pointerDown) {
    const platenHit = studio.raycastPlaten(e.clientX, e.clientY);
    if (platenHit) studio.setSprayCanUV(platenHit.u, platenHit.v, false);
    return;
  }
  if (!game.pointerDown) return;

  // Drag substitution for keyboard arrow/WASD alignment stages (smooth relative drag!)
  const dcx = e.clientX - game.lastClientX;
  const dcy = e.clientY - game.lastClientY;
  game.lastClientX = e.clientX;
  game.lastClientY = e.clientY;

  if (game.step === "emulsion" && game.mountSubstep === "tape") {
    const sens = e.shiftKey ? 0.0012 : 0.0032;
    game.filmOffsetX = Math.max(-0.7, Math.min(0.7, game.filmOffsetX + dcx * sens));
    game.filmOffsetY = Math.max(-0.5, Math.min(0.5, game.filmOffsetY + dcy * sens));
    studio.setMountFilmState({
      visible: true,
      offsetX: game.filmOffsetX,
      offsetY: game.filmOffsetY,
      taped: game.filmTaped,
    });
    const targetX = (((game.topMarkCm ?? 22.5) + (game.bottomMarkCm ?? 22.5)) / 2 - 22.5) / 8;
    const errXmm = Math.round(Math.abs(game.filmOffsetX - targetX) * 32);
    const errYmm = Math.round(Math.abs(game.filmOffsetY) * 24);
    const alignScore = Math.max(40, Math.min(100, 100 - errXmm * 4 - errYmm * 2));
    const readout = panel.querySelector("#mount-readout");
    if (readout) readout.textContent = `左右 ${errXmm}mm / 上下 ${errYmm}mm（精度 ${alignScore}%）`;
    updateMiniStatus();
    return;
  }

  if (game.step === "print" && game.printSubstep === "reg") {
    const sens = e.shiftKey ? 0.0012 : 0.0032;
    game.screenRegX = Math.max(-0.7, Math.min(0.7, game.screenRegX + dcx * sens));
    game.screenRegY = Math.max(-0.5, Math.min(0.5, game.screenRegY + dcy * sens));
    studio.setScreenRegOffset(game.screenRegX, game.screenRegY);
    const errXmm = Math.round(Math.abs(game.screenRegX) * 32);
    const errYmm = Math.round(Math.abs(game.screenRegY) * 24);
    const regScore = Math.max(40, Math.min(100, 100 - errXmm * 4 - errYmm * 2));
    const readout = panel.querySelector("#reg-readout");
    if (readout) readout.textContent = `左右 ${errXmm}mm / 上下 ${errYmm}mm（精度 ${regScore}%）`;
    updateMiniStatus();
    return;
  }

  handlePointerAction(e.clientX, e.clientY);
});

window.addEventListener("pointerup", () => {
  game.pointerDown = false;
  game.lastStirPointerAngle = null;
  studio.setRagUV(0.5, 0.5, false);
  studio.setSprayMist(false);
});

/* ---------------- KEYBOARD CONTROLS & GUIDE TOGGLE ---------------- */

function confirmScreenReg() {
  const errXmm = Math.round(Math.abs(game.screenRegX) * 32);
  const errYmm = Math.round(Math.abs(game.screenRegY) * 24);
  game.screenRegScore = Math.max(40, Math.min(100, 100 - errXmm * 4 - errYmm * 2));
  studio.setScreenArmDown(false);
  playStepClearEffect("版の位置合わせ完了！", () => {
    game.printSubstep = "glue";
    drawPrintSubstep();
  });
}

function updateFabricReadout() {
  const errXmm = Math.round(game.garmentX * 28);
  const errYmm = Math.round(game.garmentY * 28);
  const errMm = Math.round(Math.hypot(game.garmentX, game.garmentY) * 28);
  const alignScore = Math.max(40, Math.min(100, 100 - errMm * 3));
  const readout = panel.querySelector("#fabric-readout");
  if (readout) {
    readout.textContent = !game.squareChecked
      ? "まず曲尺を生地に当ててズレを確認しよう"
      : errMm <= 2
        ? `✓ ズレなし！ぴったり揃っています（精度 ${alignScore}%）`
        : `ズレ検出: 左右 ${errXmm >= 0 ? "+" : ""}${errXmm}mm / 上下 ${errYmm >= 0 ? "+" : ""}${errYmm}mm（精度 ${alignScore}%）`;
    readout.style.color = game.squareChecked && errMm <= 2 ? "#86efac" : "#fde68a";
  }
  updateMiniStatus();
}

function confirmFabricAlign() {
  if (!game.squareChecked) return;
  const errMm = Math.round(Math.hypot(game.garmentX, game.garmentY) * 28);
  game.garmentAlignScore = Math.max(40, Math.min(100, 100 - errMm * 3));
  studio.setFabricToolMode(null);
  playStepClearEffect("生地の位置合わせ完了！", () => {
    resetInkStageState();
    studio.setScreenArmDown(true);
    game.printSubstep = "ink";
    drawPrintSubstep();
  });
}

function highlightKeycap(dir, active) {
  const el = panel.querySelector(`.keycap[data-key="${dir}"]`);
  if (el) el.classList.toggle("active", active);
}

function mapDirectionKey(key) {
  const k = key.toLowerCase();
  if (key === "ArrowUp" || k === "w") return { dir: "up", dx: 0, dy: -1 };
  if (key === "ArrowDown" || k === "s") return { dir: "down", dx: 0, dy: 1 };
  if (key === "ArrowLeft" || k === "a") return { dir: "left", dx: -1, dy: 0 };
  if (key === "ArrowRight" || k === "d") return { dir: "right", dx: 1, dy: 0 };
  return null;
}

window.addEventListener("keydown", (e) => {
  // Ignore when typing in an input box
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;

  // Toggle tutorial/guide panel with 'H'
  if (e.key.toLowerCase() === "h" && titleOverlay.classList.contains("hidden")) {
    e.preventDefault();
    setGuideHidden(!game.guideHidden);
    return;
  }

  if (game.step === "emulsion" && game.mountSubstep === "tape") {
    if (e.key === "Enter") {
      e.preventDefault();
      confirmFilmMount();
      return;
    }
    const move = mapDirectionKey(e.key);
    if (!move) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.015 : 0.045;
    game.filmOffsetX = Math.max(-0.7, Math.min(0.7, game.filmOffsetX + move.dx * step));
    game.filmOffsetY = Math.max(-0.5, Math.min(0.5, game.filmOffsetY + move.dy * step));
    studio.setMountFilmState({
      visible: true,
      offsetX: game.filmOffsetX,
      offsetY: game.filmOffsetY,
      taped: game.filmTaped,
    });
    highlightKeycap(move.dir, true);

    const targetX = (((game.topMarkCm ?? 22.5) + (game.bottomMarkCm ?? 22.5)) / 2 - 22.5) / 8;
    const errXmm = Math.round(Math.abs(game.filmOffsetX - targetX) * 32);
    const errYmm = Math.round(Math.abs(game.filmOffsetY) * 24);
    const alignScore = Math.max(40, Math.min(100, 100 - errXmm * 4 - errYmm * 2));
    const readout = panel.querySelector("#mount-readout");
    if (readout) readout.textContent = `左右 ${errXmm}mm / 上下 ${errYmm}mm（精度 ${alignScore}%）`;
    updateMiniStatus();
    return;
  }

  if (game.step !== "print") return;

  if (game.printSubstep === "reg") {
    if (e.key === "Enter") {
      e.preventDefault();
      confirmScreenReg();
      return;
    }
    const move = mapDirectionKey(e.key);
    if (!move) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.015 : 0.045;
    game.screenRegX = Math.max(-0.7, Math.min(0.7, game.screenRegX + move.dx * step));
    game.screenRegY = Math.max(-0.5, Math.min(0.5, game.screenRegY + move.dy * step));
    studio.setScreenRegOffset(game.screenRegX, game.screenRegY);
    highlightKeycap(move.dir, true);

    const errXmm = Math.round(Math.abs(game.screenRegX) * 32);
    const errYmm = Math.round(Math.abs(game.screenRegY) * 24);
    const regScore = Math.max(40, Math.min(100, 100 - errXmm * 4 - errYmm * 2));
    const readout = panel.querySelector("#reg-readout");
    if (readout) readout.textContent = `左右 ${errXmm}mm / 上下 ${errYmm}mm（精度 ${regScore}%）`;
    updateMiniStatus();
  } else if (game.printSubstep === "fabric") {
    if (e.key === " ") {
      e.preventDefault();
      game.fabricTool = game.fabricTool === "square" ? "fabric" : "square";
      drawPrintSubstep();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      confirmFabricAlign();
      return;
    }
    const move = mapDirectionKey(e.key);
    if (!move) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.015 : 0.055;
    highlightKeycap(move.dir, true);

    if (game.fabricTool === "square") {
      if (!e.repeat) {
        if (move.dx !== 0) flipCarpenterSquareX();
        if (move.dy !== 0) flipCarpenterSquareY();
      }
      if (!game.squareChecked) {
        game.squareChecked = true;
        drawPrintSubstep();
      }
    } else {
      game.garmentX = Math.max(-0.65, Math.min(0.65, game.garmentX + move.dx * step));
      game.garmentY = Math.max(-0.65, Math.min(0.65, game.garmentY + move.dy * step));
      studio.setGarmentOffset(game.garmentX, game.garmentY);
      updateFabricReadout();
    }
  }
});

window.addEventListener("keyup", (e) => {
  const move = mapDirectionKey(e.key);
  if (move) highlightKeycap(move.dir, false);
});

/* ---------------- LEADERBOARD & NAVIGATION ---------------- */

function showTitleOverlay() {
  stopExposureTimer();
  stopDryerTimer();
  psModal.classList.add("hidden");
  tutOverlay.classList.add("hidden");
  game.lastStageKey = "";
  studio.setStation("overview");
  setHint("");
  orderBadge.textContent = "工房待機中";
  titleOverlay.classList.remove("hidden");
  setGuideHidden(false);
  updateFlipSquareBtn();
  updateStepper(null);
}

async function openLeaderboard() {
  lbModal.classList.remove("hidden");
  lbSource.textContent = "Cloudflare Worker から読み込み中...";
  lbList.innerHTML = "";

  const data = await fetchLeaderboard(12);
  lbSource.textContent =
    data.source === "cloudflare"
      ? "データソース: Cloudflare Workers + D1 データベース"
      : "データソース: ローカルキャッシュ";

  if (!data.leaderboard.length) {
    lbList.innerHTML = `<div style="font-size:13px;color:#9ca3af;padding:12px 0;">まだ記録がありません。最初の1件を納品してスコアを保存しよう！</div>`;
    return;
  }

  data.leaderboard.forEach((row, idx) => {
    const el = document.createElement("div");
    el.className = "lb-row";
    el.innerHTML = `
      <div class="lb-rank">#${idx + 1}</div>
      <div>
        <div style="font-weight:700;">${row.studio_name} <span style="color:#fbbf24;">${"★".repeat(row.stars || 3)}</span></div>
        <div style="font-size:11px;color:#9ca3af;">${row.order_title} • 粗利 ¥${Number(row.profit || 0).toLocaleString()}</div>
      </div>
      <div class="lb-score">${row.total_score} pt</div>
    `;
    lbList.appendChild(el);
  });
}

/* ---------------- LOCAL-ONLY DEV TEST PAGE (NEVER SHOWN IN PRODUCTION) ---------------- */

const IS_LOCAL_DEV =
  window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";

const DEV_STAGES = [
  { label: "1.見積り", step: "quote" },
  { label: "2.PCベクター", step: "vector" },
  { label: "3-1.22.5cm印", step: "emulsion", sub: "mark" },
  { label: "3-2.フィルム貼", step: "emulsion", sub: "tape" },
  { label: "4.UV露光", step: "exposure" },
  { label: "5.雑巾現像", step: "washout" },
  { label: "6-1.トンボ合", step: "print", sub: "reg" },
  { label: "6-2.スプレー糊", step: "print", sub: "glue" },
  { label: "6-3.生地＆曲尺", step: "print", sub: "fabric" },
  { label: "6-4.インク", step: "print", sub: "ink" },
  { label: "6-5.スキージ", step: "print", sub: "squeegee" },
  { label: "6-6.乾燥機", step: "print", sub: "dry" },
  { label: "7-1.インク回収", step: "cleanup", sub: "scrape" },
  { label: "7-2.雑巾版洗", step: "cleanup", sub: "wash" },
  { label: "7-3.乾燥収納", step: "cleanup", sub: "tidy" },
  { label: "8.納品", step: "result" },
];

const devEntryBox = document.getElementById("dev-entry-box");
const devBar = document.getElementById("dev-bar");
const devOrderSelect = document.getElementById("dev-order-select");
const devStageBtns = document.getElementById("dev-stage-btns");
let devTestActive = false;

function seedDevPrerequisites(order, targetStep, targetSub) {
  // Always ensure sharp vectorized stencil + tombo exists
  const sharp = document.createElement("canvas");
  sharp.width = ART_SIZE;
  sharp.height = ART_SIZE;
  const sctx = sharp.getContext("2d");
  drawDesignMotif(sctx, order.designId, ART_SIZE);
  drawCenterRegistrationMarks(sctx, ART_SIZE);
  game.stencilCanvas = sharp;
  game.printableStencil = buildPrintableStencil(sharp);
  studio.updateFilmCanvas(sharp, true);

  // Seed reasonable fallback scores so Result step works even if earlier steps were skipped
  if (!game.scores.quote) game.scores.quote = 90;
  if (!game.scores.vector) game.scores.vector = 100;
  if (!game.scores.emulsion) game.scores.emulsion = 92;
  if (!game.scores.exposure) game.scores.exposure = 95;
  if (!game.scores.washout) game.scores.washout = 96;
  if (!game.scores.print) game.scores.print = 90;
  if (!game.scores.cleanup) game.scores.cleanup = 94;
  if (!game.profit) game.profit = order.idealQuote - order.materialCost;

  // Prepare developed screen mesh texture for print/cleanup steps
  if (targetStep === "print" || targetStep === "cleanup" || targetStep === "result") {
    studio.resetMeshTexture("coated");
    const mctx = studio.meshCanvas.getContext("2d");
    mctx.save();
    mctx.globalCompositeOperation = "destination-out";
    mctx.drawImage(game.stencilCanvas, 0, 0, ART_SIZE, ART_SIZE);
    mctx.restore();
    studio.refreshMeshTexture();
  }

  // Prepare printed garment texture for dry / cleanup / result
  if (
    (targetStep === "print" && targetSub === "dry") ||
    targetStep === "cleanup" ||
    targetStep === "result"
  ) {
    studio.resetGarmentTexture(order.garmentColor);
    const gctx = studio.garmentCanvas.getContext("2d");
    const tmp = document.createElement("canvas");
    tmp.width = ART_SIZE;
    tmp.height = ART_SIZE;
    const tctx = tmp.getContext("2d");
    tctx.drawImage(game.printableStencil, 0, 0, ART_SIZE, ART_SIZE);
    tctx.globalCompositeOperation = "source-in";
    tctx.fillStyle = order.inkColor;
    tctx.fillRect(0, 0, ART_SIZE, ART_SIZE);
    gctx.drawImage(tmp, 0, 0);
    studio.refreshGarmentTexture();
    studio.setGarmentOnPlaten(true);
  }
}

function jumpToDevStage(step, sub = null) {
  if (!IS_LOCAL_DEV) return;
  if (!game.order) {
    startOrder(ORDERS[0]);
  }
  stopExposureTimer();
  stopDryerTimer();
  psModal.classList.add("hidden");
  seedDevPrerequisites(game.order, step, sub);

  if (step === "emulsion" && sub) {
    game.step = "emulsion";
    updateStepper("emulsion");
    game.mountSubstep = sub;
    studio.resetMeshTexture("coated");
    studio.updateMountFilmTexture(game.stencilCanvas);
    game.topMarkCm = sub === "tape" ? 22.5 : null;
    game.bottomMarkCm = sub === "tape" ? 22.5 : null;
    game.filmOffsetX = sub === "tape" ? 0.3 : 0;
    game.filmOffsetY = sub === "tape" ? -0.1 : 0;
    game.filmTaped = false;
    drawFilmMountSubstep();
  } else if (step === "print" && sub) {
    game.step = "print";
    updateStepper("print");
    game.printSubstep = sub;
    game.selectedInkId = game.order.inkId;
    game.screenRegX = sub === "reg" ? 0.32 : 0;
    game.screenRegY = sub === "reg" ? -0.1 : 0;
    game.garmentX = sub === "fabric" ? -0.28 : 0;
    game.garmentY = sub === "fabric" ? 0.18 : 0;
    if (sub === "fabric") {
      game.fabricTool = "square";
      game.squareChecked = false;
      game.squareX = -0.45;
      game.squareY = -0.35;
    }
    studio.setScreenRegOffset(game.screenRegX, game.screenRegY);
    studio.setGarmentOffset(game.garmentX, game.garmentY);
    studio.setGarmentOnPlaten(sub === "fabric" || sub === "ink" || sub === "squeegee" || sub === "dry");
    studio.resetPlatenTexture(sub === "reg" || sub === "glue" ? 0 : 100);
    if (sub === "glue") {
      game.gluePct = 0;
      game.glueGrid.fill(0);
      game.glueCovered = 0;
    }
    studio.setInkBead(sub === "squeegee", 1.0);
    if (sub === "ink") {
      resetInkStageState();
      studio.setScreenArmDown(true);
    }
    if (sub === "squeegee") {
      game.activeInkHex = game.order.inkColor;
      studio.setActiveInkColor(game.activeInkHex);
      game.squeegeeMaxV = 0;
      game.squeegeeSamples = [];
      game.printedCount = 0;
      studio.resetGarmentTexture(game.order.garmentColor);
      studio.setSqueegeeProgress(0);
    }
    drawPrintSubstep();
  } else if (step === "cleanup" && sub) {
    game.step = "cleanup";
    updateStepper("cleanup");
    game.cleanupSubstep = sub;
    if (sub === "scrape") {
      renderCleanupStep();
    } else if (sub === "wash") {
      const G = 10;
      game.inkWashGrid = new Uint8Array(G * G).fill(1);
      game.inkWashTotal = G * G;
      game.inkWashRemaining = G * G;
      const mctx = studio.meshCanvas.getContext("2d");
      mctx.fillStyle = game.order.inkColor;
      mctx.globalAlpha = 0.55;
      mctx.fillRect(36, 36, ART_SIZE - 72, ART_SIZE - 72);
      mctx.globalAlpha = 1;
      studio.refreshMeshTexture();
      studio.setScreenArmDown(false);
      studio.setStation("cleanup_wash");
      drawCleanupSubstep();
    } else if (sub === "tidy") {
      game.screenRacked = false;
      game.jarClosed = false;
      studio.setTidyState({ screenOnRack: false, jarClosed: false });
      studio.setStation("cleanup_tidy");
      drawCleanupSubstep();
    }
  } else {
    goToStep(step);
  }

  devStageBtns.querySelectorAll(".dev-stage-btn").forEach((b) => {
    const match = b.dataset.step === step && (b.dataset.sub || "") === (sub || "");
    b.classList.toggle("active", match);
  });
}

function initLocalDevTools() {
  if (!IS_LOCAL_DEV) return;
  devEntryBox.classList.remove("hidden");

  devOrderSelect.innerHTML = "";
  ORDERS.forEach((o, idx) => {
    const opt = document.createElement("option");
    opt.value = String(idx);
    opt.textContent = `${o.clientAvatar} ${o.title} (${o.inkTypeLabel})`;
    devOrderSelect.appendChild(opt);
  });

  devStageBtns.innerHTML = "";
  DEV_STAGES.forEach((st) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "dev-stage-btn";
    b.textContent = st.label;
    b.dataset.step = st.step;
    if (st.sub) b.dataset.sub = st.sub;
    b.addEventListener("click", () => jumpToDevStage(st.step, st.sub || null));
    devStageBtns.appendChild(b);
  });

  devOrderSelect.addEventListener("change", () => {
    const order = ORDERS[Number(devOrderSelect.value)] || ORDERS[0];
    const curStep = game.step || "vector";
    const curSub = curStep === "print" ? game.printSubstep : curStep === "cleanup" ? game.cleanupSubstep : null;
    startOrder(order);
    devBar.classList.remove("hidden");
    jumpToDevStage(curStep, curSub);
  });

  document.getElementById("btn-open-dev-test").addEventListener("click", () => {
    devTestActive = true;
    const order = ORDERS[Number(devOrderSelect.value)] || ORDERS[0];
    startOrder(order);
    devBar.classList.remove("hidden");
    jumpToDevStage("vector");
  });

  document.getElementById("dev-btn-exit").addEventListener("click", () => {
    devTestActive = false;
    devBar.classList.add("hidden");
    showTitleOverlay();
  });
}

btnFlipSquareX.addEventListener("click", flipCarpenterSquareX);
btnFlipSquareY.addEventListener("click", flipCarpenterSquareY);
btnRunTutorial.addEventListener("click", () => openStageTutorial(false));
btnTutFinish.addEventListener("click", () => {
  tutOverlay.classList.add("hidden");
  if (tutorialNeedsReset) {
    tutorialNeedsReset = false;
    resetCurrentStageForPractice();
  }
  setGuideHidden(true);
});
document.getElementById("btn-start-tutorial-mode").addEventListener("click", () => {
  startOrder(ORDERS[0], true);
});
btnHideGuide.addEventListener("click", () => setGuideHidden(true));
btnShowGuide.addEventListener("click", () => setGuideHidden(false));
document.getElementById("btn-leaderboard").addEventListener("click", openLeaderboard);
document.getElementById("btn-close-lb").addEventListener("click", () => lbModal.classList.add("hidden"));
document.getElementById("btn-home").addEventListener("click", () => {
  devBar.classList.add("hidden");
  showTitleOverlay();
});

renderOrderSelection();
initLocalDevTools();
showTitleOverlay();
