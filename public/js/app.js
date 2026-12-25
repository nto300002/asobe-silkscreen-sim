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
  getRecommendedDryerReason,
  evaluateCuringResult,
  isHandheldDryer,
  evaluateQuote,
  computeQuoteAssessmentProfile,
  orderRequiresInkMix,
} from "./orders.js";
import { fetchLeaderboard, submitScore, fetchAuthMe, devLogin, logoutAuth, patchMe } from "./api.js";
import { createBottomProgressGauge } from "./components/bottomProgressGauge.js";
import { createFlashClockTimer } from "./components/flashClockTimer.js";
import { createCraftGuideModal } from "./components/craftGuideModal.js";
import { uiIcon, orderAvatarIcon, hydrateIcons } from "./components/icons.js";
import { initKeycapEnhancer } from "./components/keycapIcons.js";
import { renderDryingStage } from "./stages/drying.js";
import { renderQuoteStage } from "./stages/quote.js";
import { renderVectorStage } from "./stages/vector.js";
import { renderResultStage } from "./stages/result.js";
import { renderMassProductionStage } from "./stages/massProduction.js";
import { createOrderLotModal } from "./components/orderLotModal.js";
import { computeFinalAssessment } from "./scoring.js";
import { renderHandInkPaletteUI, renderPanelInkSelectUI } from "./inkSelect.js";
import {
  playReadyPing,
  playClearChime,
  startSprayGlueSfx,
  stopSprayGlueSfx,
  stopAllLoopSfx,
  startUvExposureSfx,
  stopUvExposureSfx,
  startDryerLoopSfx,
  stopDryerLoopSfx,
  playInkStirSfx,
  playSpatulaScrapeSfx,
  playSqueegeeFloodSfx,
  playSqueegeePullSfx,
  playWetRagSwipeSfx,
  playMaskingTapeSfx,
  playPackActionSfx,
} from "./audio.js";
import { DEV_STAGES, createDevTools } from "./devTools.js";
import { DTF_DEV_ORDERS } from "./dtfRules.js";
import { createDtfTestController } from "./stages/dtfController.js";
import { createCollectionController } from "./collectionModal.js";
import {
  FINAL_GOAL_LIFETIME_PROFIT,
  loadLocalEconomy,
  saveLocalEconomy,
  sanitizeStudioEconomy,
  applyProfitToEconomy,
  countAffordableUpgrades,
} from "./economy.js";
import { createStudioManagerModal, showLegendGoalCelebration } from "./components/studioManagerModal.js";
import { createStaffMonitorController } from "./components/staffMonitorBar.js";
import { createActiveStaffJob, delegateLotToStaffLine, getBusyStaffMap } from "./staffJobs.js";
import { detectCanvasBidirectionalSymmetry, evaluateScreenRegScore } from "./dtfRules.js";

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
const regFlipPanel = document.getElementById("reg-flip-panel");
const regSideOrientVal = document.getElementById("reg-side-orient-val");
const btnRegSideFlip = document.getElementById("btn-reg-side-flip");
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
const tutPointer = document.getElementById("tut-pointer");
const tutPointerLabel = document.getElementById("tut-pointer-label");
const tutTitle = document.getElementById("tut-title");
const tutDesc = document.getElementById("tut-desc");
const btnTutClose = document.getElementById("btn-tut-close");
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
const pcUrlPill = document.getElementById("pc-url-pill");
const pcMailHeader = document.getElementById("pc-mail-header");
const pcMailWorkspace = document.getElementById("pc-mail-workspace");
const pcQuoteHelpBtn = document.getElementById("pc-quote-help-btn");
const pcQuoteHelpBubble = document.getElementById("pc-quote-help-bubble");
const pcQuoteBottomTutText = document.getElementById("pc-quote-bottom-tut-text");
const titleRepRank = document.getElementById("title-rep-rank");
const titleRepVal = document.getElementById("title-rep-val");
const titleRepFill = document.getElementById("title-rep-fill");
let activePcQuoteKeyHandler = null;

const authState = {
  authenticated: false,
  authMode: "google",
  mockAllowed: false,
  user: null,
};

const REPUTATION_STORAGE_KEY = "silkscreen_studio_reputation_v1";
const REPUTATION_MAX = 1000;
const REPUTATION_TIERS = [
  { level: 1, min: 0, next: 50, name: "見習い工房" },
  { level: 2, min: 50, next: 120, name: "駆け出し工房" },
  { level: 3, min: 120, next: 210, name: "街の印刷工房" },
  { level: 4, min: 210, next: 320, name: "評判の街工房" },
  { level: 5, min: 320, next: 450, name: "信頼の職人工房" },
  { level: 6, min: 450, next: 600, name: "実力派スタジオ" },
  { level: 7, min: 600, next: 750, name: "名匠プリント工房" },
  { level: 8, min: 750, next: 880, name: "全国区の工房" },
  { level: 9, min: 880, next: 1000, name: "至高のクラフト工房" },
  { level: 10, min: 1000, next: 1000, name: "伝説の名門工房" },
];

function getReputationStorageKey() {
  if (authState.authenticated && authState.user?.id) {
    return `${REPUTATION_STORAGE_KEY}:user:${authState.user.id}`;
  }
  return `${REPUTATION_STORAGE_KEY}:guest`;
}

function clampReputation(val) {
  return Math.max(0, Math.min(REPUTATION_MAX, Math.round(Number(val) || 0)));
}

function loadStudioReputation() {
  if (authState.authenticated && authState.user) {
    const serverRep = authState.user.preferences?.reputation;
    if (typeof serverRep === "number" && Number.isFinite(serverRep)) {
      return clampReputation(serverRep);
    }
  }
  try {
    const scopedKey = getReputationStorageKey();
    const rawStr = localStorage.getItem(scopedKey);
    if (rawStr !== null) {
      const raw = Number(rawStr);
      if (Number.isFinite(raw)) return clampReputation(raw);
    }
    // One-time fallback for guest from legacy unscoped key
    if (!authState.authenticated) {
      const legacyStr = localStorage.getItem(REPUTATION_STORAGE_KEY);
      if (legacyStr !== null) {
        const legacy = Number(legacyStr);
        if (Number.isFinite(legacy)) return clampReputation(legacy);
      }
    }
  } catch {
    // ignore
  }
  return 50;
}

function saveStudioReputation(val, syncRemote = true) {
  const clamped = clampReputation(val);
  try {
    localStorage.setItem(getReputationStorageKey(), String(clamped));
  } catch {
    // ignore
  }
  if (authState.authenticated && authState.user) {
    authState.user.preferences = { ...(authState.user.preferences || {}), reputation: clamped };
    if (syncRemote && typeof patchMe === "function") {
      patchMe({ preferences: { reputation: clamped } }).catch(() => {});
    }
  }
  return clamped;
}

function getReputationTierInfo(rep) {
  const clamped = clampReputation(rep);
  let tier = REPUTATION_TIERS[0];
  for (let i = REPUTATION_TIERS.length - 1; i >= 0; i--) {
    if (clamped >= REPUTATION_TIERS[i].min) {
      tier = REPUTATION_TIERS[i];
      break;
    }
  }
  const isMax = tier.level >= REPUTATION_TIERS[REPUTATION_TIERS.length - 1].level;
  const span = Math.max(1, tier.next - tier.min);
  const inTier = isMax ? span : clamped - tier.min;
  const pct = isMax ? 100 : Math.max(0, Math.min(100, Math.round((inTier / span) * 100)));
  const nextTier = isMax ? null : REPUTATION_TIERS[tier.level];
  return {
    rep: clamped,
    max: REPUTATION_MAX,
    level: tier.level,
    name: tier.name,
    label: `Lv.${tier.level} ${tier.name}`,
    min: tier.min,
    next: tier.next,
    remaining: isMax ? 0 : Math.max(0, tier.next - clamped),
    pct,
    isMax,
    nextTierName: nextTier ? nextTier.name : null,
  };
}

function getReputationRank(rep) {
  return getReputationTierInfo(rep).label;
}

function renderReputationUI() {
  const info = getReputationTierInfo(loadStudioReputation());
  if (titleRepRank) titleRepRank.textContent = info.label;
  if (titleRepVal) {
    titleRepVal.textContent = info.isMax
      ? `${info.rep} / ${info.max} (MAX)`
      : `${info.rep} / ${info.next}（累計MAX ${info.max}）`;
  }
  if (titleRepFill) titleRepFill.style.width = `${info.pct}%`;
  const subEl = document.querySelector?.("#title-reputation-bar .title-rep-sub");
  if (subEl) {
    subEl.textContent = info.isMax
      ? "最高ランク到達！伝説の名門工房として全国に名を轟かせています。"
      : `次のランク「Lv.${info.level + 1} ${info.nextTierName}」まであと ${info.remaining} pt（査定スコアが目標以上でUP・未満でDOWN）`;
  }
}
const studioNameInput = document.getElementById("studio-name-input");
const btnHeaderStudioName = document.getElementById("btn-header-studio-name");
const headerStudioNameText = document.getElementById("header-studio-name-text");
const headerStudioNameInput = document.getElementById("header-studio-name-input");
const lbModal = document.getElementById("leaderboard-modal");
const lbList = document.getElementById("lb-list");
const lbSource = document.getElementById("lb-source");
const lbTabGlobal = document.getElementById("lb-tab-global");
const lbTabMine = document.getElementById("lb-tab-mine");
const btnOpenAboutApp = document.getElementById("btn-open-about-app");
const aboutAppModal = document.getElementById("about-app-modal");
const btnCloseAboutApp = document.getElementById("btn-close-about-app");
const btnOpenProfile = document.getElementById("btn-open-profile");
const profileModal = document.getElementById("profile-modal");
const btnCloseProfile = document.getElementById("btn-close-profile");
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

const appLoadingScreen = document.getElementById("app-loading-screen");
const appLoadingBar = document.getElementById("app-loading-bar");
const appLoadingStatus = document.getElementById("app-loading-status");

function setAppLoadingProgress(pct, label) {
  if (appLoadingBar) appLoadingBar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  if (appLoadingStatus && label) appLoadingStatus.textContent = label;
}

function dismissAppLoadingScreen() {
  if (!appLoadingScreen) return;
  setAppLoadingProgress(100, "工房オープン！");
  const hideNow = () => {
    appLoadingScreen.classList.add("is-loaded");
  };
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(() => requestAnimationFrame(hideNow));
  } else {
    hideNow();
  }
}

setAppLoadingProgress(40, "3Dスタジオを構築中...");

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

let studioEconomy = loadLocalEconomy();
let studioNameSaveTimer = null;
function syncStudioNameDisplays(name) {
  const safeName = (name || "").trim() || "アソベ印刷工房";
  game.studioName = safeName;
  if (studioNameInput && studioNameInput.value !== safeName) studioNameInput.value = safeName;
  if (headerStudioNameText) headerStudioNameText.textContent = safeName;
  if (headerStudioNameInput && headerStudioNameInput.value !== safeName) headerStudioNameInput.value = safeName;
  if (typeof syncStudioAppearanceNow === "function") syncStudioAppearanceNow();
}
function persistStudioName(rawValue, { syncInputs = true } = {}) {
  const safeName = (rawValue || "").trim() || "アソベ印刷工房";
  game.studioName = safeName;
  if (syncInputs) {
    if (studioNameInput && studioNameInput.value !== safeName) studioNameInput.value = safeName;
    if (headerStudioNameInput && headerStudioNameInput.value !== safeName) headerStudioNameInput.value = safeName;
  }
  if (headerStudioNameText) headerStudioNameText.textContent = safeName;
  if (typeof syncStudioAppearanceNow === "function") syncStudioAppearanceNow();
  localStorage.setItem("silkscreen_studio_name", safeName);
  if (authState.authenticated) {
    if (studioNameSaveTimer) clearTimeout(studioNameSaveTimer);
    studioNameSaveTimer = setTimeout(() => {
      patchMe({ studio_name: game.studioName }).catch(() => {});
    }, 500);
  }
}

syncStudioNameDisplays(game.studioName);
studioNameInput.addEventListener("input", () => {
  persistStudioName(studioNameInput.value, { syncInputs: false });
  if (headerStudioNameInput) headerStudioNameInput.value = game.studioName;
});

function closeHeaderStudioEdit(commit) {
  if (!btnHeaderStudioName || !headerStudioNameInput) return;
  if (commit) {
    persistStudioName(headerStudioNameInput.value, { syncInputs: true });
  } else {
    headerStudioNameInput.value = game.studioName;
  }
  headerStudioNameInput.classList.add("hidden");
  btnHeaderStudioName.classList.remove("hidden");
}

if (btnHeaderStudioName && headerStudioNameInput) {
  btnHeaderStudioName.addEventListener("click", () => {
    headerStudioNameInput.value = game.studioName;
    btnHeaderStudioName.classList.add("hidden");
    headerStudioNameInput.classList.remove("hidden");
    headerStudioNameInput.focus();
    headerStudioNameInput.select?.();
  });
  headerStudioNameInput.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      closeHeaderStudioEdit(true);
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      closeHeaderStudioEdit(false);
    }
  });
  headerStudioNameInput.addEventListener("blur", () => {
    if (!headerStudioNameInput.classList.contains("hidden")) {
      closeHeaderStudioEdit(true);
    }
  });
}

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

function syncTopbarOffset() {
  if (typeof document === "undefined" || !document.documentElement?.style?.setProperty) return;
  const topbarEl = document.getElementById("topbar");
  if (!topbarEl || topbarEl.classList.contains("hidden") || typeof topbarEl.getBoundingClientRect !== "function") {
    document.documentElement.style.setProperty("--topbar-offset", "16px");
    return;
  }
  const rect = topbarEl.getBoundingClientRect();
  if (rect && rect.height > 0) {
    document.documentElement.style.setProperty("--topbar-offset", `${Math.ceil(rect.bottom + 12)}px`);
  }
}

if (typeof window !== "undefined") {
  window.addEventListener?.("resize", syncTopbarOffset);
  const topbarForObs = typeof document !== "undefined" ? document.getElementById("topbar") : null;
  if (topbarForObs && typeof ResizeObserver === "function") {
    const topbarRo = new ResizeObserver(() => syncTopbarOffset());
    topbarRo.observe(topbarForObs);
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
  const artisanRestoreBtn = document.getElementById("btn-artisan-show-menu");
  if (!inGame) {
    panelWrap.classList.add("hidden");
    miniStatus.classList.add("hidden");
    if (devBarEl) devBarEl.classList.add("hidden");
    if (topbarEl) topbarEl.classList.add("hidden");
    if (homeBtnEl) homeBtnEl.classList.add("hidden");
    if (artisanRestoreBtn) artisanRestoreBtn.classList.add("hidden");
    return;
  }
  panelWrap.classList.toggle("hidden", effectiveHidden);
  canvasHint.classList.toggle("hidden", effectiveHidden || !game.currentHint);
  miniStatus.classList.toggle("hidden", !effectiveHidden);
  if (homeBtnEl) homeBtnEl.classList.remove("hidden");
  const hideTopbar =
    game.artisanMode && game.step !== "result" ? Boolean(game.artisanTopbarHidden) : effectiveHidden;
  if (topbarEl) {
    topbarEl.classList.toggle("hidden", hideTopbar);
  }
  if (artisanRestoreBtn) {
    const showArtisanRestore = Boolean(game.artisanMode && game.step !== "result" && game.artisanTopbarHidden);
    artisanRestoreBtn.classList.toggle("hidden", !showArtisanRestore);
  }
  if (devBarEl && devTestActive) {
    devBarEl.classList.toggle("hidden", game.artisanMode && game.step !== "result" ? Boolean(game.artisanTopbarHidden) : hidden);
  }
  updateScreenFaceBadge();
  updateMiniStatus();
  updateFlipSquareBtn();
  updateToolSwitchBar();
  updateFlashClockTimer();
  syncTopbarOffset();
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(syncTopbarOffset);
  }
}

function purchaseExactCustomInk(cost = 1500) {
  const fee = Math.max(0, Math.round(Number(cost) || 1500));
  if (game.managementMode && studioEconomy && studioEconomy.budget >= fee) {
    updateStudioEconomy({ ...studioEconomy, budget: studioEconomy.budget - fee }, true);
  } else {
    game.profit = (Number(game.profit) || 0) - fee;
  }
  playReadyPing();
  setHint(`💰 特注インクを購入しました！（-¥${fee.toLocaleString()}・目標色と完全一致100%）`);
  return true;
}

function updateHandInkPalette() {
  renderHandInkPaletteUI({
    handInkPalette,
    titleOverlay,
    game,
    studio,
    onRefresh: drawPrintSubstep,
    onPurchaseCustomInk: purchaseExactCustomInk,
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
  if (game.step === "emulsion" && game.mountSubstep === "mark") {
    const topOk = game.topMarkCm != null;
    const botOk = game.bottomMarkCm != null;
    miniStatusText.textContent = `22.5cm印付け: 上辺 ${topOk ? "✓済" : "未"} / 下辺 ${botOk ? "✓済" : "未"} • 赤い22.5cmの印をクリック`;
  } else if (game.step === "emulsion" && game.mountSubstep === "tape") {
    if (!game.filmFlipped) {
      const pct = Math.round((game.filmFlipProgress || 0) * 100);
      miniStatusText.textContent = `フィルム裏返し (${pct}%) • 右端の黄色い丸をクリック→左へスライド（または Enter）`;
    } else {
      const targetX = (((game.topMarkCm ?? 22.5) + (game.bottomMarkCm ?? 22.5)) / 2 - 22.5) / 8;
      const errXmm = Math.round(Math.abs(game.filmOffsetX - targetX) * 32);
      const errYmm = Math.round(Math.abs(game.filmOffsetY) * 24);
      const score = Math.max(40, Math.min(100, 100 - errXmm * 4 - errYmm * 2));
      miniStatusText.textContent = `フィルム合わせ: 左右 ${errXmm}mm / 上下 ${errYmm}mm (${score}%) • ドラッグ/矢印移動 • Enter貼付`;
    }
  } else if (game.step === "exposure") {
    const w = game.exposureWeights || {};
    const placed = (w.sponge ? 1 : 0) + (w.plate ? 1 : 0) + (w.tank ? 1 : 0);
    if (game.exposureRunning) {
      miniStatusText.textContent = "UV露光中 • 92.0秒の緑ゾーンで Space / Enter 停止！";
    } else if (placed < 3) {
      miniStatusText.textContent = `UV露光準備: おもり設置 ${placed}/3 • 机の下の①スポンジ→②鉄板→③水タンクを順にクリック`;
    } else {
      miniStatusText.textContent = "おもり設置完了！3Dの「⚡UV露光SW」をクリックして開始";
    }
  } else if (game.step === "exposure2") {
    miniStatusText.textContent = game.exposureRunning
      ? "2回目UV露光中 • 92.0秒の緑ゾーンで Space / Enter 停止！"
      : "2回目UV露光（おもり不要） • 3Dの「⚡UV露光SW」をクリック（またはSpace）";
  } else if (game.step === "washout" && game.washSubstep === "rub") {
    const pct = game.washTargetCells > 0 ? Math.min(100, Math.round((game.washClearedCells / game.washTargetCells) * 100)) : 0;
    miniStatusText.textContent = game.artisanMode
      ? "現像（水洗い） • 版の上を濡れ雑巾でドラッグして洗い流そう"
      : `現像（水洗い）: ${pct}%（目安 85%） • 版の上をドラッグして洗い流そう`;
  } else if (game.step === "print" && game.printSubstep === "reg") {
    const errXmm = Math.round(Math.abs(game.screenRegX) * 32);
    const errYmm = Math.round(Math.abs(game.screenRegY) * 24);
    const score = Math.max(40, Math.min(100, 100 - errXmm * 4 - errYmm * 2));
    const orientLbl = game.screenInverted180 ? "上下逆向き" : "正向き";
    miniStatusText.textContent = `版位置: 左右 ${errXmm}mm / 上下 ${errYmm}mm (${score}%) • 向き: ${orientLbl} 反転 (R) • Enter確定`;
  } else if (game.step === "print" && game.printSubstep === "glue") {
    miniStatusText.textContent = game.artisanMode
      ? "スプレーのり塗布 • プラテン全体をドラッグして均一に噴霧"
      : `スプレーのり塗布: ${Math.round(game.gluePct)}%（目安 80%） • プラテン全体をドラッグして噴霧`;
  } else if (game.step === "print" && game.printSubstep === "fabric") {
    const errMm = Math.round(Math.hypot(game.garmentX, game.garmentY) * 28);
    const score = Math.max(40, Math.min(100, 100 - errMm * 3));
    const modeLabel = game.fabricTool === "square" ? "📐曲尺で確認中" : "✋生地を移動中";
    const measureStr = game.squareChecked ? `ズレ ${errMm}mm (${score}%)` : "曲尺を動かして確認しよう";
    miniStatusText.textContent = `${modeLabel} • ${measureStr} • ドラッグ/矢印移動 • Space切替 • Enter確定`;
  } else if (game.step === "print" && game.printSubstep === "squeegee" && !game.sqInspecting) {
    const totalG = game.order?.garmentsToPrint || 2;
    const curG = Math.min(totalG, (game.printedCount || 0) + 1);
    miniStatusText.textContent =
      game.strokeNum === 1 && (game.inkFloodCount || 0) < 2 && (game.squeegeeMaxV || 0) < 0.12
        ? `スキージ準備 (${curG}/${totalG}着目) • まずインク馴染ませ (${game.inkFloodCount || 0}/2回 • F)`
        : `スキージ印刷: ${curG}/${totalG}着目 • ストローク ${game.strokeNum}/2 • 上から下へゆっくりドラッグ`;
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

const SILK_STEP_ITEMS = [
  { step: "quote", label: "1. 見積り" },
  { step: "vector", label: "2. ベクター" },
  { step: "emulsion", label: "3. フィルム貼り" },
  { step: "exposure", label: "4. 露光" },
  { step: "washout", label: "5. 現像" },
  { step: "print", label: "6. 印刷" },
  { step: "cleanup", label: "7. 片付け" },
  { step: "result", label: "8. 納品" },
];

const DTF_STEP_ITEMS = [
  { step: "dtf_quote", label: "1. 見積" },
  { step: "dtf_rip", label: "2. 印刷データ確認" },
  { step: "dtf_print", label: "3. DTF出力" },
  { step: "dtf_powder", label: "4. パウダー" },
  { step: "dtf_cure", label: "5. キュア" },
  { step: "dtf_press", label: "6. プレス" },
  { step: "dtf_pack", label: "7. 梱包" },
  { step: "dtf_maint", label: "8. メンテ" },
  { step: "dtf_result", label: "9. 納品" },
];

const craftGuideModal = createCraftGuideModal();
const btnTopbarCraftInfo = document.getElementById("btn-topbar-craft-info");
const btnTitleCraftInfo = document.getElementById("btn-title-craft-info");

function syncTopbarCraftInfoBtn(isDtf) {
  if (!btnTopbarCraftInfo) return;
  btnTopbarCraftInfo.innerHTML = `${uiIcon("helpCircle", 14)} HELP`;
  btnTopbarCraftInfo.title = isDtf
    ? "DTFプリントの工程ガイド・操作のコツ・用語集を開く"
    : "シルクスクリーンの工程ガイド・操作のコツ・用語集を開く";
  btnTopbarCraftInfo.classList.toggle("is-dtf", Boolean(isDtf));
}

function updateStepper(activeStep) {
  const isDtfStep = String(activeStep || "").startsWith("dtf_");
  const isDtf = isDtfStep || game.order?.printMethod === "dtf";
  syncTopbarCraftInfoBtn(isDtf);

  const stepperEl = document.getElementById("stepper");
  const items = isDtf ? DTF_STEP_ITEMS : SILK_STEP_ITEMS;
  if (stepperEl && stepperEl.dataset?.mode !== (isDtf ? "dtf" : "silk")) {
    stepperEl.dataset.mode = isDtf ? "dtf" : "silk";
    stepperEl.innerHTML = items
      .map((it) => `<span class="step-pill" data-step="${it.step}">${it.label}</span>`)
      .join("");
  }

  const orderList = items.map((it) => it.step);
  const idx = orderList.indexOf(activeStep);
  document.querySelectorAll(".step-pill").forEach((pill) => {
    const sIdx = orderList.indexOf(pill.dataset.step);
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
let activePrintMethod = "silkscreen";
let titlePlayMode = "normal"; // "normal" | "management" | "artisan"
let titleArtisanSelected = false;

const btnStartTutorial = document.getElementById("btn-start-tutorial");
const tutorialModeWrap = document.getElementById("tutorial-mode-wrap");
const btnModeNormal = document.getElementById("btn-mode-normal");
const btnModeManagement = document.getElementById("btn-mode-management");
const btnModeArtisan = document.getElementById("btn-mode-artisan");

function setTitlePlayMode(modeOrBool) {
  const nextMode =
    modeOrBool === true
      ? "artisan"
      : modeOrBool === false
        ? "normal"
        : modeOrBool === "management" || modeOrBool === "artisan"
          ? modeOrBool
          : "normal";
  titlePlayMode = nextMode;
  titleArtisanSelected = nextMode === "artisan";
  const isManagement = nextMode === "management";

  if (btnModeNormal) {
    btnModeNormal.classList.toggle("active", nextMode === "normal");
    btnModeNormal.setAttribute?.("aria-pressed", String(nextMode === "normal"));
  }
  if (btnModeManagement) {
    btnModeManagement.classList.toggle("active", isManagement);
    btnModeManagement.setAttribute?.("aria-pressed", String(isManagement));
  }
  if (btnModeArtisan) {
    btnModeArtisan.classList.toggle("active", titleArtisanSelected);
    btnModeArtisan.setAttribute?.("aria-pressed", String(titleArtisanSelected));
  }
  if (orderGrid) {
    orderGrid.classList.toggle("artisan-selected", titleArtisanSelected);
    orderGrid.classList.toggle("management-selected", isManagement);
  }
  const mgrBtn = document.getElementById("btn-open-studio-manager");
  if (mgrBtn) {
    mgrBtn.classList.toggle("hidden", !isManagement);
  }
  renderOrderSelection();
}

if (btnModeNormal) {
  btnModeNormal.addEventListener("click", () => setTitlePlayMode("normal"));
}
if (btnModeManagement) {
  btnModeManagement.addEventListener("click", () => setTitlePlayMode("management"));
}
if (btnModeArtisan) {
  btnModeArtisan.addEventListener("click", () => setTitlePlayMode("artisan"));
}
if (btnStartTutorial) {
  btnStartTutorial.addEventListener("click", () => {
    const tutorialOrder = ORDERS.find((o) => o.id === "order-coffee") || ORDERS[0];
    if (tutorialOrder) startOrder(tutorialOrder, true);
  });
}

function orderMatchesFilter(order, filter) {
  if (filter === "all") return true;
  return order.garmentType === filter;
}

function updateOrderFilterCounts() {
  const bar = document.getElementById("order-filter-bar");
  if (!bar) return;
  const labelMap = {
    all: { icon: null, text: "すべて" },
    tshirt: { icon: "shirt", text: "Tシャツ" },
    tote: { icon: "shoppingBag", text: "トート" },
    apron: { icon: "apron", text: "エプロン" },
  };
  bar.querySelectorAll(".order-filter-chip").forEach((chip) => {
    const f = chip.dataset.filter || "all";
    const count = ORDERS.filter((o) => orderMatchesFilter(o, f)).length;
    const spec = labelMap[f] || { icon: null, text: f };
    chip.innerHTML = spec.icon
      ? `${uiIcon(spec.icon, 14)} ${spec.text} (${count})`
      : `${spec.text} (${count})`;
  });
}

function startDtfOrderFromTitle(
  order,
  artisan = false,
  { managementMode = false, lotSize = 2, assignedStaffCount = 1, assignedStaffIds = null, staffAutoDelegate = false } = {}
) {
  cleanupActiveStage();
  game.managementMode = Boolean(managementMode && !artisan);
  game.lotSize = Math.max(2, Number(lotSize) || 2);
  game.assignedStaffCount = Math.max(1, Math.min(3, Number(assignedStaffCount) || 1));
  game.assignedStaffIds = Array.isArray(assignedStaffIds) ? [...assignedStaffIds] : null;
  game.staffAutoDelegate = Boolean(staffAutoDelegate && game.lotSize >= 10);
  setArtisanMode(Boolean(artisan));
  if (!artisan) setGuideHidden(false);
  if (typeof dtfCtrl !== "undefined" && dtfCtrl) {
    dtfCtrl.startDtfOrder(order, "dtf_quote");
  }
}

function buildHoverArtisanToggleHtml() {
  const isArtisan = titlePlayMode === "artisan";
  if (isArtisan) {
    return `
      <div class="order-hover-mode-row">
        <button
          class="order-hover-artisan-btn is-return"
          type="button"
          data-hover-mode-toggle="normal"
          data-no-keycap="true"
        >
          ${uiIcon("rotateCcw", 12)} ノーマルモードに戻す
        </button>
      </div>
    `;
  }
  return `
    <div class="order-hover-mode-row">
      <button
        class="order-hover-artisan-btn"
        type="button"
        data-hover-mode-toggle="artisan"
        data-no-keycap="true"
      >
        ${uiIcon("flame", 12)} 職人モードにする
      </button>
    </div>
  `;
}

function buildStaffDelegateBtnHtml({ isDtf = false } = {}) {
  if (titlePlayMode !== "management") return "";
  const scaleLv = studioEconomy?.scaleLevel || 1;
  const dtfOwned = Boolean(studioEconomy?.ownedAutomation?.includes("dtf_line"));
  const unlocked = scaleLv >= 2 && (!isDtf || dtfOwned);
  const badgeText = unlocked ? "10枚〜" : isDtf && !dtfOwned ? "要: DTF導入" : "Lv.2解放";
  return `
    <button
      class="order-staff-delegate-btn ${unlocked ? "" : "is-locked"}"
      type="button"
      data-staff-delegate="1"
      data-unlocked="${unlocked ? "1" : "0"}"
      data-lock-tab="${isDtf && !dtfOwned ? "automation" : "scale"}"
      data-no-keycap="true"
      title="${unlocked ? "小ロット以降の自動印刷＆スタッフ配置人数を選択" : "工房レベルを上げるとスタッフにお任せが解放されます"}"
    >
      ${uiIcon(unlocked ? "users" : "lock", 13)}
      <span>スタッフにお任せ</span>
      <span class="order-staff-delegate-badge">${badgeText}</span>
    </button>
  `;
}

function bindOrderCardActions(card, order, { isDtf = false } = {}) {
  const delegateBtn = card.querySelector("[data-staff-delegate]");
  if (delegateBtn) {
    delegateBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (delegateBtn.dataset.unlocked !== "1") {
        studioManagerModal.open(delegateBtn.dataset.lockTab || "scale");
        return;
      }
      orderLotModal.open(order, { isDtf });
    });
  }
  card.addEventListener("click", () => {
    if (titleArtisanSelected) {
      if (isDtf) {
        startDtfOrderFromTitle(order, true, { managementMode: false });
      } else {
        startOrder(order, false, 2, { managementMode: false });
        setArtisanMode(true);
      }
    } else if (titlePlayMode === "management" && delegateBtn?.dataset.unlocked === "1") {
      orderLotModal.open(order, { isDtf });
    } else if (isDtf) {
      startDtfOrderFromTitle(order, false, { managementMode: titlePlayMode === "management", lotSize: 2 });
    } else {
      startOrder(order, false, 2, { managementMode: titlePlayMode === "management" });
    }
  });
}

function renderOrderSelection(filter = activeOrderFilter) {
  activeOrderFilter = filter;
  const filterBar = document.getElementById("order-filter-bar");
  const headingEl = document.getElementById("order-section-heading");
  const isDtf = activePrintMethod === "dtf";
  if (filterBar) filterBar.classList.toggle("hidden", isDtf);
  if (tutorialModeWrap) tutorialModeWrap.classList.toggle("hidden", isDtf);
  if (headingEl) {
    headingEl.textContent = isDtf ? "DTFプリント案件を選ぶ（製版不要・フルカラー）" : "案件を選ぶ（ボディ別）";
  }
  if (btnTitleCraftInfo) {
    btnTitleCraftInfo.innerHTML = `${uiIcon("helpCircle", 14)} HELP`;
    btnTitleCraftInfo.title = isDtf
      ? "DTFプリントの工程ガイド・操作のコツ・用語集を開く"
      : "シルクスクリーンの工程ガイド・操作のコツ・用語集を開く";
    btnTitleCraftInfo.classList.toggle("is-dtf", isDtf);
  }

  orderGrid.innerHTML = "";
  if (isDtf) {
    const dtfList = typeof DTF_DEV_ORDERS !== "undefined" ? DTF_DEV_ORDERS : [];
    for (const order of dtfList) {
      const card = document.createElement("div");
      card.className = "order-card order-card-dtf";
      const budgetVal = order.maxBudget || order.idealQuote || 0;
      const dtfDelegateHtml = buildStaffDelegateBtnHtml({ isDtf: true });
      card.innerHTML = `
        <div class="order-head">
          <div class="order-avatar is-dtf">${orderAvatarIcon(order)}</div>
          <div class="order-head-main">
            <div class="order-title">${order.title}<span class="order-method-pill-dtf">${uiIcon("printer", 11)} DTF</span></div>
          </div>
        </div>
        ${dtfDelegateHtml ? `<div class="order-delegate-row">${dtfDelegateHtml}</div>` : ""}
        <div class="order-tags order-tags-hover" role="tooltip">
          <span class="tag">${order.garmentLabel}</span>
          <span class="tag">${order.inkTypeLabel}</span>
          <span class="tag">製版代 ¥0</span>
          <span class="tag">${order.quantity}枚</span>
          <span class="tag">予算目安 ¥${budgetVal.toLocaleString()}</span>
          ${buildHoverArtisanToggleHtml()}
        </div>
      `;
      const dtfModeToggleBtn = card.querySelector("[data-hover-mode-toggle]");
      if (dtfModeToggleBtn) {
        dtfModeToggleBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          setTitlePlayMode(dtfModeToggleBtn.dataset.hoverModeToggle || "artisan");
        });
      }
      bindOrderCardActions(card, order, { isDtf: true });
      orderGrid.appendChild(card);
    }
    return;
  }

  updateOrderFilterCounts();
  const list = ORDERS.filter((o) => orderMatchesFilter(o, filter));
  for (const order of list) {
    const card = document.createElement("div");
    card.className = "order-card";
    const silkDelegateHtml = buildStaffDelegateBtnHtml({ isDtf: false });
    card.innerHTML = `
      <div class="order-head">
        <div class="order-avatar">${orderAvatarIcon(order)}</div>
        <div class="order-head-main">
          <div class="order-title">${order.title}</div>
        </div>
      </div>
      ${silkDelegateHtml ? `<div class="order-delegate-row">${silkDelegateHtml}</div>` : ""}
      <div class="order-tags order-tags-hover" role="tooltip">
        <span class="tag">${order.garmentLabel}</span>
        <span class="tag">${order.inkTypeLabel} / ${order.inkName}</span>
        ${order.requiredCoatPasses > 1 ? `<span class="tag" style="background:rgba(248,250,252,0.16);color:#f8fafc;border-color:rgba(248,250,252,0.4);">${uiIcon("sparkles", 11)} インク〜乾燥×${order.requiredCoatPasses}回</span>` : ""}
        <span class="tag">${order.quantity}枚</span>
        <span class="tag">予算目安 ¥${order.budget.toLocaleString()}</span>
        ${buildHoverArtisanToggleHtml()}
      </div>
    `;
    const silkModeToggleBtn = card.querySelector("[data-hover-mode-toggle]");
    if (silkModeToggleBtn) {
      silkModeToggleBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        setTitlePlayMode(silkModeToggleBtn.dataset.hoverModeToggle || "artisan");
      });
    }
    bindOrderCardActions(card, order, { isDtf: false });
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

function startOrder(
  order,
  isTutorialMode = false,
  lotSize = 2,
  { managementMode = false, assignedStaffCount = 1, assignedStaffIds = null, staffAutoDelegate = false } = {}
) {
  game.order = order;
  game.tutorialMode = isTutorialMode;
  game.managementMode = Boolean(!isTutorialMode && managementMode);
  game.lotSize = isTutorialMode ? 2 : Math.max(2, Number(lotSize) || 2);
  game.assignedStaffCount = Math.max(1, Math.min(3, Number(assignedStaffCount) || 1));
  game.assignedStaffIds = Array.isArray(assignedStaffIds) ? [...assignedStaffIds] : null;
  game.staffAutoDelegate = Boolean(!isTutorialMode && staffAutoDelegate && game.lotSize >= 10);
  game.massProductionDone = false;
  game.lotSettlement = null;
  game.autoFlashEnabled = !game.artisanMode && isAutomationEnabled("auto_flash");
  game.collectionSavedForOrder = false;
  game.profitCreditedForOrder = false;
  game.printCoatPass = 1;
  game.curingStepIndex = 0;
  game.flashPreCured = false;
  game.conveyorSpeed = "standard";
  game.selectedDryerId = null;
  game.lastUsedDryerId = null;
  game.lastDryingSummary = null;
  game.dryMenuExpanded = false;
  game.hpDragMode = null;
  game.oilInkThickness = null;
  game.printWorkSec = 0;
  game.wageLocked = false;
  game.finalWageStats = null;
  game.lastStageKey = "";
  game.seenTutorials = new Set();
  game.scores = { quote: 0, vector: 0, emulsion: 0, exposure: 0, washout: 0, print: 0, cleanup: 0 };
  game.profit = 0;
  game.quoteStrictness = 1;
  game.quoteTargetScore = 74;
  game.quotePriceRatio = 1;
  game.reputationAppliedForOrder = false;
  game.lastRepResult = null;
  renderReputationUI();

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
  studio.setInkBeadSegments(new Array(10).fill(0));
  studio.setHeatPressState({ garmentPlaced: false, closed: false, pressing: false, steam: false });
  studio.setScreenArmDown(false);
  studio.setGarmentOnPlaten(false);
  studio.setGarmentOffset(0, 0);
  studio.setScreenRegOffset(0, 0);
  studio.resetPlatenTexture(0);
  studio.setDryerAnimation(null, 0);
  studio.setMaskingTapeState(null, false);

  orderBadge.textContent = `${order.clientAvatar} ${order.title}（${order.inkTypeLabel} / ${order.thicknessLabel}）`;
  titleOverlay.classList.add("hidden");
  studio.setPaused?.(false);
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
let readyStageAction = null;
let readyNotifiedKey = "";
const readySoundMilestones = new Set();

function notifyStageReady(text, nextFn, btnLabel = "次へ進む (Enter)", variant = "done") {
  const stageKey = `${getCurrentStageKey()}:${variant}`;
  const isFirstReady = readyNotifiedKey !== stageKey;
  readyStageAction = nextFn;
  // In Artisan Mode, strip any progress percentages from the ready banner!
  const displayText = game.artisanMode
    ? text.replace(/\s*[（(]?\s*\d+%\s*[）)]?/g, "").replace(/\s{2,}/g, " ").trim()
    : text;
  readyBannerText.textContent = displayText;
  btnReadyNext.textContent = btnLabel;
  btnReadyNext.classList.toggle("hidden", !nextFn || !btnLabel);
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
  btnReadyNext.classList.remove("hidden");
  stageReadyBanner.classList.add("hidden");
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
    title: "① PCで見積もり送信",
    desc: "PC画面をクリックして見積もりを送信",
    gesture: "click",
  },
  vector: {
    title: "② PCでベクター化",
    desc: "PC画面をクリック → 青丸をクリック＆トンボ配置",
    gesture: "click",
  },
  "emulsion:mark": {
    title: "③-1 上下に22.5cm印",
    desc: "版の上下フチ中央をクリックして印をつける",
    gesture: "click",
  },
  "emulsion:tape": {
    title: "③-2 フィルム位置合わせ",
    desc: "矢印/WASDで印に合わせて Enter 確定",
    gesture: "keys",
  },
  exposure: {
    title: "④ 重しセット → UV露光",
    desc: "光る順に乗せて、92秒で Space / Enter 停止",
    gesture: "click",
  },
  "washout:rub": {
    title: "⑤-1 現像",
    desc: "版の上を左右にドラッグして乳剤を落とす",
    gesture: "drag_side",
  },
  "washout:dry": {
    title: "⑤-2 版を100%乾燥",
    desc: "手で湿りを探し、ドライヤーでドラッグ乾燥",
    gesture: "drag_side",
  },
  "washout:mask": {
    title: "⑤-3 マスキング貼り",
    desc: "版の縁と上下トンボ（6箇所）をクリック",
    gesture: "click",
  },
  "washout:post_expose": {
    title: "⑤-4 2回目UV露光",
    desc: "露光スイッチを押して再露光する",
    gesture: "click",
  },
  "print:reg": {
    title: "⑥-1 版のトンボ合わせ",
    desc: "矢印/WASDで黒縦線に合わせて Enter",
    gesture: "keys",
  },
  "print:glue": {
    title: "⑥-2 スプレー糊塗布",
    desc: "プラテン全体をドラッグで80%以上塗布",
    gesture: "drag_side",
  },
  "print:fabric": {
    title: "⑥-3 生地セット＆位置合わせ",
    desc: "生地をセットし、曲尺で中心を合わせる",
    gesture: "keys",
  },
  "print:ink": {
    title: "⑥-4 インク準備",
    desc: "色選択 → 攪拌 → ヘラで左右にインクを置く",
    gesture: "click",
  },
  "print:squeegee": {
    title: "⑥-5 スキージ印刷",
    desc: "上から下へ一定速度でドラッグ（2回）",
    gesture: "drag_down",
  },
  "print:dry": {
    title: "⑥-6 インク乾燥定着",
    desc: "光る乾燥機を操作してインクを定着させる",
    gesture: "drag_side",
  },
  "print:pack": {
    title: "⑥-7 納品梱包",
    desc: "光る納品物／袋をクリック・操作して梱包",
    gesture: "click",
  },
  "cleanup:scrape": {
    title: "⑦-1 余剰インク回収",
    desc: "版の上を左右にドラッグして回収",
    gesture: "drag_side",
  },
  "cleanup:wash": {
    title: "⑦-2 雑巾で版洗い",
    desc: "版の上をドラッグして汚れを拭き取る",
    gesture: "drag_side",
  },
  "cleanup:tidy": {
    title: "⑦-3 ラック収納＆フタ閉め",
    desc: "版をラックへドラッグ → 開いたフタを閉める",
    gesture: "click",
  },
  result: {
    title: "⑧ 納品完了",
    desc: "評価を確認して保存または終了",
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
    tutGestureStage.innerHTML = "";
  }
}

let tutorialNeedsReset = false;
let tutPointerRafId = null;
let activeTutUiEl = null;
let activeTutUiClickCleanup = null;
let quoteTutStepIdx = 0;

const QUOTE_TUTORIAL_STEPS = [
  {
    selector: '.gm-preset-btn[data-preset="normal"]',
    acceptSelector: ".gm-preset-btn",
    label: "1/5 プリセットをクリック",
    title: "① 難易度プリセットを選択",
    desc: "Easy / Normal / Hard から予算帯を選べます",
    focus: true,
  },
  {
    selector: "#pc-q-plate-num",
    label: "2/5 製版代をクリック",
    title: "② 製版代を確認・調整",
    desc: "クリックして製版代を直接変更できます",
    focus: true,
  },
  {
    selector: "#pc-q-unit-num",
    label: "3/5 印刷単価をクリック",
    title: "③ 印刷単価を確認・調整",
    desc: "単価を上げるほど粗利UP・査定厳格化",
    focus: true,
  },
  {
    selector: "#pc-q-reset-default",
    label: "4/5 基準額に戻すをクリック",
    title: "④ 基準額へリセット可能",
    desc: "迷ったらここから基準額に戻せます",
    focus: false,
  },
  {
    selector: "#pc-btn-send-quote",
    label: "5/5 クリックして送信！",
    title: "⑤ 見積書を送信して受注",
    desc: "送信すると次のベクター化工程へ進みます",
    focus: false,
  },
];

function detachTutUiTarget() {
  if (activeTutUiClickCleanup) {
    activeTutUiClickCleanup();
    activeTutUiClickCleanup = null;
  }
  if (activeTutUiEl) {
    activeTutUiEl.classList.remove("tut-ui-glow");
    activeTutUiEl = null;
  }
}

function attachQuoteTutorialUiStep() {
  detachTutUiTarget();
  const stepCfg = QUOTE_TUTORIAL_STEPS[quoteTutStepIdx];
  if (!stepCfg || !pcQuoteModal || pcQuoteModal.classList.contains("hidden")) return null;
  const el = pcQuoteModal.querySelector(stepCfg.selector);
  if (!el) return null;

  studio?.setTutorialHighlight?.(null);
  tutOverlay?.classList.add("tut-corner-mode");
  tutGestureStage.innerHTML = "";
  if (tutTitle) tutTitle.textContent = stepCfg.title;
  if (tutDesc) tutDesc.textContent = stepCfg.desc;
  if (tutPointerLabel) tutPointerLabel.textContent = stepCfg.label;

  activeTutUiEl = el;
  el.classList.add("tut-ui-glow");
  if (stepCfg.focus && typeof el.focus === "function") {
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
  }

  const acceptList = stepCfg.acceptSelector
    ? [...pcQuoteModal.querySelectorAll(stepCfg.acceptSelector)]
    : [el];

  const onTargetClick = () => {
    if (quoteTutStepIdx < QUOTE_TUTORIAL_STEPS.length - 1) {
      quoteTutStepIdx += 1;
      setTimeout(() => {
        if (tutOverlay && !tutOverlay.classList.contains("hidden")) {
          attachQuoteTutorialUiStep();
        }
      }, 30);
    } else {
      closeStageTutorial(false);
    }
  };

  for (const node of acceptList) {
    node.addEventListener("click", onTargetClick, { once: true });
  }
  activeTutUiClickCleanup = () => {
    for (const node of acceptList) {
      node.removeEventListener("click", onTargetClick);
    }
  };
  return el;
}

function resolveTutorialTarget(key) {
  if (key === "quote" || key === "vector") {
    return { targetKey: "pc", label: "PC画面をクリック" };
  }
  if (key === "emulsion:mark") return { targetKey: "screen", label: "上下22.5cmをクリック" };
  if (key === "emulsion:tape") return { targetKey: "screen", label: "キーで合わせてEnter" };
  if (key === "exposure") {
    if (!game.expSpongePlaced) return { targetKey: "sponge", label: "① スポンジをクリック" };
    if (!game.expPlatePlaced) return { targetKey: "plate", label: "② 鉄板をクリック" };
    if (!game.expTankPlaced) return { targetKey: "tank", label: "③ ポリタンクをクリック" };
    return { targetKey: "uv_switch", label: "④ 露光スイッチをクリック" };
  }
  if (key === "washout:rub") return { targetKey: "screen", label: "版を左右にドラッグ" };
  if (key === "washout:dry") {
    return game.washDryTool === "dryer"
      ? { targetKey: "plate_dryer", label: "ドライヤーでドラッグ" }
      : { targetKey: "screen", label: "版をなぞって湿り確認" };
  }
  if (key === "washout:mask") return { targetKey: "screen", label: "青い枠をクリック" };
  if (key === "washout:post_expose") return { targetKey: "uv_switch", label: "露光スイッチをクリック" };
  if (key === "print:reg") return { targetKey: "screen", label: "キーでトンボ合わせ" };
  if (key === "print:glue") return { targetKey: "platen", label: "プラテン上をドラッグ" };
  if (key === "print:fabric") {
    if (game.fabricPhase === "dress") return { targetKey: "garment", label: "生地を下にドラッグ" };
    return game.fabricTool === "square"
      ? { targetKey: "square", label: "曲尺をドラッグ確認" }
      : { targetKey: "garment", label: "生地の位置を合わせる" };
  }
  if (key === "print:ink") return { targetKey: "screen", label: "インクを選択・配置" };
  if (key === "print:squeegee") return { targetKey: "screen", label: "上から下へドラッグ" };
  if (key === "print:dry") {
    const d = game.selectedDryerId;
    if (d === "heatgun") return { targetKey: "heatgun", label: "ヒートガンをドラッグ" };
    if (d === "hairdryer") return { targetKey: "hairdryer", label: "ドライヤーをドラッグ" };
    if (d === "flash") return { targetKey: "flash", label: "フラッシュ乾燥機をクリック" };
    if (d === "conveyor") return { targetKey: "conveyor", label: "コンベアのボタンをクリック" };
    if (d === "heatpress") return { targetKey: "heatpress", label: "ヒートプレスを操作" };
    return { targetKey: "garment", label: "乾燥機を選んで操作" };
  }
  if (key === "print:pack") {
    if (game.order?.packingMethod === "hanger") return { targetKey: "hanger", label: "ハンガーに掛ける" };
    if (game.packState?.step === "open_bag") return { targetKey: "opp_bag", label: "OPP袋をクリック開封" };
    return { targetKey: "pack_item", label: "納品物を操作して梱包" };
  }
  if (key === "cleanup:scrape" || key === "cleanup:wash") return { targetKey: "screen", label: "版の上をドラッグ" };
  if (key === "cleanup:tidy") {
    return !game.screenRacked
      ? { targetKey: "rack", label: "版をラックへドラッグ" }
      : { targetKey: "ink_jar", label: "インクのフタをクリック" };
  }
  if (key === "result") return { targetKey: "showcase", label: "完成作品を確認" };
  return null;
}

function stopTutorialPointerLoop() {
  if (tutPointerRafId) {
    cancelAnimationFrame(tutPointerRafId);
    tutPointerRafId = null;
  }
  detachTutUiTarget();
  tutOverlay?.classList.remove("tut-corner-mode");
  if (tutPointer) tutPointer.classList.add("hidden");
  studio?.setTutorialHighlight?.(null);
}

function startTutorialPointerLoop(target) {
  stopTutorialPointerLoop();
  if (!target) return;
  const isQuoteStage = getCurrentStageKey() === "quote";
  let quoteModalWasOpen = false;

  if (!isQuoteStage || !pcQuoteModal || pcQuoteModal.classList.contains("hidden")) {
    if (target.targetKey) {
      studio?.setTutorialHighlight?.(target.targetKey);
    }
    if (tutPointerLabel) tutPointerLabel.textContent = target.label || "ここを操作";
  }

  const tick = () => {
    if (!tutOverlay || tutOverlay.classList.contains("hidden")) {
      stopTutorialPointerLoop();
      return;
    }

    if (isQuoteStage && pcQuoteModal) {
      const modalOpen = !pcQuoteModal.classList.contains("hidden");
      if (modalOpen && !quoteModalWasOpen) {
        quoteModalWasOpen = true;
        quoteTutStepIdx = 0;
        attachQuoteTutorialUiStep();
      } else if (!modalOpen && quoteModalWasOpen) {
        quoteModalWasOpen = false;
        detachTutUiTarget();
        tutOverlay.classList.remove("tut-corner-mode");
        studio?.setTutorialHighlight?.("pc");
        if (tutTitle) tutTitle.textContent = TUTORIAL_GUIDES.quote.title;
        if (tutDesc) tutDesc.textContent = TUTORIAL_GUIDES.quote.desc;
        if (tutPointerLabel) tutPointerLabel.textContent = "PC画面をクリック";
      }

      if (modalOpen && activeTutUiEl) {
        const rect = activeTutUiEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && tutPointer) {
          tutPointer.style.left = `${Math.round(rect.left + rect.width / 2)}px`;
          tutPointer.style.top = `${Math.round(Math.max(82, rect.top - 4))}px`;
          tutPointer.classList.remove("hidden");
        }
        tutPointerRafId = requestAnimationFrame(tick);
        return;
      }
    }

    const pos = target.targetKey ? studio?.getTutorialTargetScreenPos?.(target.targetKey) : null;
    if (pos && pos.visible && tutPointer) {
      tutPointer.style.left = `${Math.round(pos.x)}px`;
      tutPointer.style.top = `${Math.round(pos.y)}px`;
      tutPointer.classList.remove("hidden");
    } else if (tutPointer) {
      tutPointer.classList.add("hidden");
    }
    tutPointerRafId = requestAnimationFrame(tick);
  };
  tick();
}

function closeStageTutorial(shouldReset = false) {
  stopTutorialPointerLoop();
  if (tutOverlay) tutOverlay.classList.add("hidden");
  if (shouldReset && tutorialNeedsReset) {
    tutorialNeedsReset = false;
    resetCurrentStageForPractice();
  } else {
    tutorialNeedsReset = false;
  }
}

function openStageTutorial(fromAutoMode = false) {
  const key = getCurrentStageKey();
  const info = TUTORIAL_GUIDES[key];
  if (!info) return;

  tutorialNeedsReset = !fromAutoMode;
  setGuideHidden(true);
  tutTitle.textContent = info.title;
  tutDesc.textContent = info.desc;
  btnTutFinish.textContent = tutorialNeedsReset ? "リセットして実践 (Enter)" : "OK (T)";
  renderTutorialGesture(info.gesture);
  tutOverlay.classList.remove("hidden");
  const target = resolveTutorialTarget(key);
  startTutorialPointerLoop(target);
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
  if (game.tutorialMode && !game.seenTutorials.has(key) && key !== "result") {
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

  if (regFlipPanel) {
    const regFlipGuideWrap = document.getElementById("reg-flip-guide-wrap");
    const showRegFlip =
      titleOverlay.classList.contains("hidden") &&
      game.step === "print" &&
      game.printSubstep === "reg" &&
      game.guideHidden &&
      !game.artisanMode;
    const wasHidden = regFlipPanel.classList.contains("hidden");
    regFlipPanel.classList.toggle("hidden", !showRegFlip);
    if (!showRegFlip) {
      if (game._regFlipShrinkTimer) {
        clearTimeout(game._regFlipShrinkTimer);
        game._regFlipShrinkTimer = null;
      }
      regFlipGuideWrap?.classList.remove("is-docked");
    } else if (wasHidden) {
      regFlipGuideWrap?.classList.remove("is-docked");
      scheduleRegFlipAutoShrink();
    }
    if (showRegFlip) {
      if (regSideOrientVal) {
        regSideOrientVal.textContent = game.screenInverted180 ? "上下逆向き（首元が手前）" : "正向き（上が奥側）";
        regSideOrientVal.style.color = game.screenInverted180 ? "#86efac" : "#fde68a";
      }
      btnRegSideFlip?.classList.toggle("is-inverted", Boolean(game.screenInverted180));
    }
  }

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
const flashClockTimer = createFlashClockTimer(document.getElementById("flash-clock-timer"), {
  onSetSec: (sec) => {
    if (handleFlashActionFn) handleFlashActionFn("set", sec);
  },
});

function updateFlashClockTimer() {
  const inGame = titleOverlay.classList.contains("hidden");
  const fl = game.flashUi;
  const visible = Boolean(
    inGame &&
      game.step === "print" &&
      game.printSubstep === "dry" &&
      game.selectedDryerId === "flash" &&
      fl &&
      fl.positioned
  );
  if (!visible) {
    flashClockTimer.hide();
    return;
  }
  flashClockTimer.update({
    visible: true,
    sec: fl.timerSec,
    remSec: fl.remSec,
    running: Boolean(fl.running),
    recSec: fl.recSec,
    showRec: !game.artisanMode,
    guideVisible: !game.guideHidden,
  });
}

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
  // Keep topbar clean during work: hourly wage & reputation are hidden in #topbar (shown on STEP 8 / title)
  if (wageHud) wageHud.classList.add("hidden");
  return;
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
  const isHeatPressRunning =
    inGame &&
    game.step === "print" &&
    game.printSubstep === "dry" &&
    game.selectedDryerId === "heatpress" &&
    Boolean(game.heatPressUi?.running) &&
    !game.artisanMode;
  const isHandheldDryRunning =
    inGame &&
    game.step === "print" &&
    game.printSubstep === "dry" &&
    Boolean(game.hairDryActive) &&
    !game.artisanMode;

  if (isHeatPressRunning) {
    const hpPct = Math.max(0, Math.min(100, Math.round(game.heatPressUi?.pct || 0)));
    const hpRem = Math.max(0, Math.round(game.heatPressUi?.remSec ?? 0));
    bottomProgressGauge.show({
      label: "♨ ヒートプレス熱圧着中（165℃）",
      value: hpPct,
      max: 100,
      valueText: `${hpPct}%（残り ${hpRem}秒）`,
      gradient: "linear-gradient(90deg, #f97316, #ef4444, #fde047)",
      valueColor: "#fdba74",
    });
  } else if (isHandheldDryRunning) {
    const rawPct = game.hairDryTotal > 0 ? Math.round((game.hairDryCleared / game.hairDryTotal) * 100) : 0;
    const dryPct = rawPct >= 90 ? 100 : rawPct;
    const isHg = game.selectedDryerId === "heatgun";
    bottomProgressGauge.show({
      label: isHg
        ? "🔥 ヒートガン熱定着中（プリントの上をドラッグして乾燥）"
        : "💨 ドライヤー乾燥中（プリントの上をドラッグして乾燥）",
      value: dryPct,
      max: 100,
      valueText: `${dryPct}%`,
      gradient: isHg
        ? "linear-gradient(90deg, #f97316, #ef4444, #fde047)"
        : "linear-gradient(90deg, #38bdf8, #60a5fa, #34d399)",
      valueColor: isHg ? "#fdba74" : "#7dd3fc",
      idleFadeMs: 5000,
    });
  } else if (isScrape) {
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
  updateFlashClockTimer();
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
    toolSwitchBar.classList.remove("dry-dock-left", "dry-dock-expanded");
    return;
  }
  const isDrySubstep = game.step === "print" && game.printSubstep === "dry";
  if (!isDrySubstep) {
    toolSwitchBar.classList.remove("dry-dock-left", "dry-dock-expanded");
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
        if (!game.maskingSlots[key]) playMaskingTapeSfx();
        game.maskingSlots[key] = true;
        studio.setMaskingHintSlot(null);
        drawWashoutSubstep();
      });
    });
  } else if (game.step === "washout" && game.washSubstep === "dry") {
    toolSwitchBar.classList.remove("hidden");
    const foundCount = (game.plateDampSpots || []).filter((s) => s.discovered).length;
    const totalCount = (game.plateDampSpots || []).length || 4;
    const readyForDryer = game.plateDryTool === "touch" && foundCount >= totalCount;
    const bubbleMsg = readyForDryer
      ? `<kbd class="ts-space-kbd">Space</kbd> で「💨 ドライヤー」に切替！`
      : `<kbd class="ts-space-kbd">Space</kbd> で「${game.plateDryTool === "touch" ? "💨 ドライヤー" : "✋ 手で確認"}」に切替`;
    toolSwitchBar.innerHTML = `
      <button class="btn ${game.plateDryTool === "touch" ? "btn-primary" : "btn-ghost"}" id="ts-pd-touch" type="button">✋ 手で確認 (1)</button>
      <button class="btn ${game.plateDryTool === "dryer" ? "btn-primary" : "btn-ghost"}" id="ts-pd-dryer" type="button">💨 ドライヤー (2)</button>
      <button class="ts-space-bubble ${readyForDryer ? "is-urgent" : ""}" id="ts-pd-space-bubble" type="button" title="Spaceキーでも切り替えられます">${bubbleMsg}</button>
    `;
    toolSwitchBar.querySelector("#ts-pd-touch").addEventListener("click", () => {
      game.plateDryTool = "touch";
      drawWashoutSubstep();
    });
    toolSwitchBar.querySelector("#ts-pd-dryer").addEventListener("click", () => {
      game.plateDryTool = "dryer";
      drawWashoutSubstep();
    });
    toolSwitchBar.querySelector("#ts-pd-space-bubble")?.addEventListener("click", () => {
      game.plateDryTool = game.plateDryTool === "touch" ? "dryer" : "touch";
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
      const fabBubbleMsg = `<kbd class="ts-space-kbd">Space</kbd> で「${game.fabricTool === "square" ? "✋ 生地を持つ" : "📐 曲尺を持つ"}」に切替`;
      toolSwitchBar.innerHTML = `
        <button class="btn ${game.fabricTool === "square" ? "btn-primary" : "btn-ghost"}" id="ts-fab-square" type="button">📐 曲尺を持つ (1)</button>
        <button class="btn ${game.fabricTool === "fabric" ? "btn-primary" : "btn-ghost"}" id="ts-fab-fabric" type="button">✋ 生地を持つ (2)</button>
        <button class="ts-space-bubble" id="ts-fab-space-bubble" type="button" title="Spaceキーでも切り替えられます">${fabBubbleMsg}</button>
      `;
      toolSwitchBar.querySelector("#ts-fab-square").addEventListener("click", () => {
        game.fabricTool = "square";
        drawPrintSubstep();
      });
      toolSwitchBar.querySelector("#ts-fab-fabric").addEventListener("click", () => {
        game.fabricTool = "fabric";
        drawPrintSubstep();
      });
      toolSwitchBar.querySelector("#ts-fab-space-bubble")?.addEventListener("click", () => {
        game.fabricTool = game.fabricTool === "square" ? "fabric" : "square";
        drawPrintSubstep();
      });
    }
  } else if (game.step === "print" && game.printSubstep === "dry") {
    toolSwitchBar.classList.remove("hidden");
    toolSwitchBar.classList.add("dry-dock-left");
    const isRunning = Boolean(game.dryRunning);
    const expanded = Boolean(game.dryMenuExpanded);
    toolSwitchBar.classList.toggle("dry-dock-expanded", expanded);
    const allowedDryers = getAvailableDryers(game.order);
    const curPass = game.printCoatPass || 1;
    const curStepIdx = game.curingStepIndex || 0;
    const recIds = getRecommendedDryerIds(game.order, game.oilInkThickness, curPass, curStepIdx);
    const showRec = !game.artisanMode;
    const tabMeta = {
      hairdryer: "ドライヤー",
      heatgun: "ヒートガン",
      conveyor: "コンベア",
      flash: "フラッシュ",
      heatpress: "ヒートプレス",
    };

    if (!expanded) {
      const curLabel = tabMeta[game.selectedDryerId] || "乾燥機";
      const recShort = showRec && !isRunning ? `（おすすめ: ${recIds.map((id) => tabMeta[id] || id).join("/")}）` : "";
      const needsSwitch = showRec && !isRunning && allowedDryers.length > 1 && !recIds.includes(game.selectedDryerId);
      toolSwitchBar.innerHTML = `
        <div class="ts-dry-outer-pointer" aria-hidden="true">
          <svg viewBox="0 0 28 32" width="24" height="28">
            <path d="M14 2 V22 M6 15 L14 25 L22 15" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        <button class="ts-dry-toggle-btn ${needsSwitch ? "is-needs-switch" : ""}" id="ts-dry-expand" type="button" title="乾燥機選択メニューを展開">
          <span>🔥 乾燥機選択：<strong>${curLabel}</strong>${recShort ? `<span class="ts-dry-rec-mini">${recShort}</span>` : ""}</span>
          <span class="ts-dry-arrow-pill"><span>切替</span><span class="ts-dry-arrow" aria-hidden="true">▶</span></span>
        </button>
      `;
      toolSwitchBar.querySelector("#ts-dry-expand")?.addEventListener("click", () => {
        game.dryMenuExpanded = true;
        updateToolSwitchBar();
      });
      return;
    }

    const collapseHeaderHtml = `
      <div class="ts-dry-drawer-head">
        <span class="ts-dry-drawer-title">🔥 乾燥機選択</span>
        <button class="ts-dry-close-btn" id="ts-dry-collapse" type="button" title="メニューを閉じる">◂ 閉じる ✕</button>
      </div>
    `;
    const recBannerHtml =
      showRec && !isRunning
        ? `<div style="width:100%;font-size:11px;color:#bbf7d0;background:rgba(22,163,74,0.18);border:1px solid rgba(74,222,128,0.45);border-radius:8px;padding:3px 9px;margin-bottom:2px;line-height:1.4;">
            <strong>💡 おすすめ：${recIds.map((id) => tabMeta[id] || id).join(" / ")}</strong> — ${getRecommendedDryerReason({
              order: game.order,
              oilThicknessId: game.oilInkThickness,
              pass: curPass,
              stepIndex: curStepIdx,
            })}
          </div>`
        : "";
    const dryerTabsHtml =
      !isRunning && allowedDryers.length > 1
        ? `
        ${collapseHeaderHtml}
        ${recBannerHtml}
        <span style="display:inline-flex;align-items:flex-end;gap:6px;padding:${showRec ? "22px" : "2px"} 8px 0 0;margin-right:4px;border-right:1px solid rgba(255,255,255,0.18);">
          ${allowedDryers
            .map((d) => {
              const isRec = showRec && recIds.includes(d.id);
              const sel = game.selectedDryerId === d.id;
              return `
                <span class="dry-rec-wrap">
                  ${isRec ? `<span class="dry-rec-bubble">おすすめ！</span>` : ""}
                  <button class="btn ${sel ? "btn-primary" : "btn-ghost"} ${isRec ? "dry-rec-btn" : ""} ts-dry-sel-btn" data-dryer-id="${d.id}" type="button" style="padding:5px 10px;font-size:11.5px;font-weight:800;">${tabMeta[d.id] || d.name}</button>
                </span>
              `;
            })
            .join("")}
        </span>
      `
        : `${collapseHeaderHtml}${recBannerHtml}`;

    if (game.selectedDryerId === "conveyor" && handleConveyorSwitchClickFn) {
      const sw = game.convSw || { power: false, belt: false, heat: false };
      const spd = game.conveyorSpeed || "standard";
      const effectiveThickId = game.oilInkThickness || getRecommendedOilThickness(game.order).id;
      const recSlow = effectiveThickId === "thick" || game.order?.inkEffect === "puff_thick";
      const showHeatPopover = game.guideHidden && !isRunning && !sw.heat;
      toolSwitchBar.innerHTML = `
        ${dryerTabsHtml}
        <button class="btn ${sw.belt ? "btn-ok" : "btn-ghost"}" id="ts-conv-belt" type="button" ${!sw.power || sw.belt ? "disabled" : ""}>${sw.belt ? "✓ コンベアON" : "▶ コンベア (1)"}</button>
        <button class="btn ${sw.power ? "btn-ok" : "btn-ghost"}" id="ts-conv-power" type="button" ${sw.power ? "disabled" : ""}>${sw.power ? "✓ 主電源ON" : "① ⏻ 主電源 (2)"}</button>
        <span class="ts-heat-wrap">
          <button class="btn ${sw.heat ? "btn-ok" : "btn-ghost"}" id="ts-conv-heat" type="button" ${!sw.power || sw.heat ? "disabled" : ""}>${sw.heat ? "✓ 加熱ON" : `🔥 加熱 (3) [${spd === "slow" ? "低速165℃" : "標準160℃"}]`}</button>
          ${
            showHeatPopover
              ? `
            <div class="ts-heat-popover" role="group" aria-label="ベルト速度・温度プリセット">
              <div class="ts-heat-pop-title">🌡 温度・ベルト速度を選択</div>
              <div class="ts-heat-pop-btns">
                <button class="btn ${spd === "standard" ? "btn-uv" : "btn-ghost"} btn-sm" id="ts-conv-spd-std" type="button" style="${showRec && !recSlow && spd !== "standard" ? "border-color:rgba(74,222,128,0.75);color:#bbf7d0;" : ""}">
                  標準 160℃<span class="ts-heat-pop-sub">通常向け${showRec && !recSlow ? " ★おすすめ" : ""}</span>
                </button>
                <button class="btn ${spd === "slow" ? "btn-uv" : "btn-ghost"} btn-sm" id="ts-conv-spd-slow" type="button" style="${showRec && recSlow && spd !== "slow" ? "border-color:rgba(74,222,128,0.75);color:#bbf7d0;" : ""}">
                  低速 165℃<span class="ts-heat-pop-sub">厚塗り・発泡${showRec && recSlow ? " ★おすすめ" : ""}</span>
                </button>
              </div>
            </div>
          `
              : ""
          }
        </span>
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
        // Timer adjustment is handled directly via the analog clock-style rotary timer UI
        toolSwitchBar.innerHTML = dryerTabsHtml || "";
        if (!dryerTabsHtml) toolSwitchBar.classList.add("hidden");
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

    toolSwitchBar.querySelector("#ts-dry-collapse")?.addEventListener("click", () => {
      game.dryMenuExpanded = false;
      updateToolSwitchBar();
    });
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
        ${issues.faded ? `<button class="btn btn-uv" id="ts-sq-reprint" type="button" data-kbd-shortcut="Enter">🔧 版を下げて再ストローク (Enter)</button>` : ""}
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
    !game.sqInspecting
  ) {
    const totalG = game.order?.garmentsToPrint || 2;
    const curG = Math.min(totalG, (game.printedCount || 0) + 1);
    const pct = Math.min(100, Math.round(((game.squeegeeMaxV || 0) / 0.84) * 100));
    toolSwitchBar.classList.remove("hidden");
    if (game.strokeNum === 1 && game.inkFloodCount < 2 && game.squeegeeMaxV < 0.12) {
      toolSwitchBar.innerHTML = `
        <button class="btn ${game.inkFloodCount >= 1 ? "btn-ok" : "btn-ghost"}" id="ts-sq-flood" type="button">
          ${game.inkFloodCount >= 1 ? "✓ " : "🖌 "}手前に倒して戻す（インク馴染ませ ${game.inkFloodCount}/2回 • F）
        </button>
        <span style="font-size:10.5px;color:#fde68a;padding:0 6px;font-weight:700;">3DスキージをクリックでもOK</span>
      `;
      toolSwitchBar.querySelector("#ts-sq-flood").addEventListener("click", performSqueegeeFloodTilt);
    } else {
      const progText = game.artisanMode ? "" : `（進捗 ${pct}%）`;
      toolSwitchBar.innerHTML = `
        <span style="font-size:12px;color:#7dd3fc;padding:2px 8px;font-weight:800;">
          🖨 ${curG}/${totalG}着目 • ストローク ${game.strokeNum}/2${progText}
        </span>
        <span style="font-size:11px;color:#fde68a;padding:2px 6px;font-weight:700;">
          ⬇ 版の上から下へゆっくりドラッグして刷ろう
        </span>
      `;
    }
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

let activeMassProdCleanup = null;

function cleanupActiveStage() {
  if (activeMassProdCleanup) {
    activeMassProdCleanup();
    activeMassProdCleanup = null;
  }
  stopExposureTimer();
  stopDryerTimer();
  stopAllLoopSfx();
  flashClockTimer.hide();
  craftGuideModal.close();
  clearStageReady();
  closeStageTutorial(false);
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
  game.fabricDragAnchor = null;
  game.flashDragging = false;
  game.flashDragProgress = 0;
  game.tidyDragging = false;
  game.hpDragMode = null;
  game.hpCarryProgress = 0;
  game.hpLeverProgress = 0;
  game.heatPressUi = { placed: false, running: false, remSec: 12, pct: 0 };
  game.dryRunning = false;
  game.dryMenuExpanded = false;
  game._lastInkApplyU = null;
  game.lastRagSwipe = null;
  bottomProgressGauge?.hide?.();
  if (pcQuoteModal) pcQuoteModal.classList.add("hidden");
  if (activePcQuoteKeyHandler) {
    window.removeEventListener("keydown", activePcQuoteKeyHandler);
    activePcQuoteKeyHandler = null;
  }
  if (psModal) psModal.classList.add("hidden");
  if (tutOverlay) tutOverlay.classList.add("hidden");
  if (typeof uvStartDialog !== "undefined" && uvStartDialog) uvStartDialog.classList.add("hidden");
  if (typeof aboutAppModal !== "undefined" && aboutAppModal) aboutAppModal.classList.add("hidden");
  if (typeof profileModal !== "undefined" && profileModal) profileModal.classList.add("hidden");
  if (typeof authModal !== "undefined" && authModal) authModal.classList.add("hidden");
  if (typeof closeHeaderStudioEdit === "function" && headerStudioNameInput && !headerStudioNameInput.classList.contains("hidden")) {
    closeHeaderStudioEdit(true);
  }
  collectionCtrl?.hideAllModals();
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

function renderQuoteStep({ onAccepted } = {}) {
  renderQuoteStage({
    game,
    studio,
    panel,
    pcQuoteModal,
    pcQuoteBody,
    pcQuoteClose,
    pcMailClientTab,
    pcUrlPill,
    pcQuoteHelpBtn,
    pcQuoteHelpBubble,
    pcQuoteBottomTutText,
    studioNameInput,
    setHint,
    escapeHtml,
    playStepClearEffect,
    goToStep,
    getActiveKeyHandler: () => activePcQuoteKeyHandler,
    setActiveKeyHandler: (fn) => {
      activePcQuoteKeyHandler = fn;
    },
    setOpenPcQuoteAppFn: (fn) => {
      openPcQuoteAppFn = fn;
    },
    onAccepted,
  });
}

/* ---------------- STEP 2: PC CLICK -> PHOTOSHOP-STYLE VECTOR EDITOR ---------------- */

let openPsEditorFn = null;

function renderVectorStep() {
  renderVectorStage({
    game,
    studio,
    panel,
    psModal,
    setHint,
    notifyStageReady,
    playStepClearEffect,
    goToStep,
    autoTraceEnabled: !game.artisanMode && isAutomationEnabled("auto_trace"),
    setOpenPsEditorFn: (fn) => {
      openPsEditorFn = fn;
    },
  });
}

/* ---------------- STEP 3: 22.5cm MARKER & FILM MOUNTING (NO EMULSION COATING) ---------------- */

function renderEmulsionStep() {
  game.mountSubstep = "mark";
  game.topMarkCm = null;
  game.bottomMarkCm = null;
  game.filmOffsetX = (Math.random() > 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.18);
  game.filmOffsetY = (Math.random() > 0.5 ? 1 : -1) * 0.14;
  game.filmFlipped = false;
  game.filmFlipProgress = 0;
  game.filmFlipDragging = false;
  game.filmTaped = false;

  studio.resetMeshTexture("coated");
  studio.updateMountFilmTexture(game.stencilCanvas);
  studio.setMountFilmState({ visible: false });
  studio.drawFrameEdgeMarks({ showRuler: true, topCm: null, bottomCm: null });

  drawFilmMountSubstep();
}

function computeAlignMetrics(dx, dy) {
  const errXmm = Math.round(Math.abs(dx) * 32);
  const errYmm = Math.round(Math.abs(dy) * 24);
  const score = Math.max(40, Math.min(100, 100 - errXmm * 4 - errYmm * 2));
  return { errXmm, errYmm, score };
}

function toggleScreenOrientation180() {
  game.screenInverted180 = !game.screenInverted180;
  syncPressPlateOrientation();
  drawPrintSubstep();
}

function syncFilmFlipUI(progress, { showFlipHandle = false, showFlipHand = true } = {}) {
  game.filmFlipProgress = progress;
  studio.setMountFilmState({
    visible: true,
    offsetX: 0,
    offsetY: 0,
    taped: false,
    flipProgress: progress,
    showFlipHandle,
    showFlipHand,
  });
  const pct = Math.round(progress * 100);
  const pctEl = panel.querySelector("#film-flip-pct");
  if (pctEl) pctEl.textContent = `${pct}%`;
  const barEl = panel.querySelector("#film-flip-bar");
  if (barEl) barEl.style.width = `${pct}%`;
}

function animateFilmFlipTo(targetProgress, onDone) {
  if (game.filmFlipAnimId) {
    cancelAnimationFrame(game.filmFlipAnimId);
    game.filmFlipAnimId = null;
  }
  const startProg = game.filmFlipProgress || 0;
  const startMs = performance.now();
  const durMs = 420;
  const tick = (now) => {
    const t = Math.min(1, (now - startMs) / durMs);
    const eased = 1 - Math.pow(1 - t, 3);
    syncFilmFlipUI(startProg + (targetProgress - startProg) * eased, {
      showFlipHandle: false,
      showFlipHand: t < 1,
    });
    if (t < 1) {
      game.filmFlipAnimId = requestAnimationFrame(tick);
    } else {
      game.filmFlipAnimId = null;
      onDone?.();
    }
  };
  game.filmFlipAnimId = requestAnimationFrame(tick);
}

function completeFilmFlip() {
  if (game.filmFlipped) return;
  game.filmFlipped = true;
  game.filmFlipProgress = 1;
  game.filmFlipDragging = false;
  studio.setMountFilmState({
    visible: true,
    offsetX: game.filmOffsetX,
    offsetY: game.filmOffsetY,
    taped: false,
    flipProgress: 1,
    showFlipHandle: false,
    showFlipHand: false,
  });
  playStepClearEffect("フィルム裏返し完了！", () => drawFilmMountSubstep());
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
  } else if (!game.filmFlipped) {
    studio.setStation("film_tape");
    studio.drawFrameEdgeMarks({ showRuler: false, topCm: game.topMarkCm, bottomCm: game.bottomMarkCm });
    studio.setMountFilmState({
      visible: true,
      offsetX: 0,
      offsetY: 0,
      taped: false,
      flipProgress: game.filmFlipProgress || 0,
      showFlipHandle: !game.filmFlipDragging,
      showFlipHand: Boolean(game.filmFlipDragging),
    });
    setHint("フィルム右端の黄色い丸マークをクリックして左へスライドし、フィルムを裏返してください！");

    const pct = Math.round((game.filmFlipProgress || 0) * 100);
    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 3 / 8 • 製版② フィルムを裏返す</div>
      <h2>貼り付け前にフィルムを裏返そう</h2>
      <p>版のうら面（印刷面）へ正しく露光するため、<strong>フィルム右端の黄色い丸マーク</strong>をクリックして<strong>左へスライド</strong>し、フィルムを裏返してください。<br>裏返すと印刷面が下になり、黒のデザインが少し薄く見えます。</p>

      <div class="card-box">
        <div class="meter-label">
          <span>フィルム裏返し進捗</span>
          <strong id="film-flip-pct">${pct}%</strong>
        </div>
        <div class="meter-track"><div class="meter-fill" id="film-flip-bar" style="width:${pct}%;"></div></div>
        <div style="font-size:11.5px;color:#fde68a;margin-top:6px;">
          🖱 フィルム右端の黄色い丸をつかんで ← 左方向へスライド
        </div>
      </div>

      <button class="btn btn-primary btn-full" id="btn-auto-flip-film" type="button">
        右端を持ってフィルムを裏返す (Enter)
      </button>
    `;

    panel.querySelector("#btn-auto-flip-film")?.addEventListener("click", () => {
      animateFilmFlipTo(1, completeFilmFlip);
    });
    updateMiniStatus();
  } else {
    studio.setStation("film_tape");
    studio.drawFrameEdgeMarks({ showRuler: false, topCm: game.topMarkCm, bottomCm: game.bottomMarkCm });
    studio.setMountFilmState({
      visible: true,
      offsetX: game.filmOffsetX,
      offsetY: game.filmOffsetY,
      taped: game.filmTaped,
      flipProgress: 1,
      showFlipHandle: false,
      showFlipHand: false,
    });
    setHint("ドラッグ または 矢印/WASDキーで裏返したフィルムを動かし、上下のマジック印とトンボの縦線を一直線に合わせて貼ろう");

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
  const wasRunning = Boolean(game.exposureRunning || game.exposureTimerId);
  if (game.exposureTimerId) {
    clearInterval(game.exposureTimerId);
    game.exposureTimerId = null;
  }
  game.exposureRunning = false;
  studio.state.uvIntensity = 0;
  studio.state.lidClosed = false;
  stopUvExposureSfx(wasRunning);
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
  const autoExposureOn = !game.artisanMode && isAutomationEnabled("uv_timer");
  game.exposureSec = startSec;
  startUvExposureSfx();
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
      uvLiveMsg.textContent = autoExposureOn
        ? `⏱ 自動露光タイマー稼働中（${targetSec.toFixed(1)}秒で自動停止）`
        : inSweet
          ? "✨ いま緑ゾーン！Space / Enter でストップ！"
          : waitingMsg;
      if (btnUvLiveStop) btnUvLiveStop.classList.toggle("in-sweet", inSweet);
    }
    if (uvTimerVal) {
      uvTimerVal.textContent = `${game.exposureSec.toFixed(1)}s`;
      uvTimerVal.classList.toggle("in-sweet", inSweet);
    }
    studio.updateUVTimerDisplay(game.exposureSec, true);
    if (autoExposureOn && game.exposureSec >= targetSec) {
      game.exposureSec = targetSec;
      onMaxReached();
      return;
    }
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
        ${allDry ? "完全乾燥100%！2回目露光（後露光）へ進む" : `すべての湿りを潰して100%にしてください (${pct}%)`}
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
        game.washSubstep = "post_expose";
        drawWashoutSubstep();
      });
    });

    if (allDry) {
      notifyStageReady("版の完全乾燥 100% 達成！", () => {
        playStepClearEffect("版の完全乾燥 完了！", () => {
          game.washSubstep = "post_expose";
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
      <div class="panel-eyebrow">STEP 5 / 8 • 製版④-4 マスキングテープ貼り</div>
      <h2>縁の四角とトンボにマスキングを貼ろう</h2>
      <p>印刷時のインク漏れとトンボの写り込みを防ぐため、3Dの版の<strong>縁の4辺（四角）</strong>と<strong>上下のトンボ</strong>（計6箇所）をクリックしてマスキングテープを貼ります。</p>

      <div class="card-box">
        <div class="meter-label"><span>マスキング貼付</span><strong>${doneCount} / ${labels.length} 箇所</strong></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;" id="mask-slot-btns"></div>
      </div>

      <button class="btn btn-primary btn-full" id="btn-to-print" ${allDone ? "" : "disabled"}>
        ${allDone ? "シルク版完成！回転台へセットして印刷へ進む" : `残り ${labels.length - doneCount} 箇所にテープを貼ってください`}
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
        if (!game.maskingSlots[key]) playMaskingTapeSfx();
        game.maskingSlots[key] = true;
        drawWashoutSubstep();
      });
      wrap.appendChild(b);
    }

    const goPrintStep = () => {
      playStepClearEffect("マスキング完了！シルク版完成！", () => {
        studio.setMaskingTapeState(game.maskingSlots, false, true);
        goToStep("print");
      });
    };

    panel.querySelector("#btn-to-print").addEventListener("click", goPrintStep);
    if (allDone) {
      notifyStageReady("マスキング 6/6箇所 達成！", goPrintStep, "印刷へ進む (Enter)");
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
  // 2nd UV Exposure (Post-Exposure / Hardening Cure): BEFORE masking, NO sponge/iron weight/water tank needed!
  studio.setStation("exposure");
  studio.setMountFilmState({ visible: false });
  studio.setExposureWeights({ sponge: false, ironPlate: false, waterTank: false }, true);
  studio.setMaskingTapeState(null, false, false);

  // Show the developed & dried emerald plate directly on the UV exposure bed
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
      <div class="panel-eyebrow">STEP 5 / 8 • 製版④-3 2回目の露光（後露光・硬化仕上げ）</div>
      <h2>版を硬化させる2回目のUV露光</h2>
      <p>乾燥後、マスキングを貼る前に乳剤全体をしっかり硬化させます。フィルムは外れているため<strong>スポンジ・おもり・ポリタンクは乗せずに</strong>そのまま奥側の3D露光スイッチ（またはSpaceキー）で露光します。</p>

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
      <button class="btn btn-primary btn-full ${finished ? "" : "hidden"}" id="btn-exp2-to-print">2回目露光完了！マスキングテープ貼りへ進む</button>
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

    const goMaskStep = () => {
      if (uvLiveHud) uvLiveHud.classList.add("hidden");
      if (uvTimerPill) uvTimerPill.classList.add("hidden");
      playStepClearEffect("2回目露光（硬化仕上げ）完了！", () => {
        game.washSubstep = "mask";
        drawWashoutSubstep();
      });
    };

    btnNext.addEventListener("click", goMaskStep);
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
      playStepClearEffect("2回目露光（硬化仕上げ）完了！", () => {
        game.washSubstep = "mask";
        drawWashoutSubstep();
      });
    }, "マスキングへ進む (Enter)");
  }

  drawPostExpUI();
}

function computeRagSwipeSpeed(hit) {
  const now = performance.now();
  const prev = game.lastRagSwipe;
  game.lastRagSwipe = { u: hit.u, v: hit.v, t: now };
  if (!prev || now - prev.t > 240) {
    // Initial contact stroke
    return 0.48;
  }
  const dist = Math.hypot(hit.u - prev.u, hit.v - prev.v);
  if (dist < 0.0022) return 0;
  const dtSec = Math.max(0.012, (now - prev.t) / 1000);
  const uvPerSec = dist / dtSec;
  return Math.max(0.2, Math.min(1.32, uvPerSec * 0.42));
}

function handleWetRagWashout(hit) {
  studio.setRagUV(hit.u, hit.v, true);
  const swipeSpeed = computeRagSwipeSpeed(hit);
  if (swipeSpeed > 0) playWetRagSwipeSfx(swipeSpeed);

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
  updateMiniStatus();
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
  // Start screen slightly off-center horizontally and mostly right-side-up so player checks & flips it upside-down!
  game.screenRegX = (Math.random() > 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.2);
  game.screenRegY = (Math.random() > 0.5 ? 1 : -1) * 0.12;
  game.screenInverted180 = Math.random() < 0.28;
  game.designBidirectionalSymmetry = detectCanvasBidirectionalSymmetry(game.rasterCanvas || game.stencilCanvas);
  game.screenRegOrientationResult = null;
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
  game.lastDryingSummary = null;
  game.dryMenuExpanded = false;
  game.hpDragMode = null;
  game.oilInkThickness = null;

  studio.setGarmentOnPlaten(false);
  studio.resetPlatenTexture(0);
  studio.setScreenRegOffset(game.screenRegX, game.screenRegY);
  syncPressPlateOrientation();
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
    syncPressPlateOrientation();
    setHint("Rキーまたはボタンで版の上下向きを確認・反転し、黒縦線と上下トンボを合わせよう（基本は上下逆向きが正解）");

    if (!game.designBidirectionalSymmetry) {
      game.designBidirectionalSymmetry = detectCanvasBidirectionalSymmetry(game.rasterCanvas || game.stencilCanvas);
    }
    const errXmm = Math.round(Math.abs(game.screenRegX) * 32);
    const errYmm = Math.round(Math.abs(game.screenRegY) * 24);
    const regScore = Math.max(40, Math.min(100, 100 - errXmm * 4 - errYmm * 2));
    const orientText = game.screenInverted180 ? "上下逆向き（首元が手前）" : "正向き（上が奥側）";

    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 6 / 8 • 印刷① 回転台 版の位置＆向き合わせ</div>
      <h2>プラテン黒縦線 × トンボ＆上下向き合わせ</h2>
      <p>回転台は<strong>手前側が首元（襟）</strong>になるため、基本は<strong>版を上下逆向き</strong>にセットするのが正解です（上下左右対称のデザインは向き不問）。向きを確認したうえで、黒縦線と上下トンボを一直線に合わせてください。</p>
      <figure class="reg-flip-diagram" style="margin-bottom:10px;">
        <img src="/assets/platen-orientation-guide.svg" alt="プラテンへの生地セット向き図解：手前側が首元（襟）、絵柄・版は上下逆向き" width="280" height="192" />
      </figure>

      <div class="card-box">
        <div class="meter-label">
          <span>現在の版の向き</span>
          <strong id="reg-orient-label" style="color:${game.screenInverted180 ? "#86efac" : "#fde68a"};">${orientText}</strong>
        </div>
        <button class="btn btn-uv btn-full" id="btn-flip-screen-180" type="button" style="margin:6px 0 8px;">
          ⇅ 版の上下を反転する (R)
        </button>
        <div class="meter-label"><span>中心線とのズレ</span><strong id="reg-readout">左右 ${errXmm}mm / 上下 ${errYmm}mm（位置精度 ${regScore}%）</strong></div>
        <div class="key-guide" aria-label="キーボード操作ガイド">
          <div class="key-row"><kbd class="keycap" data-key="up">↑</kbd></div>
          <div class="key-row">
            <kbd class="keycap" data-key="left">←</kbd>
            <kbd class="keycap" data-key="down">↓</kbd>
            <kbd class="keycap" data-key="right">→</kbd>
          </div>
          <div class="key-sub">R で上下反転・ドラッグ / 矢印・WASD で移動・Shift併用で微調整・Enterで確定</div>
        </div>
      </div>

      <button class="btn btn-primary btn-full" id="btn-reg-lock">クランプ固定！アームを上げて糊付けへ (Enter)</button>
    `;

    panel.querySelector("#btn-flip-screen-180")?.addEventListener("click", toggleScreenOrientation180);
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
      renderPanelInkSelectUI({
        panel,
        game,
        studio,
        coatTag: getCoatPassTag(),
        totalCoatPasses: getTotalCoatPasses(),
        setHint,
        onRefresh: drawPrintSubstep,
        onPurchaseCustomInk: purchaseExactCustomInk,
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
  } else if (game.printSubstep === "mass_production") {
    // Staff Delegation Flow: after completing the plate + 2 master copies, automatically launch staff printing!
    if (game.staffAutoDelegate && !devTestActive) {
      const targetStudio = !staffMonitorCtrl.isStudioBusy("B") ? "B" : !staffMonitorCtrl.isStudioBusy("C") ? "C" : null;
      if (targetStudio) {
        const masterScore = Math.max(60, Math.min(100, Math.round(game.scores?.print || 90)));
        const staffCount = Math.max(1, Math.min(3, Number(game.assignedStaffCount) || 1));
        const busyStaffIds = Array.from(getBusyStaffMap(staffMonitorCtrl.getJobs()).keys());
        const job = createActiveStaffJob({
          order: game.order,
          lotSize: game.lotSize,
          masterScore,
          studioId: targetStudio,
          assignedStaffCount: staffCount,
          assignedStaffIds: game.assignedStaffIds,
          busyStaffIds,
          eco: studioEconomy,
        });
        game.staffAutoDelegate = false;
        game.massProductionDone = true;
        staffMonitorCtrl.addJob(job);
        syncStudioAppearanceNow();
        cleanupActiveStage();
        setTitlePlayMode("management");
        showTitleOverlay();
        playReadyPing();
        const notice = document.createElement("div");
        notice.className = "smb-toast";
        notice.textContent = `👷 お手本2枚完了！スタッフ${staffCount}名で「${job.orderTitle} (${job.totalSheets.toLocaleString()}枚)」の自動印刷を開始しました！`;
        document.body.appendChild(notice);
        setTimeout(() => notice.remove(), 5200);
        return;
      }
    }
    renderMassProductionStage({
      game,
      studio,
      stagePanelBody: panel,
      getEconomy: () => studioEconomy,
      setEconomy: (next) => updateStudioEconomy(next, true),
      setStageHeader: (_title, _desc) => {},
      setHUD: (_t, hint) => setHint(hint),
      setMiniStatus: (msg) => setHint(msg),
      addCleanup: (fn) => {
        if (activeMassProdCleanup) activeMassProdCleanup();
        activeMassProdCleanup = fn;
      },
      notifyStageReady,
      playFeedbackSfx: () => playReadyPing(),
      playStepSfx: () => playReadyPing(),
      onComplete: () => {
        game.massProductionDone = true;
        game.printSubstep = "pack";
        drawPrintSubstep();
      },
      onDelegateToBackground: ({ masterScore }) => {
        const targetStudio = !staffMonitorCtrl.isStudioBusy("B") ? "B" : !staffMonitorCtrl.isStudioBusy("C") ? "C" : null;
        if (!targetStudio) return { ok: false, error: "STAFF_LINE_BUSY" };
        const hiredStaff = (studioEconomy.staff || []).filter((s) => s.hired);
        const assigned = hiredStaff[0] || { id: "pack_staff", level: 1 };
        const check = delegateLotToStaffLine({
          orderId: game.order?.id,
          lotSize: game.lotSize,
          masterCopiesDone: 2,
          targetStudioId: targetStudio,
          staffId: assigned.id,
          staffLevel: assigned.level,
          studioBusy: false,
          autoCarousel: isAutomationEnabled("auto_carousel"),
          autoFlash: isAutomationEnabled("auto_flash"),
        });
        if (!check.ok) return check;
        const job = createActiveStaffJob({
          order: game.order,
          lotSize: game.lotSize,
          masterScore,
          studioId: targetStudio,
          assignedStaffCount: game.assignedStaffCount || 1,
          eco: studioEconomy,
        });
        staffMonitorCtrl.addJob(job);
        cleanupActiveStage();
        showTitleOverlay();
        return { ok: true, job };
      },
      isDtf: false,
    });
  } else if (game.printSubstep === "pack") {
    renderPackSubstep();
  }
}

function handleGlueSprayDrag(hit) {
  const landed = studio.setSprayCanUV(hit.u, hit.v, true) || hit;
  const lu = landed.u;
  const lv = landed.v;
  studio.paintPlatenGlueAt(lu, lv);
  startSprayGlueSfx();

  // Spatial 12x12 grid coverage across the entire platen aligned to spray landing UV
  const G = 12;
  const rCells = 1.65;
  const gxC = lu * G;
  const gyC = lv * G;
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
  updateMiniStatus();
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
  // On the upright hanger / folded display (collar/handles at TOP), a correctly upside-down screen
  // produces an upright print; a non-inverted screen produces an upside-down print!
  if (game.printableStencil) {
    studio.resetGarmentTexture(o.garmentColor);
    const inkHex = game.activeInkHex || o.inkColor;
    const gctx = studio.garmentCanvas.getContext("2d");
    const temp = document.createElement("canvas");
    temp.width = ART_SIZE;
    temp.height = ART_SIZE;
    const tctx = temp.getContext("2d");
    drawOrientedArt(tctx, game.printableStencil, !game.screenInverted180);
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
          <button class="btn ${pk.bagOpened ? "btn-ok" : "btn-primary"} btn-full" id="btn-pk-open" data-kbd-shortcut="1" ${pk.bagOpened ? "disabled" : ""}>
            ${pk.bagOpened ? "✓ ① OPP袋を手に取り、口を広げた" : "① OPP袋を手に取り、口を広げる (1)"}
          </button>
          <button class="btn ${pk.folded ? "btn-ok" : pk.bagOpened ? "btn-primary" : "btn-ghost"} btn-full" id="btn-pk-fold" data-kbd-shortcut="2" ${!pk.bagOpened || pk.folded ? "disabled" : ""}>
            ${pk.folded ? "✓ ② 納品物を綺麗に畳んだ" : "② 納品物を綺麗に畳む (2)"}
          </button>
          <button class="btn ${pk.slidIn ? "btn-ok" : pk.folded ? "btn-primary" : "btn-ghost"} btn-full" id="btn-pk-slide" data-kbd-shortcut="3" ${!pk.folded || pk.slidIn ? "disabled" : ""}>
            ${pk.slidIn ? "✓ ③ 袋に入れた" : "③ 袋に入れる (3)"}
          </button>
          <button class="btn ${pk.boxed ? "btn-ok" : pk.slidIn ? "btn-primary" : "btn-ghost"} btn-full" id="btn-pk-box" data-kbd-shortcut="4" ${!pk.slidIn || pk.boxed ? "disabled" : ""}>
            ${pk.boxed ? "✓ ④ 納品用段ボールにしまった" : "④ 納品用段ボールにしまう (4)"}
          </button>
          <button class="btn ${pk.taped ? "btn-ok" : pk.boxed ? "btn-primary" : "btn-ghost"} btn-full" id="btn-pk-tape" data-kbd-shortcut="5" ${!pk.boxed || pk.taped ? "disabled" : ""}>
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
        playPackActionSfx("fold");
        redrawPackUI();
      }
    } else {
      if (action === "open_bag" && !pk.bagOpened) {
        pk.bagOpened = true;
        playPackActionSfx("open_bag");
        redrawPackUI();
      } else if (action === "fold" && pk.bagOpened && !pk.folded) {
        pk.folded = true;
        playPackActionSfx("fold");
        redrawPackUI();
      } else if (action === "slide" && pk.folded && !pk.slidIn) {
        pk.slidIn = true;
        playPackActionSfx("slide");
        redrawPackUI();
      } else if (action === "box" && pk.slidIn && !pk.boxed) {
        pk.boxed = true;
        playPackActionSfx("box");
        redrawPackUI();
      } else if (action === "tape" && pk.boxed && !pk.taped) {
        pk.taped = true;
        playPackActionSfx("tape");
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
  playSqueegeeFloodSfx();

  renderSqueegeeStageUI();
  updateMiniStatus();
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
  drawOrientedArt(tctx, game.printableStencil, Boolean(game.screenInverted180));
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
  drawOrientedArt(mctx, game.stencilCanvas, Boolean(game.screenInverted180), "destination-out");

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
  updateMiniStatus();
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
  updateMiniStatus();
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
      notifyStageReady("2回ストローク完了！", triggerArmUpInspection, "アームを上げて確認 (Enter)", "done");
    } else if (!game.sqReprinting && game.strokeNum === 2) {
      notifyStageReady(
        "1回目完了！もう一度上から下へストロークを行ってください（2/2回目）",
        null,
        "",
        "prep"
      );
    }
  } else {
    if (issues.faded) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn-uv btn-sm btn-full";
      b.dataset.kbdShortcut = "Enter";
      b.textContent = "🔧 版を下げてもう一度ストローク（追刷り） (Enter)";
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
        b.dataset.kbdShortcut = "Enter";
        b.textContent = "🔧 版を下げてもう一度ストローク（追刷り） (Enter)";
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

    // Reuse a single cached tinted stencil canvas (rebuilt only when ink color, stencil, or 180deg orientation changes)
    const inv180 = Boolean(game.screenInverted180);
    if (
      !game._tintedStencilCanvas ||
      game._tintedStencilInk !== inkHex ||
      game._tintedStencilSrc !== game.printableStencil ||
      game._tintedStencilInv !== inv180
    ) {
      if (!game._tintedStencilCanvas) {
        game._tintedStencilCanvas = document.createElement("canvas");
        game._tintedStencilCanvas.width = ART_SIZE;
        game._tintedStencilCanvas.height = ART_SIZE;
      }
      const tctx = game._tintedStencilCanvas.getContext("2d");
      tctx.clearRect(0, 0, ART_SIZE, ART_SIZE);
      tctx.globalCompositeOperation = "source-over";
      drawOrientedArt(tctx, game.printableStencil, inv180);
      tctx.globalCompositeOperation = "source-in";
      tctx.fillStyle = inkHex;
      tctx.fillRect(0, 0, ART_SIZE, ART_SIZE);
      tctx.globalCompositeOperation = "source-over";
      game._tintedStencilInk = inkHex;
      game._tintedStencilSrc = game.printableStencil;
      game._tintedStencilInv = inv180;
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
    playSqueegeePullSfx(Math.min(1.3, (speed || 2.5) / 5.0));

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
    updateMiniStatus();
    updateToolSwitchBar();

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

function drawOrientedArt(ctx, src, invert180 = false, compositeOp = null) {
  if (!ctx || !src) return;
  ctx.save();
  if (invert180) {
    ctx.translate(ART_SIZE, ART_SIZE);
    ctx.rotate(Math.PI);
  }
  if (compositeOp) ctx.globalCompositeOperation = compositeOp;
  ctx.drawImage(src, 0, 0, ART_SIZE, ART_SIZE);
  ctx.restore();
}

function buildCleanPlateCanvas(invert180 = Boolean((game.step === "print" || game.step === "cleanup") && game.screenInverted180)) {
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
  drawOrientedArt(ectx, game.stencilCanvas, invert180, "destination-out");
  ctx.drawImage(em, 0, 0);
  return c;
}

function syncPressPlateOrientation() {
  const inv = Boolean(game.screenInverted180);
  studio.setScreenInverted180?.(inv);
  game.cleanPlateCanvas = buildCleanPlateCanvas(inv);
  const mctx = studio.meshCanvas.getContext("2d");
  mctx.clearRect(0, 0, ART_SIZE, ART_SIZE);
  mctx.drawImage(game.cleanPlateCanvas, 0, 0, ART_SIZE, ART_SIZE);
  studio.refreshMeshTexture();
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
  const scrapeSpeed = computeRagSwipeSpeed(hit);
  if (scrapeSpeed > 0) playSpatulaScrapeSfx(scrapeSpeed, "scrape");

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
  const swipeSpeed = computeRagSwipeSpeed(hit);
  if (swipeSpeed > 0) playWetRagSwipeSfx(swipeSpeed);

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
  renderResultStage({
    game,
    studio,
    panel,
    setGuideHidden,
    setHint,
    loadStudioReputation,
    saveStudioReputation,
    getReputationRank,
    getReputationTierInfo,
    renderReputationUI,
    computeHourlyWageStats,
    formatRealTimeJp,
    openCollectionModal,
    saveCurrentDesignToCollection,
    showTitleOverlay,
    creditOrderProfitToEconomy,
    openStudioManager: (tab = "scale") => {
      showTitleOverlay();
      studioManagerModal.open(tab);
    },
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
    startDryerLoopSfx("hairdryer");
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
      btnMask.textContent = "完全乾燥100%！2回目露光（後露光）へ進む";
    }
    notifyStageReady("版の完全乾燥 100% 達成！", () => {
      playStepClearEffect("版の完全乾燥 完了！", () => {
        game.washSubstep = "post_expose";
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
    startDryerLoopSfx(game.selectedDryerId === "heatgun" ? "heatgun" : "hairdryer");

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
    updateScrapeInkHud();

    if (pct >= 100 && game.hairDryFinishFn) {
      const doneFn = game.hairDryFinishFn;
      game.hairDryActive = false;
      game.hairDryFinishFn = null;
      updateScrapeInkHud();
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
      const planeHit = studio.raycastPlatenPlane(clientX, clientY);
      if (!planeHit) return;
      if (!game.fabricDragAnchor) {
        game.fabricDragAnchor = {
          startNormX: planeHit.normX,
          startNormY: planeHit.normY,
          startGarmentX: game.garmentX,
          startGarmentY: game.garmentY,
        };
        return;
      }
      const dx = planeHit.normX - game.fabricDragAnchor.startNormX;
      const dy = planeHit.normY - game.fabricDragAnchor.startNormY;
      game.garmentX = Math.max(-0.65, Math.min(0.65, game.fabricDragAnchor.startGarmentX + dx));
      game.garmentY = Math.max(-0.65, Math.min(0.65, game.fabricDragAnchor.startGarmentY + dy));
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
          const stirGain = isAutomationEnabled("ink_mixer") ? 75 : 34;
          game.inkStirPct = Math.min(100, game.inkStirPct + (delta / (Math.PI * 2)) * stirGain);
          studio.setSpatulaStir(game.inkStirAngle);
          const stirSpeed = Math.max(0.28, Math.min(1.32, delta * 6.5));
          playInkStirSfx(stirSpeed);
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
      const prevU = typeof game._lastInkApplyU === "number" ? game._lastInkApplyU : hit.u;
      const du = hit.u - prevU;
      const dragDir = Math.abs(du) > 0.003 ? Math.sign(du) : 0;
      const isInitialTouch = typeof game._lastInkApplyU !== "number";
      game._lastInkApplyU = hit.u;
      studio.setSpatulaInkEdge(hit.u, true);
      if (isInitialTouch || Math.abs(du) >= 0.0018) {
        const spreadSpeed = isInitialTouch ? 0.55 : Math.max(0.24, Math.min(1.3, Math.abs(du) * 18));
        playSpatulaScrapeSfx(spreadSpeed, "apply");
      }
      const idx = Math.max(0, Math.min(9, Math.floor(hit.u * 10)));
      game.inkEdgeSegments[idx] = Math.min(1, game.inkEdgeSegments[idx] + 0.52);
      // Spread ink further ahead in the direction the spatula is gliding!
      const aheadIdx = idx + dragDir;
      const trailIdx = idx - dragDir;
      if (dragDir !== 0) {
        if (aheadIdx >= 0 && aheadIdx <= 9) {
          game.inkEdgeSegments[aheadIdx] = Math.min(1, game.inkEdgeSegments[aheadIdx] + 0.36);
        }
        const ahead2 = idx + dragDir * 2;
        if (ahead2 >= 0 && ahead2 <= 9) {
          game.inkEdgeSegments[ahead2] = Math.min(1, game.inkEdgeSegments[ahead2] + 0.14);
        }
        if (trailIdx >= 0 && trailIdx <= 9) {
          game.inkEdgeSegments[trailIdx] = Math.min(1, game.inkEdgeSegments[trailIdx] + 0.16);
        }
      } else {
        if (idx > 0) game.inkEdgeSegments[idx - 1] = Math.min(1, game.inkEdgeSegments[idx - 1] + 0.24);
        if (idx < 9) game.inkEdgeSegments[idx + 1] = Math.min(1, game.inkEdgeSegments[idx + 1] + 0.24);
      }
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

  if (game.step === "print" && game.printSubstep === "dry" && game.selectedDryerId === "heatpress" && game.hpDragMode) {
    const rect = canvas.getBoundingClientRect();
    if (game.hpDragMode === "carry") {
      // Slide fabric from front-left hands onto the red silicone pad (right & slightly up)
      const dx = (clientX - game.hpDragStartX) / Math.max(120, rect.width * 0.2);
      const dy = (game.hpDragStartY - clientY) / Math.max(120, rect.height * 0.24);
      const prog = Math.max(0, Math.min(1, Math.max(dx, (dx + dy) * 0.65)));
      game.hpCarryProgress = prog;
      studio.setHeatPressState({ carryProgress: prog });
      if (prog >= 0.85) {
        game.hpDragMode = null;
        game.pointerDown = false;
        handleHeatPressActionFn?.("place");
      }
      return;
    }
    if (game.hpDragMode === "lever") {
      // Pull upper lever straight down to close clamshell and trigger heat press
      const prog = Math.max(0, Math.min(1, (clientY - game.hpDragStartY) / Math.max(110, rect.height * 0.26)));
      game.hpLeverProgress = prog;
      studio.setHeatPressState({ leverProgress: prog });
      if (prog >= 0.9) {
        game.hpDragMode = null;
        game.pointerDown = false;
        handleHeatPressActionFn?.("start");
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
    game.lastRagSwipe = null;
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
  if ((game.step === "quote" || game.step === "dtf_quote") && openPcQuoteAppFn) {
    const pcHit = studio.raycastPC(e.clientX, e.clientY);
    if (pcHit) {
      openPcQuoteAppFn();
      return;
    }
  }
  if (game.step === "dtf_rip" && dtfCtrl?.openRipPcModal) {
    const pcHit = studio.raycastPC(e.clientX, e.clientY);
    if (pcHit) {
      dtfCtrl.openRipPcModal();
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
  if (game.step === "emulsion" && game.mountSubstep === "tape" && !game.filmFlipped) {
    if (studio.raycastMountFilmFlipHandle(e.clientX, e.clientY)) {
      game.filmFlipDragging = true;
      game.filmFlipStartX = e.clientX;
      game.filmFlipStartProg = game.filmFlipProgress || 0;
      game.pointerDown = true;
      studio.setMountFilmState({
        visible: true,
        offsetX: 0,
        offsetY: 0,
        taped: false,
        flipProgress: Math.max(0.04, game.filmFlipProgress || 0),
        showFlipHandle: false,
        showFlipHand: true,
      });
      canvas.style.cursor = "grabbing";
      return;
    }
    return;
  }
  if (game.step === "print" && game.printSubstep === "dry" && handleConveyorSwitchClickFn) {
    const swKey = studio.raycastConveyorSwitch(e.clientX, e.clientY);
    if (swKey) {
      handleConveyorSwitchClickFn(swKey);
      return;
    }
  }
  if (
    game.step === "print" &&
    game.printSubstep === "dry" &&
    isHandheldDryer(game.selectedDryerId) &&
    !game.hairDryActive &&
    !game.dryRunning &&
    startDryerFn &&
    studio.raycastPlaten(e.clientX, e.clientY)
  ) {
    // Allow direct click-and-drag on the printed garment to immediately fire up Heat Gun / Hair Dryer!
    startDryerFn();
  }
  if (game.step === "print" && game.printSubstep === "dry" && game.selectedDryerId === "flash" && handleFlashActionFn) {
    if (studio.raycastFlashDryer(e.clientX, e.clientY)) {
      if (!studio.state?.flashOverPlaten && !game.dryRunning) {
        game.flashDragging = true;
        game.flashDragStartX = e.clientX;
        game.flashDragProgress = 0;
        game.pointerDown = true;
        studio.setFlashDragProgress(0.03, true);
        canvas.style.cursor = "grabbing";
        return;
      }
      handleFlashActionFn("click3d");
      return;
    }
  }
  if (game.step === "print" && game.printSubstep === "dry" && game.selectedDryerId === "heatpress" && handleHeatPressActionFn) {
    const hp = game.heatPressUi || { placed: false, running: false };
    if (!hp.running) {
      const part = studio.raycastHeatPressPart(e.clientX, e.clientY);
      if (!hp.placed) {
        // Start sliding hand-carried fabric onto the press pad
        game.hpDragMode = "carry";
        game.hpDragStartX = e.clientX;
        game.hpDragStartY = e.clientY;
        game.hpCarryProgress = 0;
        game.pointerDown = true;
        studio.setHeatPressState({ carryProgress: 0.05 });
        return;
      }
      if (hp.placed && (part === "lever" || part === "body")) {
        // Grab upper lever and slide down to close & start pressing
        game.hpDragMode = "lever";
        game.hpDragStartX = e.clientX;
        game.hpDragStartY = e.clientY;
        game.hpLeverProgress = 0;
        game.pointerDown = true;
        studio.setHeatPressState({ leverProgress: 0.04 });
        return;
      }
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
      if (!game.maskingSlots[maskKey]) playMaskingTapeSfx();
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
      const planeHit = studio.raycastPlatenPlane(e.clientX, e.clientY);
      game.fabricDragAnchor = planeHit
        ? {
            startNormX: planeHit.normX,
            startNormY: planeHit.normY,
            startGarmentX: game.garmentX,
            startGarmentY: game.garmentY,
          }
        : null;
      drawPrintSubstep();
      game.pointerDown = true;
      return;
    }
    if (game.fabricTool === "fabric") {
      const planeHit = studio.raycastPlatenPlane(e.clientX, e.clientY);
      game.fabricDragAnchor = planeHit
        ? {
            startNormX: planeHit.normX,
            startNormY: planeHit.normY,
            startGarmentX: game.garmentX,
            startGarmentY: game.garmentY,
          }
        : null;
      game.pointerDown = true;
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
  if (
    game.step === "print" &&
    game.printSubstep === "dry" &&
    (game.hairDryActive || (isHandheldDryer(game.selectedDryerId) && !game.dryRunning)) &&
    !game.pointerDown
  ) {
    const platenHit = studio.raycastPlaten(e.clientX, e.clientY);
    if (platenHit) studio.setHandDryerUV(platenHit.u, platenHit.v, false);
    return;
  }
  if (!game.pointerDown) return;

  if (game.flashDragging && game.step === "print" && game.printSubstep === "dry" && game.selectedDryerId === "flash") {
    const dxLeft = (game.flashDragStartX ?? e.clientX) - e.clientX;
    const progress = Math.max(0, Math.min(1, dxLeft / 240));
    game.flashDragProgress = progress;
    studio.setFlashDragProgress(progress, true);
    if (progress >= 0.85 && handleFlashActionFn) {
      game.flashDragging = false;
      game.pointerDown = false;
      canvas.style.cursor = "";
      playReadyPing();
      handleFlashActionFn("move");
    }
    return;
  }

  // Drag substitution for keyboard arrow/WASD alignment stages (smooth relative drag!)
  const dcx = e.clientX - game.lastClientX;
  const dcy = e.clientY - game.lastClientY;
  game.lastClientX = e.clientX;
  game.lastClientY = e.clientY;

  if (game.step === "emulsion" && game.mountSubstep === "tape" && !game.filmFlipped) {
    if (!game.filmFlipDragging) return;
    const dxLeft = game.filmFlipStartX - e.clientX;
    const prog = Math.max(0, Math.min(1, (game.filmFlipStartProg || 0) + dxLeft / 240));
    syncFilmFlipUI(prog, { showFlipHandle: false, showFlipHand: true });
    updateMiniStatus();
    if (prog >= 0.92) {
      game.filmFlipDragging = false;
      game.pointerDown = false;
      canvas.style.cursor = "";
      completeFilmFlip();
    }
    return;
  }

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
    const { errXmm, errYmm, score: alignScore } = computeAlignMetrics(game.filmOffsetX - targetX, game.filmOffsetY);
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
    const { errXmm, errYmm, score: regScore } = computeAlignMetrics(game.screenRegX, game.screenRegY);
    const readout = panel.querySelector("#reg-readout");
    if (readout) readout.textContent = `左右 ${errXmm}mm / 上下 ${errYmm}mm（精度 ${regScore}%）`;
    updateMiniStatus();
    return;
  }

  handlePointerAction(e.clientX, e.clientY);
});

window.addEventListener("pointerup", (e) => {
  if (game.filmFlipDragging) {
    game.filmFlipDragging = false;
    game.pointerDown = false;
    canvas.style.cursor = "";
    if ((game.filmFlipProgress || 0) >= 0.55) {
      animateFilmFlipTo(1, completeFilmFlip);
    } else {
      animateFilmFlipTo(0, () => {
        studio.setMountFilmState({
          visible: true,
          offsetX: 0,
          offsetY: 0,
          taped: false,
          flipProgress: 0,
          showFlipHandle: true,
          showFlipHand: false,
        });
      });
    }
    return;
  }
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
  if (game.flashDragging) {
    game.flashDragging = false;
    canvas.style.cursor = "";
    if (!studio.state?.flashOverPlaten) {
      if ((game.flashDragProgress || 0) >= 0.55 && handleFlashActionFn) {
        playReadyPing();
        handleFlashActionFn("move");
      } else {
        game.flashDragProgress = 0;
        studio.setFlashDragProgress(0, false);
      }
    }
  }
  if (game.hpDragMode) {
    const mode = game.hpDragMode;
    game.hpDragMode = null;
    if (mode === "carry" && !(game.heatPressUi?.placed)) {
      studio.setHeatPressState({ carryProgress: 0 });
    } else if (mode === "lever" && !(game.heatPressUi?.running)) {
      studio.setHeatPressState({ leverProgress: null });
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
  game.fabricDragAnchor = null;
  game.pointerDown = false;
  game.sqWaitRelease = false;
  game.lastStirPointerAngle = null;
  game.lastRagSwipe = null;
  game._lastInkApplyU = null;
  studio.setRagUV(0.5, 0.5, false);
  studio.setSprayMist(false);
  stopSprayGlueSfx();
  stopDryerLoopSfx();
  if (game.hairDryActive) {
    studio.setHandDryerUV(0.5, 0.5, false);
  }
});

/* ---------------- KEYBOARD CONTROLS & GUIDE TOGGLE ---------------- */

function confirmScreenReg() {
  const errXmm = Math.round(Math.abs(game.screenRegX) * 32);
  const errYmm = Math.round(Math.abs(game.screenRegY) * 24);
  if (!game.designBidirectionalSymmetry) {
    game.designBidirectionalSymmetry = detectCanvasBidirectionalSymmetry(game.rasterCanvas || game.stencilCanvas);
  }
  const sym = game.designBidirectionalSymmetry;
  const regEval = evaluateScreenRegScore({
    errXmm,
    errYmm,
    isInverted180: game.screenInverted180,
    isBothSymmetric: Boolean(sym?.isBothSymmetric),
  });
  game.screenRegScore = regEval.totalScore;
  game.screenRegOrientationResult = regEval;
  studio.setScreenArmDown(false);
  const fxLabel = regEval.symmetryExempt
    ? `版の位置合わせ完了！（上下左右対称・精度 ${regEval.totalScore}%）`
    : regEval.orientationOk
      ? `版の位置＆向き合わせ完了！（精度 ${regEval.totalScore}%）`
      : `位置合わせ完了（⚠ 版が上下逆でなく減点 -${regEval.orientationPenalty}点）`;
  playStepClearEffect(fxLabel, () => {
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

  // Toggle interactive tutorial overlay open/close with 'T' (and close with 'Escape')
  if (titleOverlay.classList.contains("hidden")) {
    if (e.key === "Escape" && tutOverlay && !tutOverlay.classList.contains("hidden")) {
      e.preventDefault();
      closeStageTutorial(false);
      return;
    }
    if (e.key.toLowerCase() === "t" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (tutOverlay && !tutOverlay.classList.contains("hidden")) {
        closeStageTutorial(false);
      } else {
        openStageTutorial(true);
      }
      return;
    }
  }

  // Toggle tutorial/guide panel (or DEV test bar in Artisan Mode!) with 'H'
  if (e.key.toLowerCase() === "h" && titleOverlay.classList.contains("hidden")) {
    e.preventDefault();
    if (game.artisanMode && game.step !== "result") {
      game.artisanTopbarHidden = !game.artisanTopbarHidden;
      setGuideHidden(true);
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
    if (!game.filmFlipped) {
      if (e.key === "Enter") {
        e.preventDefault();
        animateFilmFlipTo(1, completeFilmFlip);
      }
      return;
    }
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

  if (game.step === "print" && game.printSubstep === "squeegee" && game.sqInspecting && !game.sqViewingScreen) {
    if (e.key === "Enter" && !e.repeat && game.printIssues?.faded) {
      e.preventDefault();
      startFadedReprintStroke();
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
    if ((e.key === "r" || e.key === "R") && !e.repeat) {
      e.preventDefault();
      toggleScreenOrientation180();
      return;
    }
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
  if (typeof devTools !== "undefined") devTools?.cleanupDtf?.();
  cleanupActiveStage();
  game.lastStageKey = "";
  studio.setStation("overview");
  studio.setStudioAppearance?.({
    theme: studioEconomy.activeTheme,
    enabledDecor: studioEconomy.enabledDecor,
    studioName: game.studioName,
  });
  setHint("");
  orderBadge.textContent = "工房待機中";
  titleOverlay.classList.remove("hidden");
  studio.setPaused?.(true);
  renderStudioBudgetUI();
  setGuideHidden(false);
  updateFlipSquareBtn();
  updateToolSwitchBar();
  updateStepper(null);
}

let activeLeaderboardScope = "global";

function renderAuthUI() {
  if (!btnAuthAccount) return;
  if (authState.authenticated && authState.user) {
    const label = authState.user.display_name || authState.user.studio_name || "ログイン中";
    btnAuthAccount.innerHTML = `${uiIcon("user", 15)} ${escapeHtml(label.slice(0, 12))}`;
    btnAuthAccount.classList.add("is-signed-in");
  } else {
    btnAuthAccount.innerHTML = `${uiIcon("logIn", 15)} ${authState.mockAllowed ? "テストログイン" : "ログイン"}`;
    btnAuthAccount.classList.remove("is-signed-in");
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
    syncStudioNameDisplays(authState.user.studio_name);
    try {
      localStorage.setItem("silkscreen_studio_name", authState.user.studio_name);
    } catch {
      // ignore
    }
  }
  if (authState.authenticated && typeof authState.user?.preferences?.reputation === "number") {
    saveStudioReputation(authState.user.preferences.reputation, false);
  }
  if (authState.authenticated && authState.user?.preferences?.studioEconomy) {
    studioEconomy = saveLocalEconomy(authState.user.preferences.studioEconomy);
    syncStudioAppearanceNow();
  }
  renderAuthUI();
  renderReputationUI();
  renderStudioBudgetUI();
}

if (btnOpenAboutApp) {
  btnOpenAboutApp.addEventListener("click", () => {
    aboutAppModal?.classList.remove("hidden");
  });
}
if (btnCloseAboutApp) {
  btnCloseAboutApp.addEventListener("click", () => aboutAppModal?.classList.add("hidden"));
}
if (aboutAppModal) {
  aboutAppModal.addEventListener("click", (ev) => {
    if (ev.target === aboutAppModal) aboutAppModal.classList.add("hidden");
  });
}

if (btnOpenProfile) {
  btnOpenProfile.addEventListener("click", () => {
    renderReputationUI();
    profileModal?.classList.remove("hidden");
  });
}
if (btnCloseProfile) {
  btnCloseProfile.addEventListener("click", () => profileModal?.classList.add("hidden"));
}
if (profileModal) {
  profileModal.addEventListener("click", (ev) => {
    if (ev.target === profileModal) profileModal.classList.add("hidden");
  });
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
const devBar = document.getElementById("dev-bar");
let devTestActive = false;

const dtfCtrl =
  typeof createDtfTestController === "function"
    ? createDtfTestController({
        game,
        studio,
        showTitleOverlay,
        setGuideHidden,
        playStepClearEffect,
        playReadyPing,
        renderUnifiedQuoteStage: (onAccepted) => renderQuoteStep({ onAccepted }),
        onOpenCraftGuide: (mode, currentStep) => {
          craftGuideModal.open({ mode, currentStep });
        },
        onStepChange: (dtfStep) => {
          updateStepper(dtfStep);
          document.getElementById("dev-stage-btns")?.querySelectorAll(".dev-stage-btn").forEach((b) => {
            b.classList.toggle("active", b.dataset.step === dtfStep);
          });
        },
      })
    : { startDtfOrder() {}, jumpToDtfStep() {}, triggerDtfTrouble() {}, cleanup() {} };

const devTools = createDevTools({
  isLocalDev: IS_LOCAL_DEV,
  game,
  studio,
  dtfCtrl,
  startOrder,
  cleanupActiveStage,
  updateStepper,
  renderWashoutStep,
  initPlateDampSpots,
  drawWashoutSubstep,
  drawFilmMountSubstep,
  ensurePostMaskingApplied,
  resetInkStageState,
  resetSqueegeeGarmentState,
  drawPrintSubstep,
  renderCleanupStep,
  initCleanupPlateLayers,
  drawCleanupSubstep,
  goToStep,
  showTitleOverlay,
  redrawScreenMeshClogOverlay,
  syncPressPlateOrientation,
  redrawGarmentWithIssues,
  renderSqueegeeStageUI,
  updateToolSwitchBar,
  setGuideHidden,
  onDevTestActiveChange: (active) => {
    devTestActive = Boolean(active);
    if (!devTestActive) {
      game._devAppearanceOverride = null;
      syncStudioAppearanceNow();
    }
  },
  openStudioManager: (tab = "decor") => {
    studioManagerModal.open(tab);
  },
  openDevStaffWatch: (order, lotSize = 30) => {
    const existing = staffMonitorCtrl.getJobs().find((j) => j.lineState !== "COMPLETED");
    if (existing) {
      staffMonitorCtrl.openSpectate(existing.jobId);
      return;
    }
    const targetOrder = order || game.order || ORDERS[0];
    const effectiveLot = Math.max(10, Number(lotSize) || 30);
    const job = createActiveStaffJob({
      order: targetOrder,
      lotSize: effectiveLot,
      masterScore: 92,
      studioId: "B",
      eco: studioEconomy,
    });
    staffMonitorCtrl.addJob(job);
    staffMonitorCtrl.openSpectate(job.jobId);
  },
  getEconomy: () => studioEconomy,
  setEconomy: (next) => updateStudioEconomy(next, false),
  getStudioAppearance: () =>
    game._devAppearanceOverride || {
      theme: studioEconomy?.activeTheme || "garage",
      enabledDecor: studioEconomy?.enabledDecor || [],
    },
  onDevAppearanceChange: ({ theme, allDecor }) => {
    const ALL_DECOR_IDS = ["plants", "pegboard", "art_frames", "coffee_bar", "neon_sign", "vinyl_rig"];
    game._devAppearanceOverride = {
      theme: theme || "garage",
      enabledDecor: allDecor ? ALL_DECOR_IDS : [],
    };
    syncStudioAppearanceNow();
  },
});

function jumpToDevStage(step, sub = null) {
  devTools.jumpToDevStage(step, sub);
}

/**
 * 🔒 PROTECTED BY SPEC-DSL & REGRESSION TEST:
 * Spec: specs/title-entry.spec.json | Test: tests/title-entry.test.mjs (`npm test`)
 * DO NOT DELETE — shows #dev-entry-box on localhost/127.0.0.1 and keeps it hidden in production.
 */
function initLocalDevTools() {
  devTools.initLocalDevTools();
}

btnReadyNext.addEventListener("click", () => {
  if (!readyStageAction) return;
  const fn = readyStageAction;
  clearStageReady();
  fn();
});
btnFlipSquareX.addEventListener("click", flipCarpenterSquareX);
btnFlipSquareY.addEventListener("click", flipCarpenterSquareY);
function scheduleRegFlipAutoShrink() {
  const guideWrap = document.getElementById("reg-flip-guide-wrap");
  if (!regFlipPanel || !guideWrap) return;
  if (game._regFlipShrinkTimer) {
    clearTimeout(game._regFlipShrinkTimer);
    game._regFlipShrinkTimer = null;
  }
  game._regFlipShrinkTimer = setTimeout(() => {
    game._regFlipShrinkTimer = null;
    if (
      regFlipPanel &&
      !regFlipPanel.classList.contains("hidden") &&
      !game._regFlipHovered
    ) {
      guideWrap.classList.add("is-docked");
    }
  }, 10000);
}

const regFlipGuideWrapEl = document.getElementById("reg-flip-guide-wrap");
if (regFlipPanel && regFlipGuideWrapEl) {
  const expandRegFlip = () => {
    if (performance.now() < (game._regFlipSuppressExpandUntil || 0)) return;
    game._regFlipHovered = true;
    if (game._regFlipShrinkTimer) {
      clearTimeout(game._regFlipShrinkTimer);
      game._regFlipShrinkTimer = null;
    }
    regFlipGuideWrapEl.classList.remove("is-docked");
  };
  const leaveRegFlip = () => {
    game._regFlipHovered = false;
    if (!regFlipPanel.classList.contains("hidden")) {
      scheduleRegFlipAutoShrink();
    }
  };
  regFlipGuideWrapEl.addEventListener("mouseenter", expandRegFlip);
  regFlipGuideWrapEl.addEventListener("focusin", expandRegFlip);
  regFlipGuideWrapEl.addEventListener("mouseleave", leaveRegFlip);
  regFlipGuideWrapEl.addEventListener("focusout", (e) => {
    if (!regFlipGuideWrapEl.contains(e.relatedTarget)) leaveRegFlip();
  });
  const btnRegSideClose = document.getElementById("btn-reg-side-close");
  if (btnRegSideClose) {
    btnRegSideClose.addEventListener("click", (e) => {
      e.stopPropagation();
      if (game._regFlipShrinkTimer) {
        clearTimeout(game._regFlipShrinkTimer);
        game._regFlipShrinkTimer = null;
      }
      game._regFlipHovered = false;
      game._regFlipSuppressExpandUntil = performance.now() + 450;
      regFlipGuideWrapEl.classList.add("is-docked");
      btnRegSideClose.blur();
    });
  }
}

if (btnRegSideFlip) {
  btnRegSideFlip.addEventListener("click", () => {
    if (game.step !== "print" || game.printSubstep !== "reg") return;
    toggleScreenOrientation180();
  });
}

// Click-to-zoom lightbox for instructional diagrams (.reg-flip-diagram)
function closeDiagramLightbox() {
  document.querySelector?.(".diagram-lightbox")?.remove();
}
function openDiagramLightbox(src, alt) {
  closeDiagramLightbox();
  const overlay = document.createElement("div");
  overlay.className = "diagram-lightbox";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.innerHTML = `
    <div class="diagram-lightbox-inner">
      <button class="diagram-lightbox-close" type="button" aria-label="閉じる">×</button>
      <img src="${src}" alt="${alt || "図解拡大"}" />
      <div class="diagram-lightbox-caption">${alt || ""}（クリックまたは Esc で閉じる）</div>
    </div>
  `;
  overlay.addEventListener("click", (ev) => {
    if (ev.target === overlay || ev.target.closest(".diagram-lightbox-close")) {
      closeDiagramLightbox();
    }
  });
  document.body.appendChild(overlay);
}
window.addEventListener("click", (e) => {
  const fig = e.target?.closest?.(".reg-flip-diagram");
  if (!fig) return;
  const img = fig.querySelector("img");
  if (!img) return;
  e.stopPropagation();
  openDiagramLightbox(img.getAttribute("src"), img.getAttribute("alt"));
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && document.querySelector?.(".diagram-lightbox")) {
    e.preventDefault();
    closeDiagramLightbox();
  }
});
btnRunTutorial.addEventListener("click", () => {
  if (tutOverlay && !tutOverlay.classList.contains("hidden")) {
    closeStageTutorial(false);
  } else {
    openStageTutorial(false);
  }
});
if (btnTutClose) {
  btnTutClose.addEventListener("click", () => closeStageTutorial(false));
}
btnTutFinish.addEventListener("click", () => {
  closeStageTutorial(true);
  setGuideHidden(true);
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
document.getElementById("btn-leaderboard").addEventListener("click", () => {
  profileModal?.classList.add("hidden");
  openLeaderboard();
});
document.getElementById("btn-close-lb").addEventListener("click", () => lbModal.classList.add("hidden"));
document.getElementById("btn-home").addEventListener("click", () => {
  stopHourlyTicker();
  updateWageHud();
  setArtisanMode(false);
  devBar.classList.add("hidden");
  showTitleOverlay();
});

/* ---------------- COLLECTION MODE & CUSTOM DESIGN IMPORT ---------------- */

const collectionCtrl = createCollectionController({
  game,
  studio,
  escapeHtml,
  setArtisanMode,
  startOrder,
  goToStep,
});

function saveCurrentDesignToCollection(totalScore) {
  collectionCtrl.saveCurrentDesignToCollection(totalScore);
}

function openCollectionModal() {
  collectionCtrl.openCollectionModal();
}

if (btnTopbarCraftInfo) {
  btnTopbarCraftInfo.addEventListener("click", () => {
    const isDtf = String(game.step || "").startsWith("dtf_") || game.order?.printMethod === "dtf";
    craftGuideModal.open({ mode: isDtf ? "dtf" : "silkscreen", currentStep: game.step || null });
  });
}

if (btnTitleCraftInfo) {
  btnTitleCraftInfo.addEventListener("click", () => {
    // Title screen version omits current-step comparison/highlight (overview only)
    craftGuideModal.open({ mode: activePrintMethod === "dtf" ? "dtf" : "silkscreen", currentStep: null });
  });
}

document.getElementById("print-method-bar")?.querySelectorAll(".print-method-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const method = btn.dataset.method === "dtf" ? "dtf" : "silkscreen";
    activePrintMethod = method;
    document.getElementById("print-method-bar")?.querySelectorAll(".print-method-btn").forEach((b) => {
      const isActive = b === btn;
      b.classList.toggle("active", isActive);
      b.setAttribute?.("aria-selected", isActive ? "true" : "false");
    });
    renderOrderSelection(activeOrderFilter);
  });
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
const btnTopbarHideMenu = document.getElementById("btn-topbar-hide-menu");
if (btnTopbarHideMenu) {
  btnTopbarHideMenu.addEventListener("click", () => {
    if (!titleOverlay.classList.contains("hidden")) return;
    if (game.artisanMode) {
      game.artisanTopbarHidden = !game.artisanTopbarHidden;
      setGuideHidden(true);
    } else {
      setGuideHidden(!game.guideHidden);
    }
  });
}
const btnArtisanShowMenu = document.getElementById("btn-artisan-show-menu");
if (btnArtisanShowMenu) {
  btnArtisanShowMenu.addEventListener("click", () => {
    if (!titleOverlay.classList.contains("hidden")) return;
    game.artisanTopbarHidden = false;
    setGuideHidden(true);
  });
}

/* ---------------- STUDIO ECONOMY & CUSTOMIZER (PHASE 1) ---------------- */

const btnOpenStudioManager = document.getElementById("btn-open-studio-manager");
const heroBudgetLabel = document.getElementById("hero-budget-label");
const heroStudioDot = document.getElementById("hero-studio-dot");

function syncStudioAppearanceNow() {
  if (!studioEconomy || typeof studio === "undefined") return;
  const active = game?._devAppearanceOverride || null;
  let busyStaffIds = [];
  try {
    if (staffMonitorCtrl?.getJobs) {
      busyStaffIds = Array.from(getBusyStaffMap(staffMonitorCtrl.getJobs()).keys());
    }
  } catch {
    busyStaffIds = [];
  }
  studio.setStudioAppearance?.({
    theme: active ? active.theme : studioEconomy.activeTheme,
    enabledDecor: active ? active.enabledDecor : studioEconomy.enabledDecor,
    studioName: game.studioName,
    staff: studioEconomy.staff,
    busyStaffIds,
  });
}

function renderStudioBudgetUI() {
  if (heroBudgetLabel) {
    heroBudgetLabel.textContent = `¥${studioEconomy.budget.toLocaleString("ja-JP")} ｜ 工房管理 (Lv.${studioEconomy.scaleLevel})`;
  }
  if (heroStudioDot) {
    heroStudioDot.classList.toggle("hidden", countAffordableUpgrades(studioEconomy) <= 0);
  }
  const devScaleEl = document.getElementById("dev-scale-select");
  if (devScaleEl && devScaleEl.value !== String(studioEconomy.scaleLevel)) {
    devScaleEl.value = String(studioEconomy.scaleLevel);
  }
}

function updateStudioEconomy(nextEco, syncServer = true) {
  studioEconomy = saveLocalEconomy(sanitizeStudioEconomy(nextEco));
  syncStudioAppearanceNow();
  renderStudioBudgetUI();
  if (titlePlayMode === "management") {
    renderOrderSelection();
  }
  if (syncServer && authState.authenticated) {
    patchMe({ preferences: { studioEconomy } }).catch(() => {});
  }
  if (
    studioEconomy.lifetimeProfit >= FINAL_GOAL_LIFETIME_PROFIT &&
    typeof localStorage !== "undefined" &&
    !localStorage.getItem("silkscreen_legend_goal_celebrated_v1")
  ) {
    localStorage.setItem("silkscreen_legend_goal_celebrated_v1", "1");
    showLegendGoalCelebration({ studioName: game.studioName, economy: studioEconomy });
  }
  return studioEconomy;
}

function isAutomationEnabled(autoId) {
  if (game.artisanMode) return false;
  if (!game.managementMode && !devTestActive) return false;
  return Boolean(studioEconomy?.enabledAutomation?.includes(autoId));
}

function creditOrderProfitToEconomy(profitDelta, { forceFromStaffJob = false } = {}) {
  if (devTestActive) {
    return { ...studioEconomy, skippedForDevTest: true };
  }
  if (!forceFromStaffJob && !game.managementMode) {
    return { ...studioEconomy, skippedForNonManagement: true };
  }
  const next = applyProfitToEconomy(studioEconomy, profitDelta);
  updateStudioEconomy(next, true);
  return studioEconomy;
}

const orderLotModal = createOrderLotModal({
  getEconomy: () => studioEconomy,
  getActiveJobs: () => (staffMonitorCtrl?.getJobs ? staffMonitorCtrl.getJobs() : []),
  onConfirmStart: (order, { isDtf, lotSize, assignedStaffCount = 1, assignedStaffIds = null, staffAutoDelegate = true }) => {
    if (isDtf) {
      startDtfOrderFromTitle(order, false, {
        managementMode: true,
        lotSize,
        assignedStaffCount,
        assignedStaffIds,
        staffAutoDelegate,
      });
    } else {
      startOrder(order, false, lotSize, {
        managementMode: true,
        assignedStaffCount,
        assignedStaffIds,
        staffAutoDelegate,
      });
    }
  },
  onOpenStudioManager: (tab = "scale") => {
    studioManagerModal.open(tab);
  },
});

const isLocalHostDev =
  typeof window !== "undefined" &&
  (window.location?.hostname === "localhost" || window.location?.hostname === "127.0.0.1");

let prevSpectateTitleVisible = true;
let prevSpectateStation = "overview";
const staffMonitorCtrl = createStaffMonitorController({
  studio,
  getEconomy: () => studioEconomy,
  setEconomy: (next) => updateStudioEconomy(next, true),
  creditProfit: (delta) => creditOrderProfitToEconomy(delta, { forceFromStaffJob: true }),
  playFeedbackSfx: () => playReadyPing(),
  isLocalDev: isLocalHostDev,
  onSpectateEnter: () => {
    prevSpectateTitleVisible = !titleOverlay.classList.contains("hidden");
    prevSpectateStation = studio?.state?.station || "overview";
    titleOverlay.classList.add("hidden");
    if (panelWrap) panelWrap.classList.add("hidden");
  },
  onSpectateExit: () => {
    if (prevSpectateTitleVisible) {
      studio.setStation("overview");
      titleOverlay.classList.remove("hidden");
      studio.setPaused?.(true);
    } else {
      studio.setStation(prevSpectateStation);
      if (panelWrap) panelWrap.classList.remove("hidden");
      studio.setPaused?.(false);
    }
    renderStudioBudgetUI();
  },
});

let studioManagerOpenedFromTitle = true;
let studioManagerPrevStation = "overview";
let studioManagerPrevVis = null;
const studioManagerModal = createStudioManagerModal({
  studio,
  getEconomy: () => studioEconomy,
  setEconomy: (next) => updateStudioEconomy(next, true),
  getStudioName: () => game.studioName,
  getActiveJobs: () => (staffMonitorCtrl?.getJobs ? staffMonitorCtrl.getJobs() : []),
  onOpen: () => {
    studioManagerOpenedFromTitle = !titleOverlay.classList.contains("hidden");
    studioManagerPrevStation = studio.state?.station || "overview";
    const bgIds = [
      "topbar",
      "stage-panel",
      "dev-bar",
      "btn-home",
      "canvas-hint",
      "mini-status",
      "tool-switch-bar",
      "stage-ready-banner",
      "squeegee-hud",
      "reg-flip-panel",
    ];
    studioManagerPrevVis = {};
    for (const id of bgIds) {
      const el = document.getElementById(id);
      if (!el) continue;
      studioManagerPrevVis[id] = !el.classList.contains("hidden");
      el.classList.add("hidden");
    }
    titleOverlay.classList.add("hidden");
  },
  onClose: () => {
    if (studioManagerOpenedFromTitle) {
      studio.setStation("overview");
      titleOverlay.classList.remove("hidden");
      studio.setPaused?.(true);
    } else {
      for (const [id, wasVis] of Object.entries(studioManagerPrevVis || {})) {
        if (wasVis) document.getElementById(id)?.classList.remove("hidden");
      }
      studio.setStation(studioManagerPrevStation || "overview");
      studio.setPaused?.(false);
    }
    renderStudioBudgetUI();
  },
  playFeedbackSfx: () => playReadyPing(),
  isLocalDev: isLocalHostDev,
});

if (btnOpenStudioManager) {
  btnOpenStudioManager.addEventListener("click", () => {
    studioManagerModal.open("scale");
  });
}

setAppLoadingProgress(82, "案件メニューを準備中...");
hydrateIcons(document);
if (typeof initKeycapEnhancer === "function") initKeycapEnhancer();
renderOrderSelection();
renderReputationUI();
syncStudioAppearanceNow();
renderStudioBudgetUI();
studio.setPaused?.(true);
initLocalDevTools();
showTitleOverlay();
dismissAppLoadingScreen();
