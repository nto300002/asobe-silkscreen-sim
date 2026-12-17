import { StudioScene } from "./scene.js";
import {
  ART_SIZE,
  drawDesignMotif,
  drawCenterRegistrationMarks,
  createClientRasterCanvas,
  buildVectorizedStencil,
  buildPrintableStencil,
  setCustomDesignCanvas,
} from "./artwork.js";
import {
  ORDERS,
  INK_PALETTE,
  DRYER_TYPES,
  OIL_THICKNESS_OPTIONS,
  getAvailableDryers,
  getRecommendedOilThickness,
  getActiveCuringStep,
  hasNextCuringStepInPass,
  getRecommendedDryerIds,
  getRecommendedDryerId,
  evaluateCuringResult,
  isHandheldDryer,
  evaluateQuote,
} from "./orders.js";
import { fetchLeaderboard, submitScore, fetchAuthMe, devLogin, logoutAuth, patchMe } from "./api.js";
import { createBottomProgressGauge } from "./components/bottomProgressGauge.js";
import { CollectionModelViewer } from "./collectionViewer.js";
import { renderDryingStage } from "./stages/drying.js";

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
const toolSwitchBar = document.getElementById("tool-switch-bar");
const screenFaceBadge = document.getElementById("screen-face-badge");
const sfIcon = document.getElementById("sf-icon");
const sfTitle = document.getElementById("sf-title");
const sfSub = document.getElementById("sf-sub");
const uvLiveHud = document.getElementById("uv-live-hud");
const uvLiveSec = document.getElementById("uv-live-sec");
const uvLiveBar = document.getElementById("uv-live-bar");
const uvLiveMsg = document.getElementById("uv-live-msg");
const btnUvLiveStop = document.getElementById("btn-uv-live-stop");
const uvTimerPill = document.getElementById("uv-timer-pill");
const uvTimerVal = document.getElementById("uv-timer-val");
const maskHintBubble = document.getElementById("mask-hint-bubble");
const handInkPalette = document.getElementById("hand-ink-palette");
const scrapeInkHud = document.getElementById("scrape-ink-hud");
const scrapeHudLabel = document.getElementById("scrape-hud-label");
const scrapeRemPct = document.getElementById("scrape-rem-pct");
const scrapeRemBar = document.getElementById("scrape-rem-bar");
const wageHud = document.getElementById("wage-hud");
const wageStatusTag = document.getElementById("wage-status-tag");
const wageHoursEl = document.getElementById("wage-hours");
const wageRateEl = document.getElementById("wage-rate");
const artisanTimerHud = document.getElementById("artisan-timer-hud");
const artisanTimerVal = document.getElementById("artisan-timer-val");
const artisanTimeoutModal = document.getElementById("artisan-timeout-modal");
const btnArtisanRetry = document.getElementById("btn-artisan-retry");
const btnArtisanToTitle = document.getElementById("btn-artisan-to-title");
const devBtnArtisan = document.getElementById("dev-btn-artisan");
const uvStartDialog = document.getElementById("uv-start-dialog");
const uvStartTitle = document.getElementById("uv-start-title");
const btnUvDialogCancel = document.getElementById("btn-uv-dialog-cancel");
const btnUvDialogBegin = document.getElementById("btn-uv-dialog-begin");
const squeegeeHud = document.getElementById("squeegee-hud");
const sqHudPhase = document.getElementById("sq-hud-phase");
const sqHudPct = document.getElementById("sq-hud-pct");
const sqHudBar = document.getElementById("sq-hud-bar");
const sqHudSpeed = document.getElementById("sq-hud-speed");
const sqHudActions = document.getElementById("sq-hud-actions");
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
const stageReadyBanner = document.getElementById("stage-ready-banner");
const readyBannerText = document.getElementById("ready-banner-text");
const btnReadyNext = document.getElementById("btn-ready-next");
const stepClearFx = document.getElementById("step-clear-fx");
const clearFxBurst = document.getElementById("clear-fx-burst");
const clearFxLabel = document.getElementById("clear-fx-label");
const psModal = document.getElementById("ps-modal");
const pcQuoteModal = document.getElementById("pc-quote-modal");
const pcQuoteBody = document.getElementById("pc-quote-body");
const pcQuoteClose = document.getElementById("pc-quote-close");
const pcMailClientTab = document.getElementById("pc-mail-client-tab");
const pcTabMail = document.getElementById("pc-tab-mail");
const pcTabEstimate = document.getElementById("pc-tab-estimate");
const pcEstimateTabLabel = document.getElementById("pc-estimate-tab-label");
const pcUrlPill = document.getElementById("pc-url-pill");
const pcMailHeader = document.getElementById("pc-mail-header");
const pcMailWorkspace = document.getElementById("pc-mail-workspace");
const pcEstimateView = document.getElementById("pc-estimate-view");
const pcQuoteHelpBtn = document.getElementById("pc-quote-help-btn");
const pcQuoteHelpBubble = document.getElementById("pc-quote-help-bubble");
let activePcQuoteKeyHandler = null;
const studioNameInput = document.getElementById("studio-name-input");
const lbModal = document.getElementById("leaderboard-modal");
const lbList = document.getElementById("lb-list");
const lbSource = document.getElementById("lb-source");
const lbTabGlobal = document.getElementById("lb-tab-global");
const lbTabMine = document.getElementById("lb-tab-mine");
const btnAuthAccount = document.getElementById("btn-auth-account");
const authModal = document.getElementById("auth-modal");
const authModalStatus = document.getElementById("auth-modal-status");
const authGoogleBox = document.getElementById("auth-google-box");
const authMockBox = document.getElementById("auth-mock-box");
const authSignedInBox = document.getElementById("auth-signed-in-box");
const btnAuthMockA = document.getElementById("btn-auth-mock-a");
const btnAuthMockB = document.getElementById("btn-auth-mock-b");
const btnAuthMyScores = document.getElementById("btn-auth-my-scores");
const btnAuthLogout = document.getElementById("btn-auth-logout");
const btnCloseAuth = document.getElementById("btn-close-auth");

// Resilient 3D StudioScene boot: if WebGL context creation fails, fall back safely
// so the title screen (orders, artisan selector, DEV entry) NEVER goes blank!
let studio;
try {
  studio = new StudioScene(canvas);
} catch (err) {
  console.error("StudioScene initialization failed (WebGL unavailable?):", err);
  const dummyCanvas = document.createElement("canvas");
  dummyCanvas.width = ART_SIZE;
  dummyCanvas.height = ART_SIZE;
  const fallbackState = { uvIntensity: 0, lidClosed: false, station: "overview" };
  studio = new Proxy(
    {
      state: fallbackState,
      meshCanvas: dummyCanvas,
      garmentCanvas: dummyCanvas,
      platenCanvas: dummyCanvas,
      filmCanvas: dummyCanvas,
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        return () => null;
      },
    }
  );
}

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

  washSubstep: "rub", // rub | dry | mask
  washMask: null,
  washTargetCells: 0,
  washClearedCells: 0,
  plateDryTool: "touch", // touch | dryer
  plateDampSpots: [], // { u, v, discovered, dryPct }
  plateLastTouchMsg: "版の上を手で触れて湿っている場所を探そう",
  maskingSlots: {
    edge_top: false,
    edge_bottom: false,
    edge_left: false,
    edge_right: false,
    tombo_top: false,
    tombo_bottom: false,
  },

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
  inkFlooded: false,
  inkFloodCount: 0,
  strokeNum: 1, // 1 -> 2 (2 strokes per garment!)
  sqInspecting: false,
  sqReprinting: false,
  fastStrokeCount: 0,
  fastStrokeDetected: false,
  printIssues: { faded: false, clog: false, bleed: false },
  squeegeeMaxV: 0,
  squeegeeSamples: [],
  printQualityList: [],
  selectedDryerId: null,
  dryerBonus: 0,
  dryerAnimId: null,
  hairDryActive: false,
  hairDryMask: null,
  hairDryTotal: 0,
  hairDryCleared: 0,
  hairDryFinishFn: null,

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
  printWorkSec: 0,
  wageLocked: false,
  finalWageStats: null,
  hourlyLastTickMs: 0,
  hourlyIntervalId: null,
  artisanMode: false,
  artisanStageRemSec: 30,
  artisanStageKey: "",
  artisanLastTickMs: 0,
  artisanIntervalId: null,
  lastStageKey: "",
  seenTutorials: new Set(),
};

let studioNameSaveTimer = null;
studioNameInput.value = game.studioName;
studioNameInput.addEventListener("input", () => {
  game.studioName = studioNameInput.value.trim() || "アソベ印刷工房";
  localStorage.setItem("silkscreen_studio_name", game.studioName);
  if (authState.authenticated) {
    if (studioNameSaveTimer) clearTimeout(studioNameSaveTimer);
    studioNameSaveTimer = setTimeout(() => {
      patchMe({ studio_name: game.studioName }).catch(() => {});
    }, 500);
  }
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
  // In Artisan Mode, Guide is ALWAYS hidden (except final delivery result screen!)
  const effectiveHidden = game.artisanMode && game.step !== "result" ? true : hidden;
  game.guideHidden = effectiveHidden;
  const inGame = titleOverlay.classList.contains("hidden");
  document.body?.classList?.toggle("guide-visible", inGame && !effectiveHidden);
  if (panelWrap) {
    panelWrap.classList.toggle("artisan-show-result", Boolean(game.artisanMode && game.step === "result"));
  }
  const devBarEl = document.getElementById("dev-bar");
  const topbarEl = document.getElementById("topbar");
  const homeBtnEl = document.getElementById("btn-home");
  if (!inGame) {
    panelWrap.classList.add("hidden");
    miniStatus.classList.add("hidden");
    if (devBarEl) devBarEl.classList.add("hidden");
    if (topbarEl) topbarEl.classList.add("hidden");
    if (homeBtnEl) homeBtnEl.classList.add("hidden");
    return;
  }
  panelWrap.classList.toggle("hidden", effectiveHidden);
  canvasHint.classList.toggle("hidden", effectiveHidden || !game.currentHint);
  miniStatus.classList.toggle("hidden", !effectiveHidden);
  if (homeBtnEl) homeBtnEl.classList.remove("hidden");
  if (topbarEl) {
    const hideTopbar =
      game.artisanMode && game.step !== "result" ? Boolean(game.artisanTopbarHidden) : effectiveHidden;
    topbarEl.classList.toggle("hidden", hideTopbar);
  }
  if (devBarEl && devTestActive) {
    devBarEl.classList.toggle("hidden", hidden);
  }
  updateScreenFaceBadge();
  updateMiniStatus();
  updateToolSwitchBar();
}

function updateHandInkPalette() {
  if (!handInkPalette) return;
  const inGame = titleOverlay.classList.contains("hidden");
  const show =
    inGame &&
    game.guideHidden &&
    game.step === "print" &&
    game.printSubstep === "ink" &&
    game.inkPhase === "select" &&
    game.order;

  if (!show) {
    handInkPalette.classList.add("hidden");
    return;
  }

  const o = game.order;
  const matchPct = computeColorMatchPct(game.activeInkHex, o.inkColor);
  handInkPalette.classList.remove("hidden");
  handInkPalette.innerHTML = `
    <div class="hip-head">
      <div class="hip-thumb-hole" title="パレット指穴"></div>
      <div class="hip-tabs">
        <button class="hip-tab ${game.inkMode === "preset" ? "active" : ""}" id="hip-preset" type="button">🎨 既製色を取る</button>
        <button class="hip-tab ${game.inkMode === "mix" ? "active" : ""}" id="hip-mix" type="button">🧪 複数色を混ぜる</button>
      </div>
    </div>
    <div class="hip-wells" id="hip-wells"></div>
    ${
      o.inkType === "oil"
        ? `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 2px 2px;border-top:1px solid rgba(255,255,255,0.12);font-size:11px;">
        <span style="color:#fde68a;font-weight:700;white-space:nowrap;">厚塗り度（${o.thicknessLabel}）:</span>
        <div style="display:flex;gap:4px;">
          ${OIL_THICKNESS_OPTIONS.map(
            (opt) =>
              `<button class="btn ${(game.oilInkThickness || getRecommendedOilThickness(o).id) === opt.id ? "btn-primary" : "btn-ghost"} btn-sm hip-thick-btn" data-thick="${opt.id}" type="button" style="padding:3px 7px;font-size:10.5px;">${opt.label.split("（")[0]}</button>`
          ).join("")}
        </div>
      </div>
    `
        : ""
    }
    <div class="hip-footer">
      <div style="display:flex;align-items:center;gap:8px;font-size:11px;">
        <span style="display:flex;align-items:center;gap:4px;">目標<i style="display:inline-block;width:14px;height:14px;border-radius:4px;background:${o.inkColor};border:1px solid #fff;"></i></span>
        <span class="hip-preview-blob" style="background:${game.activeInkHex};" title="現在の色"></span>
        <strong style="color:${matchPct >= 82 ? "#86efac" : "#fde047"};${game.artisanMode ? "display:none;" : ""}">一致 ${matchPct}%</strong>
      </div>
      <button class="btn btn-primary btn-sm" id="hip-confirm" type="button">✓ この色を選択</button>
    </div>
  `;

  handInkPalette.querySelectorAll(".hip-thick-btn").forEach((b) => {
    b.addEventListener("click", () => {
      game.oilInkThickness = b.dataset.thick;
      drawPrintSubstep();
    });
  });

  const wells = handInkPalette.querySelector("#hip-wells");
  if (game.inkMode === "preset") {
    for (const ink of INK_PALETTE) {
      const sw = document.createElement("button");
      sw.type = "button";
      sw.className = "hip-well" + (game.selectedInkId === ink.id ? " selected" : "");
      sw.style.background = ink.hex;
      sw.title = ink.name;
      sw.addEventListener("click", () => {
        game.selectedInkId = ink.id;
        game.activeInkHex = ink.hex;
        studio.setActiveInkColor(ink.hex);
        drawPrintSubstep();
      });
      wells.appendChild(sw);
    }
  } else {
    for (const p of BASE_PIGMENTS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "hip-pigment-btn";
      b.innerHTML = `<span style="width:12px;height:12px;border-radius:50%;background:${p.hex};border:1px solid #475569;display:inline-block;"></span>${p.name} +1 (${game.mixCounts[p.key] || 0})`;
      b.addEventListener("click", () => {
        game.mixCounts[p.key] = (game.mixCounts[p.key] || 0) + 1;
        game.activeInkHex = computeMixedHex(game.mixCounts);
        studio.setActiveInkColor(game.activeInkHex);
        drawPrintSubstep();
      });
      wells.appendChild(b);
    }
    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "hip-pigment-btn";
    resetBtn.style.background = "#fee2e2";
    resetBtn.style.color = "#991b1b";
    resetBtn.textContent = "↺ リセット";
    resetBtn.addEventListener("click", () => {
      game.mixCounts = { blue: 0, red: 0, yellow: 0, black: 0, white: 0 };
      game.activeInkHex = "#f8fafc";
      studio.setActiveInkColor(game.activeInkHex);
      drawPrintSubstep();
    });
    wells.appendChild(resetBtn);
  }

  handInkPalette.querySelector("#hip-preset").addEventListener("click", () => {
    game.inkMode = "preset";
    const cur = INK_PALETTE.find((i) => i.id === game.selectedInkId) || INK_PALETTE[0];
    game.activeInkHex = cur.hex;
    studio.setActiveInkColor(game.activeInkHex);
    drawPrintSubstep();
  });
  handInkPalette.querySelector("#hip-mix").addEventListener("click", () => {
    game.inkMode = "mix";
    game.activeInkHex = computeMixedHex(game.mixCounts);
    studio.setActiveInkColor(game.activeInkHex);
    drawPrintSubstep();
  });
  handInkPalette.querySelector("#hip-confirm").addEventListener("click", () => {
    game.inkMatchBonus = Math.round((computeColorMatchPct(game.activeInkHex, o.inkColor) / 100) * 10);
    game.inkPhase = "stir";
    game.inkStirPct = 0;
    studio.setSpatulaStir(0);
    drawPrintSubstep();
  });
}

let maskIdleTimerId = null;

function clearMaskIdleHint() {
  if (maskIdleTimerId) {
    clearTimeout(maskIdleTimerId);
    maskIdleTimerId = null;
  }
  studio.setMaskingHintSlot(null);
  if (maskHintBubble) maskHintBubble.classList.add("hidden");
}

function resetMaskIdleHintTimer() {
  clearMaskIdleHint();
  const inGame = titleOverlay.classList.contains("hidden");
  if (!inGame || !game.guideHidden || game.step !== "washout" || game.washSubstep !== "mask") return;

  // Front-most to back priority order
  const order = ["edge_bottom", "tombo_bottom", "edge_left", "edge_right", "tombo_top", "edge_top"];
  const targetKey = order.find((k) => !game.maskingSlots?.[k]);
  if (!targetKey) return;

  maskIdleTimerId = setTimeout(() => {
    if (!game.guideHidden || game.step !== "washout" || game.washSubstep !== "mask") return;
    if (game.maskingSlots?.[targetKey]) return;
    studio.setMaskingHintSlot(targetKey);
    const pos = studio.getMaskingSlotScreenPos(targetKey);
    if (pos && maskHintBubble) {
      const x = Math.max(150, Math.min(window.innerWidth - 150, pos.x));
      const y = Math.max(96, Math.min(window.innerHeight - 40, pos.y - 16));
      maskHintBubble.style.left = `${x}px`;
      maskHintBubble.style.top = `${y}px`;
      maskHintBubble.classList.remove("hidden");
    }
  }, 10000);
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
  } else if (game.step === "cleanup" && game.cleanupSubstep === "scrape") {
    miniStatusText.textContent = `余剰インク回収: ${Math.round(game.inkScraped)}%（画面のインクをすべて回収しよう）`;
  } else if (game.step === "washout" && game.washSubstep === "dry") {
    const pct = getPlateDryPct();
    const found = game.plateDampSpots.filter((s) => s.discovered).length;
    const mode = game.plateDryTool === "touch" ? "✋手で確認中" : "💨ドライヤー乾燥中";
    miniStatusText.textContent = `${mode} • 発見 ${found}/${game.plateDampSpots.length} • 乾燥 ${pct}% • Space切替`;
  } else if (game.step === "print" && game.printSubstep === "dry" && game.hairDryActive) {
    const pct = game.hairDryTotal > 0 ? Math.min(100, Math.round((game.hairDryCleared / game.hairDryTotal) * 100)) : 0;
    miniStatusText.textContent = `ドライヤー乾燥: ${pct}% • デザインに沿ってドラッグして乾かそう`;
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

/**
 * 🔒 PROTECTED BY SPEC-DSL & REGRESSION TEST:
 * Spec: specs/title-entry.spec.json | Test: tests/title-entry.test.mjs (`npm test`)
 * DO NOT DELETE or skip calling renderOrderSelection() — all 4 orders MUST be shown on the title screen.
 */
let activeOrderFilter = "all";

function orderMatchesFilter(order, filter) {
  if (filter === "all") return true;
  if (filter === "cotton") {
    return !order.materialCategory || order.materialCategory === "cotton";
  }
  return order.materialCategory === filter;
}

function renderOrderSelection(filter = activeOrderFilter) {
  activeOrderFilter = filter;
  orderGrid.innerHTML = "";
  const list = ORDERS.filter((o) => orderMatchesFilter(o, filter));
  for (const order of list) {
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
        ${order.requiredCoatPasses > 1 ? `<span class="tag" style="background:rgba(248,250,252,0.16);color:#f8fafc;border-color:rgba(248,250,252,0.4);">✨ インク〜乾燥×${order.requiredCoatPasses}回</span>` : ""}
        <span class="tag">${order.quantity}枚</span>
        <span class="tag">予算目安 ¥${order.budget.toLocaleString()}</span>
      </div>
      <div class="order-card-foot">
        <span class="order-normal-hint">クリックで通常開始</span>
        <div class="order-artisan-wrap">
          <button class="order-artisan-btn" type="button" aria-label="${order.title}を職人モードで開始">
            🔥 職人モード
          </button>
          <div class="artisan-tooltip" role="tooltip">
            <strong>🔥 職人モード（上級者向け）</strong>
            ガイド・進捗％・進捗バーをすべて非表示にし、各工程の制限時間内に見た目と勘だけで仕上げます。クリックでこの案件を職人モードで開始！
          </div>
        </div>
      </div>
    `;
    card.addEventListener("click", () => startOrder(order));
    const artBtn = card.querySelector(".order-artisan-btn");
    if (artBtn) {
      artBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        startOrder(order, false);
        setArtisanMode(true);
      });
    }
    orderGrid.appendChild(card);
  }
}

function getTotalCoatPasses() {
  return Math.max(1, Number(game.order?.requiredCoatPasses) || 1);
}

function getCoatPassTag() {
  const total = getTotalCoatPasses();
  if (total <= 1) return "";
  const pass = game.printCoatPass || 1;
  return pass === 1 ? `【1/${total}回目：下地刷り】` : `【${pass}/${total}回目：重ね刷り仕上げ】`;
}

function startOrder(order, isTutorialMode = false) {
  game.order = order;
  game.tutorialMode = isTutorialMode;
  game.collectionSavedForOrder = false;
  game.printCoatPass = 1;
  game.curingStepIndex = 0;
  game.flashPreCured = false;
  game.conveyorSpeed = "standard";
  game.selectedDryerId = null;
  game.lastUsedDryerId = null;
  game.oilInkThickness = null;
  game.printWorkSec = 0;
  game.wageLocked = false;
  game.finalWageStats = null;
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
  studio.setMaskingTapeState(null, false);

  orderBadge.textContent = `${order.clientAvatar} ${order.title}（${order.inkTypeLabel} / ${order.thicknessLabel}）`;
  titleOverlay.classList.add("hidden");
  setGuideHidden(false);
  startHourlyTicker();

  goToStep("quote");
}

function stopDryerTimer() {
  if (game.dryerAnimId) {
    clearInterval(game.dryerAnimId);
    game.dryerAnimId = null;
  }
  game.hairDryActive = false;
  game.hairDryFinishFn = null;
  studio.setHandDryerUV(0.5, 0.5, false);
  studio.setDryerAnimation(null, 0);
}

/* ---------------- STEP CLEAR CELEBRATION EFFECT ---------------- */

let clearFxLocked = false;
let audioCtx = null;
let readyStageAction = null;
let readyNotifiedKey = "";
const readySoundMilestones = new Set();

function playReadyPing() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!audioCtx) audioCtx = new AudioContext();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const now = audioCtx.currentTime;
    [659.25, 880].forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      gain.gain.setValueAtTime(0.001, now + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.06, now + i * 0.07 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.18);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.2);
    });
  } catch {
    // ignore audio restrictions
  }
}

function notifyStageReady(text, nextFn, btnLabel = "次へ進む (Enter)", variant = "done") {
  const stageKey = getCurrentStageKey();
  const isFirstReady = readyNotifiedKey !== stageKey;
  readyStageAction = nextFn;
  // In Artisan Mode, strip any progress percentages from the ready banner!
  const displayText = game.artisanMode
    ? text.replace(/\s*[（(]?\s*\d+%\s*[）)]?/g, "").replace(/\s{2,}/g, " ").trim()
    : text;
  readyBannerText.textContent = displayText;
  btnReadyNext.textContent = btnLabel;
  const isPrep = variant === "prep";
  stageReadyBanner.classList.toggle("is-prep", isPrep);
  const checkEl = stageReadyBanner.querySelector(".ready-check");
  if (checkEl) checkEl.textContent = isPrep ? "⚡" : "✓";

  // Pop-in animation only once when the stage first reaches ready status
  if (isFirstReady) {
    readyNotifiedKey = stageKey;
    stageReadyBanner.classList.add("hidden");
    void stageReadyBanner.offsetWidth;
    stageReadyBanner.classList.remove("hidden");
  } else {
    stageReadyBanner.classList.remove("hidden");
  }

  // Only play sound at 80% milestone (or initial completion threshold < 100%) and at 100% — never on every +1% tick!
  const pctMatch = text.match(/(\d+)%/);
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    if (pct >= 100 && !readySoundMilestones.has("100")) {
      readySoundMilestones.add("80");
      readySoundMilestones.add("100");
      playReadyPing();
    } else if (pct >= 80 && pct < 100 && !readySoundMilestones.has("80")) {
      readySoundMilestones.add("80");
      playReadyPing();
    }
  } else if (isFirstReady) {
    playReadyPing();
  }
}

function clearStageReady() {
  readyStageAction = null;
  readyNotifiedKey = "";
  readySoundMilestones.clear();
  stageReadyBanner.classList.add("hidden");
}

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

let spraySfxState = null;

function startSprayGlueSfx() {
  try {
    if (spraySfxState && spraySfxState.active) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!audioCtx) audioCtx = new AudioContext();
    if (audioCtx.state === "suspended") audioCtx.resume();

    const bufferSize = Math.floor(audioCtx.sampleRate * 1.5);
    const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const out = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      out[i] = Math.random() * 2 - 1;
    }

    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;

    const hp = audioCtx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1400;

    const bp = audioCtx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 3600;
    bp.Q.value = 0.85;

    const gain = audioCtx.createGain();
    const now = audioCtx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.075, now + 0.035);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(gain);
    gain.connect(audioCtx.destination);
    src.start(now);

    spraySfxState = { active: true, src, gain };
  } catch {
    // ignore audio restrictions
  }
}

function stopSprayGlueSfx() {
  if (!spraySfxState || !spraySfxState.active) return;
  const { src, gain } = spraySfxState;
  spraySfxState = null;
  try {
    const now = audioCtx ? audioCtx.currentTime : 0;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    setTimeout(() => {
      try {
        src.stop();
        src.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    }, 100);
  } catch {
    // ignore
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
    try {
      nextFn();
    } finally {
      clearFxLocked = false;
    }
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
  if (game.step === "washout") return `washout:${game.washSubstep}`;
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
  "washout:rub": {
    title: "⑤-1 濡れ雑巾で乳剤を擦り落とす",
    desc: "版の上をクリック＆ドラッグで左右にゴシゴシ擦り、絵柄と上下トンボ部分の未露光乳剤を洗い落とします。",
    gesture: "drag_side",
  },
  "washout:dry": {
    title: "⑤-2 手で湿りを確認 → ドライヤーで版を100%乾かす",
    desc: "ランダムに隠れた湿り箇所を「✋手で触れて確認」でなぞって見つけ、「💨ドライヤーで乾かす」（Spaceで切替）で温風を当てて100%乾かします。",
    gesture: "drag_side",
  },
  "washout:mask": {
    title: "⑤-3 縁の四角と上下トンボにマスキングテープを貼る",
    desc: "インク漏れやトンボの写り込みを防ぐため、版の4辺（縁の四角）と上下のトンボ部分の青いガイド（計6箇所）をクリックしてマスキングテープを貼ります。",
    gesture: "click",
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
  clearStageReady();

  // Preserve user's guide & DEV-bar visibility across stages (only auto-open on final delivery result or tutorial mode!)
  if (key === "result" || game.tutorialMode) {
    setGuideHidden(false);
  } else {
    setGuideHidden(game.guideHidden);
  }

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

  const showSqHud =
    titleOverlay.classList.contains("hidden") &&
    game.step === "print" &&
    game.printSubstep === "squeegee";
  squeegeeHud.classList.toggle("hidden", !showSqHud);

  updateToolSwitchBar();
}

function updateScreenFaceBadge() {
  if (!screenFaceBadge) return;
  const inGame = titleOverlay.classList.contains("hidden");
  if (!inGame || game.guideHidden) {
    screenFaceBadge.classList.add("hidden");
    return;
  }

  let info = null;
  if (game.step === "emulsion" && game.mountSubstep === "mark") {
    info = { back: true, icon: "▬", title: "操作中：版の【うら面】（凹凸なし・フラット）", sub: "製版用のフラット面を上向きにして22.5cm印つけ" };
  } else if (game.step === "emulsion" && game.mountSubstep === "tape") {
    info = { back: true, icon: "▬", title: "操作中：版の【うら面】（凹凸なし・フラット）", sub: "凹凸のないうら面にフィルムを密着貼付" };
  } else if (game.step === "exposure") {
    info = { back: false, icon: "⊔", title: "【おもて面】上向き ／ 【うら面】下（UV密着）", sub: "フィルム側（うら面）を下にして重しを載せ露光" };
  } else if (game.step === "washout" && game.washSubstep === "rub") {
    info = { back: false, icon: "⊔", title: "操作中：版の【おもて面】（縁が出っ張り・凹みあり）", sub: "凹みのあるおもて面を上にして濡れ雑巾で現像" };
  } else if (game.step === "washout" && game.washSubstep === "dry") {
    info = { back: false, icon: "⊔", title: "操作中：版の【おもて面】（縁が出っ張り・凹みあり）", sub: "おもて面の湿りを確認・ドライヤー乾燥中" };
  } else if (game.step === "washout" && game.washSubstep === "mask") {
    info = { back: false, icon: "⊔", title: "操作中：版の【おもて面】（縁が出っ張り・凹みあり）", sub: "縁が出っ張った内枠4辺の凹み＆トンボにマスキング" };
  } else if (game.step === "washout" && game.washSubstep === "post_expose") {
    info = { back: false, icon: "⊔", title: "【おもて面】上向き ／ 【うら面】下（UVガラス面）", sub: "うら面を下にして重しなしで2回目露光（硬化仕上げ）" };
  } else if (game.step === "print" && game.printSubstep === "reg") {
    info = { back: false, icon: "⊔", title: "操作中：版の【おもて面】（印刷面・凹みあり）", sub: "おもて面を上にして回転台へセット（うら面がプラテン側）" };
  } else if (game.step === "print" && (game.printSubstep === "ink" || game.printSubstep === "squeegee")) {
    info = { back: false, icon: "⊔", title: "操作中：版の【おもて面】（印刷面・凹みあり）", sub: "凹み側でインク＆スキージ操作（フラットなうら面が生地に密着）" };
  } else if (game.step === "cleanup" && (game.cleanupSubstep === "scrape" || game.cleanupSubstep === "wash")) {
    info = { back: false, icon: "⊔", title: "操作中：版の【おもて面】（印刷面・凹みあり）", sub: "インクを乗せたおもて面の回収＆濡れ雑巾洗い" };
  }

  if (!info) {
    screenFaceBadge.classList.add("hidden");
    return;
  }
  screenFaceBadge.classList.remove("hidden");
  screenFaceBadge.classList.toggle("is-back", info.back);
  sfIcon.textContent = info.icon;
  sfTitle.textContent = info.title;
  sfSub.textContent = info.sub;
}

const bottomProgressGauge = createBottomProgressGauge(scrapeInkHud);

function formatRealTimeMmSs(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function formatRealTimeJp(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}分${String(r).padStart(2, "0")}秒` : `${r}秒`;
}

function computeHourlyWageStats() {
  if (game.wageLocked && game.finalWageStats) {
    return game.finalWageStats;
  }
  const totalSec = game.printWorkSec || 0;
  const baseProfit =
    game.profit > 0
      ? game.profit
      : game.order
        ? Math.max(5000, game.order.idealQuote - game.order.materialCost)
        : 18500;
  const qty = Math.max(1, Number(game.order?.quantity) || 30);
  const unitProfit = baseProfit / qty;
  // Artisan mode grades hourly wage strictly at 1/3 of normal mode (10% vs 30%)!
  const isArtisan = Boolean(game.artisanMode);
  const laborShare = isArtisan ? 0.1 : 0.3;
  // Real-time units: 1 hour = 3,600 seconds (clamped at 30s min to avoid division spikes)
  const effectiveSec = Math.max(30, totalSec);
  const hourlyWage = Math.round(unitProfit * (3600 / effectiveSec) * laborShare);
  const rank =
    hourlyWage >= 6000
      ? "SSS（神速の職人）"
      : hourlyWage >= 4000
        ? "S（ベテラン職人）"
        : hourlyWage >= 2800
          ? "A（熟練スタッフ）"
          : hourlyWage >= 1800
            ? "B（一人前）"
            : "C（見習い職人）";
  return {
    totalSec,
    baseProfit,
    qty,
    unitProfit,
    laborShare,
    isArtisan,
    hourlyWage,
    rank,
    locked: Boolean(game.wageLocked),
  };
}

function lockPrintHourlyWage() {
  if (game.wageLocked) return;
  const snapshot = computeHourlyWageStats();
  game.wageLocked = true;
  game.finalWageStats = { ...snapshot, locked: true };
  updateWageHud();
}

function updateWageHud() {
  if (!wageHud) return;
  const inGame = titleOverlay.classList.contains("hidden");
  if (!inGame) {
    wageHud.classList.add("hidden");
    return;
  }
  const measuring = game.step === "print" && !game.wageLocked;
  const stats = computeHourlyWageStats();
  wageHud.classList.remove("hidden");
  wageHud.classList.toggle("paused", !measuring);
  if (wageStatusTag) {
    wageStatusTag.textContent = game.wageLocked
      ? "✓ 印刷時給確定"
      : measuring
        ? "⏱ 印刷計測中"
        : "⏸ 印刷待機中";
  }
  if (wageHoursEl) {
    wageHoursEl.textContent = formatRealTimeMmSs(stats.totalSec);
  }
  if (wageRateEl) {
    if (game.wageLocked) {
      wageRateEl.textContent = `¥${stats.hourlyWage.toLocaleString()}/時`;
    } else if (measuring || stats.totalSec > 0) {
      wageRateEl.textContent = `見込 ¥${stats.hourlyWage.toLocaleString()}/時`;
    } else {
      wageRateEl.textContent = "印刷工程で計測";
    }
  }
}

function stopHourlyTicker() {
  if (game.hourlyIntervalId) {
    clearInterval(game.hourlyIntervalId);
    game.hourlyIntervalId = null;
  }
}

function startHourlyTicker() {
  stopHourlyTicker();
  game.hourlyLastTickMs = performance.now();
  game.hourlyIntervalId = setInterval(() => {
    const now = performance.now();
    const dtSec = Math.min(1, Math.max(0, (now - game.hourlyLastTickMs) / 1000));
    game.hourlyLastTickMs = now;
    if (!titleOverlay.classList.contains("hidden")) return;
    if (game.step === "print" && !game.wageLocked) {
      game.printWorkSec = (game.printWorkSec || 0) + dtSec;
    }
    updateWageHud();
  }, 200);
  updateWageHud();
}

const ARTISAN_STAGE_LIMITS = {
  quote: 60,
  vector: 50,
  "emulsion:mark": 25,
  "emulsion:tape": 30,
  exposure: 35,
  "washout:rub": 35,
  "washout:dry": 45,
  "washout:mask": 30,
  "washout:post_expose": 25,
  "print:reg": 30,
  "print:glue": 30,
  "print:fabric": 40,
  "print:ink": 45,
  "print:squeegee": 45,
  "print:dry": 50,
  "print:pack": 35,
  "cleanup:scrape": 35,
  "cleanup:wash": 35,
  "cleanup:tidy": 25,
};

function syncDevArtisanBtn() {
  if (!devBtnArtisan) return;
  devBtnArtisan.textContent = game.artisanMode ? "🔥 職人: ON" : "🔥 職人: OFF";
  devBtnArtisan.className = `btn btn-sm ${game.artisanMode ? "btn-primary" : "btn-ghost"}`;
}

function stopArtisanTicker() {
  if (game.artisanIntervalId) {
    clearInterval(game.artisanIntervalId);
    game.artisanIntervalId = null;
  }
}

function updateArtisanTimerHud() {
  if (!artisanTimerHud || !artisanTimerVal) return;
  const inGame = titleOverlay.classList.contains("hidden");
  const show = inGame && game.artisanMode && game.step !== "result";
  artisanTimerHud.classList.toggle("hidden", !show);
  if (!show) return;
  const rem = Math.max(0, game.artisanStageRemSec);
  artisanTimerVal.textContent = `${rem.toFixed(1)}秒`;
  artisanTimerHud.classList.toggle("danger", rem <= 10.0);
}

function resetArtisanStageTimer(force = false) {
  if (!game.artisanMode) {
    updateArtisanTimerHud();
    return;
  }
  const key = getCurrentStageKey();
  if (!force && game.artisanStageKey === key) return;
  game.artisanStageKey = key;
  game.artisanStageRemSec = ARTISAN_STAGE_LIMITS[key] || 35;
  game.artisanLastTickMs = performance.now();
  if (artisanTimeoutModal) artisanTimeoutModal.classList.add("hidden");
  updateArtisanTimerHud();
}

function startArtisanTicker() {
  stopArtisanTicker();
  game.artisanLastTickMs = performance.now();
  game.artisanIntervalId = setInterval(() => {
    const now = performance.now();
    const dt = Math.min(0.5, Math.max(0, (now - game.artisanLastTickMs) / 1000));
    game.artisanLastTickMs = now;
    if (!game.artisanMode || !titleOverlay.classList.contains("hidden")) return;
    if (game.step === "result") {
      updateArtisanTimerHud();
      return;
    }
    if (artisanTimeoutModal && !artisanTimeoutModal.classList.contains("hidden")) return;
    if (uvStartDialog && !uvStartDialog.classList.contains("hidden")) return;

    game.artisanStageRemSec = Math.max(0, game.artisanStageRemSec - dt);
    updateArtisanTimerHud();
    if (game.artisanStageRemSec <= 0) {
      if (artisanTimeoutModal) artisanTimeoutModal.classList.remove("hidden");
    }
  }, 100);
  updateArtisanTimerHud();
}

function setArtisanMode(enabled) {
  game.artisanMode = Boolean(enabled);
  game.artisanTopbarHidden = false;
  document.body?.classList?.toggle("artisan-mode", game.artisanMode);
  syncDevArtisanBtn();
  if (game.artisanMode) {
    game.artisanStageKey = "";
    resetArtisanStageTimer(true);
    startArtisanTicker();
    setGuideHidden(true);
  } else {
    stopArtisanTicker();
    if (artisanTimeoutModal) artisanTimeoutModal.classList.add("hidden");
    updateArtisanTimerHud();
  }
}

function updateScrapeInkHud() {
  if (!scrapeInkHud) return;
  const inGame = titleOverlay.classList.contains("hidden");
  const isScrape = inGame && game.step === "cleanup" && game.cleanupSubstep === "scrape" && game.inkScraped < 100;
  const washPct =
    game.inkWashTotal > 0 ? Math.round(((game.inkWashTotal - game.inkWashRemaining) / game.inkWashTotal) * 100) : 0;
  const isWash = inGame && game.step === "cleanup" && game.cleanupSubstep === "wash" && washPct < 90;

  if (isScrape) {
    const rem = Math.max(0, 100 - Math.round(game.inkScraped));
    bottomProgressGauge.show({
      label: "🎨 余剰インク残量（ヘラで版の上をドラッグして回収）",
      value: rem,
      max: 100,
      valueText: `残り ${rem}%（回収 ${Math.round(game.inkScraped)}%）`,
      gradient: "linear-gradient(90deg, #38bdf8, #facc15)",
      valueColor: "#fde047",
    });
  } else if (isWash) {
    bottomProgressGauge.show({
      label: "🧽 版の拭き洗い進捗（濡れ雑巾で残ったインクを拭き取ろう）",
      value: washPct,
      max: 100,
      target: 90,
      valueText: `進捗 ${washPct}% / 目安 90%`,
      gradient: "linear-gradient(90deg, #38bdf8, #4ade80)",
    });
  } else {
    bottomProgressGauge.hide();
  }
}

function updateToolSwitchBar() {
  updateScreenFaceBadge();
  resetMaskIdleHintTimer();
  updateHandInkPalette();
  updateScrapeInkHud();
  updateWageHud();
  resetArtisanStageTimer(false);
  const inGame = titleOverlay.classList.contains("hidden");
  const isUvStage = game.step === "exposure" || (game.step === "washout" && game.washSubstep === "post_expose");
  if (!inGame || !isUvStage) {
    if (uvLiveHud) uvLiveHud.classList.add("hidden");
    if (uvTimerPill) uvTimerPill.classList.add("hidden");
  }
  if (!inGame) {
    toolSwitchBar.classList.add("hidden");
    return;
  }

  if (game.step === "washout" && game.washSubstep === "mask" && game.guideHidden) {
    const maskSlotsMeta = [
      ["edge_top", "上縁"],
      ["edge_bottom", "下縁"],
      ["edge_left", "左縁"],
      ["edge_right", "右縁"],
      ["tombo_top", "上トンボ"],
      ["tombo_bottom", "下トンボ"],
    ];
    const rem = maskSlotsMeta.filter(([k]) => !game.maskingSlots[k]).length;
    const countLabel = game.artisanMode ? "" : `（残り${rem}箇所）`;
    toolSwitchBar.classList.remove("hidden");
    toolSwitchBar.innerHTML = `
      <span style="font-size:11px;font-weight:800;color:#fde047;padding:0 6px;white-space:nowrap;">🟨 マスキングテープ貼り${countLabel}</span>
      ${maskSlotsMeta
        .map(([k, lbl]) => {
          const done = Boolean(game.maskingSlots[k]);
          return `<button class="btn btn-sm ${done ? "btn-ok" : "btn-ghost"} ts-mask-chip" data-mask-key="${k}" type="button" style="padding:4px 8px;font-size:11px;">${done ? `✓ ${lbl}` : `貼る: ${lbl}`}</button>`;
        })
        .join("")}
    `;
    toolSwitchBar.querySelectorAll(".ts-mask-chip").forEach((btn) => {
      const key = btn.dataset.maskKey;
      btn.addEventListener("mouseenter", () => {
        if (!game.maskingSlots[key]) studio.setMaskingHintSlot(key);
      });
      btn.addEventListener("mouseleave", () => {
        studio.setMaskingHintSlot(null);
      });
      btn.addEventListener("click", () => {
        game.maskingSlots[key] = true;
        studio.setMaskingHintSlot(null);
        drawWashoutSubstep();
      });
    });
  } else if (game.step === "washout" && game.washSubstep === "dry") {
    toolSwitchBar.classList.remove("hidden");
    toolSwitchBar.innerHTML = `
      <button class="btn ${game.plateDryTool === "touch" ? "btn-primary" : "btn-ghost"}" id="ts-pd-touch" type="button">✋ 手で確認 (1)</button>
      <button class="btn ${game.plateDryTool === "dryer" ? "btn-primary" : "btn-ghost"}" id="ts-pd-dryer" type="button">💨 ドライヤー (2)</button>
      <span style="font-size:10px;color:#9ca3af;padding:0 4px;">Space切替</span>
    `;
    toolSwitchBar.querySelector("#ts-pd-touch").addEventListener("click", () => {
      game.plateDryTool = "touch";
      drawWashoutSubstep();
    });
    toolSwitchBar.querySelector("#ts-pd-dryer").addEventListener("click", () => {
      game.plateDryTool = "dryer";
      drawWashoutSubstep();
    });
  } else if (game.step === "print" && game.printSubstep === "fabric") {
    toolSwitchBar.classList.remove("hidden");
    if (game.fabricPhase === "dress") {
      const pct = Math.round((game.dressProgress || 0) * 100);
      toolSwitchBar.innerHTML = `
        <span style="font-size:11.5px;color:#fde68a;font-weight:700;padding:0 6px;">👕 手前から奥へドラッグしてプラテンに服を着せる（↑/W）</span>
        <button class="btn ${pct >= 100 ? "btn-ok" : "btn-ghost"}" id="ts-fab-dress-step" type="button">プラテンに着せる (${pct}%)</button>
      `;
      toolSwitchBar.querySelector("#ts-fab-dress-step")?.addEventListener("click", () => {
        advanceGarmentDress(0.36);
      });
    } else {
      toolSwitchBar.innerHTML = `
        <button class="btn ${game.fabricTool === "square" ? "btn-primary" : "btn-ghost"}" id="ts-fab-square" type="button">📐 曲尺を持つ (1)</button>
        <button class="btn ${game.fabricTool === "fabric" ? "btn-primary" : "btn-ghost"}" id="ts-fab-fabric" type="button">✋ 生地を持つ (2)</button>
        <span style="font-size:10px;color:#9ca3af;padding:0 4px;">Space切替</span>
      `;
      toolSwitchBar.querySelector("#ts-fab-square").addEventListener("click", () => {
        game.fabricTool = "square";
        drawPrintSubstep();
      });
      toolSwitchBar.querySelector("#ts-fab-fabric").addEventListener("click", () => {
        game.fabricTool = "fabric";
        drawPrintSubstep();
      });
    }
  } else if (game.step === "print" && game.printSubstep === "dry") {
    toolSwitchBar.classList.remove("hidden");
    const isRunning = Boolean(game.dryRunning);
    const allowedDryers = getAvailableDryers(game.order);
    const tabMeta = {
      hairdryer: "💨 ドライヤー",
      heatgun: "🔥 ヒートガン",
      conveyor: "🔵 コンベア",
      flash: "☀ フラッシュ",
      heatpress: "♨ ヒートプレス",
    };
    const dryerTabsHtml =
      !isRunning && allowedDryers.length > 1
        ? `
        <span style="display:inline-flex;gap:4px;padding-right:8px;margin-right:4px;border-right:1px solid rgba(255,255,255,0.18);">
          ${allowedDryers
            .map(
              (d) =>
                `<button class="btn ${game.selectedDryerId === d.id ? "btn-primary" : "btn-ghost"} ts-dry-sel-btn" data-dryer-id="${d.id}" type="button" style="padding:4px 8px;font-size:11px;">${tabMeta[d.id] || d.name}</button>`
            )
            .join("")}
        </span>
      `
        : "";

    if (game.selectedDryerId === "conveyor" && handleConveyorSwitchClickFn) {
      const sw = game.convSw || { power: false, belt: false, heat: false };
      const spd = game.conveyorSpeed || "standard";
      toolSwitchBar.innerHTML = `
        ${dryerTabsHtml}
        <button class="btn ${spd === "standard" ? "btn-uv" : "btn-ghost"}" id="ts-conv-spd-std" type="button" ${isRunning ? "disabled" : ""} style="padding:4px 7px;font-size:10.5px;">標準160℃</button>
        <button class="btn ${spd === "slow" ? "btn-uv" : "btn-ghost"}" id="ts-conv-spd-slow" type="button" ${isRunning ? "disabled" : ""} style="padding:4px 7px;font-size:10.5px;">低速165℃</button>
        <button class="btn ${sw.belt ? "btn-ok" : "btn-ghost"}" id="ts-conv-belt" type="button" ${!sw.power || sw.belt ? "disabled" : ""}>${sw.belt ? "✓ コンベアON" : "▶ コンベア (1)"}</button>
        <button class="btn ${sw.power ? "btn-ok" : "btn-ghost"}" id="ts-conv-power" type="button" ${sw.power ? "disabled" : ""}>${sw.power ? "✓ 主電源ON" : "① ⏻ 主電源 (2)"}</button>
        <button class="btn ${sw.heat ? "btn-ok" : "btn-ghost"}" id="ts-conv-heat" type="button" ${!sw.power || sw.heat ? "disabled" : ""}>${sw.heat ? "✓ 加熱ON" : "🔥 加熱 (3)"}</button>
      `;
      toolSwitchBar.querySelector("#ts-conv-spd-std")?.addEventListener("click", () => handleConveyorSwitchClickFn("speed_std"));
      toolSwitchBar.querySelector("#ts-conv-spd-slow")?.addEventListener("click", () => handleConveyorSwitchClickFn("speed_slow"));
      toolSwitchBar.querySelector("#ts-conv-belt")?.addEventListener("click", () => handleConveyorSwitchClickFn("belt"));
      toolSwitchBar.querySelector("#ts-conv-power")?.addEventListener("click", () => handleConveyorSwitchClickFn("power"));
      toolSwitchBar.querySelector("#ts-conv-heat")?.addEventListener("click", () => handleConveyorSwitchClickFn("heat"));
    } else if (game.selectedDryerId === "heatpress" && handleHeatPressActionFn) {
      const hp = game.heatPressUi || { placed: false, running: false, remSec: 12 };
      if (hp.running) {
        toolSwitchBar.innerHTML = `<span style="font-size:12px;font-weight:700;color:#fb923c;padding:4px 10px;">♨ ヒートプレス圧着中（165℃）… 残り ${hp.remSec}秒</span>`;
      } else if (!hp.placed) {
        toolSwitchBar.innerHTML = `
          ${dryerTabsHtml}
          <button class="btn btn-primary" id="ts-hp-place" type="button">① 生地＆剥離紙をセット (1)</button>
          <span style="font-size:11px;color:#cbd5e1;padding:0 6px;">またはプレス機をクリック</span>
        `;
        toolSwitchBar.querySelector("#ts-hp-place")?.addEventListener("click", () => handleHeatPressActionFn("place"));
      } else {
        toolSwitchBar.innerHTML = `
          ${dryerTabsHtml}
          <button class="btn btn-primary" id="ts-hp-start" type="button">② レバーを閉じて熱プレス発動 (Enter)</button>
        `;
        toolSwitchBar.querySelector("#ts-hp-start")?.addEventListener("click", () => handleHeatPressActionFn("start"));
      }
    } else if (game.selectedDryerId === "flash" && handleFlashActionFn) {
      const fl = game.flashUi || { positioned: false, running: false, remSec: 15, timerSec: 15, densityLabel: "標準", recSec: 15, hex: "#1d3557" };
      if (fl.running) {
        toolSwitchBar.innerHTML = `<span style="font-size:12px;font-weight:700;color:#fb923c;padding:4px 10px;">🔥 フラッシュ乾燥中（設定 ${fl.timerSec}秒）… 残り ${fl.remSec}秒</span>`;
      } else if (!fl.positioned) {
        toolSwitchBar.innerHTML = `
          ${dryerTabsHtml}
          <button class="btn btn-primary" id="ts-fl-move" type="button">① プラテン上へ移動 (1)</button>
          <span style="font-size:11px;color:#cbd5e1;padding:0 6px;">または3D乾燥機をクリック</span>
        `;
        toolSwitchBar.querySelector("#ts-fl-move")?.addEventListener("click", () => handleFlashActionFn("move"));
      } else {
        toolSwitchBar.innerHTML = `
          ${dryerTabsHtml}
          <span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#f8fafc;padding:0 6px;white-space:nowrap;">
            <span style="width:12px;height:12px;border-radius:50%;background:${fl.hex};border:1px solid #fff;display:inline-block;flex-shrink:0;"></span>
            <span>濃さ:<strong>${fl.densityLabel}</strong></span>
            <span style="color:#fde047;font-weight:700;">（推奨目安 ${fl.recSec}秒）</span>
          </span>
          <button class="btn btn-ghost" id="ts-fl-m5" type="button" style="padding:4px 8px;">-5s</button>
          <button class="btn btn-ghost" id="ts-fl-m1" type="button" style="padding:4px 8px;">-1s</button>
          <strong style="font-size:13px;color:#fde047;min-width:52px;text-align:center;white-space:nowrap;">⏱ ${fl.timerSec}秒</strong>
          <button class="btn btn-ghost" id="ts-fl-p1" type="button" style="padding:4px 8px;">+1s</button>
          <button class="btn btn-ghost" id="ts-fl-p5" type="button" style="padding:4px 8px;">+5s</button>
          <button class="btn btn-primary" id="ts-fl-start" type="button">③ ${fl.timerSec}秒で発動 (Enter)</button>
        `;
        toolSwitchBar.querySelector("#ts-fl-m5")?.addEventListener("click", () => handleFlashActionFn("adj", -5));
        toolSwitchBar.querySelector("#ts-fl-m1")?.addEventListener("click", () => handleFlashActionFn("adj", -1));
        toolSwitchBar.querySelector("#ts-fl-p1")?.addEventListener("click", () => handleFlashActionFn("adj", 1));
        toolSwitchBar.querySelector("#ts-fl-p5")?.addEventListener("click", () => handleFlashActionFn("adj", 5));
        toolSwitchBar.querySelector("#ts-fl-start")?.addEventListener("click", () => handleFlashActionFn("start"));
      }
    } else if (game.selectedDryerId === "heatgun") {
      toolSwitchBar.innerHTML = isRunning
        ? `<span style="font-size:12px;font-weight:700;color:#fb923c;padding:4px 10px;">🔥 ヒートガンをデザインに沿ってドラッグして高温熱定着しよう！</span>`
        : `
          ${dryerTabsHtml}
          <button class="btn btn-primary" id="ts-hair-start" type="button">▶ ヒートガンで乾燥スタート</button>
        `;
      toolSwitchBar.querySelector("#ts-hair-start")?.addEventListener("click", () => {
        if (startDryerFn) startDryerFn();
      });
    } else {
      toolSwitchBar.innerHTML = isRunning
        ? `<span style="font-size:12px;font-weight:700;color:#7dd3fc;padding:4px 10px;">💨 ドライヤーをデザインに沿ってドラッグして乾燥させよう！</span>`
        : `
          ${dryerTabsHtml}
          <button class="btn btn-primary" id="ts-hair-start" type="button">▶ ドライヤーで乾燥スタート</button>
        `;
      toolSwitchBar.querySelector("#ts-hair-start")?.addEventListener("click", () => {
        if (startDryerFn) startDryerFn();
      });
    }

    if (!isRunning && selectDryerFn) {
      toolSwitchBar.querySelectorAll(".ts-dry-sel-btn").forEach((b) => {
        b.addEventListener("click", () => selectDryerFn(b.dataset.dryerId));
      });
    }
  } else if (game.step === "print" && game.printSubstep === "pack" && handlePackActionFn) {
    const pk = game.packState || { mode: "pack", hungCount: 0, bagOpened: false, folded: false, slidIn: false, boxed: false, taped: false };
    toolSwitchBar.classList.remove("hidden");
    if (pk.mode === "hanger") {
      const done = pk.hungCount >= 2;
      toolSwitchBar.innerHTML = done
        ? `<span style="font-size:12px;font-weight:700;color:#86efac;padding:4px 10px;">✓ ハンガー掛け完了 (2/2着)</span>`
        : `<button class="btn btn-ghost" id="ts-pk-hang" type="button">👕 ハンガーに掛ける (${pk.hungCount}/2着) [Space]</button>`;
      const b = toolSwitchBar.querySelector("#ts-pk-hang");
      if (b) b.addEventListener("click", () => handlePackActionFn("hanger"));
    } else {
      toolSwitchBar.innerHTML = `
        <button class="btn ${pk.bagOpened ? "btn-ok" : "btn-ghost"}" id="ts-pk-open" type="button" ${pk.bagOpened ? "disabled" : ""}>${pk.bagOpened ? "✓ ①袋の口広済" : "① OPP袋の口を広げる (1)"}</button>
        <button class="btn ${pk.folded ? "btn-ok" : "btn-ghost"}" id="ts-pk-fold" type="button" ${!pk.bagOpened || pk.folded ? "disabled" : ""}>${pk.folded ? "✓ ②畳み済" : "② 納品物を畳む (2)"}</button>
        <button class="btn ${pk.slidIn ? "btn-ok" : "btn-ghost"}" id="ts-pk-slide" type="button" ${!pk.folded || pk.slidIn ? "disabled" : ""}>${pk.slidIn ? "✓ ③袋入れ済" : "③ 袋に入れる (3)"}</button>
        <button class="btn ${pk.boxed ? "btn-ok" : "btn-ghost"}" id="ts-pk-box" type="button" ${!pk.slidIn || pk.boxed ? "disabled" : ""}>${pk.boxed ? "✓ ④箱入れ済" : "④ 段ボールへ (4)"}</button>
        <button class="btn ${pk.taped ? "btn-ok" : "btn-ghost"}" id="ts-pk-tape" type="button" ${!pk.boxed || pk.taped ? "disabled" : ""}>${pk.taped ? "✓ ⑤封かん済" : "⑤ 蓋閉じ＆封 (5)"}</button>
      `;
      toolSwitchBar.querySelector("#ts-pk-open").addEventListener("click", () => handlePackActionFn("open_bag"));
      toolSwitchBar.querySelector("#ts-pk-fold").addEventListener("click", () => handlePackActionFn("fold"));
      toolSwitchBar.querySelector("#ts-pk-slide").addEventListener("click", () => handlePackActionFn("slide"));
      toolSwitchBar.querySelector("#ts-pk-box").addEventListener("click", () => handlePackActionFn("box"));
      toolSwitchBar.querySelector("#ts-pk-tape").addEventListener("click", () => handlePackActionFn("tape"));
    }
  } else if (
    game.step === "print" &&
    game.printSubstep === "squeegee" &&
    game.sqInspecting
  ) {
    const issues = game.printIssues || {};
    if (game.sqViewingScreen) {
      toolSwitchBar.classList.remove("hidden");
      toolSwitchBar.innerHTML = `
        <span style="font-size:11px;color:#7dd3fc;font-weight:800;padding:0 6px;">🔍 版上の詰まっている箇所をクリックして除去！</span>
        <button class="btn btn-ghost" id="ts-sq-back-garment" type="button">👕 生地の検品に戻る</button>
      `;
      toolSwitchBar.querySelector("#ts-sq-back-garment").addEventListener("click", () => {
        setSqueegeeInspectScreenView(false);
      });
    } else if (issues.clog || issues.faded || issues.bleed) {
      toolSwitchBar.classList.remove("hidden");
      toolSwitchBar.innerHTML = `
        ${issues.clog ? `<button class="btn btn-primary" id="ts-sq-view-screen" type="button">🔍 版を見て詰まりを修正</button>` : ""}
        ${issues.faded ? `<button class="btn btn-uv" id="ts-sq-reprint" type="button">🔧 版を下げて再ストローク</button>` : ""}
        ${issues.bleed ? `<span style="font-size:11px;color:#fde68a;font-weight:700;padding:0 6px;">✨ 生地のはみ出しをクリックで拭き取り</span>` : ""}
      `;
      toolSwitchBar.querySelector("#ts-sq-view-screen")?.addEventListener("click", () => {
        setSqueegeeInspectScreenView(true);
      });
      toolSwitchBar.querySelector("#ts-sq-reprint")?.addEventListener("click", startFadedReprintStroke);
    } else {
      toolSwitchBar.classList.add("hidden");
    }
  } else if (
    game.step === "print" &&
    game.printSubstep === "squeegee" &&
    !game.sqInspecting &&
    game.strokeNum === 1 &&
    game.squeegeeMaxV < 0.12
  ) {
    toolSwitchBar.classList.remove("hidden");
    toolSwitchBar.innerHTML = `
      <button class="btn ${game.inkFloodCount >= 1 ? "btn-ok" : "btn-ghost"}" id="ts-sq-flood" type="button">
        ${game.inkFloodCount >= 1 ? "✓ " : "🖌 "}手前に倒して戻す（インク馴染ませ ${game.inkFloodCount}/2回 • F）
      </button>
      <span style="font-size:10.5px;color:#fde68a;padding:0 6px;font-weight:700;">3DスキージをクリックでもOK</span>
    `;
    toolSwitchBar.querySelector("#ts-sq-flood").addEventListener("click", performSqueegeeFloodTilt);
  } else if (game.step === "cleanup" && game.cleanupSubstep === "tidy") {
    toolSwitchBar.classList.remove("hidden");
    toolSwitchBar.innerHTML = `
      <button class="btn ${game.screenRacked ? "btn-ok" : "btn-ghost"}" id="ts-tidy-rack" type="button" ${game.screenRacked ? "disabled" : ""}>${game.screenRacked ? "✓ 版を収納済" : "① 版を乾燥ラックへ (1)"}</button>
      <button class="btn ${game.jarClosed ? "btn-ok" : "btn-ghost"}" id="ts-tidy-jar" type="button" ${game.jarClosed ? "disabled" : ""}>${game.jarClosed ? "✓ インク蓋を閉め済" : "② 上の台のインク蓋を閉める (2)"}</button>
    `;
    toolSwitchBar.querySelector("#ts-tidy-rack").addEventListener("click", () => {
      game.screenRacked = true;
      studio.setTidyState({ screenOnRack: true });
      drawCleanupSubstep();
    });
    toolSwitchBar.querySelector("#ts-tidy-jar").addEventListener("click", () => {
      game.jarClosed = true;
      studio.setTidyState({ jarClosed: true });
      drawCleanupSubstep();
    });
  } else {
    toolSwitchBar.classList.add("hidden");
  }
}

function flipCarpenterSquareX() {
  game.squareFlipped = !game.squareFlipped;
  studio.setSquareFlipped(game.squareFlipped, game.squareFlippedY);
}

function flipCarpenterSquareY() {
  game.squareFlippedY = !game.squareFlippedY;
  studio.setSquareFlipped(game.squareFlipped, game.squareFlippedY);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function cleanupActiveStage() {
  stopExposureTimer();
  stopDryerTimer();
  stopSprayGlueSfx();
  clearStageReady();
  if (game.weightCamTimeoutId) {
    clearTimeout(game.weightCamTimeoutId);
    game.weightCamTimeoutId = null;
  }
  if (game.sqReturnRafId) {
    cancelAnimationFrame(game.sqReturnRafId);
    game.sqReturnRafId = null;
  }
  game.sqReturning = false;
  game.sqWaitRelease = false;
  game.pointerDown = false;
  game.tidyDragging = false;
  game.dryRunning = false;
  if (pcQuoteModal) pcQuoteModal.classList.add("hidden");
  if (activePcQuoteKeyHandler) {
    window.removeEventListener("keydown", activePcQuoteKeyHandler);
    activePcQuoteKeyHandler = null;
  }
  if (psModal) psModal.classList.add("hidden");
  if (tutOverlay) tutOverlay.classList.add("hidden");
  if (typeof uvStartDialog !== "undefined" && uvStartDialog) uvStartDialog.classList.add("hidden");
  if (typeof collectionModal !== "undefined" && collectionModal) collectionModal.classList.add("hidden");
  if (typeof importModal !== "undefined" && importModal) importModal.classList.add("hidden");
  if (typeof customModeModal !== "undefined" && customModeModal) customModeModal.classList.add("hidden");
  if (typeof colModelViewer !== "undefined" && colModelViewer) colModelViewer.setActive(false);
  openPcQuoteAppFn = null;
  openPsEditorFn = null;
  handleExposureWeightClickFn = null;
  handleUVSwitchToggleFn = null;
  handleConveyorSwitchClickFn = null;
  handleFlashActionFn = null;
  handleHeatPressActionFn = null;
  selectDryerFn = null;
  startDryerFn = null;
  handlePackActionFn = null;
}

function goToStep(step) {
  cleanupActiveStage();
  game.step = step;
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

let openPcQuoteAppFn = null;

function renderQuoteStep() {
  studio.setStation("desk");
  setHint("3Dデスク上のPC画面をクリックして、顧客からのメール確認＆見積もり作成を行おう！");
  const o = game.order;
  let dialogueBonus = null;
  let clientReplyText = "";
  const defaultPlate = 8000;
  const defaultUnit = Math.round((o.idealQuote - defaultPlate) / o.quantity / 50) * 50;

  let plateFee = defaultPlate;
  let unitPrice = defaultUnit;
  let activeQuoteTab = "mail";
  let quoteHelpOpen = false;

  // Draw desktop inbox notification preview onto the 3D PC monitor!
  const mailCan = document.createElement("canvas");
  mailCan.width = ART_SIZE;
  mailCan.height = ART_SIZE;
  const mctx = mailCan.getContext("2d");
  mctx.fillStyle = "#0f172a";
  mctx.fillRect(0, 0, ART_SIZE, ART_SIZE);
  mctx.fillStyle = "#1e3a8a";
  mctx.fillRect(0, 0, ART_SIZE, 64);
  mctx.fillStyle = "#ffffff";
  mctx.font = "bold 26px 'Noto Sans JP', sans-serif";
  mctx.fillText("✉ StudioMail — 受信トレイ (1件の未読)", 24, 42);

  mctx.fillStyle = "#1e293b";
  mctx.strokeStyle = "#38bdf8";
  mctx.lineWidth = 4;
  mctx.fillRect(28, 96, ART_SIZE - 56, 220);
  mctx.strokeRect(28, 96, ART_SIZE - 56, 220);

  mctx.fillStyle = "#fde047";
  mctx.font = "bold 24px 'Noto Sans JP', sans-serif";
  mctx.fillText(`📩 新着：${o.clientName}`, 48, 146);
  mctx.fillStyle = "#e2e8f0";
  mctx.font = "20px 'Noto Sans JP', sans-serif";
  mctx.fillText(`件名：${o.title} 見積もり依頼`, 48, 192);
  mctx.fillStyle = "#94a3b8";
  mctx.font = "18px 'Noto Sans JP', sans-serif";
  mctx.fillText(`仕様：${o.inkTypeLabel} / ${o.thicknessLabel} (${o.quantity}枚)`, 48, 232);
  mctx.fillText(`予算目安：¥${o.budget.toLocaleString()}`, 48, 268);

  mctx.fillStyle = "#2563eb";
  mctx.fillRect(86, 360, ART_SIZE - 172, 72);
  mctx.fillStyle = "#ffffff";
  mctx.font = "bold 24px 'Noto Sans JP', sans-serif";
  mctx.textAlign = "center";
  mctx.fillText("PC画面をクリックして開く", ART_SIZE / 2, 405);
  studio.updateFilmCanvas(mailCan, true);

  function drawGuideCard() {
    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 1 / 8 • PCで顧客対応 & 見積もり</div>
      <h2>${o.clientAvatar} ${o.clientName}</h2>
      <p>3Dデスク上の<strong>PCモニターをクリック</strong>してメール＆見積もりソフトを開き、顧客への返信と見積もり作成を行ってください。</p>
      <div class="card-box">
        <div class="meter-label"><span>案件</span><strong>${escapeHtml(o.title)}</strong></div>
        <div class="meter-label"><span>仕様</span><span>${o.inkTypeLabel} / ${o.thicknessLabel}</span></div>
        <div class="meter-label"><span>ヒアリング返信</span><strong style="color:${dialogueBonus !== null ? "#86efac" : "#fde68a"}">${dialogueBonus !== null ? "返信済み" : "未返信"}</strong></div>
      </div>
      <button class="btn btn-primary btn-full" id="btn-open-pc-quote">✉ PCでメール＆見積もりソフトを開く</button>
    `;
    panel.querySelector("#btn-open-pc-quote").addEventListener("click", openPcQuoteApp);
  }

  let selectedReplyText = "";

  function drawPcQuoteModal() {
    const total = plateFee + unitPrice * o.quantity;
    const estProfit = total - o.materialCost;
    const clientEmail = `${o.designId}@client-order.jp`;
    const studioName = (studioNameInput?.value || "アソベ印刷工房").trim() || "アソベ印刷工房";
    if (pcMailClientTab) {
      pcMailClientTab.textContent = `受信トレイ (1) - ${o.title} - StudioMail`;
    }

    pcQuoteBody.innerHTML = `
      <div class="gm-subject-row">
        <h3>【お見積り依頼】${escapeHtml(o.title)}（${o.quantity}枚）</h3>
        <span class="gm-chip">受信トレイ</span>
        <span class="gm-chip gm-chip-blue">${o.inkTypeLabel} / ${o.thicknessLabel}</span>
      </div>

      <!-- Message 1: Client Initial Inquiry -->
      <div class="gm-msg">
        <div class="gm-msg-avatar">${o.clientAvatar}</div>
        <div class="gm-msg-main">
          <div class="gm-msg-meta">
            <span class="gm-msg-sender">${o.clientName} <span class="gm-msg-addr">&lt;${clientEmail}&gt;</span></span>
            <span class="gm-msg-time">10:12 (5分前) ☆ ↩</span>
          </div>
          <div style="font-size:11px;color:#6b7280;margin-bottom:6px;">To: ${studioName} ▾</div>
          <div class="gm-msg-body">${o.greeting}</div>
        </div>
      </div>

      ${
        selectedReplyText
          ? `
        <!-- Message 2: Your Sent Reply -->
        <div class="gm-msg">
          <div class="gm-msg-avatar gm-msg-avatar-me">工</div>
          <div class="gm-msg-main">
            <div class="gm-msg-meta">
              <span class="gm-msg-sender">${studioName} <span class="gm-msg-addr">&lt;info@asobe-studio.jp&gt;</span></span>
              <span class="gm-msg-time">10:15 (たった今)</span>
            </div>
            <div style="font-size:11px;color:#6b7280;margin-bottom:6px;">To: ${o.clientName} ▾</div>
            <div class="gm-msg-body">${selectedReplyText}</div>
          </div>
        </div>

        <!-- Message 3: Client Follow-up Reply -->
        <div class="gm-msg" style="background:rgba(16,185,129,0.14);border-radius:10px;padding:10px 12px;border:1px solid rgba(52,211,153,0.4);">
          <div class="gm-msg-avatar">${o.clientAvatar}</div>
          <div class="gm-msg-main">
            <div class="gm-msg-meta">
              <span class="gm-msg-sender">${o.clientName} <span class="gm-msg-addr">&lt;${clientEmail}&gt;</span></span>
              <span class="gm-msg-time">10:16 (新着)</span>
            </div>
            <div class="gm-msg-body" style="color:#86efac;font-weight:600;">${clientReplyText}</div>
          </div>
        </div>
      `
          : ""
      }

      <!-- Gmail Inline Reply & Estimate Attachment Composer -->
      <div class="gm-reply-composer">
        <div class="gm-reply-header">
          <span>↩ 返信先：<strong>${o.clientName}</strong> &lt;${clientEmail}&gt;</span>
        </div>

        <div id="pc-dialogue-choices" class="${quoteHelpOpen && dialogueBonus === null ? "gm-step-highlight" : ""}" style="display:flex;flex-direction:column;gap:6px;padding:4px;"></div>

        <!-- Attached Estimate File Card (opens Estimate Tab) -->
        <div class="gm-attach-card ${quoteHelpOpen && dialogueBonus !== null ? "gm-step-highlight" : ""}" id="pc-attach-card">
          <div>
            <div style="font-size:13px;font-weight:700;color:#f8fafc;">📎 見積書_${o.designId}_${o.quantity}枚.pdf</div>
            <div style="font-size:12px;color:#cbd5e1;margin-top:2px;">
              お見積り合計：<strong id="pc-mail-total" style="color:#ffffff;">¥${total.toLocaleString()}</strong>
              <span style="margin-left:10px;color:#94a3b8;">原価 ¥${o.materialCost.toLocaleString()}</span>
              <span style="margin-left:10px;color:${estProfit > 5000 ? "#4ade80" : "#f87171"};">粗利 ¥${estProfit.toLocaleString()}</span>
            </div>
          </div>
          <button class="btn btn-primary btn-sm" id="pc-btn-open-estimate" type="button">
            📄 見積もり情報を見る <span class="gm-kbd-hint">E</span>
          </button>
        </div>

        <div class="gm-send-row">
          <button class="gm-send-btn" id="pc-btn-send-quote" type="button" ${dialogueBonus === null ? "disabled" : ""}>
            ${dialogueBonus === null ? "返信文を選択してください" : "送信 ➤ (Enter)"}
          </button>
          <span id="pc-quote-feedback" style="font-size:12px;font-weight:700;color:#fde047;"></span>
        </div>
      </div>
    `;

    const renderHelpBubble = () => {
      if (!pcQuoteHelpBubble) return;
      pcQuoteHelpBubble.classList.toggle("hidden", !quoteHelpOpen);
      if (!quoteHelpOpen) return;
      if (dialogueBonus === null) {
        pcQuoteHelpBubble.innerHTML = `
          <div style="font-weight:800;color:#fde047;margin-bottom:4px;">手順 1 / 2：返信文を選ぶ</div>
          <div>黄色く強調された<strong>返信文の候補</strong>をクリック（または <kbd class="gm-kbd-hint">1</kbd>〜<kbd class="gm-kbd-hint">3</kbd> キー）して選択してください。</div>
        `;
      } else if (activeQuoteTab === "mail") {
        pcQuoteHelpBubble.innerHTML = `
          <div style="font-weight:800;color:#fde047;margin-bottom:4px;">手順 2 / 2：見積金額を確認して送信</div>
          <div>強調された<strong>「見積もり情報を見る」</strong>（<kbd class="gm-kbd-hint">E</kbd>）で見積書タブを開いて金額を入力し、戻って<strong>送信</strong>（<kbd class="gm-kbd-hint">Enter</kbd>）してください。</div>
        `;
      } else {
        pcQuoteHelpBubble.innerHTML = `
          <div style="font-weight:800;color:#fde047;margin-bottom:4px;">手順 2 / 2：金額を入力して戻る</div>
          <div>強調された<strong>製版代・印刷単価</strong>を数値入力して確認したら、<strong>「← メール画面へ戻る」</strong>（<kbd class="gm-kbd-hint">B</kbd> / <kbd class="gm-kbd-hint">Esc</kbd>）で戻って送信しましょう。</div>
        `;
      }
    };

    const drawEstimateTab = () => {
      if (!pcEstimateView) return;
      const curTotal = plateFee + unitPrice * o.quantity;
      const curProfit = curTotal - o.materialCost;
      const defaultTotal = defaultPlate + defaultUnit * o.quantity;
      const hiClass = quoteHelpOpen && dialogueBonus !== null ? "gm-step-highlight" : "";

      pcEstimateView.innerHTML = `
        <div class="gm-estimate-topbar">
          <button class="btn btn-ghost btn-sm" id="pc-btn-back-mail" type="button">
            ← メール画面へ戻る <span class="gm-kbd-hint">B</span>
          </button>
          <span style="font-size:13px;font-weight:800;color:#e2e8f0;">📄 見積書_${o.designId}_${o.quantity}枚.pdf</span>
          <button class="btn btn-ghost btn-sm" id="pc-q-reset-default" type="button">基準額に戻す</button>
        </div>

        <div class="gm-estimate-doc">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid rgba(148,163,184,0.2);padding-bottom:12px;">
            <div>
              <div style="font-size:18px;font-weight:900;color:#f8fafc;">御 見 積 書</div>
              <div style="font-size:12px;color:#94a3b8;margin-top:4px;">${o.clientName} 御中</div>
            </div>
            <div style="text-align:right;font-size:12px;color:#cbd5e1;">
              <div><strong>${studioName}</strong></div>
              <div style="color:#94a3b8;">品目：${o.title}（${o.quantity}枚）</div>
            </div>
          </div>

          <div id="pc-estimate-inputs" class="${hiClass}" style="display:flex;flex-direction:column;gap:10px;padding:6px;">
            <div class="gm-estimate-row">
              <div>
                <div style="font-size:14px;font-weight:700;color:#f8fafc;">製版代</div>
                <div style="font-size:11.5px;color:#94a3b8;">基準額：¥${defaultPlate.toLocaleString()}</div>
              </div>
              <label style="display:inline-flex;align-items:center;gap:6px;">
                <span style="color:#94a3b8;font-weight:700;">¥</span>
                <input id="pc-q-plate-num" class="gm-price-input" type="number" min="0" max="100000" step="100" value="${plateFee}" aria-label="製版代" />
              </label>
            </div>

            <div class="gm-estimate-row">
              <div>
                <div style="font-size:14px;font-weight:700;color:#f8fafc;">印刷単価（1枚あたり × ${o.quantity}枚）</div>
                <div style="font-size:11.5px;color:#94a3b8;">基準単価：¥${defaultUnit.toLocaleString()}</div>
              </div>
              <label style="display:inline-flex;align-items:center;gap:6px;">
                <span style="color:#94a3b8;font-weight:700;">¥</span>
                <input id="pc-q-unit-num" class="gm-price-input" type="number" min="0" max="10000" step="10" value="${unitPrice}" aria-label="印刷単価" />
              </label>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;padding-top:12px;border-top:1px solid rgba(148,163,184,0.22);font-size:13px;color:#cbd5e1;">
            <span>お見積り合計：<strong id="pc-q-total" style="font-size:18px;color:#ffffff;">¥${curTotal.toLocaleString()}</strong> <span style="font-size:11.5px;color:#94a3b8;">（基準合計 ¥${defaultTotal.toLocaleString()}）</span></span>
            <span>資材原価：¥${o.materialCost.toLocaleString()}</span>
            <span>見込み粗利：<strong id="pc-q-profit" style="color:${curProfit > 5000 ? "#4ade80" : "#f87171"};">¥${curProfit.toLocaleString()}</strong></span>
          </div>

          <div style="display:flex;justify-content:flex-end;">
            <button class="btn btn-primary" id="pc-btn-back-mail-bottom" type="button">
              ← 金額を確定してメール画面へ戻る <span class="gm-kbd-hint">B</span>
            </button>
          </div>
        </div>
      `;

      const plateNumInput = pcEstimateView.querySelector("#pc-q-plate-num");
      const unitNumInput = pcEstimateView.querySelector("#pc-q-unit-num");
      const totalEl = pcEstimateView.querySelector("#pc-q-total");
      const profitEl = pcEstimateView.querySelector("#pc-q-profit");

      const syncEstimateTotals = () => {
        const nextTotal = plateFee + unitPrice * o.quantity;
        const nextProfit = nextTotal - o.materialCost;
        if (totalEl) totalEl.textContent = `¥${nextTotal.toLocaleString()}`;
        if (profitEl) {
          profitEl.textContent = `¥${nextProfit.toLocaleString()}`;
          profitEl.style.color = nextProfit > 5000 ? "#4ade80" : "#f87171";
        }
      };

      plateNumInput.addEventListener("input", (e) => {
        const raw = Number(e.target.value);
        if (Number.isFinite(raw) && raw >= 0) {
          plateFee = Math.round(raw);
          syncEstimateTotals();
        }
      });
      plateNumInput.addEventListener("blur", () => {
        if (!Number.isFinite(plateFee) || plateFee < 0) plateFee = defaultPlate;
        plateNumInput.value = String(plateFee);
        syncEstimateTotals();
      });
      unitNumInput.addEventListener("input", (e) => {
        const raw = Number(e.target.value);
        if (Number.isFinite(raw) && raw >= 0) {
          unitPrice = Math.round(raw);
          syncEstimateTotals();
        }
      });
      unitNumInput.addEventListener("blur", () => {
        if (!Number.isFinite(unitPrice) || unitPrice < 0) unitPrice = defaultUnit;
        unitNumInput.value = String(unitPrice);
        syncEstimateTotals();
      });
      pcEstimateView.querySelector("#pc-q-reset-default").addEventListener("click", () => {
        plateFee = defaultPlate;
        unitPrice = defaultUnit;
        plateNumInput.value = String(defaultPlate);
        unitNumInput.value = String(defaultUnit);
        syncEstimateTotals();
      });
      pcEstimateView.querySelector("#pc-btn-back-mail").addEventListener("click", () => switchQuoteTab("mail"));
      pcEstimateView.querySelector("#pc-btn-back-mail-bottom").addEventListener("click", () => switchQuoteTab("mail"));
    };

    const switchQuoteTab = (tab) => {
      activeQuoteTab = tab === "estimate" ? "estimate" : "mail";
      const isEst = activeQuoteTab === "estimate";
      if (pcEstimateTabLabel) pcEstimateTabLabel.textContent = `見積書_${o.designId}_${o.quantity}枚.pdf`;
      if (pcTabEstimate) {
        if (isEst) pcTabEstimate.classList.remove("hidden");
        pcTabEstimate.classList.toggle("active", isEst);
      }
      if (pcTabMail) pcTabMail.classList.toggle("active", !isEst);
      if (pcMailHeader) pcMailHeader.classList.toggle("hidden", isEst);
      if (pcMailWorkspace) pcMailWorkspace.classList.toggle("hidden", isEst);
      if (pcEstimateView) pcEstimateView.classList.toggle("hidden", !isEst);
      if (pcUrlPill) {
        pcUrlPill.textContent = isEst
          ? `🔒  https://docs.silkscreen-studio.jp/estimates/${o.designId}_${o.quantity}.pdf`
          : "🔒  https://mail.silkscreen-studio.jp/mail/u/0/#inbox/FMfcgzGtx";
      }
      if (isEst) {
        drawEstimateTab();
      } else {
        drawPcQuoteModal();
      }
      renderHelpBubble();
    };

    const choiceWrap = pcQuoteBody.querySelector("#pc-dialogue-choices");
    o.dialogueChoices.forEach((c, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gm-choice-btn" + (dialogueBonus === c.bonus && clientReplyText === c.clientReply ? " selected" : "");
      btn.innerHTML = `<span class="gm-kbd-hint" style="margin:0 8px 0 0;">${idx + 1}</span>${escapeHtml(c.text)}`;
      btn.addEventListener("click", () => {
        dialogueBonus = c.bonus;
        selectedReplyText = c.text;
        clientReplyText = c.clientReply;
        drawPcQuoteModal();
        drawGuideCard();
      });
      choiceWrap.appendChild(btn);
    });

    pcQuoteBody.querySelector("#pc-btn-open-estimate").addEventListener("click", () => switchQuoteTab("estimate"));
    if (pcTabMail) pcTabMail.onclick = () => switchQuoteTab("mail");
    if (pcTabEstimate) pcTabEstimate.onclick = () => switchQuoteTab("estimate");
    if (pcQuoteHelpBtn) {
      pcQuoteHelpBtn.onclick = () => {
        quoteHelpOpen = !quoteHelpOpen;
        if (activeQuoteTab === "estimate") drawEstimateTab();
        else drawPcQuoteModal();
        renderHelpBubble();
      };
    }

    const submitQuoteAction = () => {
      if (dialogueBonus === null) return;
      const result = evaluateQuote(o, plateFee, unitPrice, dialogueBonus ?? 10);
      const fb = pcQuoteBody.querySelector("#pc-quote-feedback");
      if (fb) fb.textContent = result.message;
      if (result.accepted) {
        game.scores.quote = result.quoteScore;
        game.profit = result.profit;
        game.totalQuote = result.totalQuote;
        pcQuoteModal.classList.add("hidden");
        if (activePcQuoteKeyHandler) {
          window.removeEventListener("keydown", activePcQuoteKeyHandler);
          activePcQuoteKeyHandler = null;
        }
        playStepClearEffect("見積り・受注完了！", () => goToStep("vector"));
      }
    };

    pcQuoteBody.querySelector("#pc-btn-send-quote").addEventListener("click", submitQuoteAction);

    // Bind scoped keyboard shortcuts for STEP 1 PC Mail & Estimate tabs
    if (activePcQuoteKeyHandler) {
      window.removeEventListener("keydown", activePcQuoteKeyHandler);
    }
    activePcQuoteKeyHandler = (e) => {
      if (pcQuoteModal.classList.contains("hidden")) return;
      const tag = e.target?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA";

      if (e.key === "Escape" && activeQuoteTab === "estimate") {
        e.preventDefault();
        switchQuoteTab("mail");
        return;
      }
      if (typing) return;

      if (e.key === "?") {
        e.preventDefault();
        quoteHelpOpen = !quoteHelpOpen;
        if (activeQuoteTab === "estimate") drawEstimateTab();
        else drawPcQuoteModal();
        renderHelpBubble();
        return;
      }
      if (activeQuoteTab === "mail") {
        if (e.key === "1" || e.key === "2" || e.key === "3") {
          const idx = Number(e.key) - 1;
          const c = o.dialogueChoices[idx];
          if (c) {
            e.preventDefault();
            dialogueBonus = c.bonus;
            selectedReplyText = c.text;
            clientReplyText = c.clientReply;
            drawPcQuoteModal();
            drawGuideCard();
          }
          return;
        }
        if (e.key === "e" || e.key === "E") {
          e.preventDefault();
          switchQuoteTab("estimate");
          return;
        }
        if (e.key === "Enter" && dialogueBonus !== null) {
          e.preventDefault();
          submitQuoteAction();
        }
      } else if (activeQuoteTab === "estimate") {
        if (e.key === "b" || e.key === "B") {
          e.preventDefault();
          switchQuoteTab("mail");
        }
      }
    };
    window.addEventListener("keydown", activePcQuoteKeyHandler);

    renderHelpBubble();
  }

  function openPcQuoteApp() {
    activeQuoteTab = "mail";
    quoteHelpOpen = false;
    if (pcTabMail) pcTabMail.classList.add("active");
    if (pcTabEstimate) {
      pcTabEstimate.classList.add("hidden");
      pcTabEstimate.classList.remove("active");
    }
    if (pcMailHeader) pcMailHeader.classList.remove("hidden");
    if (pcMailWorkspace) pcMailWorkspace.classList.remove("hidden");
    if (pcEstimateView) pcEstimateView.classList.add("hidden");
    if (pcUrlPill) pcUrlPill.textContent = "🔒  https://mail.silkscreen-studio.jp/mail/u/0/#inbox/FMfcgzGtx";
    pcQuoteModal.classList.remove("hidden");
    drawPcQuoteModal();
  }

  if (pcQuoteClose) {
    pcQuoteClose.onclick = () => {
      pcQuoteModal.classList.add("hidden");
      if (activePcQuoteKeyHandler) {
        window.removeEventListener("keydown", activePcQuoteKeyHandler);
        activePcQuoteKeyHandler = null;
      }
      drawGuideCard();
    };
  }

  openPcQuoteAppFn = openPcQuoteApp;
  drawGuideCard();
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
    const psWorkspace = document.getElementById("ps-workspace");
    const btnTogglePsGuide = document.getElementById("ps-btn-toggle-guide");
    const psCompactBar = document.getElementById("ps-compact-bar");
    const psCompactVq = document.getElementById("ps-compact-vq");
    const psCompactBarFill = document.getElementById("ps-compact-bar-fill");
    const psCompactTombo = document.getElementById("ps-compact-tombo");
    const psCompactApply = document.getElementById("ps-compact-apply");

    let psGuideHidden = false;
    function syncPsGuideVisibility() {
      if (!psWorkspace) return;
      psWorkspace.classList.toggle("guide-hidden", psGuideHidden);
      if (psCompactBar) psCompactBar.classList.toggle("hidden", !psGuideHidden);
      if (btnTogglePsGuide) {
        btnTogglePsGuide.textContent = psGuideHidden ? "ガイドを表示" : "ガイドを隠す";
      }
    }
    syncPsGuideVisibility();
    if (btnTogglePsGuide) {
      btnTogglePsGuide.onclick = () => {
        psGuideHidden = !psGuideHidden;
        syncPsGuideVisibility();
      };
    }
    if (psCompactTombo) psCompactTombo.onclick = () => btnTombo.click();
    if (psCompactApply) psCompactApply.onclick = () => btnApply.click();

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
        buildFinalStencil();
        studio.updateFilmCanvas(game.stencilCanvas, true);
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

      // 3) Vivid high-contrast blue target circles on still-blurry contour zones so user immediately sees where to click
      if (sharpnessPct < 100) {
        psCtx.save();
        let shown = 0;
        for (let gy = 0; gy < G && shown < 6; gy += 2) {
          for (let gx = 0; gx < G && shown < 6; gx += 2) {
            if (cells[gy * G + gx] === 1) {
              const cx = (gx + 0.5) * cellPx;
              const cy = (gy + 0.5) * cellPx;
              // Crisp white outer halo for contrast on dark & light areas
              psCtx.beginPath();
              psCtx.arc(cx, cy, 17, 0, Math.PI * 2);
              psCtx.strokeStyle = "rgba(255, 255, 255, 0.95)";
              psCtx.lineWidth = 6;
              psCtx.stroke();
              // Vivid electric-blue ring + fill + solid center dot
              psCtx.beginPath();
              psCtx.arc(cx, cy, 17, 0, Math.PI * 2);
              psCtx.fillStyle = "rgba(2, 132, 199, 0.34)";
              psCtx.fill();
              psCtx.strokeStyle = "#0284c7";
              psCtx.lineWidth = 3.5;
              psCtx.stroke();
              psCtx.beginPath();
              psCtx.arc(cx, cy, 4.5, 0, Math.PI * 2);
              psCtx.fillStyle = "#0369a1";
              psCtx.fill();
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
        badge.classList.remove("hidden");
        badge.textContent = "✨ ベクター化＆トンボ完了！Enterキー（または確定ボタン）で次の工程へ進めます";
      }

      btnTombo.className = regMarks ? "btn btn-ok btn-full" : "btn btn-ghost btn-full";
      btnTombo.textContent = regMarks ? "✓ 上下中央トンボ配置済み" : "✚ 上下中央にトンボを打つ";

      const ready = sharpnessPct >= 100 && regMarks;
      btnApply.disabled = !ready;
      btnApply.textContent = ready
        ? "ベクター版下を確定して次へ (Enter)"
        : sharpnessPct < 100
          ? `輪郭をすべて鮮明にしよう (${sharpnessPct}%)`
          : "上下中央トンボを打ってから確定";

      // Sync always-visible compact bottom bar (when PS guide is hidden)
      if (psCompactVq) psCompactVq.textContent = `${sharpnessPct}%`;
      if (psCompactBarFill) psCompactBarFill.style.width = `${sharpnessPct}%`;
      if (psCompactTombo) {
        psCompactTombo.className = regMarks ? "btn btn-ok btn-sm" : "btn btn-primary btn-sm";
        psCompactTombo.textContent = regMarks ? "✓ トンボ配置済み" : "✚ 上下中央トンボを打つ";
      }
      if (psCompactApply) {
        psCompactApply.disabled = !ready;
        psCompactApply.textContent = ready ? "確定して次へ (Enter)" : "確定";
      }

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
      if (psCanvas.setPointerCapture) {
        try {
          psCanvas.setPointerCapture(e.pointerId);
        } catch {
          // ignore synthetic pointer events
        }
      }
      const { x, y } = canvasCoords(e);
      sharpenAt(x, y);
    };
    psCanvas.onpointermove = (e) => {
      if (!psDragging) return;
      const { x, y } = canvasCoords(e);
      sharpenAt(x, y);
    };
    psCanvas.onpointerup = () => {
      psDragging = false;
    };
    psCanvas.onpointercancel = () => {
      psDragging = false;
    };

    btnTombo.onclick = () => {
      regMarks = true;
      game.scores.vector = Math.min(100, Math.round(sharpnessPct * 0.85 + 15));
      if (sharpnessPct >= 100) {
        buildFinalStencil();
        studio.updateFilmCanvas(game.stencilCanvas, true);
      }
      renderPsCanvas();
    };

    psModal.querySelectorAll(".ps-tool").forEach((toolBtn) => {
      toolBtn.onclick = () => {
        psModal.querySelectorAll(".ps-tool").forEach((b) => b.classList.remove("active"));
        toolBtn.classList.add("active");
        if (toolBtn.dataset.tool === "tombo") {
          regMarks = true;
          game.scores.vector = Math.min(100, Math.round(sharpnessPct * 0.85 + 15));
          if (sharpnessPct >= 100) {
            buildFinalStencil();
            studio.updateFilmCanvas(game.stencilCanvas, true);
          }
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
      notifyStageReady(
        "ベクター版下＋トンボ完了！",
        () => playStepClearEffect("ベクター版下出力完了！", () => goToStep("emulsion")),
        "フィルム出力へ (Enter)"
      );
    };

    btnClose.onclick = () => {
      if (sharpnessPct >= 100) {
        buildFinalStencil();
        studio.updateFilmCanvas(game.stencilCanvas, true);
        if (regMarks) editorCommitted = true;
      } else {
        studio.updateFilmCanvas(psCanvas, true);
      }
      psModal.classList.add("hidden");
      drawPanel();
      if (editorCommitted) {
        notifyStageReady(
          "ベクター版下＋トンボ完了！",
          () => playStepClearEffect("ベクター版下出力完了！", () => goToStep("emulsion")),
          "フィルム出力へ (Enter)"
        );
      }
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
    if (bothDone) {
      notifyStageReady("上下22.5cm 印つけ達成！", () => {
        playStepClearEffect("22.5cm マジック印つけ完了！", () => {
          game.mountSubstep = "tape";
          drawFilmMountSubstep();
        });
      });
    }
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

/**
 * Shared high-precision UV exposure timer (used by both STEP 4 and STEP 5-4 Post-Exposure).
 * Computes elapsed seconds from performance.now() delta to eliminate setInterval drift.
 */
function startPrecisionUVExposureTimer({
  startSec,
  targetSec,
  spanSec,
  maxSec,
  secSelector,
  barSelector,
  waitingMsg,
  onMaxReached,
}) {
  if (game.exposureTimerId) {
    clearInterval(game.exposureTimerId);
    game.exposureTimerId = null;
  }
  const startedAtMs = performance.now();
  game.exposureSec = startSec;
  game.exposureTimerId = setInterval(() => {
    game.exposureSec = startSec + Math.max(0, (performance.now() - startedAtMs) / 1000);
    const p = Math.min(100, ((game.exposureSec - startSec) / spanSec) * 100);
    const inSweet = Math.abs(game.exposureSec - targetSec) <= 0.6;
    const secEl = panel.querySelector(secSelector);
    if (secEl) {
      secEl.textContent = `${game.exposureSec.toFixed(1)} 秒`;
      const barEl = panel.querySelector(barSelector);
      if (barEl) barEl.style.width = `${p}%`;
    }
    if (uvLiveHud && !uvLiveHud.classList.contains("hidden")) {
      uvLiveSec.textContent = `${game.exposureSec.toFixed(1)} 秒`;
      uvLiveBar.style.width = `${p}%`;
      uvLiveMsg.textContent = inSweet ? "✨ いま緑ゾーン！Space / Enter でストップ！" : waitingMsg;
      if (btnUvLiveStop) btnUvLiveStop.classList.toggle("in-sweet", inSweet);
    }
    if (uvTimerVal) {
      uvTimerVal.textContent = `${game.exposureSec.toFixed(1)}s`;
      uvTimerVal.classList.toggle("in-sweet", inSweet);
    }
    studio.updateUVTimerDisplay(game.exposureSec, true);
    if (game.exposureSec >= maxSec) {
      onMaxReached();
    }
  }, 40);
}

let handleExposureWeightClickFn = null;

let handleUVSwitchToggleFn = null;

function openUvStartDialog(title, onBegin) {
  if (!uvStartDialog) {
    onBegin();
    return;
  }
  if (uvStartTitle) uvStartTitle.textContent = title;
  uvStartDialog.classList.remove("hidden");
  btnUvDialogCancel.onclick = () => {
    uvStartDialog.classList.add("hidden");
  };
  btnUvDialogBegin.onclick = () => {
    uvStartDialog.classList.add("hidden");
    onBegin();
  };
}

function renderExposureStep() {
  studio.setStation("exposure_weights");
  studio.resetMeshTexture("coated");
  studio.updateMountFilmTexture(game.stencilCanvas);
  studio.setMountFilmState({ visible: true, offsetX: 0, offsetY: 0, taped: true });
  studio.setExposureWeights({ sponge: false, ironPlate: false, waterTank: false }, true);
  studio.updateUVTimerDisplay(88.0, false);
  handleUVSwitchToggleFn = null;
  if (uvLiveHud) uvLiveHud.classList.add("hidden");
  if (uvTimerPill) uvTimerPill.classList.add("hidden");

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
      if (game.weightCamTimeoutId) clearTimeout(game.weightCamTimeoutId);
      game.weightCamTimeoutId = setTimeout(() => {
        game.weightCamTimeoutId = null;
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

    setHint("奥の3D「⚡ UV露光SW」をクリック（またはSpaceキー）で露光開始！緑ゾーン（92.0秒）を狙ってストップしよう！");
    const pct = Math.min(100, Math.max(0, ((game.exposureSec - startSec) / spanSec) * 100));

    // Show bottom-right 92s timer pill & sync 3D front timer
    if (uvTimerPill && uvTimerVal) {
      uvTimerPill.classList.remove("hidden");
      uvTimerVal.textContent = `${game.exposureSec.toFixed(1)}s`;
      uvTimerVal.classList.toggle("in-sweet", Math.abs(game.exposureSec - targetSec) <= 0.6);
    }
    studio.updateUVTimerDisplay(game.exposureSec, game.exposureRunning);

    if (uvLiveHud) {
      if (game.exposureRunning) {
        uvLiveHud.classList.remove("hidden");
        uvLiveSec.textContent = `${game.exposureSec.toFixed(1)} 秒`;
        uvLiveBar.style.width = `${pct}%`;
        uvLiveMsg.textContent = "92.0秒（緑ゾーン）でストップ！";
        btnUvLiveStop.classList.remove("hidden");
      } else {
        uvLiveHud.classList.add("hidden");
      }
    }

    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 4 / 8 • 製版③ UV露光</div>
      <h2>適正時間でUV露光しよう</h2>
      <p>スポンジ・鉄板・ポリタンクで密着完了！<strong>奥側の3D露光スイッチ</strong>（または下のボタン／Spaceキー）で<strong>88.0秒</strong>からカウントが始まるので、<strong>92.0秒前後（緑ゾーン）</strong>で止めてください。</p>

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

    function startUVTimerNow() {
      if (finished || game.exposureRunning) return;
      game.exposureRunning = true;
      game.exposureSec = startSec;
      studio.state.lidClosed = false;
      studio.state.uvIntensity = 1;
      studio.setStation("exposure_active");
      btnToggle.textContent = "ここでUV露光をストップ！";
      btnToggle.className = "btn btn-primary btn-full";

      if (uvLiveHud) {
        uvLiveHud.classList.remove("hidden");
        uvLiveSec.textContent = `${startSec.toFixed(1)} 秒`;
        uvLiveBar.style.width = "0%";
        uvLiveMsg.textContent = "92.0秒（緑ゾーン）でストップ！";
        btnUvLiveStop.classList.remove("hidden");
      }

      startPrecisionUVExposureTimer({
        startSec,
        targetSec,
        spanSec,
        maxSec,
        secSelector: "#exp-sec",
        barSelector: "#bar-exp",
        waitingMsg: "92.0秒（緑ゾーン）で Space / Enter！",
        onMaxReached: finishExposure,
      });
    }

    function toggleUVExposure() {
      if (finished) return;
      if (!game.exposureRunning) {
        openUvStartDialog("UV露光タイマーの止め方", startUVTimerNow);
      } else {
        finishExposure();
      }
    }

    handleUVSwitchToggleFn = toggleUVExposure;
    if (btnUvLiveStop) btnUvLiveStop.onclick = toggleUVExposure;
    btnToggle.addEventListener("click", toggleUVExposure);

    btnNext.addEventListener("click", () => {
      if (uvLiveHud) uvLiveHud.classList.add("hidden");
      if (uvTimerPill) uvTimerPill.classList.add("hidden");
      playStepClearEffect("UV露光完了！", () => goToStep("washout"));
    });
  }

  function finishExposure() {
    stopExposureTimer();
    finished = true;
    studio.setStation("exposure");
    studio.updateUVTimerDisplay(game.exposureSec, false);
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
    notifyStageReady(`UV露光完了！（${game.exposureSec.toFixed(1)}秒 / ${score}点）`, () => {
      if (uvLiveHud) uvLiveHud.classList.add("hidden");
      if (uvTimerPill) uvTimerPill.classList.add("hidden");
      playStepClearEffect("UV露光完了！", () => goToStep("washout"));
    });
  }

  drawExposureUI();
}

/* ---------------- STEP 5: WET-RAG RUBBING WASHOUT (NO WATER JET!) ---------------- */

function renderWashoutStep() {
  game.washSubstep = "rub";
  game.maskingSlots = {
    edge_top: false,
    edge_bottom: false,
    edge_left: false,
    edge_right: false,
    tombo_top: false,
    tombo_bottom: false,
  };
  studio.setMaskingTapeState(game.maskingSlots, false);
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

  drawWashoutSubstep();
}

function initPlateDampSpots() {
  game.plateDryTool = "touch";
  game.plateLastTouchMsg = "版の上を手でなぞって湿っている箇所を探そう";
  game.cleanPlateCanvas = buildCleanPlateCanvas();
  // Place 4 random hidden damp spots across 4 quadrants so they never bunch up
  const quadrants = [
    [0.24, 0.44, 0.24, 0.44],
    [0.56, 0.78, 0.24, 0.44],
    [0.24, 0.44, 0.56, 0.78],
    [0.56, 0.78, 0.56, 0.78],
  ];
  game.plateDampSpots = quadrants.map(([u0, u1, v0, v1]) => ({
    u: u0 + Math.random() * (u1 - u0),
    v: v0 + Math.random() * (v1 - v0),
    discovered: false,
    dryPct: 0,
  }));
  redrawPlateDampVisuals();
}

function getPlateDryPct() {
  if (!game.plateDampSpots.length) return 100;
  const sum = game.plateDampSpots.reduce((acc, s) => acc + s.dryPct, 0);
  return Math.round(sum / game.plateDampSpots.length);
}

function redrawPlateDampVisuals() {
  if (!game.cleanPlateCanvas) game.cleanPlateCanvas = buildCleanPlateCanvas();
  const mctx = studio.meshCanvas.getContext("2d");
  mctx.clearRect(0, 0, ART_SIZE, ART_SIZE);
  mctx.drawImage(game.cleanPlateCanvas, 0, 0, ART_SIZE, ART_SIZE);

  // Draw visible blue damp rings ONLY for spots discovered by touching that aren't 100% dry yet!
  for (const s of game.plateDampSpots) {
    if (!s.discovered || s.dryPct >= 100) continue;
    const cx = s.u * ART_SIZE;
    const cy = s.v * ART_SIZE;
    const remain = (100 - s.dryPct) / 100;
    const r = 20 + remain * 28;
    mctx.save();
    mctx.fillStyle = `rgba(56, 189, 248, ${(0.22 + remain * 0.35).toFixed(2)})`;
    mctx.strokeStyle = `rgba(125, 211, 252, ${(0.55 + remain * 0.4).toFixed(2)})`;
    mctx.lineWidth = 4;
    mctx.beginPath();
    mctx.arc(cx, cy, r, 0, Math.PI * 2);
    mctx.fill();
    mctx.stroke();
    mctx.restore();
  }
  studio.refreshMeshTexture();
}

function drawWashoutSubstep() {
  onStageChanged();
  updateFlipSquareBtn();

  if (game.washSubstep === "rub") {
    studio.setStation("washout");
    studio.setMaskingTapeState(game.maskingSlots, false);
    setHint("水を含ませた雑巾で3Dの版をゴシゴシ擦って、絵柄と上下トンボを洗い落とそう！");

    const pct =
      game.washTargetCells > 0
        ? Math.min(100, Math.round((game.washClearedCells / game.washTargetCells) * 100))
        : 0;

    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 5 / 8 • 製版④-1 濡れ雑巾で洗い落とし</div>
      <h2>濡れ雑巾で乳剤を擦り落とそう</h2>
      <p>工房では水流を使えないため、バケツの水を含ませた<strong>濡れ雑巾</strong>で版の上を<strong>クリック＆ドラッグ</strong>して優しく擦り、絵柄と上下トンボの未露光乳剤を洗い落とします。</p>

      <div class="card-box">
        <div class="meter-label"><span>洗い落とし進捗</span><strong id="wo-pct">${pct}%</strong></div>
        <div class="meter-track"><div class="meter-fill" id="bar-wo" style="width:${pct}%"></div></div>
      </div>

      <button class="btn btn-primary btn-full" id="btn-to-dry-plate" ${pct < 88 ? "disabled" : ""}>現像完了！ドライヤーで版を乾かす</button>
    `;

    panel.querySelector("#btn-to-dry-plate").addEventListener("click", () => {
      playStepClearEffect("濡れ雑巾での現像完了！", () => {
        initPlateDampSpots();
        game.washSubstep = "dry";
        drawWashoutSubstep();
      });
    });
  } else if (game.washSubstep === "dry") {
    studio.setStation("washout_dry");
    studio.setMaskingTapeState(game.maskingSlots, false);
    studio.setPlateDryTool(game.plateDryTool, 0.5, 0.5, false);
    redrawPlateDampVisuals();

    const pct = getPlateDryPct();
    const foundCount = game.plateDampSpots.filter((s) => s.discovered).length;
    const driedCount = game.plateDampSpots.filter((s) => s.dryPct >= 100).length;
    const allDry = pct >= 100;

    setHint(
      game.plateDryTool === "touch"
        ? "版の上を手で触れて（ドラッグ）隠れた湿り箇所を見つけよう！（Spaceでドライヤーへ切替）"
        : "見つけた青い湿り箇所にドライヤーを当てて100%乾かそう！（Spaceで手確認へ切替）"
    );

    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 5 / 8 • 製版④-2 版のドライヤー乾燥</div>
      <h2>手で湿りを確認 → ドライヤーで100%乾かそう</h2>
      <p>見た目では乾いて見えても、ランダムに<strong>${game.plateDampSpots.length}箇所</strong>が湿っています。<strong>手で触れて発見</strong>し、<strong>ドライヤーで全て100%乾かす</strong>とマスキングへ進めます。</p>

      <div class="card-box">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <button class="btn ${game.plateDryTool === "touch" ? "btn-primary" : "btn-ghost"}" id="btn-pd-touch" type="button">✋ 手で触れて確認</button>
          <button class="btn ${game.plateDryTool === "dryer" ? "btn-primary" : "btn-ghost"}" id="btn-pd-dryer" type="button">💨 ドライヤーで乾かす</button>
        </div>
        <div style="font-size:12px;color:#fde68a;" id="pd-touch-msg">${game.plateLastTouchMsg}</div>
        <div class="meter-label"><span>湿り発見: ${foundCount}/${game.plateDampSpots.length} • 乾燥済: ${driedCount}/${game.plateDampSpots.length}</span><strong id="pd-pct">${pct}%</strong></div>
        <div class="meter-track"><div class="meter-fill" id="bar-pd" style="width:${pct}%"></div></div>
      </div>

      <button class="btn btn-primary btn-full" id="btn-to-mask" ${allDry ? "" : "disabled"}>
        ${allDry ? "完全乾燥100%！マスキングテープ貼りへ進む" : `すべての湿りを潰して100%にしてください (${pct}%)`}
      </button>
    `;

    panel.querySelector("#btn-pd-touch").addEventListener("click", () => {
      game.plateDryTool = "touch";
      drawWashoutSubstep();
    });
    panel.querySelector("#btn-pd-dryer").addEventListener("click", () => {
      game.plateDryTool = "dryer";
      drawWashoutSubstep();
    });
    panel.querySelector("#btn-to-mask").addEventListener("click", () => {
      playStepClearEffect("版の完全乾燥 完了！", () => {
        game.washSubstep = "mask";
        drawWashoutSubstep();
      });
    });

    if (allDry) {
      notifyStageReady("版の完全乾燥 100% 達成！", () => {
        playStepClearEffect("版の完全乾燥 完了！", () => {
          game.washSubstep = "mask";
          drawWashoutSubstep();
        });
      });
    }
    updateMiniStatus();
  } else if (game.washSubstep === "mask") {
    studio.setStation("washout_mask");
    studio.setMaskingTapeState(game.maskingSlots, true, false);
    setHint("版の縁の四角（4辺）と上下トンボの青いガイド（計6箇所）をクリックしてマスキングテープを貼ろう！");

    const labels = [
      ["edge_top", "上の縁（フチ）"],
      ["edge_bottom", "下の縁（フチ）"],
      ["edge_left", "左の縁（フチ）"],
      ["edge_right", "右の縁（フチ）"],
      ["tombo_top", "上のトンボ養生"],
      ["tombo_bottom", "下のトンボ養生"],
    ];
    const doneCount = labels.filter(([k]) => game.maskingSlots[k]).length;
    const allDone = doneCount === labels.length;

    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 5 / 8 • 製版④-2 マスキングテープ貼り</div>
      <h2>縁の四角とトンボにマスキングを貼ろう</h2>
      <p>印刷時のインク漏れとトンボの写り込みを防ぐため、3Dの版の<strong>縁の4辺（四角）</strong>と<strong>上下のトンボ</strong>（計6箇所）をクリックしてマスキングテープを貼ります。</p>

      <div class="card-box">
        <div class="meter-label"><span>マスキング貼付</span><strong>${doneCount} / ${labels.length} 箇所</strong></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;" id="mask-slot-btns"></div>
      </div>

      <button class="btn btn-primary btn-full" id="btn-to-print" ${allDone ? "" : "disabled"}>
        ${allDone ? "マスキング完了！2回目の露光（後露光）へ進む" : `残り ${labels.length - doneCount} 箇所にテープを貼ってください`}
      </button>
    `;

    const wrap = panel.querySelector("#mask-slot-btns");
    for (const [key, text] of labels) {
      const done = Boolean(game.maskingSlots[key]);
      const b = document.createElement("button");
      b.type = "button";
      b.className = `btn btn-sm ${done ? "btn-ok" : "btn-ghost"}`;
      b.textContent = done ? `✓ ${text}` : text;
      b.addEventListener("click", () => {
        game.maskingSlots[key] = true;
        drawWashoutSubstep();
      });
      wrap.appendChild(b);
    }

    const goPostExpose = () => {
      playStepClearEffect("マスキング完了！", () => {
        studio.setMaskingTapeState(game.maskingSlots, false, true);
        game.washSubstep = "post_expose";
        drawWashoutSubstep();
      });
    };

    panel.querySelector("#btn-to-print").addEventListener("click", goPostExpose);
    if (allDone) {
      notifyStageReady("マスキング 6/6箇所 達成！", goPostExpose, "2回目露光へ (Enter)");
    }
  } else if (game.washSubstep === "post_expose") {
    renderPostExposureSubstep();
  }
}

function ensurePostMaskingApplied() {
  game.maskingSlots = {
    edge_top: true,
    edge_bottom: true,
    edge_left: true,
    edge_right: true,
    tombo_top: true,
    tombo_bottom: true,
  };
  studio.setMaskingTapeState(game.maskingSlots, false, true);
}

function renderPostExposureSubstep() {
  // 2nd UV Exposure (Post-Exposure / Hardening Cure): NO sponge, NO iron weight, NO water tank needed!
  studio.setStation("exposure");
  studio.setMountFilmState({ visible: false });
  studio.setExposureWeights({ sponge: false, ironPlate: false, waterTank: false }, true);
  ensurePostMaskingApplied();

  // Show the developed & masked emerald plate directly on the UV exposure bed
  const cleanPlate = buildCleanPlateCanvas();
  const mctx = studio.meshCanvas.getContext("2d");
  mctx.clearRect(0, 0, ART_SIZE, ART_SIZE);
  mctx.drawImage(cleanPlate, 0, 0, ART_SIZE, ART_SIZE);
  studio.refreshMeshTexture();

  const startSec = 88.0;
  const targetSec = 92.0;
  const maxSec = 96.0;
  const spanSec = maxSec - startSec;
  const sweetLeft = ((targetSec - 0.6 - startSec) / spanSec) * 100;
  const sweetWidth = (1.2 / spanSec) * 100;

  let finished = false;
  let resultMsg = "";
  game.exposureSec = startSec;
  game.exposureRunning = false;
  studio.updateUVTimerDisplay(startSec, false);

  function drawPostExpUI() {
    setHint("2回目露光（後露光）：重し不要！奥の「⚡ UV露光SW」またはSpaceキーで露光し、92.0秒で止めよう！");
    const pct = Math.min(100, Math.max(0, ((game.exposureSec - startSec) / spanSec) * 100));

    if (uvTimerPill && uvTimerVal) {
      uvTimerPill.classList.remove("hidden");
      uvTimerVal.textContent = `${game.exposureSec.toFixed(1)}s`;
      uvTimerVal.classList.toggle("in-sweet", Math.abs(game.exposureSec - targetSec) <= 0.6);
    }
    studio.updateUVTimerDisplay(game.exposureSec, game.exposureRunning);

    if (uvLiveHud) {
      if (game.exposureRunning) {
        uvLiveHud.classList.remove("hidden");
        uvLiveSec.textContent = `${game.exposureSec.toFixed(1)} 秒`;
        uvLiveBar.style.width = `${pct}%`;
        uvLiveMsg.textContent = "2回目露光中！92.0秒（緑ゾーン）でストップ！";
        btnUvLiveStop.classList.remove("hidden");
      } else {
        uvLiveHud.classList.add("hidden");
      }
    }

    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 5 / 8 • 製版⑦ 2回目の露光（後露光・硬化仕上げ）</div>
      <h2>版を硬化させる2回目のUV露光</h2>
      <p>マスキング後の仕上げ露光です。フィルムは外れているため<strong>スポンジ・おもり・ポリタンクは乗せずに</strong>そのまま奥側の3D露光スイッチ（またはSpaceキー）で露光します。</p>

      <div class="card-box">
        <div class="meter-label"><span>2回目 露光タイマー</span><strong id="exp2-sec">${game.exposureSec.toFixed(1)} 秒</strong></div>
        <div class="meter-track">
          <div class="meter-sweetspot" style="left:${sweetLeft}%;width:${sweetWidth}%;"></div>
          <div class="meter-fill" id="bar-exp2" style="width:${pct}%;background:#8b5cf6;"></div>
        </div>
        <div id="exp2-result" style="font-size:12px;color:#fde68a;">${resultMsg}</div>
      </div>

      <button class="btn ${game.exposureRunning ? "btn-primary" : "btn-uv"} btn-full ${finished ? "hidden" : ""}" id="btn-exp2-toggle">
        ${game.exposureRunning ? "ここで2回目露光をストップ！" : "2回目UV露光スタート (88.0秒〜)"}
      </button>
      <button class="btn btn-primary btn-full ${finished ? "" : "hidden"}" id="btn-exp2-to-print">シルク版完成！回転台へセットする</button>
    `;

    const btnToggle = panel.querySelector("#btn-exp2-toggle");
    const btnNext = panel.querySelector("#btn-exp2-to-print");

    function startPostUVNow() {
      if (finished || game.exposureRunning) return;
      game.exposureRunning = true;
      game.exposureSec = startSec;
      studio.state.lidClosed = false;
      studio.state.uvIntensity = 1;
      studio.setStation("exposure_active");
      btnToggle.textContent = "ここで2回目露光をストップ！";
      btnToggle.className = "btn btn-primary btn-full";

      if (uvLiveHud) {
        uvLiveHud.classList.remove("hidden");
        uvLiveSec.textContent = `${startSec.toFixed(1)} 秒`;
        uvLiveBar.style.width = "0%";
        uvLiveMsg.textContent = "2回目露光中！92.0秒（緑ゾーン）でストップ！";
        btnUvLiveStop.classList.remove("hidden");
      }

      startPrecisionUVExposureTimer({
        startSec,
        targetSec,
        spanSec,
        maxSec,
        secSelector: "#exp2-sec",
        barSelector: "#bar-exp2",
        waitingMsg: "2回目露光中！92.0秒で Space / Enter！",
        onMaxReached: finishPostUV,
      });
    }

    function togglePostUV() {
      if (finished) return;
      if (!game.exposureRunning) {
        openUvStartDialog("2回目UV露光タイマーの止め方", startPostUVNow);
      } else {
        finishPostUV();
      }
    }

    handleUVSwitchToggleFn = togglePostUV;
    if (btnUvLiveStop) btnUvLiveStop.onclick = togglePostUV;
    btnToggle.addEventListener("click", togglePostUV);

    btnNext.addEventListener("click", () => {
      if (uvLiveHud) uvLiveHud.classList.add("hidden");
      if (uvTimerPill) uvTimerPill.classList.add("hidden");
      playStepClearEffect("2回目露光（硬化仕上げ）完了！", () => goToStep("print"));
    });
  }

  function finishPostUV() {
    stopExposureTimer();
    finished = true;
    studio.setStation("exposure");
    studio.updateUVTimerDisplay(game.exposureSec, false);
    const diff = Math.abs(game.exposureSec - targetSec);
    resultMsg =
      diff <= 0.6
        ? `✨ 完璧な2回目露光！乳剤がしっかり硬化して耐久力アップ！（${game.exposureSec.toFixed(1)}秒）`
        : `2回目露光完了！（${game.exposureSec.toFixed(1)}秒）`;
    drawPostExpUI();
    notifyStageReady(`2回目露光完了！（${game.exposureSec.toFixed(1)}秒）`, () => {
      if (uvLiveHud) uvLiveHud.classList.add("hidden");
      if (uvTimerPill) uvTimerPill.classList.add("hidden");
      playStepClearEffect("2回目露光（硬化仕上げ）完了！", () => goToStep("print"));
    });
  }

  drawPostExpUI();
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
      const btn = panel.querySelector("#btn-to-dry-plate");
      if (btn) btn.disabled = false;
      notifyStageReady(`現像クリア (${pct}%) 達成！`, () => {
        playStepClearEffect("濡れ雑巾での現像完了！", () => {
          initPlateDampSpots();
          game.washSubstep = "dry";
          drawWashoutSubstep();
        });
      });
    }
  }
}

/* ---------------- STEP 6: PAT ROTARY PRESS PRINTING ---------------- */
// Sequence: reg (黒縦線×トンボ) -> glue (スプレー糊) -> fabric (被せ＆曲尺) -> ink -> squeegee -> dry (乾燥機選択)

function renderPrintStep() {
  ensurePostMaskingApplied();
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
  game.printCoatPass = 1;
  game.curingStepIndex = 0;
  game.flashPreCured = false;
  game.conveyorSpeed = "standard";
  game.printQualityList = [];
  game.selectedDryerId = null;
  game.lastUsedDryerId = null;
  game.oilInkThickness = null;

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
        const isTubular = game.order?.garmentType === "tshirt";
        game.fabricPhase = isTubular ? "dress" : "align";
        game.dressProgress = isTubular ? 0 : 1;
        game.fabricTool = "square";
        game.squareChecked = false;
        game.squareX = -0.45;
        game.squareY = -0.35;
        game.printSubstep = "fabric";
        drawPrintSubstep();
      });
    });
  } else if (game.printSubstep === "fabric" && game.fabricPhase === "dress") {
    studio.setStation("press_dress");
    studio.setScreenArmDown(false);
    studio.setGarmentOnPlaten(true);
    studio.setGarmentDressProgress(game.dressProgress || 0, true);

    const pct = Math.round((game.dressProgress || 0) * 100);
    setHint("服の裾を両手で広げ、手前から奥へドラッグ（または ↑ / W キー）してプラテンに服を着せよう！");

    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 6 / 8 • 印刷③-1 プラテンに服を着せる</div>
      <h2>プラテンに服を被せて着せよう</h2>
      <p>人間の胴体に着せるように、<strong>服の裾からプラテン板を中に通します</strong>。画面を<strong>手前から奥へドラッグ（または ↑ / W キー）</strong>すると、前身頃が上面に密着し、後ろ身頃と袖がプラテンの縁から下に垂れ下がります。</p>

      <div class="card-box">
        <div class="meter-label"><span>着せ込み進捗</span><strong id="dress-pct">${pct}%</strong></div>
        <div class="meter-track"><div class="meter-fill" id="bar-dress" style="width:${pct}%"></div></div>
      </div>

      <button class="btn btn-primary btn-full" id="btn-dress-advance" type="button">
        👕 プラテンに服を着せる (${pct}%)
      </button>
    `;

    panel.querySelector("#btn-dress-advance").addEventListener("click", () => {
      advanceGarmentDress(0.36);
    });
    updateToolSwitchBar();
    updateMiniStatus();
  } else if (game.printSubstep === "fabric") {
    studio.setGarmentDressProgress(1, false);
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
      const coatTag = getCoatPassTag();
      setHint(`${coatTag ? coatTag + " " : ""}アームを下ろした状態でインク準備！既製色または混色で「${o.inkName}」を作ろう`);
      const matchPct = computeColorMatchPct(game.activeInkHex, o.inkColor);

      panel.innerHTML = `
        <div class="panel-eyebrow">STEP 6 / 8 • 印刷④-1 インクの色選び・調合 ${coatTag}</div>
        <h2>インクを選ぶ / 混ぜて作ろう ${coatTag}</h2>
        <p>${coatTag ? `<strong>${coatTag}</strong> 黒ボディに白インクをしっかり発色させるため、インク〜乾燥を${getTotalCoatPasses()}回行います。<br />` : ""}アームを下ろして版を密着させました。指定色 <strong>${o.inkTypeLabel}・${o.inkName}</strong> を既製色から取るか、複数色を混ぜて調合します。</p>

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

        ${
          o.inkType === "oil"
            ? `
          <div class="card-box">
            <div style="font-size:12px;font-weight:700;color:#fde68a;margin-bottom:6px;">
              油性インクの厚塗り度設定（生地：${o.thicknessLabel}）
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;" id="oil-thick-btns">
              ${OIL_THICKNESS_OPTIONS.map(
                (opt) => `
                <button class="btn ${(game.oilInkThickness || getRecommendedOilThickness(o).id) === opt.id ? "btn-primary" : "btn-ghost"} btn-sm" data-oil-thick="${opt.id}" type="button" style="line-height:1.3;padding:6px 4px;">
                  <strong>${opt.label.split("（")[0]}</strong><br /><span style="font-size:10px;opacity:0.85;">${opt.fabricHint}</span>
                </button>
              `
              ).join("")}
            </div>
          </div>
        `
            : ""
        }

        <button class="btn btn-primary btn-full" id="btn-ink-to-stir">この色でヘラ練り（混ぜる）へ進む</button>
      `;

      panel.querySelectorAll("[data-oil-thick]").forEach((b) => {
        b.addEventListener("click", () => {
          game.oilInkThickness = b.dataset.oilThick;
          drawPrintSubstep();
        });
      });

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
          resetSqueegeeGarmentState();
          game.printSubstep = "squeegee";
          drawPrintSubstep();
        });
      });
    }
  } else if (game.printSubstep === "squeegee") {
    studio.setStation("press_print");
    studio.setScreenArmDown(!game.sqInspecting);
    studio.setInkBead(!game.sqInspecting, 1.0);
    renderSqueegeeStageUI();
  } else if (game.printSubstep === "dry") {
    renderDrySubstep();
  } else if (game.printSubstep === "pack") {
    renderPackSubstep();
  }
}

function handleGlueSprayDrag(hit) {
  studio.setSprayCanUV(hit.u, hit.v, true);
  studio.paintPlatenGlueAt(hit.u, hit.v);
  startSprayGlueSfx();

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
      notifyStageReady(`スプレー糊塗布 (${pct}%) 達成！`, () => btn.click());
    } else {
      btn.textContent = `プラテン全体の80%以上に糊付けしてください (${pct}%)`;
    }
  }
}

let handleConveyorSwitchClickFn = null;
let handleFlashActionFn = null;
let handleHeatPressActionFn = null;
let selectDryerFn = null;
let startDryerFn = null;
let handlePackActionFn = null;

function getInkDensityProfile() {
  const hex = game.activeInkHex || (game.order ? game.order.inkColor : "#1d3557");
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum >= 0.6) {
    return { label: "薄め（淡色）", recommendedSec: 10, minOk: 8, maxOk: 12, hex };
  }
  if (lum >= 0.3) {
    return { label: "標準（中間色）", recommendedSec: 15, minOk: 13, maxOk: 17, hex };
  }
  return { label: "濃いめ（濃色）", recommendedSec: 20, minOk: 18, maxOk: 22, hex };
}

function renderDrySubstep() {
  renderDryingStage({
    game,
    studio,
    panel,
    ART_SIZE,
    devTestActive,
    getInkDensityProfile,
    getCoatPassTag,
    getTotalCoatPasses,
    setHint,
    stopDryerTimer,
    clearStageReady,
    notifyStageReady,
    playReadyPing,
    playStepClearEffect,
    updateToolSwitchBar,
    updateMiniStatus,
    resetSqueegeeGarmentState,
    drawPrintSubstep,
    setHandlers: ({ onConveyorSwitch, onFlashAction, onHeatPressAction, onSelectDryer, onStartDryer }) => {
      if (onConveyorSwitch !== undefined) handleConveyorSwitchClickFn = onConveyorSwitch;
      if (onFlashAction !== undefined) handleFlashActionFn = onFlashAction;
      if (onHeatPressAction !== undefined) handleHeatPressActionFn = onHeatPressAction;
      if (onSelectDryer !== undefined) selectDryerFn = onSelectDryer;
      if (onStartDryer !== undefined) startDryerFn = onStartDryer;
    },
  });
}

function renderPackSubstep() {
  const o = game.order;
  const mode = o?.packingMethod || (o?.garmentType === "tshirt" ? "hanger" : "pack");
  game.packState = { mode, hungCount: 0, bagOpened: false, folded: false, slidIn: false, boxed: false, taped: false };

  // Ensure printed design is clearly visible on the garment (even when jumping here in DEV test mode!)
  if (game.printableStencil) {
    studio.resetGarmentTexture(o.garmentColor);
    const inkHex = game.activeInkHex || o.inkColor;
    const gctx = studio.garmentCanvas.getContext("2d");
    const temp = document.createElement("canvas");
    temp.width = ART_SIZE;
    temp.height = ART_SIZE;
    const tctx = temp.getContext("2d");
    tctx.drawImage(game.printableStencil, 0, 0, ART_SIZE, ART_SIZE);
    tctx.globalCompositeOperation = "source-in";
    tctx.fillStyle = inkHex;
    tctx.fillRect(0, 0, ART_SIZE, ART_SIZE);
    gctx.drawImage(temp, 0, 0, ART_SIZE, ART_SIZE);
    studio.refreshGarmentTexture();
  }

  studio.setStation("packing");
  studio.setPackingState(game.packState);

  const isHanger = mode === "hanger";
  setHint(
    isHanger
      ? "ウェア系ボディはシワ防止のため、3Dハンガーラックへ1着ずつ掛けよう！"
      : "①OPP袋の口を広げる → ②納品物を畳む → ③手に持って袋に入れる → ④持ち上げて段ボールへ → ⑤封かん！"
  );

  function redrawPackUI() {
    const pk = game.packState;
    studio.setPackingState(pk);
    const done = isHanger ? pk.hungCount >= 2 : pk.taped;

    if (isHanger) {
      const pct = Math.round((pk.hungCount / 2) * 100);
      panel.innerHTML = `
        <div class="panel-eyebrow">STEP 6 / 8 • 納品仕上げ（ハンガー掛け）</div>
        <h2>納品物をハンガーに掛けよう</h2>
        <div class="chat-bubble">
          <div class="chat-client">ボディ種別チェック</div>
          ボディ：<strong>${o.garmentLabel}</strong><br />
          仕上げ方法：<strong>ハンガー掛け（ラック収納）</strong>
        </div>
        <p>乾燥が終わったTシャツはシワにならないよう、<strong>3DのTシャツをクリック</strong>（またはボタン／Spaceキー）でハンガーラックに掛けます。</p>

        <div class="card-box">
          <div class="meter-label"><span>ハンガー掛け進捗</span><strong>${pk.hungCount} / 2着 (${pct}%)</strong></div>
          <div class="meter-track"><div class="meter-fill" style="width:${pct}%"></div></div>
        </div>

        <button class="btn btn-primary btn-full" id="btn-pk-hang" ${done ? "disabled" : ""}>
          ${done ? "✓ 2着すべてハンガー掛け完了！" : `👕 ハンガーに掛ける (${pk.hungCount}/2着)`}
        </button>
        <button class="btn btn-ok btn-full ${done ? "" : "hidden"}" id="btn-pack-to-cleanup">納品準備完了！片付け工程へ進む</button>
      `;

      panel.querySelector("#btn-pk-hang").addEventListener("click", () => handlePackAction("hanger"));
    } else {
      const stepCount =
        (pk.bagOpened ? 1 : 0) +
        (pk.folded ? 1 : 0) +
        (pk.slidIn ? 1 : 0) +
        (pk.boxed ? 1 : 0) +
        (pk.taped ? 1 : 0);
      const pct = Math.round((stepCount / 5) * 100);
      panel.innerHTML = `
        <div class="panel-eyebrow">STEP 6 / 8 • 納品仕上げ（袋詰め・段ボール梱包）</div>
        <h2>OPP袋詰め＆納品段ボール梱包</h2>
        <div class="chat-bubble">
          <div class="chat-client">ボディ種別チェック</div>
          ボディ：<strong>${o.garmentLabel}</strong><br />
          仕上げ方法：<strong>OPP袋の口を広げる → 畳む → 袋に入れる → 段ボール梱包</strong>
        </div>
        <p>3Dの袋・納品物・段ボールをクリック（またはボタン／1〜5キー・Spaceキー）で順に梱包します。</p>

        <div class="card-box">
          <div class="meter-label"><span>梱包進捗</span><strong>${stepCount} / 5工程 (${pct}%)</strong></div>
          <div class="meter-track"><div class="meter-fill" style="width:${pct}%"></div></div>
        </div>

        <div style="display:flex;flex-direction:column;gap:6px;">
          <button class="btn ${pk.bagOpened ? "btn-ok" : "btn-primary"} btn-full" id="btn-pk-open" ${pk.bagOpened ? "disabled" : ""}>
            ${pk.bagOpened ? "✓ ① OPP袋を手に取り、口を広げた" : "① OPP袋を手に取り、口を広げる (1)"}
          </button>
          <button class="btn ${pk.folded ? "btn-ok" : pk.bagOpened ? "btn-primary" : "btn-ghost"} btn-full" id="btn-pk-fold" ${!pk.bagOpened || pk.folded ? "disabled" : ""}>
            ${pk.folded ? "✓ ② 納品物を綺麗に畳んだ" : "② 納品物を綺麗に畳む (2)"}
          </button>
          <button class="btn ${pk.slidIn ? "btn-ok" : pk.folded ? "btn-primary" : "btn-ghost"} btn-full" id="btn-pk-slide" ${!pk.folded || pk.slidIn ? "disabled" : ""}>
            ${pk.slidIn ? "✓ ③ 袋に入れた" : "③ 袋に入れる (3)"}
          </button>
          <button class="btn ${pk.boxed ? "btn-ok" : pk.slidIn ? "btn-primary" : "btn-ghost"} btn-full" id="btn-pk-box" ${!pk.slidIn || pk.boxed ? "disabled" : ""}>
            ${pk.boxed ? "✓ ④ 納品用段ボールにしまった" : "④ 納品用段ボールにしまう (4)"}
          </button>
          <button class="btn ${pk.taped ? "btn-ok" : pk.boxed ? "btn-primary" : "btn-ghost"} btn-full" id="btn-pk-tape" ${!pk.boxed || pk.taped ? "disabled" : ""}>
            ${pk.taped ? "✓ ⑤ 蓋を閉じてクラフトテープで封かん完了" : "⑤ 蓋を閉じてテープで封をする (5)"}
          </button>
        </div>

        <button class="btn btn-ok btn-full ${done ? "" : "hidden"}" id="btn-pack-to-cleanup">納品梱包完了！片付け工程へ進む</button>
      `;

      panel.querySelector("#btn-pk-open").addEventListener("click", () => handlePackAction("open_bag"));
      panel.querySelector("#btn-pk-fold").addEventListener("click", () => handlePackAction("fold"));
      panel.querySelector("#btn-pk-slide").addEventListener("click", () => handlePackAction("slide"));
      panel.querySelector("#btn-pk-box").addEventListener("click", () => handlePackAction("box"));
      panel.querySelector("#btn-pk-tape").addEventListener("click", () => handlePackAction("tape"));
    }

    const btnNext = panel.querySelector("#btn-pack-to-cleanup");
    btnNext.addEventListener("click", () => {
      playStepClearEffect(isHanger ? "ハンガー掛け完了！" : "納品用段ボール梱包完了！", () => goToStep("cleanup"));
    });

    updateToolSwitchBar();
    updateMiniStatus();
    if (done) {
      lockPrintHourlyWage();
      const ws = computeHourlyWageStats();
      notifyStageReady(
        `${isHanger ? "ハンガー掛け (2/2着)" : "納品用段ボール梱包"} 達成！（印刷時給 ¥${ws.hourlyWage.toLocaleString()}/時 確定）`,
        () => btnNext.click(),
        "片付け工程へ (Enter)"
      );
    }
  }

  function handlePackAction(action) {
    const pk = game.packState;
    if (!pk) return;
    if (pk.mode === "hanger") {
      if (pk.hungCount < 2) {
        pk.hungCount++;
        playReadyPing();
        redrawPackUI();
      }
    } else {
      if (action === "open_bag" && !pk.bagOpened) {
        pk.bagOpened = true;
        playReadyPing();
        redrawPackUI();
      } else if (action === "fold" && pk.bagOpened && !pk.folded) {
        pk.folded = true;
        playReadyPing();
        redrawPackUI();
      } else if (action === "slide" && pk.folded && !pk.slidIn) {
        pk.slidIn = true;
        playReadyPing();
        redrawPackUI();
      } else if (action === "box" && pk.slidIn && !pk.boxed) {
        pk.boxed = true;
        playReadyPing();
        redrawPackUI();
      } else if (action === "tape" && pk.boxed && !pk.taped) {
        pk.taped = true;
        playReadyPing();
        redrawPackUI();
      } else if (action === "next") {
        if (!pk.bagOpened) handlePackAction("open_bag");
        else if (!pk.folded) handlePackAction("fold");
        else if (!pk.slidIn) handlePackAction("slide");
        else if (!pk.boxed) handlePackAction("box");
        else if (!pk.taped) handlePackAction("tape");
      }
    }
  }

  handlePackActionFn = handlePackAction;
  redrawPackUI();
}

function resetSqueegeeGarmentState() {
  game.inkFlooded = false;
  game.inkFloodCount = 0;
  game.strokeNum = 1;
  game.sqInspecting = false;
  game.sqViewingScreen = false;
  game.sqReprinting = false;
  game.fastStrokeCount = 0;
  game.fastStrokeDetected = false;
  game.printIssues = { faded: false, clog: false, bleed: false };
  game.bleedSpots = [];
  game.squeegeeMaxV = 0;
  game.squeegeeSamples = [];
  studio.resetGarmentTexture(game.order.garmentColor);
  studio.setScreenArmDown(true);
  studio.setInkBead(true, 1.0);
  studio.setSqueegeeProgress(0);
}

function performSqueegeeFloodTilt() {
  if (game.sqInspecting) return;
  game.inkFloodCount++;
  game.inkFlooded = true;
  studio.animateSqueegeeFloodTilt();

  // Subtle ink sheen spread at top of mesh to visually show ink coating the mesh
  const inkHex = game.activeInkHex || game.order.inkColor;
  const mctx = studio.meshCanvas.getContext("2d");
  mctx.fillStyle = inkHex;
  mctx.globalAlpha = 0.22;
  mctx.fillRect(36, 40, ART_SIZE - 72, 90);
  mctx.globalAlpha = 1;
  studio.refreshMeshTexture();
  playReadyPing();

  renderSqueegeeStageUI();
  updateToolSwitchBar();
}

function redrawGarmentWithIssues() {
  const o = game.order;
  const inkHex = game.activeInkHex || o.inkColor;
  studio.resetGarmentTexture(o.garmentColor);
  const gctx = studio.garmentCanvas.getContext("2d");

  const temp = document.createElement("canvas");
  temp.width = ART_SIZE;
  temp.height = ART_SIZE;
  const tctx = temp.getContext("2d");
  tctx.drawImage(game.printableStencil, 0, 0, ART_SIZE, ART_SIZE);
  tctx.globalCompositeOperation = "source-in";
  tctx.fillStyle = inkHex;
  tctx.fillRect(0, 0, ART_SIZE, ART_SIZE);

  const offsetPxX = Math.round((game.screenRegX - game.garmentX) * 65);
  const offsetPxY = Math.round((game.screenRegY - game.garmentY) * 65);

  // Faded print if ink didn't drop completely; 1st coat of 2-coat white-on-black shows realistic underbase translucency
  gctx.save();
  const coatAlpha = getTotalCoatPasses() > 1 && (game.printCoatPass || 1) === 1 ? 0.68 : 0.98;
  gctx.globalAlpha = game.printIssues.faded ? 0.42 : coatAlpha;
  gctx.drawImage(temp, offsetPxX, offsetPxY);
  gctx.restore();

  // Random mesh clog: small unprinted fabric gap (points user to inspect the raised screen to clear the clog!)
  if (game.printIssues.clog) {
    const cx = ART_SIZE * 0.56;
    const cy = ART_SIZE * 0.48;
    gctx.fillStyle = o.garmentColor;
    gctx.beginPath();
    gctx.ellipse(cx, cy, 28, 18, 0.3, 0, Math.PI * 2);
    gctx.fill();

    if (game.sqInspecting) {
      gctx.save();
      gctx.strokeStyle = "rgba(56,189,248,0.85)";
      gctx.lineWidth = 3;
      gctx.setLineDash([6, 5]);
      gctx.beginPath();
      gctx.arc(cx, cy, 34, 0, Math.PI * 2);
      gctx.stroke();
      gctx.setLineDash([]);
      gctx.fillStyle = "rgba(15,23,42,0.88)";
      gctx.beginPath();
      gctx.roundRect(cx - 64, cy - 56, 128, 22, 6);
      gctx.fill();
      gctx.fillStyle = "#7dd3fc";
      gctx.font = "800 12px sans-serif";
      gctx.textAlign = "center";
      gctx.textBaseline = "middle";
      gctx.fillText("版が詰まり中 → 版を確認", cx, cy - 45);
      gctx.restore();
    }
  }

  // Random design bleed: small ink smudges outside motif + clickable highlight rings during inspection
  if (game.printIssues.bleed) {
    const spots =
      game.bleedSpots && game.bleedSpots.length
        ? game.bleedSpots
        : [
            { x: 112, y: 165, r: 9, fixed: false },
            { x: 398, y: 295, r: 11, fixed: false },
            { x: 210, y: 412, r: 8, fixed: false },
          ];
    for (const sp of spots) {
      if (sp.fixed) continue;
      gctx.save();
      gctx.fillStyle = inkHex;
      gctx.globalAlpha = 0.85;
      gctx.beginPath();
      gctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      gctx.fill();
      gctx.restore();

      if (game.sqInspecting) {
        gctx.save();
        gctx.strokeStyle = "#f97316";
        gctx.lineWidth = 4;
        gctx.setLineDash([7, 4]);
        gctx.beginPath();
        gctx.arc(sp.x, sp.y, sp.r + 18, 0, Math.PI * 2);
        gctx.stroke();
        gctx.setLineDash([]);
        gctx.strokeStyle = "#fef08a";
        gctx.lineWidth = 2;
        gctx.beginPath();
        gctx.arc(sp.x, sp.y, sp.r + 13, 0, Math.PI * 2);
        gctx.stroke();
        gctx.fillStyle = "rgba(15,23,42,0.88)";
        gctx.beginPath();
        gctx.roundRect(sp.x - 42, sp.y - sp.r - 40, 84, 20, 6);
        gctx.fill();
        gctx.fillStyle = "#fde047";
        gctx.font = "800 12px sans-serif";
        gctx.textAlign = "center";
        gctx.textBaseline = "middle";
        gctx.fillText("はみ出し修正", sp.x, sp.y - sp.r - 30);
        gctx.restore();
      }
    }
  }

  studio.refreshGarmentTexture();
}

function redrawScreenMeshClogOverlay() {
  if (!game.stencilCanvas) return;
  studio.resetMeshTexture("coated");
  const mctx = studio.meshCanvas.getContext("2d");
  mctx.save();
  mctx.globalCompositeOperation = "destination-out";
  mctx.drawImage(game.stencilCanvas, 0, 0, ART_SIZE, ART_SIZE);
  mctx.restore();

  if (game.sqInspecting && game.printIssues.clog) {
    const cx = ART_SIZE * 0.56;
    const cy = ART_SIZE * 0.48;
    const inkHex = game.activeInkHex || game.order?.inkColor || "#1d3557";
    mctx.save();
    // Draw dried ink / emulsion clog blocking the open mesh
    mctx.fillStyle = inkHex;
    mctx.globalAlpha = 0.94;
    mctx.beginPath();
    mctx.ellipse(cx, cy, 30, 20, 0.3, 0, Math.PI * 2);
    mctx.fill();
    mctx.strokeStyle = "#0f172a";
    mctx.lineWidth = 3;
    mctx.stroke();
    mctx.globalAlpha = 1;

    // Bright cyan/white highlight ring directly on the screen mesh so player clicks here to clear the clog!
    mctx.strokeStyle = "#38bdf8";
    mctx.lineWidth = 5;
    mctx.setLineDash([9, 5]);
    mctx.beginPath();
    mctx.arc(cx, cy, 44, 0, Math.PI * 2);
    mctx.stroke();
    mctx.setLineDash([]);
    mctx.strokeStyle = "#ffffff";
    mctx.lineWidth = 2.5;
    mctx.beginPath();
    mctx.arc(cx, cy, 38, 0, Math.PI * 2);
    mctx.stroke();

    mctx.fillStyle = "rgba(15,23,42,0.92)";
    mctx.beginPath();
    mctx.roundRect(cx - 72, cy - 72, 144, 24, 7);
    mctx.fill();
    mctx.fillStyle = "#7dd3fc";
    mctx.font = "800 13px sans-serif";
    mctx.textAlign = "center";
    mctx.textBaseline = "middle";
    mctx.fillText("詰まり・クリックで除去", cx, cy - 60);
    mctx.restore();
  }
  studio.refreshMeshTexture();
}

function setSqueegeeInspectScreenView(viewingScreen) {
  game.sqViewingScreen = Boolean(viewingScreen);
  studio.setStation(game.sqViewingScreen ? "press_inspect_screen" : "press_print");
  // Lower screen horizontally (squeegee stays hidden in press_inspect_screen) so overhead lighting illuminates it brightly and text is right-side up!
  studio.setScreenArmDown(game.sqViewingScreen);
  redrawScreenMeshClogOverlay();
  renderSqueegeeStageUI();
  updateToolSwitchBar();
}

function handleGarmentDefectClick(clientX, clientY) {
  if (!(game.step === "print" && game.printSubstep === "squeegee" && game.sqInspecting)) return false;

  // 1) When inspecting the raised screen (版), clicking the clogged mesh spot clears the clog!
  if (game.sqViewingScreen && game.printIssues.clog) {
    const scrHit = studio.raycastScreen(clientX, clientY);
    if (scrHit) {
      const sx = scrHit.u * ART_SIZE;
      const sy = scrHit.v * ART_SIZE;
      const cx = ART_SIZE * 0.56;
      const cy = ART_SIZE * 0.48;
      if (Math.hypot(sx - cx, sy - cy) <= 70) {
        game.printIssues.clog = false;
        playReadyPing();
        redrawGarmentWithIssues();
        setSqueegeeInspectScreenView(false);
        return true;
      }
    }
    return false;
  }

  if (!game.printIssues.bleed && !game.printIssues.clog) return false;
  const hit = studio.raycastGarmentUV(clientX, clientY);
  if (!hit) return false;
  const px = hit.u * ART_SIZE;
  const py = hit.v * ART_SIZE;

  // 2) Check bleed spots on garment (generous click radius)
  if (game.printIssues.bleed && game.bleedSpots?.length) {
    for (const sp of game.bleedSpots) {
      if (sp.fixed) continue;
      if (Math.hypot(px - sp.x, py - sp.y) <= sp.r + 42) {
        sp.fixed = true;
        if (game.bleedSpots.every((s) => s.fixed)) {
          game.printIssues.bleed = false;
        }
        playReadyPing();
        redrawGarmentWithIssues();
        renderSqueegeeStageUI();
        updateToolSwitchBar();
        return true;
      }
    }
  }

  // 3) Clicking the clog gap on the garment swings camera up to inspect the raised screen (版)!
  if (game.printIssues.clog) {
    const cx = ART_SIZE * 0.56;
    const cy = ART_SIZE * 0.48;
    if (Math.hypot(px - cx, py - cy) <= 58) {
      setSqueegeeInspectScreenView(true);
      return true;
    }
  }

  return false;
}

function triggerArmUpInspection() {
  game.sqInspecting = true;
  game.sqViewingScreen = false;
  studio.setScreenArmDown(false);
  studio.setInkBead(false, 1);

  // Forgiving ink drop check: only triggers when consistently way too fast or unflooded
  const fadedRisk =
    (game.fastStrokeDetected && Math.random() < 0.7) ||
    (!game.inkFlooded && Math.random() < 0.45);
  const clogRisk = Math.random() < 0.34;
  const bleedRisk = Math.random() < 0.34;

  game.printIssues = {
    faded: fadedRisk,
    clog: clogRisk,
    bleed: bleedRisk,
  };
  game.bleedSpots = bleedRisk
    ? [
        { x: 112, y: 165, r: 9, fixed: false },
        { x: 398, y: 295, r: 11, fixed: false },
        { x: 210, y: 412, r: 8, fixed: false },
      ]
    : [];
  redrawScreenMeshClogOverlay();
  redrawGarmentWithIssues();
  renderSqueegeeStageUI();
  updateToolSwitchBar();
}

function finishCurrentGarment() {
  const o = game.order;
  const avgSpeed =
    game.squeegeeSamples.length > 0
      ? game.squeegeeSamples.reduce((a, b) => a + b, 0) / game.squeegeeSamples.length
      : 0.8;
  const floodBonus = game.inkFlooded ? 8 : 0;
  const pullScore = Math.max(55, Math.min(100, Math.round(92 - Math.abs(avgSpeed - 0.85) * 24 + floodBonus)));
  game.printQualityList.push(pullScore);
  game.printedCount++;

  if (game.printedCount < o.interactiveBatch) {
    playStepClearEffect(`${game.printedCount}着目 検品OK！`, () => {
      resetSqueegeeGarmentState();
      drawPrintSubstep();
    });
  } else {
    studio.setScreenArmDown(false);
    playStepClearEffect("全着スキージ手刷り完了！", () => {
      game.printSubstep = "dry";
      drawPrintSubstep();
    });
  }
}

function startFadedReprintStroke() {
  game.sqInspecting = false;
  game.sqReprinting = true;
  game.squeegeeMaxV = 0;
  studio.setScreenArmDown(true);
  studio.setInkBead(true, 0.85);
  studio.setSqueegeeProgress(0);
  renderSqueegeeStageUI();
}

function renderSqueegeeStageUI() {
  const o = game.order;
  const pct = Math.round(game.squeegeeMaxV * 100);
  if (!game.sqInspecting && (game.strokeNum > 1 || game.squeegeeMaxV >= 0.12) && !toolSwitchBar.classList.contains("hidden")) {
    toolSwitchBar.classList.add("hidden");
  }
  const strokeDone = game.strokeNum === 2 && pct >= 92;
  const issues = game.printIssues;
  const hasAnyIssue = issues.faded || issues.clog || issues.bleed;

  // Update always-visible Squeegee HUD (works even when guide panel is hidden!)
  const coatTag = getCoatPassTag();
  const coatPrefix = coatTag ? `${coatTag} ` : "";
  if (game.sqInspecting) {
    sqHudPhase.textContent = `${coatPrefix}${game.printedCount + 1}/${o.interactiveBatch}着目 • アーム上げ検品`;
    sqHudPct.textContent = hasAnyIssue ? "要修正" : "OK!";
    sqHudBar.style.width = "100%";
    sqHudSpeed.textContent = hasAnyIssue ? "問題が見つかりました！下で修正しよう" : "✨ 綺麗な刷り上がり！";
  } else if (game.sqReprinting) {
    sqHudPhase.textContent = `${game.printedCount + 1}/${o.interactiveBatch}着目 • 追刷りストローク`;
    sqHudPct.textContent = `${pct}%`;
    sqHudBar.style.width = `${pct}%`;
    sqHudSpeed.textContent = "版を下げました！上から下へゆっくり追刷りしよう";
  } else {
    sqHudPhase.textContent = `${game.printedCount + 1}/${o.interactiveBatch}着目 • ストローク ${game.strokeNum}/2`;
    sqHudPct.textContent = `${pct}%`;
    sqHudBar.style.width = `${pct}%`;
    sqHudSpeed.textContent =
      game.inkFloodCount === 0
        ? "⚠ インク未馴染ませ（手前に1〜2回倒して戻そう）"
        : game.inkFloodCount > 2
          ? `⚠ 馴染ませ ${game.inkFloodCount}回（1〜2回が目安）`
          : game.fastStrokeDetected
            ? "⚠ 速度が速すぎます！ゆっくり引こう"
            : `✓ 馴染ませOK (${game.inkFloodCount}回)・適正速度で引こう`;
  }

  sqHudActions.innerHTML = "";
  if (!game.sqInspecting) {
    if (game.strokeNum === 1 && pct === 0) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `btn ${game.inkFloodCount >= 1 && game.inkFloodCount <= 2 ? "btn-ok" : "btn-uv"} btn-sm btn-full`;
      b.textContent = `スキージを手前に倒して戻す (${game.inkFloodCount}/2回目安 • F)`;
      b.addEventListener("click", performSqueegeeFloodTilt);
      sqHudActions.appendChild(b);
    }
    if (strokeDone) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn-primary btn-sm btn-full";
      b.textContent = "アームを上げて仕上がりを確認する";
      b.addEventListener("click", triggerArmUpInspection);
      sqHudActions.appendChild(b);
      notifyStageReady("2回ストローク完了！", triggerArmUpInspection, "アームを上げて確認 (Enter)");
    }
  } else {
    if (issues.faded) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn-uv btn-sm btn-full";
      b.textContent = "🔧 版を下げてもう一度ストローク（追刷り）";
      b.addEventListener("click", startFadedReprintStroke);
      sqHudActions.appendChild(b);
    }
    if (issues.clog) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn-uv btn-sm btn-full";
      b.textContent = "🔧 版の詰まりを拭いて追刷り修正";
      b.addEventListener("click", () => {
        game.printIssues.clog = false;
        redrawGarmentWithIssues();
        renderSqueegeeStageUI();
      });
      sqHudActions.appendChild(b);
    }
    if (issues.bleed) {
      const remBleed = game.bleedSpots?.length ? game.bleedSpots.filter((s) => !s.fixed).length : 3;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn-uv btn-sm btn-full";
      b.textContent = `🔧 デザインのはみ出しを拭き取り修正（残り${remBleed}箇所・直接クリック可）`;
      b.addEventListener("click", () => {
        game.printIssues.bleed = false;
        if (game.bleedSpots) game.bleedSpots.forEach((s) => (s.fixed = true));
        playReadyPing();
        redrawGarmentWithIssues();
        renderSqueegeeStageUI();
      });
      sqHudActions.appendChild(b);
    }
    if (!hasAnyIssue) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn-ok btn-sm btn-full";
      b.textContent =
        game.printedCount + 1 < o.interactiveBatch ? "✓ 検品OK！次の1着へ進む" : "✓ 検品OK！乾燥工程へ進む";
      b.addEventListener("click", finishCurrentGarment);
      sqHudActions.appendChild(b);
      notifyStageReady("刷り上がり検品OK！", finishCurrentGarment);
    }
  }

  // Update guide panel mirror
  if (!game.sqInspecting) {
    setHint(
      !game.inkFlooded && game.strokeNum === 1 && pct === 0
        ? "先に「インクを馴染ませる」をしてから、上から下へゆっくり2回ストロークしよう！"
        : `ストローク ${game.strokeNum} / 2：版の上から下へ一定速度でドラッグ！（速すぎるとかすれます）`
    );

    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 6 / 8 • 印刷⑤ スキージ手刷り (2回ストローク)</div>
      <h2>${game.printedCount + 1} / ${o.interactiveBatch}着目を刷ろう（${game.strokeNum}/2回目）</h2>
      <p>まず<strong>インクを馴染ませ（フラッド）</strong>、その後<strong>上から下へゆっくり2回ストローク</strong>します。速すぎるとインクが落ち切らず、ランダムで版詰まり・はみ出しも起きます。</p>

      <div class="card-box">
        <button class="btn ${game.inkFloodCount >= 1 && game.inkFloodCount <= 2 ? "btn-ok" : "btn-uv"} btn-full" id="btn-flood-ink">
          ${
            game.inkFloodCount === 0
              ? "① スキージを手前に倒して戻す（目安 1〜2回）"
              : `スキージを手前に倒して戻す（現在 ${game.inkFloodCount}回 / 目安 1〜2回）`
          }
        </button>
        <div class="meter-label"><span>ストローク ${game.strokeNum}/2 進捗</span><strong id="sq-pct">${pct}%</strong></div>
        <div class="meter-track"><div class="meter-fill" id="bar-sq" style="width:${pct}%"></div></div>
      </div>

      <button class="btn btn-primary btn-full" id="btn-lift-inspect" ${strokeDone ? "" : "disabled"}>
        ${strokeDone ? "アームを上げて刷り上がりを確認する" : `2回ストロークを完了してください (${game.strokeNum}/2)`}
      </button>
    `;

    panel.querySelector("#btn-flood-ink").addEventListener("click", performSqueegeeFloodTilt);
    panel.querySelector("#btn-lift-inspect").addEventListener("click", triggerArmUpInspection);
  } else {
    setHint(
      hasAnyIssue
        ? "アームを上げて確認！発生したトラブルを修正してから次へ進もう"
        : "アームを上げて検品完了！綺麗に刷れているので次へ進もう"
    );

    const issueTags = [];
    if (issues.faded) issueTags.push("⚠ インク落ち不足（かすれ）");
    if (issues.clog) issueTags.push("⚠ 版の目詰まり（白抜け）");
    if (issues.bleed) issueTags.push("⚠ デザインのはみ出し（滲み）");

    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 6 / 8 • 印刷⑤ 刷り上がり検品 & 修正</div>
      <h2>アームを上げて仕上がり確認 (${game.printedCount + 1}/${o.interactiveBatch}着目)</h2>
      <div class="chat-bubble" style="border-left:3px solid ${hasAnyIssue ? "#f59e0b" : "#22c55e"};">
        ${hasAnyIssue ? issueTags.join("<br />") : "✨ 完璧な刷り上がりです！問題なし！"}
      </div>
      <div class="card-box" id="panel-repair-wrap"></div>
      <button class="btn btn-ok btn-full" id="btn-inspect-ok" ${hasAnyIssue ? "disabled" : ""}>
        ${game.printedCount + 1 < o.interactiveBatch ? "検品OK！次の1着をセットする" : "全着検品OK！乾燥工程へ進む"}
      </button>
    `;

    const rWrap = panel.querySelector("#panel-repair-wrap");
    if (!hasAnyIssue) {
      rWrap.innerHTML = `<div style="font-size:12px;color:#86efac;">すべてのチェックをクリアしました。</div>`;
    } else {
      if (issues.faded) {
        const b = document.createElement("button");
        b.className = "btn btn-uv btn-full";
        b.textContent = "🔧 版を下げてもう一度ストローク（追刷り）";
        b.addEventListener("click", startFadedReprintStroke);
        rWrap.appendChild(b);
      }
      if (issues.clog) {
        const b = document.createElement("button");
        b.className = "btn btn-primary btn-full";
        b.textContent = game.sqViewingScreen
          ? "🔍 版上の詰まり（青丸）をクリックして除去してください"
          : "🔍 版を見て詰まっている箇所をクリック修正する";
        b.addEventListener("click", () => {
          setGuideHidden(true);
          setSqueegeeInspectScreenView(true);
        });
        rWrap.appendChild(b);
      }
      if (issues.bleed) {
        const b = document.createElement("button");
        b.className = "btn btn-uv btn-full";
        b.textContent = "🔧 デザインのはみ出しを拭き取り修正（生地クリック可）";
        b.addEventListener("click", () => {
          game.printIssues.bleed = false;
          if (game.bleedSpots) game.bleedSpots.forEach((s) => (s.fixed = true));
          playReadyPing();
          redrawGarmentWithIssues();
          renderSqueegeeStageUI();
          updateToolSwitchBar();
        });
        rWrap.appendChild(b);
      }
    }

    panel.querySelector("#btn-inspect-ok").addEventListener("click", finishCurrentGarment);
  }
}

function handleSqueegeeDrag(hit, now) {
  if (game.sqInspecting || game.sqReturning || game.sqWaitRelease) return;
  // Require starting each stroke from the upper portion of the screen (prevents teleporting from bottom)
  if (game.squeegeeMaxV === 0 && hit.v > 0.36) return;

  const dt = Math.max(16, now - (game.lastPointerTime || now));
  // 1.5x faster, snappier squeegee stroke progression
  const v = Math.max(0, Math.min(1, (hit.v - 0.05) * 1.5));
  if (v > game.squeegeeMaxV) {
    const dv = v - game.squeegeeMaxV;
    const speed = dv / (dt / 1000);
    game.squeegeeSamples.push(speed);
    if (speed > 6.3) {
      game.fastStrokeDetected = true;
    }

    const inkHex = game.activeInkHex || game.order.inkColor;
    const gctx = studio.garmentCanvas.getContext("2d");

    // Reuse a single cached tinted stencil canvas (rebuilt only when ink color or stencil changes)
    if (
      !game._tintedStencilCanvas ||
      game._tintedStencilInk !== inkHex ||
      game._tintedStencilSrc !== game.printableStencil
    ) {
      if (!game._tintedStencilCanvas) {
        game._tintedStencilCanvas = document.createElement("canvas");
        game._tintedStencilCanvas.width = ART_SIZE;
        game._tintedStencilCanvas.height = ART_SIZE;
      }
      const tctx = game._tintedStencilCanvas.getContext("2d");
      tctx.clearRect(0, 0, ART_SIZE, ART_SIZE);
      tctx.globalCompositeOperation = "source-over";
      tctx.drawImage(game.printableStencil, 0, 0, ART_SIZE, ART_SIZE);
      tctx.globalCompositeOperation = "source-in";
      tctx.fillStyle = inkHex;
      tctx.fillRect(0, 0, ART_SIZE, ART_SIZE);
      tctx.globalCompositeOperation = "source-over";
      game._tintedStencilInk = inkHex;
      game._tintedStencilSrc = game.printableStencil;
    }
    const temp = game._tintedStencilCanvas;

    const yStart = Math.floor(game.squeegeeMaxV * ART_SIZE);
    const yEnd = Math.ceil(v * ART_SIZE);
    const sliceH = Math.max(2, yEnd - yStart);
    const offsetPxX = Math.round((game.screenRegX - game.garmentX) * 65);
    const offsetPxY = Math.round((game.screenRegY - game.garmentY) * 65);

    gctx.save();
    // 1st stroke lays down ~62% opacity; 2nd stroke builds full solid color
    let alpha = game.strokeNum === 1 ? 0.62 : 0.96;
    if (speed > 6.3) alpha *= 0.74;
    if (!game.inkFlooded) alpha *= 0.85;
    gctx.globalAlpha = alpha;
    gctx.drawImage(temp, 0, yStart, ART_SIZE, sliceH, offsetPxX, yStart + offsetPxY, ART_SIZE, sliceH);
    gctx.restore();
    studio.refreshGarmentTexture();

    const mctx = studio.meshCanvas.getContext("2d");
    mctx.fillStyle = inkHex;
    mctx.globalAlpha = 0.45;
    mctx.fillRect(28, yStart, ART_SIZE - 56, sliceH + 6);
    mctx.globalAlpha = 1;
    studio.refreshMeshTexture();

    game.squeegeeMaxV = v;
    studio.setSqueegeeProgress(v);

    const pct = Math.round(v * 100);
    sqHudPct.textContent = `${pct}%`;
    sqHudBar.style.width = `${pct}%`;
    sqHudSpeed.textContent =
      speed > 6.3 ? "⚠ 少し速すぎます！（しっかり押し切ろう）" : "✓ ちょうど良いスピード";

    const sqEl = panel.querySelector("#sq-pct");
    if (sqEl) {
      sqEl.textContent = `${pct}%`;
      panel.querySelector("#bar-sq").style.width = `${pct}%`;
    }

    // Finish reprint stroke -> lift arm back up to inspect & clear faded issue!
    if (game.sqReprinting && pct >= 92) {
      game.sqReprinting = false;
      game.sqInspecting = true;
      game.printIssues.faded = false;
      studio.setScreenArmDown(false);
      studio.setInkBead(false, 1);
      redrawGarmentWithIssues();
      renderSqueegeeStageUI();
      return;
    }

    // After 1st stroke completes -> smoothly auto-return squeegee to top & require a fresh 2nd stroke!
    if (pct >= 92 && game.strokeNum === 1) {
      game.sqReturning = true;
      game.sqWaitRelease = true;
      const startV = v;
      const t0 = performance.now();
      const dur = 260;
      sqHudSpeed.textContent = "1回目完了！スキージを上へ戻しています...";

      const animateReturn = (ts) => {
        if (game.step !== "print" || game.printSubstep !== "squeegee") {
          game.sqReturnRafId = null;
          game.sqReturning = false;
          return;
        }
        const p = Math.min(1, (ts - t0) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        const curV = startV * (1 - eased);
        studio.setSqueegeeProgress(curV);
        sqHudPct.textContent = `${Math.round(curV * 100)}%`;
        sqHudBar.style.width = `${Math.round(curV * 100)}%`;
        if (p < 1) {
          game.sqReturnRafId = requestAnimationFrame(animateReturn);
        } else {
          game.sqReturnRafId = null;
          game.strokeNum = 2;
          game.squeegeeMaxV = 0;
          game.sqReturning = false;
          studio.setSqueegeeProgress(0);
          renderSqueegeeStageUI();
          sqHudSpeed.textContent = "✓ 1回目完了！上部から2回目のストロークを引こう";
        }
      };
      game.sqReturnRafId = requestAnimationFrame(animateReturn);
    } else if (pct >= 92 && game.strokeNum === 2) {
      renderSqueegeeStageUI();
    }
  }
  game.lastPointerTime = now;
}

/* ---------------- STEP 7: CLEANUP (SCRAPE -> WET-RAG WASH -> TIDY) ---------------- */

function buildCleanPlateCanvas() {
  const c = document.createElement("canvas");
  c.width = ART_SIZE;
  c.height = ART_SIZE;
  const ctx = c.getContext("2d");

  // Subtle woven silk mesh base
  ctx.fillStyle = "rgba(244, 244, 240, 0.58)";
  ctx.fillRect(0, 0, ART_SIZE, ART_SIZE);
  ctx.strokeStyle = "rgba(180, 185, 195, 0.25)";
  ctx.lineWidth = 1;
  for (let i = 0; i < ART_SIZE; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, ART_SIZE);
    ctx.moveTo(0, i);
    ctx.lineTo(ART_SIZE, i);
    ctx.stroke();
  }

  // Intact aqua/emerald photo emulsion layer with crisp open stencil!
  const em = document.createElement("canvas");
  em.width = ART_SIZE;
  em.height = ART_SIZE;
  const ectx = em.getContext("2d");
  ectx.fillStyle = "rgba(14, 152, 165, 0.90)";
  ectx.fillRect(0, 0, ART_SIZE, ART_SIZE);
  if (game.stencilCanvas) {
    ectx.globalCompositeOperation = "destination-out";
    ectx.drawImage(game.stencilCanvas, 0, 0, ART_SIZE, ART_SIZE);
  }
  ctx.drawImage(em, 0, 0);
  return c;
}

function measureInkResidueAlpha(canvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const data = ctx.getImageData(0, 0, ART_SIZE, ART_SIZE).data;
  let sum = 0;
  // Sample every 8px in X and Y (64x64 grid = 4096 fast samples)
  for (let y = 4; y < ART_SIZE; y += 8) {
    for (let x = 4; x < ART_SIZE; x += 8) {
      sum += data[(y * ART_SIZE + x) * 4 + 3];
    }
  }
  return sum;
}

function buildResidualInkFilmCanvas(inkHex) {
  const film = document.createElement("canvas");
  film.width = ART_SIZE;
  film.height = ART_SIZE;
  const fctx = film.getContext("2d");

  // Thin translucent ink film that always clings to the mesh even after spatula scraping
  fctx.fillStyle = inkHex;
  fctx.globalAlpha = 0.2;
  fctx.fillRect(28, 36, ART_SIZE - 56, ART_SIZE - 72);

  // Subtle thin spatula-drag smear lines & faint corner/edge ink traces
  fctx.globalAlpha = 0.14;
  for (let y = 44; y < ART_SIZE - 44; y += 14) {
    fctx.fillRect(30, y, ART_SIZE - 60, 3 + (y % 4));
  }
  // Slightly more noticeable faint ink traces along the inner frame borders
  fctx.globalAlpha = 0.26;
  fctx.fillRect(28, 36, ART_SIZE - 56, 12);
  fctx.fillRect(28, ART_SIZE - 48, ART_SIZE - 56, 12);
  fctx.fillRect(28, 36, 10, ART_SIZE - 72);
  fctx.fillRect(ART_SIZE - 38, 36, 10, ART_SIZE - 72);
  fctx.globalAlpha = 1;
  return film;
}

function initCleanupPlateLayers(heavyInk = true) {
  game.cleanPlateCanvas = buildCleanPlateCanvas();
  const inkHex = game.activeInkHex || (game.order ? game.order.inkColor : "#1d3557");

  // Layer 2: Thin clinging ink film (cannot be removed by spatula; wiped off in wet-rag wash step!)
  game.inkFilmCanvas = buildResidualInkFilmCanvas(inkHex);

  // Layer 3: Thick scrapeable excess ink sitting on top of the thin film
  const inkCanvas = document.createElement("canvas");
  inkCanvas.width = ART_SIZE;
  inkCanvas.height = ART_SIZE;
  const ictx = inkCanvas.getContext("2d");

  if (heavyInk) {
    ictx.fillStyle = inkHex;
    ictx.globalAlpha = 0.72;
    ictx.fillRect(28, 36, ART_SIZE - 56, ART_SIZE - 72);

    // Subtle horizontal squeegee drag bands
    ictx.globalAlpha = 0.28;
    for (let y = 50; y < ART_SIZE - 50; y += 18) {
      ictx.fillRect(28, y, ART_SIZE - 56, 7);
    }
    ictx.globalAlpha = 1;
  }

  game.inkResidueCanvas = inkCanvas;
  game.inkInitialAlpha = Math.max(1, measureInkResidueAlpha(inkCanvas));
  compositeCleanupPlate();
}

function compositeCleanupPlate() {
  const mctx = studio.meshCanvas.getContext("2d");
  mctx.clearRect(0, 0, ART_SIZE, ART_SIZE);
  if (game.cleanPlateCanvas) {
    mctx.drawImage(game.cleanPlateCanvas, 0, 0, ART_SIZE, ART_SIZE);
  }
  if (game.inkFilmCanvas) {
    mctx.drawImage(game.inkFilmCanvas, 0, 0, ART_SIZE, ART_SIZE);
  }
  if (game.inkResidueCanvas) {
    mctx.drawImage(game.inkResidueCanvas, 0, 0, ART_SIZE, ART_SIZE);
  }
  studio.refreshMeshTexture();
}

function renderCleanupStep() {
  ensurePostMaskingApplied();
  game.cleanupSubstep = "scrape";
  game.inkScraped = 0;
  game.screenRacked = false;
  game.jarClosed = false;
  initCleanupPlateLayers(true);
  studio.setStation("cleanup_scrape");
  studio.setScreenArmDown(true);
  studio.setInkBead(false, 0);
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

      <button class="btn btn-primary btn-full" id="btn-to-wash-ink" ${pct < 100 ? "disabled" : ""}>版を外して濡れ雑巾で拭き洗いへ</button>
    `;

    panel.querySelector("#btn-to-wash-ink").addEventListener("click", () => {
      playStepClearEffect("余剰インク回収完了！", () => {
        const G = 10;
        game.inkWashGrid = new Uint8Array(G * G).fill(1);
        game.inkWashTotal = G * G;
        game.inkWashRemaining = G * G;
        // Leave a light residual ink film for the wet-rag washout step (preserving the emerald emulsion!)
        initCleanupPlateLayers(false);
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
    // Ensure the washed screen displays clean emerald emulsion & sync upper-shelf ink jar color
    const cleanPlate = buildCleanPlateCanvas();
    const mctx = studio.meshCanvas.getContext("2d");
    mctx.clearRect(0, 0, ART_SIZE, ART_SIZE);
    mctx.drawImage(cleanPlate, 0, 0, ART_SIZE, ART_SIZE);
    studio.refreshMeshTexture();
    studio.setActiveInkColor(game.activeInkHex || (game.order ? game.order.inkColor : "#1d3557"));
    studio.setTidyState({ screenOnRack: game.screenRacked, jarClosed: game.jarClosed });

    setHint("洗った版を乾燥ラックに収納し、上の台にあるインク容器のフタ（クリックまたはボタン）を閉めよう！");
    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 7 / 8 • 片付け③ 乾燥＆収納</div>
      <h2>工房をピカピカに整えよう</h2>
      <p>最後の仕上げです。洗った版を乾燥ラックに置き、<strong>上の台にある蓋の開いたインク容器</strong>（クリックまたは下のボタン）のフタをしっかり閉めましょう。</p>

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
    if (game.screenRacked && game.jarClosed) {
      notifyStageReady("片付け・収納 達成！", () => {
        const btn = panel.querySelector("#btn-finish-job");
        if (btn) btn.click();
      });
    }
  }
}

function handleScrapeDrag(hit) {
  studio.setSpatulaUV(hit.u, hit.v);

  // Erase ONLY from the wet ink residue layer — the emerald emulsion plate underneath stays 100% intact!
  if (game.inkResidueCanvas) {
    const ictx = game.inkResidueCanvas.getContext("2d");
    ictx.save();
    ictx.globalCompositeOperation = "destination-out";
    ictx.fillStyle = "rgba(0,0,0,0.88)";
    ictx.beginPath();
    ictx.arc(hit.u * ART_SIZE, hit.v * ART_SIZE, 62, 0, Math.PI * 2);
    ictx.fill();
    ictx.restore();

    // Compute true percentage from actual remaining ink pixels on screen!
    const remaining = measureInkResidueAlpha(game.inkResidueCanvas);
    const rawPct = Math.max(0, Math.min(100, (1 - remaining / (game.inkInitialAlpha || 1)) * 100));

    if (rawPct >= 97) {
      // Visually completely clean -> clear any tiny 1px specks & snap to 100%
      ictx.clearRect(0, 0, ART_SIZE, ART_SIZE);
      game.inkScraped = 100;
      studio.setInkBead(false, 0);
    } else {
      game.inkScraped = Math.min(99, Math.floor(rawPct));
      studio.setInkBead(false, 0);
    }
    compositeCleanupPlate();
  }

  const pct = Math.round(game.inkScraped);
  updateMiniStatus();
  updateScrapeInkHud();
  const el = panel.querySelector("#cl-scrape");
  if (el) {
    el.textContent = `${pct}%`;
    panel.querySelector("#bar-cl-scrape").style.width = `${pct}%`;
    if (pct >= 100) {
      const btn = panel.querySelector("#btn-to-wash-ink");
      if (btn) {
        btn.disabled = false;
        notifyStageReady("余剰インク回収 100% 達成！", () => btn.click());
      }
    }
  }
}

function handleCleanupRagWash(hit) {
  studio.setRagUV(hit.u, hit.v, true);

  // Wipe remaining thin ink film (and any residue) off the plate, revealing the clean emerald emulsion underneath!
  const wipeLayer = (canvas, alpha) => {
    if (!canvas) return;
    const wctx = canvas.getContext("2d");
    wctx.save();
    wctx.globalCompositeOperation = "destination-out";
    wctx.fillStyle = `rgba(0,0,0,${alpha})`;
    wctx.beginPath();
    wctx.arc(hit.u * ART_SIZE, hit.v * ART_SIZE, 64, 0, Math.PI * 2);
    wctx.fill();
    wctx.restore();
  };
  wipeLayer(game.inkFilmCanvas, 0.72);
  wipeLayer(game.inkResidueCanvas, 0.85);
  compositeCleanupPlate();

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
  updateMiniStatus();
  updateScrapeInkHud();
  const el = panel.querySelector("#cl-wash");
  if (el) {
    el.textContent = `${cleanPct}%`;
    panel.querySelector("#bar-cl-wash").style.width = `${cleanPct}%`;
    if (cleanPct >= 90) {
      const btn = panel.querySelector("#btn-to-tidy");
      if (btn) {
        btn.disabled = false;
        notifyStageReady(`版の拭き洗い (${cleanPct}%) 達成！`, () => btn.click());
      }
    }
  }
}

/* ---------------- STEP 8: DELIVERY & CLOUDFLARE SCORE SAVE ---------------- */

function renderResultStep() {
  studio.setStation("showcase");
  if (game.artisanMode) setGuideHidden(false);
  setHint("完成作品を3D展示中！「保存して終了」または「保存せず終了」を選んでください");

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

  const st = computeHourlyWageStats();
  const printTimeJp = formatRealTimeJp(st.totalSec);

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
        <span style="padding-top:6px;border-top:1px solid rgba(255,255,255,0.1);">⏱ 印刷時給${st.isArtisan ? "【🔥職人厳格基準】" : ""}（印刷〜梱包 ${printTimeJp}）</span>
        <strong style="padding-top:6px;border-top:1px solid rgba(255,255,255,0.1);color:#fde047;">¥${st.hourlyWage.toLocaleString()} / 時（${st.rank}）</strong>
      </div>
    </div>

    <div id="save-status" style="font-size:12px;color:#cbd5e1;text-align:center;">
      未保存です（作品コレクション・スコアは自動保存されません）
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <button class="btn btn-ok btn-full" id="btn-save-and-exit" type="button">💾 保存して終了する</button>
      <button class="btn btn-ghost btn-full" id="btn-exit-without-save" type="button">保存せず終了する</button>
    </div>
    <button class="btn btn-ghost btn-full btn-sm" id="btn-result-collection" type="button">🖼 コレクションを見る</button>
  `;

  let resultSaving = false;
  const btnSaveExit = panel.querySelector("#btn-save-and-exit");
  const btnNoSaveExit = panel.querySelector("#btn-exit-without-save");
  const statusEl = panel.querySelector("#save-status");

  panel.querySelector("#btn-result-collection").addEventListener("click", () => {
    openCollectionModal();
  });

  btnSaveExit.addEventListener("click", async () => {
    if (resultSaving || game.collectionSavedForOrder) return;
    resultSaving = true;
    btnSaveExit.disabled = true;
    btnNoSaveExit.disabled = true;
    btnSaveExit.textContent = "保存中...";
    statusEl.style.color = "#fde68a";
    statusEl.textContent = "作品コレクションとスコアを保存しています...";

    try {
      game.collectionSavedForOrder = true;
      saveCurrentDesignToCollection(totalScore);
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
      btnSaveExit.textContent = "✓ 保存完了！";
      statusEl.style.color = "#86efac";
      statusEl.textContent =
        res.source === "cloudflare"
          ? "作品とスコアを保存しました！案件一覧へ戻ります..."
          : "作品とスコアをローカルに保存しました！案件一覧へ戻ります...";
      setTimeout(() => showTitleOverlay(), 550);
    } catch {
      resultSaving = false;
      game.collectionSavedForOrder = false;
      btnSaveExit.disabled = false;
      btnNoSaveExit.disabled = false;
      btnSaveExit.textContent = "💾 保存して終了する";
      statusEl.style.color = "#fca5a5";
      statusEl.textContent = "保存に失敗しました。もう一度お試しください。";
    }
  });

  btnNoSaveExit.addEventListener("click", () => {
    if (resultSaving) return;
    showTitleOverlay();
  });
}

function handlePlateDryAction(hit) {
  studio.setPlateDryTool(game.plateDryTool, hit.u, hit.v, true);
  let changed = false;

  if (game.plateDryTool === "touch") {
    let hitDamp = false;
    for (const s of game.plateDampSpots) {
      if (s.dryPct < 100 && Math.hypot(hit.u - s.u, hit.v - s.v) <= 0.14) {
        hitDamp = true;
        if (!s.discovered) {
          s.discovered = true;
          changed = true;
        }
      }
    }
    game.plateLastTouchMsg = hitDamp
      ? "💧 湿っている箇所を発見！ドライヤー（Space切替）で乾かそう"
      : "ここはサラサラに乾いています";
  } else {
    // Check along the full visible wind stream segment (from nozzle/cursor out to the wind ribbon tip)
    const x0 = hit.u + 0.02;
    const y0 = hit.v;
    const x1 = hit.u - 0.24;
    const y1 = hit.v + 0.14;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const lenSq = dx * dx + dy * dy;

    for (const s of game.plateDampSpots) {
      if (s.discovered && s.dryPct < 100) {
        const proj = Math.max(0, Math.min(1, ((s.u - x0) * dx + (s.v - y0) * dy) / lenSq));
        const cx = x0 + proj * dx;
        const cy = y0 + proj * dy;
        if (Math.hypot(s.u - cx, s.v - cy) <= 0.15) {
          s.dryPct = Math.min(100, s.dryPct + 9.5);
          changed = true;
        }
      }
    }
    game.plateLastTouchMsg = "温風を当てて湿り箇所を乾かしています...";
  }

  if (changed) redrawPlateDampVisuals();

  const pct = getPlateDryPct();
  const msgEl = panel.querySelector("#pd-touch-msg");
  const pctEl = panel.querySelector("#pd-pct");
  const barEl = panel.querySelector("#bar-pd");
  if (msgEl) msgEl.textContent = game.plateLastTouchMsg;
  if (pctEl) pctEl.textContent = `${pct}%`;
  if (barEl) barEl.style.width = `${pct}%`;

  const btnMask = panel.querySelector("#btn-to-mask");
  if (pct >= 100) {
    if (btnMask) {
      btnMask.disabled = false;
      btnMask.textContent = "完全乾燥100%！マスキングテープ貼りへ進む";
    }
    notifyStageReady("版の完全乾燥 100% 達成！", () => {
      playStepClearEffect("版の完全乾燥 完了！", () => {
        game.washSubstep = "mask";
        drawWashoutSubstep();
      });
    });
  }
  updateMiniStatus();
}

/* ---------------- POINTER INTERACTION ON 3D CANVAS ---------------- */

function advanceGarmentDress(delta) {
  if (!(game.step === "print" && game.printSubstep === "fabric" && game.fabricPhase === "dress")) return;
  game.dressProgress = Math.max(0, Math.min(1, (game.dressProgress || 0) + delta));
  studio.setGarmentDressProgress(game.dressProgress, true);
  const pct = Math.round(game.dressProgress * 100);
  const pctEl = panel.querySelector("#dress-pct");
  const barEl = panel.querySelector("#bar-dress");
  const btnEl = panel.querySelector("#btn-dress-advance");
  if (pctEl) pctEl.textContent = `${pct}%`;
  if (barEl) barEl.style.width = `${pct}%`;
  if (btnEl) btnEl.textContent = `👕 プラテンに服を着せる (${pct}%)`;
  const tsBtn = toolSwitchBar?.querySelector("#ts-fab-dress-step");
  if (tsBtn) tsBtn.textContent = `プラテンに着せる (${pct}%)`;
  if (game.dressProgress >= 0.92) {
    game.dressProgress = 1;
    game.fabricPhase = "align";
    playReadyPing();
    studio.setGarmentDressProgress(1, false);
    drawPrintSubstep();
  }
}

function handlePointerAction(clientX, clientY) {
  const now = performance.now();

  if (game.step === "print" && game.printSubstep === "dry" && game.hairDryActive) {
    const platenHit = studio.raycastPlaten(clientX, clientY);
    if (!platenHit) return;
    studio.setHandDryerUV(platenHit.u, platenHit.v, true);

    const G = 12;
    const rCells = 1.85;
    // Match the full visible wind stream from cursor/nozzle out to the wind tip
    const ax = (platenHit.u + 0.02) * G;
    const ay = platenHit.v * G;
    const bx = (platenHit.u - 0.24) * G;
    const by = (platenHit.v + 0.14) * G;
    const abx = bx - ax;
    const aby = by - ay;
    const abLenSq = abx * abx + aby * aby;
    for (let gy = 0; gy < G; gy++) {
      for (let gx = 0; gx < G; gx++) {
        const idx = gy * G + gx;
        if (game.hairDryMask[idx] === 1) {
          const px = gx + 0.5;
          const py = gy + 0.5;
          const proj = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / abLenSq));
          const cx = ax + proj * abx;
          const cy = ay + proj * aby;
          if (Math.hypot(px - cx, py - cy) <= rCells) {
            game.hairDryMask[idx] = 2;
            game.hairDryCleared++;
          }
        }
      }
    }

    const rawPct = game.hairDryTotal > 0 ? Math.round((game.hairDryCleared / game.hairDryTotal) * 100) : 100;
    const pct = rawPct >= 90 ? 100 : rawPct;
    const pctEl = panel.querySelector("#dry-pct");
    const barEl = panel.querySelector("#bar-dry");
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (barEl) barEl.style.width = `${pct}%`;
    updateMiniStatus();

    if (pct >= 100 && game.hairDryFinishFn) {
      const doneFn = game.hairDryFinishFn;
      game.hairDryActive = false;
      game.hairDryFinishFn = null;
      doneFn();
    }
    return;
  }

  if (game.step === "print" && game.printSubstep === "glue") {
    const platenHit = studio.raycastPlaten(clientX, clientY);
    if (platenHit) handleGlueSprayDrag(platenHit);
    return;
  }

  if (game.step === "print" && game.printSubstep === "fabric") {
    if (game.fabricPhase === "dress") {
      if (typeof game.dressLastY === "number") {
        const dyUp = game.dressLastY - clientY;
        if (dyUp > 0) {
          advanceGarmentDress(dyUp / Math.max(160, window.innerHeight * 0.28));
        }
      }
      game.dressLastY = clientY;
      return;
    }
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
      if (pct >= 95) {
        notifyStageReady(`インク練り (${pct}%) 達成！`, () => {
          const btn = panel.querySelector("#btn-ink-to-apply");
          if (btn) btn.click();
        });
      }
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
          notifyStageReady(`デザイン端インク塗布 (${pct}%) 達成！`, () => btn.click());
        } else {
          btn.textContent = `デザインの端に端から端まで厚く塗ってください (${pct}%)`;
        }
      }
      return;
    }
  }

  if (game.step === "cleanup" && game.cleanupSubstep === "tidy" && game.tidyDragging && !game.screenRacked) {
    const rect = canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    const ny = Math.max(0, Math.min(1, (game.tidyDragStartY - clientY) / Math.max(120, rect.height * 0.26)));
    game.tidyDragProgress = ny;
    studio.setTidyScreenDrag(nx, ny);
    if (ny >= 0.85) {
      game.tidyDragging = false;
      game.screenRacked = true;
      playReadyPing();
      studio.setTidyState({ screenOnRack: true });
      drawCleanupSubstep();
    }
    return;
  }

  const hit = studio.raycastScreen(clientX, clientY);
  if (!hit) {
    studio.setRagUV(0.5, 0.5, false);
    return;
  }

  if (game.step === "washout" && game.washSubstep === "rub") {
    handleWetRagWashout(hit);
  } else if (game.step === "washout" && game.washSubstep === "dry") {
    handlePlateDryAction(hit);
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
  if (handleGarmentDefectClick(e.clientX, e.clientY)) {
    return;
  }
  if (
    game.step === "print" &&
    game.printSubstep === "squeegee" &&
    !game.sqInspecting &&
    game.strokeNum === 1 &&
    game.squeegeeMaxV < 0.12 &&
    studio.raycastSqueegee(e.clientX, e.clientY)
  ) {
    game.sqClickDown = { x: e.clientX, y: e.clientY };
  } else {
    game.sqClickDown = null;
  }
  if (game.step === "quote" && openPcQuoteAppFn) {
    const pcHit = studio.raycastPC(e.clientX, e.clientY);
    if (pcHit) {
      openPcQuoteAppFn();
      return;
    }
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
  if (game.step === "print" && game.printSubstep === "dry" && handleConveyorSwitchClickFn) {
    const swKey = studio.raycastConveyorSwitch(e.clientX, e.clientY);
    if (swKey) {
      handleConveyorSwitchClickFn(swKey);
      return;
    }
  }
  if (game.step === "print" && game.printSubstep === "dry" && game.selectedDryerId === "flash" && handleFlashActionFn) {
    if (studio.raycastFlashDryer(e.clientX, e.clientY)) {
      handleFlashActionFn("click3d");
      return;
    }
  }
  if (game.step === "print" && game.printSubstep === "dry" && game.selectedDryerId === "heatpress" && handleHeatPressActionFn) {
    if (studio.raycastHeatPress(e.clientX, e.clientY)) {
      handleHeatPressActionFn("click3d");
      return;
    }
  }
  if (game.step === "cleanup" && game.cleanupSubstep === "tidy") {
    if (!game.jarClosed && studio.raycastRackInkJar(e.clientX, e.clientY)) {
      game.jarClosed = true;
      playReadyPing();
      studio.setTidyState({ jarClosed: true });
      drawCleanupSubstep();
      return;
    }
    if (!game.screenRacked) {
      game.tidyDragging = true;
      game.tidyDragStartY = e.clientY;
      game.tidyDragProgress = 0;
      game.pointerDown = true;
      return;
    }
  }
  if (game.step === "print" && game.printSubstep === "pack" && handlePackActionFn) {
    const pkHit = studio.raycastPackingTarget(e.clientX, e.clientY);
    if (pkHit) {
      if (game.packState?.mode === "hanger") {
        handlePackActionFn("hanger");
      } else {
        handlePackActionFn("next");
      }
      return;
    }
  }
  if (game.step === "washout" && game.washSubstep === "mask") {
    const maskKey = studio.raycastMaskingSlot(e.clientX, e.clientY);
    if (maskKey) {
      game.maskingSlots[maskKey] = true;
      drawWashoutSubstep();
      return;
    }
  }
  if (
    (game.step === "exposure" || (game.step === "washout" && game.washSubstep === "post_expose")) &&
    handleUVSwitchToggleFn &&
    studio.raycastUVSwitch(e.clientX, e.clientY)
  ) {
    handleUVSwitchToggleFn();
    return;
  }
  if (game.step === "exposure" && handleExposureWeightClickFn) {
    const wKey = studio.raycastExposureWeight(e.clientX, e.clientY);
    if (wKey) {
      handleExposureWeightClickFn(wKey);
      return;
    }
  }
  if (game.step === "print" && game.printSubstep === "fabric") {
    if (game.fabricPhase === "dress") {
      game.dressLastY = e.clientY;
      game.pointerDown = true;
      return;
    }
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
  if (game.step === "exposure" && !game.pointerDown) {
    const hKey = studio.raycastExposureWeight(e.clientX, e.clientY);
    studio.setHoveredExposureWeight(hKey);
    return;
  }
  if (game.step === "print" && game.printSubstep === "dry" && game.selectedDryerId === "flash" && !game.pointerDown) {
    studio.setHoveredFlashDryer(studio.raycastFlashDryer(e.clientX, e.clientY));
    return;
  }
  if (game.step === "print" && game.printSubstep === "glue" && !game.pointerDown) {
    const platenHit = studio.raycastPlaten(e.clientX, e.clientY);
    if (platenHit) studio.setSprayCanUV(platenHit.u, platenHit.v, false);
    return;
  }
  if (game.step === "washout" && game.washSubstep === "dry" && !game.pointerDown) {
    const hit = studio.raycastScreen(e.clientX, e.clientY);
    if (hit) studio.setPlateDryTool(game.plateDryTool, hit.u, hit.v, false);
    return;
  }
  if (game.step === "print" && game.printSubstep === "dry" && game.hairDryActive && !game.pointerDown) {
    const platenHit = studio.raycastPlaten(e.clientX, e.clientY);
    if (platenHit) studio.setHandDryerUV(platenHit.u, platenHit.v, false);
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

window.addEventListener("pointerup", (e) => {
  if (
    game.sqClickDown &&
    game.step === "print" &&
    game.printSubstep === "squeegee" &&
    !game.sqInspecting &&
    game.strokeNum === 1 &&
    game.squeegeeMaxV < 0.12
  ) {
    const moved = Math.hypot((e.clientX || 0) - game.sqClickDown.x, (e.clientY || 0) - game.sqClickDown.y);
    if (moved < 14) {
      performSqueegeeFloodTilt();
    }
  }
  if (game.tidyDragging) {
    game.tidyDragging = false;
    if (!game.screenRacked) {
      if ((game.tidyDragProgress || 0) >= 0.55) {
        game.screenRacked = true;
        playReadyPing();
        studio.setTidyState({ screenOnRack: true });
        drawCleanupSubstep();
      } else {
        studio.setTidyScreenDrag(0, 0);
      }
    }
  }
  game.sqClickDown = null;
  game.pointerDown = false;
  game.sqWaitRelease = false;
  game.lastStirPointerAngle = null;
  studio.setRagUV(0.5, 0.5, false);
  studio.setSprayMist(false);
  stopSprayGlueSfx();
  if (game.hairDryActive) {
    studio.setHandDryerUV(0.5, 0.5, false);
  }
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

  // Toggle tutorial/guide panel (or DEV test bar in Artisan Mode!) with 'H'
  if (e.key.toLowerCase() === "h" && titleOverlay.classList.contains("hidden")) {
    e.preventDefault();
    if (game.artisanMode && game.step !== "result") {
      game.artisanTopbarHidden = !game.artisanTopbarHidden;
      const topbarEl = document.getElementById("topbar");
      if (topbarEl) topbarEl.classList.toggle("hidden", game.artisanTopbarHidden);
      if (devTestActive) {
        const devBarEl = document.getElementById("dev-bar");
        if (devBarEl) devBarEl.classList.toggle("hidden", game.artisanTopbarHidden);
      }
      return;
    }
    setGuideHidden(!game.guideHidden);
    return;
  }

  // UV Exposure Start Dialog: Enter starts the UV timer immediately
  if (uvStartDialog && !uvStartDialog.classList.contains("hidden")) {
    if (e.key === "Enter" && !e.repeat) {
      e.preventDefault();
      if (btnUvDialogBegin) btnUvDialogBegin.click();
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (btnUvDialogCancel) btnUvDialogCancel.click();
    }
    return;
  }

  // While UV Exposure timer is actively running, Space OR Enter stops exposure immediately!
  if (
    game.exposureRunning &&
    handleUVSwitchToggleFn &&
    (e.key === " " || e.key === "Enter") &&
    !e.repeat
  ) {
    e.preventDefault();
    handleUVSwitchToggleFn();
    return;
  }

  // Vectorization step: Enter advances immediately when vectorization + tombo are complete (both inside & outside PS modal!)
  if (game.step === "vector" && e.key === "Enter" && !e.repeat && tutOverlay.classList.contains("hidden")) {
    if (!psModal.classList.contains("hidden")) {
      const psApplyBtn = document.getElementById("ps-btn-apply");
      if (psApplyBtn && !psApplyBtn.disabled) {
        e.preventDefault();
        psApplyBtn.click();
        if (readyStageAction) {
          const fn = readyStageAction;
          clearStageReady();
          fn();
        }
        return;
      }
    } else {
      const exportBtn = panel.querySelector("#btn-export-film");
      if (exportBtn && !exportBtn.disabled) {
        e.preventDefault();
        clearStageReady();
        exportBtn.click();
        return;
      }
    }
  }

  // Global Enter shortcut whenever the current stage has reached completion threshold!
  if (
    e.key === "Enter" &&
    readyStageAction &&
    !stageReadyBanner.classList.contains("hidden") &&
    psModal.classList.contains("hidden") &&
    tutOverlay.classList.contains("hidden")
  ) {
    e.preventDefault();
    const fn = readyStageAction;
    clearStageReady();
    fn();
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

  if (
    (game.step === "exposure" || (game.step === "washout" && game.washSubstep === "post_expose")) &&
    handleUVSwitchToggleFn &&
    e.key === " " &&
    !e.repeat &&
    (!uvStartDialog || uvStartDialog.classList.contains("hidden"))
  ) {
    e.preventDefault();
    handleUVSwitchToggleFn();
    return;
  }

  if (game.step === "washout" && game.washSubstep === "dry") {
    if (e.key === " " || e.key === "1" || e.key === "2") {
      e.preventDefault();
      if (e.key === "1") game.plateDryTool = "touch";
      else if (e.key === "2") game.plateDryTool = "dryer";
      else game.plateDryTool = game.plateDryTool === "touch" ? "dryer" : "touch";
      drawWashoutSubstep();
      return;
    }
  }

  if (game.step === "print" && game.printSubstep === "dry" && game.selectedDryerId === "conveyor" && handleConveyorSwitchClickFn) {
    if (e.key === "1") {
      e.preventDefault();
      handleConveyorSwitchClickFn("belt");
      return;
    }
    if (e.key === "2") {
      e.preventDefault();
      handleConveyorSwitchClickFn("power");
      return;
    }
    if (e.key === "3") {
      e.preventDefault();
      handleConveyorSwitchClickFn("heat");
      return;
    }
  }

  if (game.step === "print" && game.printSubstep === "dry" && game.selectedDryerId === "flash" && handleFlashActionFn) {
    if (e.key === "1") {
      e.preventDefault();
      handleFlashActionFn("move");
      return;
    }
    if (e.key === "2") {
      e.preventDefault();
      handleFlashActionFn("start");
      return;
    }
    if (e.key === "ArrowLeft" || e.key === "-") {
      e.preventDefault();
      handleFlashActionFn("adj", -1);
      return;
    }
    if (e.key === "ArrowRight" || e.key === "+" || e.key === "=") {
      e.preventDefault();
      handleFlashActionFn("adj", 1);
      return;
    }
  }

  if (game.step === "cleanup" && game.cleanupSubstep === "tidy") {
    if (e.key === "1" && !game.screenRacked) {
      e.preventDefault();
      game.screenRacked = true;
      studio.setTidyState({ screenOnRack: true });
      drawCleanupSubstep();
      return;
    }
    if (e.key === "2" && !game.jarClosed) {
      e.preventDefault();
      game.jarClosed = true;
      studio.setTidyState({ jarClosed: true });
      drawCleanupSubstep();
      return;
    }
  }

  if (game.step === "print" && game.printSubstep === "pack" && handlePackActionFn) {
    if (e.key === " ") {
      e.preventDefault();
      handlePackActionFn(game.packState?.mode === "hanger" ? "hanger" : "next");
      return;
    }
    if (e.key === "1") {
      e.preventDefault();
      handlePackActionFn(game.packState?.mode === "hanger" ? "hanger" : "open_bag");
      return;
    }
    if (e.key === "2") {
      e.preventDefault();
      handlePackActionFn("fold");
      return;
    }
    if (e.key === "3") {
      e.preventDefault();
      handlePackActionFn("slide");
      return;
    }
    if (e.key === "4") {
      e.preventDefault();
      handlePackActionFn("box");
      return;
    }
    if (e.key === "5") {
      e.preventDefault();
      handlePackActionFn("tape");
      return;
    }
  }

  if (game.step === "print" && game.printSubstep === "squeegee" && !game.sqInspecting) {
    if (e.key.toLowerCase() === "f" && !e.repeat && game.strokeNum === 1 && game.squeegeeMaxV === 0) {
      e.preventDefault();
      performSqueegeeFloodTilt();
      return;
    }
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
    if (game.fabricPhase === "dress") {
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W" || e.key === " " || e.key === "Enter") {
        e.preventDefault();
        advanceGarmentDress(0.24);
      }
      return;
    }
    if (e.key === " " || e.key === "1" || e.key === "2") {
      e.preventDefault();
      if (e.key === "1") game.fabricTool = "square";
      else if (e.key === "2") game.fabricTool = "fabric";
      else game.fabricTool = game.fabricTool === "square" ? "fabric" : "square";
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
  cleanupActiveStage();
  game.lastStageKey = "";
  studio.setStation("overview");
  setHint("");
  orderBadge.textContent = "工房待機中";
  titleOverlay.classList.remove("hidden");
  setGuideHidden(false);
  updateFlipSquareBtn();
  updateToolSwitchBar();
  updateStepper(null);
}

const authState = {
  authenticated: false,
  authMode: "google",
  mockAllowed: false,
  user: null,
};
let activeLeaderboardScope = "global";

function renderAuthUI() {
  if (!btnAuthAccount) return;
  if (authState.authenticated && authState.user) {
    const label = authState.user.display_name || authState.user.studio_name || "ログイン中";
    btnAuthAccount.textContent = `👤 ${label.slice(0, 12)}`;
    btnAuthAccount.classList.remove("btn-ghost");
    btnAuthAccount.classList.add("btn-primary");
  } else {
    btnAuthAccount.textContent = authState.mockAllowed ? "🔐 テストログイン" : "🔐 ログイン";
    btnAuthAccount.classList.add("btn-ghost");
    btnAuthAccount.classList.remove("btn-primary");
  }

  if (authModalStatus) {
    if (authState.authenticated && authState.user) {
      authModalStatus.innerHTML =
        `ログイン中: <strong>${escapeHtml(authState.user.display_name)}</strong><br>` +
        `工房名: <strong>${escapeHtml(authState.user.studio_name)}</strong>` +
        `<span style="display:block;font-size:11px;color:#94a3b8;margin-top:4px;">認証モード: ${escapeHtml(authState.authMode)}</span>`;
    } else {
      authModalStatus.innerHTML =
        `現在 <strong>ゲスト</strong> としてプレイ中です。<br>` +
        `<span style="font-size:11.5px;color:#94a3b8;">ログインすると工房名とマイ記録がアカウント別に保存されます。</span>`;
    }
  }
  if (authGoogleBox) {
    authGoogleBox.classList.toggle("hidden", authState.authenticated || authState.authMode !== "google");
  }
  if (authMockBox) {
    authMockBox.classList.toggle("hidden", !authState.mockAllowed);
  }
  if (authSignedInBox) {
    authSignedInBox.classList.toggle("hidden", !authState.authenticated);
  }
}

async function refreshAuthState() {
  const data = await fetchAuthMe();
  authState.authenticated = Boolean(data?.authenticated && data?.user);
  authState.authMode = data?.authMode || "google";
  authState.mockAllowed = Boolean(data?.mockAllowed);
  authState.user = data?.user || null;

  if (authState.authenticated && authState.user?.studio_name) {
    game.studioName = authState.user.studio_name;
    if (studioNameInput) studioNameInput.value = authState.user.studio_name;
    try {
      localStorage.setItem("silkscreen_studio_name", authState.user.studio_name);
    } catch {
      // ignore
    }
  }
  renderAuthUI();
}

if (btnAuthAccount) {
  btnAuthAccount.addEventListener("click", () => {
    renderAuthUI();
    authModal?.classList.remove("hidden");
  });
}
if (btnCloseAuth) {
  btnCloseAuth.addEventListener("click", () => authModal?.classList.add("hidden"));
}
if (btnAuthMockA) {
  btnAuthMockA.addEventListener("click", async () => {
    try {
      await devLogin("user_a");
      await refreshAuthState();
      authModal?.classList.add("hidden");
    } catch (e) {
      if (authModalStatus) authModalStatus.textContent = `ログイン失敗: ${e.message}`;
    }
  });
}
if (btnAuthMockB) {
  btnAuthMockB.addEventListener("click", async () => {
    try {
      await devLogin("user_b");
      await refreshAuthState();
      authModal?.classList.add("hidden");
    } catch (e) {
      if (authModalStatus) authModalStatus.textContent = `ログイン失敗: ${e.message}`;
    }
  });
}
if (btnAuthMyScores) {
  btnAuthMyScores.addEventListener("click", () => {
    authModal?.classList.add("hidden");
    openLeaderboard("mine");
  });
}
if (btnAuthLogout) {
  btnAuthLogout.addEventListener("click", async () => {
    await logoutAuth();
    await refreshAuthState();
    authModal?.classList.add("hidden");
  });
}
if (lbTabGlobal) {
  lbTabGlobal.addEventListener("click", () => openLeaderboard("global"));
}
if (lbTabMine) {
  lbTabMine.addEventListener("click", () => openLeaderboard("mine"));
}

async function openLeaderboard(scope = activeLeaderboardScope) {
  activeLeaderboardScope = scope === "mine" ? "mine" : "global";
  lbModal.classList.remove("hidden");
  if (lbTabGlobal) lbTabGlobal.classList.toggle("active", activeLeaderboardScope === "global");
  if (lbTabMine) lbTabMine.classList.toggle("active", activeLeaderboardScope === "mine");
  lbSource.textContent = "Cloudflare Worker から読み込み中...";
  lbList.innerHTML = "";

  const data = await fetchLeaderboard(12, activeLeaderboardScope);
  if (data.requiresAuth) {
    lbSource.textContent = "マイ記録を表示するにはログインが必要です";
    lbList.innerHTML = `<div style="font-size:13px;color:#cbd5e1;padding:14px 0;">右上の「ログイン」ボタンからログインすると、このアカウント専用の制作履歴・自己ベストが表示されます。</div>`;
    return;
  }

  lbSource.textContent =
    data.source === "cloudflare"
      ? activeLeaderboardScope === "mine"
        ? "データソース: Cloudflare D1（ログイン中アカウントのマイ記録のみ）"
        : "データソース: Cloudflare Workers + D1 データベース（全体ランキング）"
      : "データソース: ローカルキャッシュ";

  if (!data.leaderboard.length) {
    lbList.innerHTML =
      activeLeaderboardScope === "mine"
        ? `<div style="font-size:13px;color:#9ca3af;padding:12px 0;">このアカウントの記録はまだありません。納品するとマイ記録に保存されます！</div>`
        : `<div style="font-size:13px;color:#9ca3af;padding:12px 0;">まだ記録がありません。最初の1件を納品してスコアを保存しよう！</div>`;
    return;
  }

  data.leaderboard.forEach((row, idx) => {
    const el = document.createElement("div");
    el.className = "lb-row";
    const safeStudio = escapeHtml(row.studio_name);
    const safeOrder = escapeHtml(row.order_title);
    const safeStars = Math.max(1, Math.min(5, Number(row.stars) || 3));
    el.innerHTML = `
      <div class="lb-rank">#${idx + 1}</div>
      <div>
        <div style="font-weight:700;">${safeStudio} <span style="color:#fbbf24;">${"★".repeat(safeStars)}</span></div>
        <div style="font-size:11px;color:#9ca3af;">${safeOrder} • 粗利 ¥${Number(row.profit || 0).toLocaleString()}</div>
      </div>
      <div class="lb-score">${Number(row.total_score || 0)} pt</div>
    `;
    lbList.appendChild(el);
  });
}

// Fetch initial auth state asynchronously (non-blocking)
refreshAuthState().catch(() => {});

/* ---------------- LOCAL-ONLY DEV TEST PAGE (NEVER SHOWN IN PRODUCTION) ---------------- */

const IS_LOCAL_DEV =
  window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";

const DEV_STAGES = [
  { label: "1.見積り", step: "quote" },
  { label: "2.PCベクター", step: "vector" },
  { label: "3-1.22.5cm印", step: "emulsion", sub: "mark" },
  { label: "3-2.フィルム貼", step: "emulsion", sub: "tape" },
  { label: "4.UV露光", step: "exposure" },
  { label: "5-1.雑巾現像", step: "washout", sub: "rub" },
  { label: "5-2.版ドライヤー", step: "washout", sub: "dry" },
  { label: "5-3.マスキング", step: "washout", sub: "mask" },
  { label: "5-4.2回目露光", step: "washout", sub: "post_expose" },
  { label: "6-1.トンボ合", step: "print", sub: "reg" },
  { label: "6-2.スプレー糊", step: "print", sub: "glue" },
  { label: "6-3.生地＆曲尺", step: "print", sub: "fabric" },
  { label: "6-4.インク", step: "print", sub: "ink" },
  { label: "6-5.スキージ", step: "print", sub: "squeegee" },
  { label: "6-6.乾燥機", step: "print", sub: "dry" },
  { label: "6-7.納品梱包", step: "print", sub: "pack" },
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
  cleanupActiveStage();
  seedDevPrerequisites(game.order, step, sub);

  if (step === "washout" && sub) {
    game.step = "washout";
    updateStepper("washout");
    game.washSubstep = sub;
    if (sub === "rub") {
      renderWashoutStep();
    } else if (sub === "dry") {
      initPlateDampSpots();
      drawWashoutSubstep();
    } else {
      studio.resetMeshTexture("coated");
      const mctx = studio.meshCanvas.getContext("2d");
      mctx.save();
      mctx.globalCompositeOperation = "destination-out";
      mctx.drawImage(game.stencilCanvas, 0, 0, ART_SIZE, ART_SIZE);
      mctx.restore();
      studio.refreshMeshTexture();
      game.maskingSlots = {
        edge_top: false,
        edge_bottom: false,
        edge_left: false,
        edge_right: false,
        tombo_top: false,
        tombo_bottom: false,
      };
      drawWashoutSubstep();
    }
  } else if (step === "emulsion" && sub) {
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
    ensurePostMaskingApplied();
    game.step = "print";
    updateStepper("print");
    game.printSubstep = sub;
    game.selectedInkId = game.order.inkId;
    game.screenRegX = sub === "reg" ? 0.32 : 0;
    game.screenRegY = sub === "reg" ? -0.1 : 0;
    game.garmentX = sub === "fabric" ? -0.28 : 0;
    game.garmentY = sub === "fabric" ? 0.18 : 0;
    if (sub === "fabric") {
      const isTubular = game.order?.garmentType === "tshirt";
      game.fabricPhase = isTubular ? "dress" : "align";
      game.dressProgress = isTubular ? 0 : 1;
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
      game.printedCount = 0;
      resetSqueegeeGarmentState();
    }
    drawPrintSubstep();
  } else if (step === "cleanup" && sub) {
    ensurePostMaskingApplied();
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
      initCleanupPlateLayers(false);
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

/**
 * 🔒 PROTECTED BY SPEC-DSL & REGRESSION TEST:
 * Spec: specs/title-entry.spec.json | Test: tests/title-entry.test.mjs (`npm test`)
 * DO NOT DELETE — shows #dev-entry-box on localhost/127.0.0.1 and keeps it hidden in production.
 */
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

  function triggerDevPrintTrouble({ clog = false, bleed = false, faded = false }) {
    jumpToDevStage("print", "squeegee");
    game.sqInspecting = true;
    game.sqViewingScreen = false;
    game.strokeNum = 2;
    game.squeegeeMaxV = 1;
    studio.setStation("press_print");
    studio.setScreenArmDown(false);
    studio.setInkBead(false, 1);
    game.printIssues = { faded, clog, bleed };
    game.bleedSpots = bleed
      ? [
          { x: 112, y: 165, r: 9, fixed: false },
          { x: 398, y: 295, r: 11, fixed: false },
          { x: 210, y: 412, r: 8, fixed: false },
        ]
      : [];
    redrawScreenMeshClogOverlay();
    redrawGarmentWithIssues();
    renderSqueegeeStageUI();
    updateToolSwitchBar();
    setGuideHidden(true);
  }

  document.getElementById("dev-trig-clog")?.addEventListener("click", () => triggerDevPrintTrouble({ clog: true }));
  document.getElementById("dev-trig-bleed")?.addEventListener("click", () => triggerDevPrintTrouble({ bleed: true }));
  document.getElementById("dev-trig-faded")?.addEventListener("click", () => triggerDevPrintTrouble({ faded: true }));
  document
    .getElementById("dev-trig-all")
    ?.addEventListener("click", () => triggerDevPrintTrouble({ clog: true, bleed: true, faded: true }));
}

btnReadyNext.addEventListener("click", () => {
  if (!readyStageAction) return;
  const fn = readyStageAction;
  clearStageReady();
  fn();
});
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

if (devBtnArtisan) {
  devBtnArtisan.addEventListener("click", () => {
    setArtisanMode(!game.artisanMode);
    if (game.step === "result") renderResultStep();
  });
}

if (btnArtisanRetry) {
  btnArtisanRetry.addEventListener("click", () => {
    if (artisanTimeoutModal) artisanTimeoutModal.classList.add("hidden");
    resetCurrentStageForPractice();
    resetArtisanStageTimer(true);
  });
}

if (btnArtisanToTitle) {
  btnArtisanToTitle.addEventListener("click", () => {
    if (artisanTimeoutModal) artisanTimeoutModal.classList.add("hidden");
    setArtisanMode(false);
    devBar.classList.add("hidden");
    showTitleOverlay();
  });
}

btnHideGuide.addEventListener("click", () => setGuideHidden(true));
btnShowGuide.addEventListener("click", () => setGuideHidden(false));
document.getElementById("btn-leaderboard").addEventListener("click", openLeaderboard);
document.getElementById("btn-close-lb").addEventListener("click", () => lbModal.classList.add("hidden"));
document.getElementById("btn-home").addEventListener("click", () => {
  stopHourlyTicker();
  updateWageHud();
  setArtisanMode(false);
  devBar.classList.add("hidden");
  showTitleOverlay();
});

/* ---------------- COLLECTION MODE & CUSTOM DESIGN IMPORT ---------------- */

const COLLECTION_STORAGE_KEY = "silkscreen_collection_v1";
const collectionModal = document.getElementById("collection-modal");
const colGrid = document.getElementById("col-grid");
const colCountSub = document.getElementById("col-count-sub");
const importModal = document.getElementById("import-modal");
const impFileInput = document.getElementById("imp-file-input");
const impPreviewCanvas = document.getElementById("imp-preview-canvas");
const impThreshSlider = document.getElementById("imp-thresh-slider");
const impThreshVal = document.getElementById("imp-thresh-val");
const impInvertCheck = document.getElementById("imp-invert-check");
const impDesignTitle = document.getElementById("imp-design-title");
const impBodyGrid = document.getElementById("imp-body-grid");
const impBodyColors = document.getElementById("imp-body-colors");
const impInkOilBtn = document.getElementById("imp-ink-oil");
const impInkWaterBtn = document.getElementById("imp-ink-water");
const impInkColors = document.getElementById("imp-ink-colors");
const btnStartCustomCraft = document.getElementById("btn-start-custom-craft");

function loadCollection() {
  try {
    const raw = localStorage.getItem(COLLECTION_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Deduplicate default orders (keep latest/highest entry per default order)
    const seenDefaultKeys = new Set();
    const cleaned = [];
    for (const item of parsed) {
      if (!item.isCustom) {
        const key = item.orderId || item.designId || item.title;
        if (seenDefaultKeys.has(key)) continue;
        seenDefaultKeys.add(key);
      }
      cleaned.push(item);
    }
    if (cleaned.length !== parsed.length) {
      saveCollection(cleaned);
    }
    return cleaned;
  } catch {
    return [];
  }
}

function saveCollection(list) {
  try {
    localStorage.setItem(COLLECTION_STORAGE_KEY, JSON.stringify(list.slice(0, 24)));
  } catch {
    try {
      localStorage.setItem(COLLECTION_STORAGE_KEY, JSON.stringify(list.slice(0, 12)));
    } catch {
      /* ignore quota errors */
    }
  }
}

function captureGarmentThumbnail() {
  const thumb = document.createElement("canvas");
  thumb.width = 256;
  thumb.height = 256;
  const ctx = thumb.getContext("2d");
  ctx.fillStyle = game.order?.garmentColor || "#f3ece0";
  ctx.fillRect(0, 0, 256, 256);
  if (studio?.garmentCanvas) {
    ctx.drawImage(studio.garmentCanvas, 0, 0, 256, 256);
  }
  return thumb.toDataURL("image/jpeg", 0.84);
}

function saveCurrentDesignToCollection(totalScore) {
  if (!game.order) return;
  const list = loadCollection();
  const isCustom = game.order.designId === "custom";
  const entry = {
    id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    orderId: game.order.id || "",
    designId: game.order.designId || "",
    title: game.order.title || "無題の作品",
    bodyLabel: game.order.garmentLabel || "Tシャツ",
    bodyType: game.order.garmentType || "tshirt",
    bodyColor: game.order.garmentColor || "#f3ece0",
    inkName: game.activeInkName || game.order.inkName || "カスタムインク",
    inkHex: game.activeInkHex || game.order.inkColor || "#1d3557",
    inkTypeLabel: game.order.inkTypeLabel || "油性インク",
    isCustom,
    score: Number.isFinite(totalScore) ? totalScore : 0,
    profit: game.profit || 0,
    thumb: captureGarmentThumbnail(),
    createdAt: new Date().toLocaleString("ja-JP", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }),
  };

  if (!isCustom) {
    // Prevent duplicates for default orders: update existing entry (keep best score)
    const existingIdx = list.findIndex(
      (x) =>
        !x.isCustom &&
        ((x.orderId && x.orderId === entry.orderId) ||
          (x.designId && x.designId === entry.designId) ||
          x.title === entry.title)
    );
    if (existingIdx >= 0) {
      entry.score = Math.max(entry.score, Number(list[existingIdx].score) || 0);
      list.splice(existingIdx, 1);
    }
  }

  list.unshift(entry);
  saveCollection(list);
}

const colStageWrap = document.getElementById("col-stage-wrap");
const col3dCanvas = document.getElementById("col-3d-canvas");
const colStageTitle = document.getElementById("col-stage-title");
const colStageSub = document.getElementById("col-stage-sub");
const btnColSpinToggle = document.getElementById("btn-col-spin-toggle");
let colModelViewer = null;
let colSelectedId = null;
let colSpinning = true;

function getCollectionViewer() {
  if (!colModelViewer && col3dCanvas) {
    try {
      colModelViewer = new CollectionModelViewer(col3dCanvas);
    } catch {
      colModelViewer = null;
    }
  }
  return colModelViewer;
}

function selectCollectionItem(item) {
  if (!item) return;
  colSelectedId = item.id;
  if (colStageWrap) colStageWrap.classList.remove("hidden");
  if (colStageTitle) colStageTitle.textContent = item.title || "無題の作品";
  if (colStageSub) {
    const poseNote =
      item.bodyType === "tote"
        ? "👜 モデルが手持ちで展示中（ドラッグで自由回転）"
        : "🧍 モデルが着用して回転展示中（ドラッグで自由回転）";
    colStageSub.textContent = `${item.bodyLabel} • ${poseNote}`;
  }
  const viewer = getCollectionViewer();
  if (viewer) {
    viewer.showItem(item);
    viewer.setAutoSpin(colSpinning);
    viewer.setActive(true);
  }
  if (colGrid) {
    colGrid.querySelectorAll(".col-card").forEach((c) => {
      c.classList.toggle("selected", c.dataset.colId === item.id);
    });
  }
}

function renderCollectionGrid() {
  if (!colGrid) return;
  const list = loadCollection();
  if (colCountSub) colCountSub.textContent = `保存済み ${list.length}作品`;
  if (list.length === 0) {
    if (colStageWrap) colStageWrap.classList.add("hidden");
    colModelViewer?.setActive(false);
    colGrid.innerHTML = `
      <div style="grid-column:1/-1;text-align:center;padding:36px 16px;color:#94a3b8;">
        <div style="font-size:36px;margin-bottom:8px;">🖼</div>
        <div style="font-weight:700;color:#e2e8f0;margin-bottom:6px;">まだ保存された作品がありません</div>
        <div style="font-size:12px;">案件を納品（STEP 8）またはオリジナルデザインを制作完了すると、自動でここにコレクションされます。</div>
      </div>
    `;
    return;
  }

  const activeItem = list.find((x) => x.id === colSelectedId) || list[0];
  colSelectedId = activeItem.id;

  colGrid.innerHTML = list
    .map(
      (item) => `
    <article class="col-card ${item.id === colSelectedId ? "selected" : ""}" data-col-id="${escapeHtml(item.id)}">
      <div class="col-thumb-wrap" style="background:${escapeHtml(item.bodyColor)};">
        <img src="${item.thumb}" alt="${escapeHtml(item.title)}" loading="lazy" />
        ${item.isCustom ? '<span class="col-custom-badge">ORIGINAL</span>' : ""}
      </div>
      <div class="col-meta">
        <div class="col-title">${escapeHtml(item.title)}</div>
        <div class="col-tags">
          <span>${escapeHtml(item.bodyLabel)}</span>
          <span>
            <i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${escapeHtml(item.inkHex)};vertical-align:-1px;margin-right:3px;border:1px solid rgba(255,255,255,0.4);"></i>
            ${escapeHtml(item.inkName)}（${escapeHtml(item.inkTypeLabel)}）
          </span>
        </div>
        <div class="col-foot">
          <span>⭐ ${item.score}点 • ${escapeHtml(item.createdAt)}</span>
          <button class="btn btn-ghost btn-sm col-del-btn" type="button" data-del-id="${escapeHtml(item.id)}" style="padding:2px 8px;font-size:11px;">削除</button>
        </div>
      </div>
    </article>
  `
    )
    .join("");

  colGrid.querySelectorAll(".col-card").forEach((card) => {
    card.addEventListener("click", () => {
      const found = list.find((x) => x.id === card.dataset.colId);
      if (found) selectCollectionItem(found);
    });
  });

  colGrid.querySelectorAll(".col-del-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const targetId = btn.dataset.delId;
      const next = loadCollection().filter((x) => x.id !== targetId);
      saveCollection(next);
      renderCollectionGrid();
    });
  });

  selectCollectionItem(activeItem);
}

function closeCollectionModal() {
  collectionModal?.classList.add("hidden");
  colModelViewer?.setActive(false);
}

btnColSpinToggle?.addEventListener("click", () => {
  colSpinning = !colSpinning;
  colModelViewer?.setAutoSpin(colSpinning);
  btnColSpinToggle.textContent = colSpinning ? "⏸ 回転停止" : "▶ 回転再開";
});

document.getElementById("btn-col-zoom-in")?.addEventListener("click", () => {
  colModelViewer?.adjustZoom(-0.42);
});
document.getElementById("btn-col-zoom-out")?.addEventListener("click", () => {
  colModelViewer?.adjustZoom(0.42);
});
document.getElementById("btn-col-zoom-full")?.addEventListener("click", () => {
  colModelViewer?.setZoom(3.45);
});

function openCollectionModal() {
  if (collectionModal) collectionModal.classList.remove("hidden");
  renderCollectionGrid();
}

const IMPORT_BODY_SPECS = {
  tshirt: {
    garmentType: "tshirt",
    garmentLabel: "標準Tシャツ（5.6oz）",
    packingMethod: "hanger",
    packingLabel: "ハンガー掛け（ラック収納）",
    thickness: "standard",
    thicknessLabel: "標準（5.6oz綿T）",
  },
  tote: {
    garmentType: "tote",
    garmentLabel: "厚手キャンバストート（12oz）",
    packingMethod: "pack",
    packingLabel: "OPP袋詰め → 納品用段ボール梱包",
    thickness: "thick",
    thicknessLabel: "厚手（12ozキャンバス）",
  },
  apron: {
    garmentType: "apron",
    garmentLabel: "薄手コットンエプロン",
    packingMethod: "pack",
    packingLabel: "OPP袋詰め → 納品用段ボール梱包",
    thickness: "thin",
    thicknessLabel: "薄手（コットンエプロン）",
  },
};

const IMPORT_BODY_PALETTE = [
  { name: "生成り", hex: "#f3ece0" },
  { name: "ホワイト", hex: "#ffffff" },
  { name: "ライトグレー", hex: "#e5e7eb" },
  { name: "ブラック", hex: "#1f2937" },
  { name: "ネイビー", hex: "#1e3a5f" },
];

const impState = {
  img: null,
  threshold: 145,
  invert: false,
  bodyType: "tshirt",
  bodyColor: "#f3ece0",
  inkType: "oil",
  inkId: INK_PALETTE[0].id,
};

function buildBinarizedStencilFromImage(img, threshold, invert) {
  const out = document.createElement("canvas");
  out.width = ART_SIZE;
  out.height = ART_SIZE;
  const ctx = out.getContext("2d");

  const tmp = document.createElement("canvas");
  tmp.width = ART_SIZE;
  tmp.height = ART_SIZE;
  const tctx = tmp.getContext("2d");
  tctx.fillStyle = "#ffffff";
  tctx.fillRect(0, 0, ART_SIZE, ART_SIZE);

  const margin = 56;
  const maxDim = ART_SIZE - margin * 2;
  const scale = Math.min(maxDim / Math.max(1, img.width), maxDim / Math.max(1, img.height));
  const dw = img.width * scale;
  const dh = img.height * scale;
  const dx = (ART_SIZE - dw) / 2;
  const dy = (ART_SIZE - dh) / 2;
  tctx.drawImage(img, dx, dy, dw, dh);

  const srcData = tctx.getImageData(0, 0, ART_SIZE, ART_SIZE);
  const dstData = ctx.createImageData(ART_SIZE, ART_SIZE);
  const s = srcData.data;
  const d = dstData.data;

  for (let i = 0; i < s.length; i += 4) {
    const lum = 0.299 * s[i] + 0.587 * s[i + 1] + 0.114 * s[i + 2];
    const isInk = invert ? lum > threshold : lum < threshold;
    if (isInk) {
      d[i] = 17;
      d[i + 1] = 17;
      d[i + 2] = 17;
      d[i + 3] = 255;
    } else {
      d[i] = 0;
      d[i + 1] = 0;
      d[i + 2] = 0;
      d[i + 3] = 0;
    }
  }
  ctx.putImageData(dstData, 0, 0);
  return out;
}

function renderImportPreview() {
  if (!impPreviewCanvas) return;
  const ctx = impPreviewCanvas.getContext("2d");
  const W = impPreviewCanvas.width;
  const H = impPreviewCanvas.height;
  ctx.fillStyle = impState.bodyColor || "#f3ece0";
  ctx.fillRect(0, 0, W, H);

  if (!impState.img) {
    ctx.fillStyle = "rgba(15,23,42,0.45)";
    ctx.font = "700 20px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("画像を選択するとここに版下プレビューが表示されます", W / 2, H / 2);
    return;
  }

  const stencil = buildBinarizedStencilFromImage(impState.img, impState.threshold, impState.invert);
  const inkObj = INK_PALETTE.find((x) => x.id === impState.inkId) || INK_PALETTE[0];
  const tinted = document.createElement("canvas");
  tinted.width = ART_SIZE;
  tinted.height = ART_SIZE;
  const tctx = tinted.getContext("2d");
  tctx.drawImage(stencil, 0, 0);
  tctx.globalCompositeOperation = "source-in";
  tctx.fillStyle = inkObj.hex;
  tctx.fillRect(0, 0, ART_SIZE, ART_SIZE);

  ctx.drawImage(tinted, 0, 0, W, H);
}

function renderImportSwatches() {
  if (impBodyColors) {
    impBodyColors.innerHTML = IMPORT_BODY_PALETTE.map(
      (c) => `
      <button type="button" class="swatch ${impState.bodyColor === c.hex ? "active" : ""}" data-body-hex="${c.hex}" title="${c.name}" style="background:${c.hex};"></button>
    `
    ).join("");
    impBodyColors.querySelectorAll(".swatch").forEach((b) => {
      b.addEventListener("click", () => {
        impState.bodyColor = b.dataset.bodyHex;
        renderImportSwatches();
        renderImportPreview();
      });
    });
  }
  if (impInkColors) {
    impInkColors.innerHTML = INK_PALETTE.map(
      (c) => `
      <button type="button" class="swatch ${impState.inkId === c.id ? "active" : ""}" data-ink-id="${c.id}" title="${c.name}" style="background:${c.hex};"></button>
    `
    ).join("");
    impInkColors.querySelectorAll(".swatch").forEach((b) => {
      b.addEventListener("click", () => {
        impState.inkId = b.dataset.inkId;
        renderImportSwatches();
        renderImportPreview();
      });
    });
  }
}

function openImportModal() {
  renderImportSwatches();
  renderImportPreview();
  if (importModal) importModal.classList.remove("hidden");
}

const customModeModal = document.getElementById("custom-mode-modal");
document.getElementById("btn-open-custom-mode")?.addEventListener("click", () => {
  customModeModal?.classList.remove("hidden");
});
document.getElementById("btn-close-custom-mode")?.addEventListener("click", () => {
  customModeModal?.classList.add("hidden");
});

document.getElementById("btn-open-collection")?.addEventListener("click", () => {
  customModeModal?.classList.add("hidden");
  openCollectionModal();
});
document.getElementById("btn-close-col")?.addEventListener("click", closeCollectionModal);
document.getElementById("btn-col-to-import")?.addEventListener("click", () => {
  closeCollectionModal();
  openImportModal();
});
document.getElementById("btn-open-import")?.addEventListener("click", () => {
  customModeModal?.classList.add("hidden");
  openImportModal();
});
document.getElementById("btn-close-imp")?.addEventListener("click", () => importModal?.classList.add("hidden"));

impFileInput?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      impState.img = img;
      const baseName = file.name.replace(/\.[^.]+$/, "").slice(0, 24);
      if (impDesignTitle && baseName) impDesignTitle.value = baseName;
      if (btnStartCustomCraft) {
        btnStartCustomCraft.disabled = false;
        btnStartCustomCraft.textContent = "🎨 このデザインでシルクスクリーン制作を始める";
      }
      renderImportPreview();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});

impThreshSlider?.addEventListener("input", () => {
  impState.threshold = Number(impThreshSlider.value);
  if (impThreshVal) impThreshVal.textContent = String(impState.threshold);
  renderImportPreview();
});

impInvertCheck?.addEventListener("change", () => {
  impState.invert = Boolean(impInvertCheck.checked);
  renderImportPreview();
});

impBodyGrid?.querySelectorAll("[data-body]").forEach((btn) => {
  btn.addEventListener("click", () => {
    impState.bodyType = btn.dataset.body;
    impBodyGrid.querySelectorAll("[data-body]").forEach((x) => x.classList.toggle("selected", x === btn));
  });
});

impInkOilBtn?.addEventListener("click", () => {
  impState.inkType = "oil";
  impInkOilBtn.className = "btn btn-primary btn-sm";
  if (impInkWaterBtn) impInkWaterBtn.className = "btn btn-ghost btn-sm";
});

impInkWaterBtn?.addEventListener("click", () => {
  impState.inkType = "water";
  impInkWaterBtn.className = "btn btn-primary btn-sm";
  if (impInkOilBtn) impInkOilBtn.className = "btn btn-ghost btn-sm";
});

btnStartCustomCraft?.addEventListener("click", () => {
  if (!impState.img) return;
  const stencilCanvas = buildBinarizedStencilFromImage(impState.img, impState.threshold, impState.invert);
  setCustomDesignCanvas(stencilCanvas);

  const bodySpec = IMPORT_BODY_SPECS[impState.bodyType] || IMPORT_BODY_SPECS.tshirt;
  const inkObj = INK_PALETTE.find((x) => x.id === impState.inkId) || INK_PALETTE[0];
  const recommendedDryer = getRecommendedDryerId({
    inkType: impState.inkType,
    thickness: bodySpec.thickness,
  });

  const customTitle = (impDesignTitle?.value || "").trim() || "オリジナルプリント作品";
  const customOrder = {
    id: `custom-${Date.now()}`,
    title: customTitle,
    clientName: "オリジナル制作",
    clientAvatar: "🎨",
    designId: "custom",
    garmentType: bodySpec.garmentType,
    garmentLabel: bodySpec.garmentLabel,
    packingMethod: bodySpec.packingMethod,
    packingLabel: bodySpec.packingLabel,
    thickness: bodySpec.thickness,
    thicknessLabel: bodySpec.thicknessLabel,
    inkType: impState.inkType,
    inkTypeLabel: impState.inkType === "oil" ? "油性インク" : "水性インク",
    recommendedDryer,
    garmentColor: impState.bodyColor,
    inkId: inkObj.id,
    inkColor: inkObj.hex,
    inkName: inkObj.name,
    requiredCoatPasses:
      (impState.bodyColor === "#1f2937" || impState.bodyColor === "#14161a") && inkObj.id === "white" ? 2 : 1,
    quantity: 20,
    interactiveBatch: 2,
    budget: 36000,
    materialCost: 13000,
    idealQuote: 32000,
    vectorTarget: { threshold: 132, smooth: 2 },
    exposureTargetSec: 6.0,
    greeting: "インポートしたオリジナルデザインでシルクスクリーン制作を開始します！",
    dialogueChoices: [
      {
        text: "オリジナルデザインで制作を進めます！",
        clientReply: "バッチリ仕上げましょう！",
        bonus: 20,
      },
    ],
  };

  importModal?.classList.add("hidden");
  setArtisanMode(false);
  startOrder(customOrder, false);
  game.scores.quote = 100;
  game.profit = 19000;
  game.totalQuote = 32000;
  goToStep("vector");
});

document.getElementById("order-filter-bar")?.querySelectorAll(".order-filter-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const f = chip.dataset.filter || "all";
    document.getElementById("order-filter-bar")?.querySelectorAll(".order-filter-chip").forEach((c) => {
      c.classList.toggle("active", c === chip);
    });
    renderOrderSelection(f);
  });
});

// 🔒 PROTECTED BOOT SEQUENCE (Spec: specs/title-entry.spec.json | Test: npm test)
// Do NOT remove or bypass these 3 calls — they render the 4 order cards & local DEV test entry.
renderOrderSelection();
initLocalDevTools();
showTitleOverlay();
