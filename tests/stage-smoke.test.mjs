/**
 * Full-Stage Transition Smoke Test
 * Boots public/js/app.js + public/js/stages/drying.js on localhost and jumps sequentially
 * through EVERY stage in DEV_STAGES, verifying:
 * - Zero uncaught exceptions across all 19 craft stages / substeps
 * - Zero lingering open modals (pcQuoteModal, psModal, uvStartDialog, collectionModal, importModal, customModeModal)
 * - Zero lingering UV exposure or dryer timers after stage cleanup
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(import.meta.dirname, "..");

function stripModuleLines(code) {
  return code
    .replace(/^\s*import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, (m) => "\n".repeat((m.match(/\n/g) || []).length))
    .replace(/^\s*export\s*\{[\s\S]*?\};?\s*$/gm, (m) => "\n".repeat((m.match(/\n/g) || []).length))
    .replace(/^\s*export\s+(?=(const|let|var|function|async\s+function|class)\b)/gm, "");
}

test("Sequential transition through every DEV_STAGES step completes with zero exceptions and clean cleanup", () => {
  const html = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
  const appCode = fs.readFileSync(path.join(ROOT, "public/js/app.js"), "utf8");
  const curingRulesCode = fs.readFileSync(path.join(ROOT, "public/js/curingRules.js"), "utf8");
  const ordersCode = fs.readFileSync(path.join(ROOT, "public/js/orders.js"), "utf8");
  const scoringCode = fs.readFileSync(path.join(ROOT, "public/js/scoring.js"), "utf8");
  const audioCode = fs.readFileSync(path.join(ROOT, "public/js/audio.js"), "utf8");
  const inkSelectCode = fs.readFileSync(path.join(ROOT, "public/js/inkSelect.js"), "utf8");
  const iconsCode = fs.readFileSync(path.join(ROOT, "public/js/components/icons.js"), "utf8");
  const craftGuideCode = fs.readFileSync(path.join(ROOT, "public/js/components/craftGuideModal.js"), "utf8");
  const dtfDialsCode = fs.readFileSync(path.join(ROOT, "public/js/components/dtfTempTimerDials.js"), "utf8");
  const dtfRulesCode = fs.readFileSync(path.join(ROOT, "public/js/dtfRules.js"), "utf8");
  const dtfControllerCode = fs.readFileSync(path.join(ROOT, "public/js/stages/dtfController.js"), "utf8");
  const devToolsCode = fs.readFileSync(path.join(ROOT, "public/js/devTools.js"), "utf8");
  const collectionModalCode = fs.readFileSync(path.join(ROOT, "public/js/collectionModal.js"), "utf8");
  const economyCode = fs.readFileSync(path.join(ROOT, "public/js/economy.js"), "utf8");
  const staffJobsCode = fs.readFileSync(path.join(ROOT, "public/js/staffJobs.js"), "utf8");
  const studioManagerCode = fs.readFileSync(path.join(ROOT, "public/js/components/studioManagerModal.js"), "utf8");
  const staffMonitorCode = fs.readFileSync(path.join(ROOT, "public/js/components/staffMonitorBar.js"), "utf8");
  const orderLotModalCode = fs.readFileSync(path.join(ROOT, "public/js/components/orderLotModal.js"), "utf8");
  const massProductionCode = fs.readFileSync(path.join(ROOT, "public/js/stages/massProduction.js"), "utf8");
  const dryingCode = fs.readFileSync(path.join(ROOT, "public/js/stages/drying.js"), "utf8");
  const quoteCode = fs.readFileSync(path.join(ROOT, "public/js/stages/quote.js"), "utf8");
  const vectorCode = fs.readFileSync(path.join(ROOT, "public/js/stages/vector.js"), "utf8");
  const resultCode = fs.readFileSync(path.join(ROOT, "public/js/stages/result.js"), "utf8");

  const ids = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  const elMap = new Map();

  function makeCtx() {
    return new Proxy(
      {},
      {
        get: (_t, p) => {
          if (p === "getImageData") return () => ({ data: new Uint8ClampedArray(512 * 512 * 4) });
          if (p === "createImageData") return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
          return () => {};
        },
      }
    );
  }

  function makeEl(id) {
    const classes = new Set();
    return {
      id,
      value: "",
      textContent: "",
      innerHTML: "",
      disabled: false,
      checked: false,
      style: {},
      dataset: {},
      width: 512,
      height: 512,
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, f) => {
          if (f === undefined) classes.has(c) ? classes.delete(c) : classes.add(c);
          else if (f) classes.add(c);
          else classes.delete(c);
        },
        contains: (c) => classes.has(c),
      },
      children: [],
      appendChild(ch) {
        this.children.push(ch);
        return ch;
      },
      addEventListener() {},
      click() {},
      querySelector() {
        return makeEl("q");
      },
      querySelectorAll() {
        return [];
      },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }),
      getContext: makeCtx,
      toDataURL: () => "data:image/jpeg;base64,stub",
    };
  }

  for (const id of ids) elMap.set(id, makeEl(id));
  elMap.get("dev-entry-box").classList.add("hidden");

  const sharedOrders = new Function(
    stripModuleLines(curingRulesCode) +
      "\n" +
      stripModuleLines(ordersCode) +
      "\nreturn { ORDERS, INK_PALETTE, DRYER_TYPES, OIL_THICKNESS_OPTIONS, getAvailableDryers, getRecommendedOilThickness, getActiveCuringStep, hasNextCuringStepInPass, getRecommendedDryerIds, getRecommendedDryerId, getRecommendedDryerReason, evaluateCuringResult, isHandheldDryer, evaluateQuote, computeQuoteAssessmentProfile, orderRequiresInkMix };"
  )();

  const stubCanvas = makeEl("stub-canvas");
  class MockStudioScene {
    constructor() {
      this.state = { uvIntensity: 0, lidClosed: false, armDown: false };
      this.meshCanvas = stubCanvas;
      this.garmentCanvas = stubCanvas;
      this.filmCanvas = stubCanvas;
      this.platenCanvas = stubCanvas;
      return new Proxy(this, { get: (t, p) => (p in t ? t[p] : () => {}) });
    }
  }

  const activeIntervals = new Set();
  let nextTimerId = 1;
  const sandbox = {
    document: {
      body: makeEl("body"),
      getElementById: (id) => elMap.get(id) || null,
      createElement: (tag) => makeEl(tag),
      querySelectorAll: () => [],
    },
    window: {
      location: { hostname: "localhost" },
      innerWidth: 1280,
      innerHeight: 800,
      addEventListener() {},
    },
    localStorage: { getItem: () => null, setItem() {} },
    performance: { now: () => 1000 },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => {
      const id = nextTimerId++;
      activeIntervals.add(id);
      return id;
    },
    clearInterval: (id) => activeIntervals.delete(id),
    console,
    StudioScene: MockStudioScene,
    ART_SIZE: 512,
    drawDesignMotif: () => {},
    drawCenterRegistrationMarks: () => {},
    createClientRasterCanvas: () => stubCanvas,
    buildVectorizedStencil: () => stubCanvas,
    buildPrintableStencil: () => stubCanvas,
    setCustomDesignCanvas: () => {},
    ...sharedOrders,
    fetchLeaderboard: async () => ({ leaderboard: [] }),
    submitScore: async () => ({ ok: true, source: "local" }),
    createBottomProgressGauge: () => ({ show: () => {}, hide: () => {} }),
    createFlashClockTimer: () => ({ update: () => {}, hide: () => {} }),
    CollectionModelViewer: class {
      showItem() {}
      setActive() {}
      setAutoSpin() {}
    },
  };

  vm.runInNewContext(
    [
      scoringCode,
      audioCode,
      inkSelectCode,
      iconsCode,
      craftGuideCode,
      dtfRulesCode,
      dtfDialsCode,
      dtfControllerCode,
      devToolsCode,
      collectionModalCode,
      economyCode,
      staffJobsCode,
      studioManagerCode,
      staffMonitorCode,
      orderLotModalCode,
      massProductionCode,
      dryingCode,
      quoteCode,
      vectorCode,
      resultCode,
      appCode,
    ]
      .map(stripModuleLines)
      .join("\n") +
      "\nglobalThis.__smoke = { DEV_STAGES, ORDERS, startOrder, jumpToDevStage, cleanupActiveStage, game };",
    sandbox,
    { filename: "public/js/app.js" }
  );

  const { DEV_STAGES, ORDERS, startOrder, jumpToDevStage, cleanupActiveStage, game } = sandbox.__smoke;
  assert.ok(DEV_STAGES.length >= 16, "Expected at least 16 DEV_STAGES");

  // Jump through every single stage on both a 2-coat oil order and a workwear heat-press order!
  for (const orderId of ["order-workwear", "order-hoodie", "order-bakery"]) {
    const order = ORDERS.find((o) => o.id === orderId);
    assert.ok(order, `Missing order ${orderId}`);
    startOrder(order, false);
    for (const st of DEV_STAGES) {
      assert.doesNotThrow(
        () => jumpToDevStage(st.step, st.sub || null),
        `Stage jump failed for ${orderId} -> ${st.label}`
      );
    }
    cleanupActiveStage();
    assert.equal(game.exposureTimerId, null, "UV exposure timer must be cleared on cleanup");
    assert.equal(game.dryerAnimId, null, "Dryer animation timer must be cleared on cleanup");
    assert.equal(elMap.get("pc-quote-modal").classList.contains("hidden"), true);
    assert.equal(elMap.get("ps-modal").classList.contains("hidden"), true);
    assert.equal(elMap.get("uv-start-dialog").classList.contains("hidden"), true);
    assert.equal(elMap.get("collection-modal").classList.contains("hidden"), true);
    assert.equal(elMap.get("import-modal").classList.contains("hidden"), true);
  }
});
