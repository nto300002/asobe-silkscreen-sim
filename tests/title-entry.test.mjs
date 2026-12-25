/**
 * Regression test suite enforcing specs/title-entry.spec.json:
 * - Zero JS syntax errors across all public/js/*.js ES modules
 * - All DOM IDs referenced by public/js/app.js exist in public/index.html
 * - All 4 orders exist and render into #order-grid on boot
 * - #dev-entry-box is visible on localhost/127.0.0.1 and hidden in production
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(import.meta.dirname, "..");
const HTML_PATH = path.join(ROOT, "public/index.html");
const APP_PATH = path.join(ROOT, "public/js/app.js");
const ORDERS_PATH = path.join(ROOT, "public/js/orders.js");
const SPEC_PATH = path.join(ROOT, "specs/title-entry.spec.json");

const REQUIRED_ORDER_IDS = [
  "order-coffee",
  "order-band",
  "order-bakery",
  "order-poster",
  "order-street",
  "order-dryfit",
  "order-hoodie",
  "order-workwear",
  "order-puff",
  "order-sakura",
];

function stripModuleLines(code) {
  return code
    .replace(/^\s*import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, (m) => "\n".repeat((m.match(/\n/g) || []).length))
    .replace(/^\s*export\s*\{[\s\S]*?\};?\s*$/gm, (m) => "\n".repeat((m.match(/\n/g) || []).length))
    .replace(/^\s*export\s+(?=(const|let|var|function|async\s+function|class)\b)/gm, "");
}

function runAppBoot(hostname, { throwWebGL = false } = {}) {
  const html = fs.readFileSync(HTML_PATH, "utf8");
  const appCode = fs.readFileSync(APP_PATH, "utf8");
  const curingRulesCode = fs.readFileSync(path.join(ROOT, "public/js/curingRules.js"), "utf8");
  const ordersCode = fs.readFileSync(ORDERS_PATH, "utf8");

  const ids = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  const elMap = new Map();

  function makeEl(id) {
    const classes = new Set();
    return {
      id,
      value: "",
      textContent: "",
      innerHTML: "",
      style: {},
      dataset: {},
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
      querySelector() {
        return makeEl("q");
      },
      querySelectorAll() {
        return [];
      },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }),
      getContext: () => new Proxy({}, { get: () => () => {} }),
    };
  }

  for (const id of ids) elMap.set(id, makeEl(id));
  elMap.get("dev-entry-box").classList.add("hidden");

  const {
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
  } = new Function(
    stripModuleLines(curingRulesCode) +
      "\n" +
      stripModuleLines(ordersCode).replace(/^\s*export\s*\{[\s\S]*?\};?\s*$/gm, "") +
      "\nreturn { ORDERS, INK_PALETTE, DRYER_TYPES, OIL_THICKNESS_OPTIONS, getAvailableDryers, getRecommendedOilThickness, getActiveCuringStep, hasNextCuringStepInPass, getRecommendedDryerIds, getRecommendedDryerId, getRecommendedDryerReason, evaluateCuringResult, isHandheldDryer, evaluateQuote };"
  )();

  class MockStudioScene {
    constructor() {
      if (throwWebGL) {
        throw new Error("Error creating WebGL context.");
      }
      return new Proxy(this, { get: (t, p) => (p in t ? t[p] : () => {}) });
    }
  }

  const sandbox = {
    document: {
      getElementById: (id) => elMap.get(id) || null,
      createElement: (tag) => makeEl(tag),
      querySelector: () => null,
      querySelectorAll: () => [],
    },
    window: {
      location: { hostname },
      addEventListener() {},
    },
    localStorage: { getItem: () => null, setItem() {} },
    performance: { now: () => 0 },
    requestAnimationFrame: () => {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console: { log: () => {}, warn: () => {}, error: () => {} },
    StudioScene: MockStudioScene,
    ART_SIZE: 512,
    drawDesignMotif: () => {},
    drawCenterRegistrationMarks: () => {},
    createClientRasterCanvas: () => makeEl("canvas"),
    buildVectorizedStencil: () => makeEl("canvas"),
    buildPrintableStencil: () => makeEl("canvas"),
    setCustomDesignCanvas: () => {},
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
    getRecommendedDryerReason: () => "推奨理由",
    evaluateCuringResult,
    isHandheldDryer,
    evaluateQuote,
    fetchLeaderboard: async () => ({ leaderboard: [] }),
    submitScore: async () => ({}),
    createBottomProgressGauge: () => ({ show: () => {}, hide: () => {} }),
    createFlashClockTimer: () => ({ update: () => {}, hide: () => {} }),
    CollectionModelViewer: class {
      showItem() {}
      setActive() {}
      setAutoSpin() {}
    },
    renderDryingStage: () => {},
    renderQuoteStage: () => {},
    renderVectorStage: () => {},
    renderResultStage: () => {},
    computeFinalAssessment: () => ({ rawTotalScore: 90, strictness: 1, totalScore: 90, stars: 5 }),
    renderHandInkPaletteUI: () => {},
    renderPanelInkSelectUI: () => {},
  };

  const audioCode = fs.readFileSync(path.join(ROOT, "public/js/audio.js"), "utf8");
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
  vm.runInNewContext(
    '"use strict";\n' +
      stripModuleLines(audioCode) +
      "\n" +
      stripModuleLines(iconsCode) +
      "\n" +
      stripModuleLines(craftGuideCode) +
      "\n" +
      stripModuleLines(dtfRulesCode) +
      "\n" +
      stripModuleLines(dtfDialsCode) +
      "\n" +
      stripModuleLines(dtfControllerCode) +
      "\n" +
      stripModuleLines(devToolsCode) +
      "\n" +
      stripModuleLines(collectionModalCode) +
      "\n" +
      stripModuleLines(economyCode) +
      "\n" +
      stripModuleLines(staffJobsCode) +
      "\n" +
      stripModuleLines(studioManagerCode) +
      "\n" +
      stripModuleLines(staffMonitorCode) +
      "\n" +
      stripModuleLines(orderLotModalCode) +
      "\n" +
      stripModuleLines(massProductionCode) +
      "\n" +
      stripModuleLines(appCode),
    sandbox,
    { filename: "public/js/app.js" }
  );
  return { elMap, ORDERS };
}

test("All public/js/*.js, components/*.js, stages/*.js, and scene/*/*.js files parse in strict mode with zero syntax errors", () => {
  const dirs = [
    path.join(ROOT, "public/js"),
    path.join(ROOT, "public/js/components"),
    path.join(ROOT, "public/js/stages"),
    path.join(ROOT, "public/js/scene/props"),
    path.join(ROOT, "public/js/scene/stations"),
  ];
  const files = dirs.flatMap((d) =>
    fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith(".js")).map((f) => path.join(d, f)) : []
  );
  assert.ok(files.length >= 6, "Expected at least 6 JS files in public/js and public/js/components");
  for (const fullPath of files) {
    const src = fs.readFileSync(fullPath, "utf8");
    const rel = path.relative(ROOT, fullPath);
    assert.doesNotThrow(
      () => new vm.Script('"use strict";\n' + stripModuleLines(src), { filename: rel }),
      `Syntax error in ${rel}`
    );
  }
});

test("Every relative named ES module import matches an actual export", () => {
  const dirs = [
    path.join(ROOT, "public/js"),
    path.join(ROOT, "public/js/components"),
    path.join(ROOT, "public/js/stages"),
    path.join(ROOT, "public/js/scene"),
  ];
  const files = dirs.flatMap((d) =>
    fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith(".js")).map((f) => path.join(d, f)) : []
  );
  for (const fullPath of files) {
    const src = fs.readFileSync(fullPath, "utf8");
    const rel = path.relative(ROOT, fullPath);
    for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s*["'](\.[^"']+)["']/g)) {
      const names = m[1]
        .split(",")
        .map((s) => s.trim().split(/\s+as\s+/)[0])
        .filter(Boolean);
      const target = path.resolve(path.dirname(fullPath), m[2]);
      assert.ok(fs.existsSync(target), `${rel} imports missing file ${m[2]}`);
      const tsrc = fs.readFileSync(target, "utf8");
      for (const name of names) {
        const re = new RegExp(
          `export\\s+(?:async\\s+)?(?:function|const|let|var|class)\\s+${name}\\b|export\\s*\\{[^}]*\\b${name}\\b`
        );
        assert.ok(re.test(tsrc), `${rel} imports "${name}" from ${m[2]}, but it is not exported`);
      }
    }
  }
});

test("Real StudioScene constructor in public/js/scene.js executes without throwing", () => {
  const sceneCode = stripModuleLines(fs.readFileSync(path.join(ROOT, "public/js/scene.js"), "utf8"));
  const heatPressCode = stripModuleLines(fs.readFileSync(path.join(ROOT, "public/js/scene/stations/heatPress.js"), "utf8"));
  const dryersCode = stripModuleLines(fs.readFileSync(path.join(ROOT, "public/js/scene/props/dryers.js"), "utf8"));
  const ragCode = stripModuleLines(fs.readFileSync(path.join(ROOT, "public/js/scene/props/rag.js"), "utf8"));
  const spatulaAndInkCode = stripModuleLines(fs.readFileSync(path.join(ROOT, "public/js/scene/props/spatulaAndInk.js"), "utf8"));
  const sprayHandCode = stripModuleLines(fs.readFileSync(path.join(ROOT, "public/js/scene/props/sprayHand.js"), "utf8"));
  const rotaryPressCode = stripModuleLines(fs.readFileSync(path.join(ROOT, "public/js/scene/stations/rotaryPress.js"), "utf8"));
  const conveyorDryerCode = stripModuleLines(fs.readFileSync(path.join(ROOT, "public/js/scene/stations/conveyorDryer.js"), "utf8"));
  const packingCode = stripModuleLines(fs.readFileSync(path.join(ROOT, "public/js/scene/stations/packing.js"), "utf8"));
  const dtfLineCode = stripModuleLines(fs.readFileSync(path.join(ROOT, "public/js/scene/stations/dtfLine.js"), "utf8"));
  const touchHandCode = stripModuleLines(fs.readFileSync(path.join(ROOT, "public/js/scene/props/touchHand.js"), "utf8"));
  const garmentDressCode = stripModuleLines(fs.readFileSync(path.join(ROOT, "public/js/scene/garmentDress.js"), "utf8"));
  const tshirtMeshCode = stripModuleLines(fs.readFileSync(path.join(ROOT, "public/js/scene/garments/tshirtMesh.js"), "utf8"));
  const studioThemeCode = stripModuleLines(fs.readFileSync(path.join(ROOT, "public/js/scene/studioTheme.js"), "utf8"));
  const studioStaffCode = stripModuleLines(fs.readFileSync(path.join(ROOT, "public/js/scene/studioStaff.js"), "utf8"));
  const noop = () => {};
  const mockCtx = new Proxy(
    {},
    {
      get: (_t, p) => {
        if (p === "createLinearGradient" || p === "createRadialGradient") return () => ({ addColorStop: noop });
        if (p === "getImageData") return () => ({ data: new Uint8ClampedArray(512 * 512 * 4) });
        return noop;
      },
    }
  );
  class Vec3 {
    constructor(x = 0, y = 0, z = 0) {
      this.x = x;
      this.y = y;
      this.z = z;
    }
    set(x, y, z) {
      this.x = x;
      this.y = y;
      this.z = z;
      return this;
    }
    copy() { return this; }
    lerp() { return this; }
    lerpVectors() { return this; }
    clone() { return new Vec3(); }
  }
  class Euler {
    constructor() { this.x = 0; this.y = 0; this.z = 0; this.order = "XYZ"; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; }
  }
  class Obj3D {
    constructor() {
      this.position = new Vec3();
      this.rotation = new Euler();
      this.scale = new Vec3(1, 1, 1);
      this.children = [];
      this.userData = {};
      this.visible = true;
      this.shadow = { mapSize: { set: noop }, camera: {} };
      this.color = { set: noop };
      this.emissive = { set: noop };
      this.material = { color: { set: noop }, emissive: { set: noop }, opacity: 1, emissiveIntensity: 0, needsUpdate: false };
      this.geometry = { attributes: { position: { array: new Float32Array(300), needsUpdate: false } } };
    }
    add(...a) {
      for (const x of a) {
        if (x) {
          x.parent = this;
          this.children.push(x);
        }
      }
      return this;
    }
    clone() { return new Obj3D(); }
    lookAt() {}
  }
  const THREE = new Proxy(
    {
      Scene: Obj3D, Group: Obj3D, Mesh: Obj3D, Points: Obj3D, LineSegments: Obj3D,
      PerspectiveCamera: class extends Obj3D { updateProjectionMatrix() {} },
      WebGLRenderer: class { constructor() { this.shadowMap = {}; } setPixelRatio() {} setSize() {} render() {} },
      Raycaster: class { setFromCamera() {} intersectObjects() { return []; } },
      Vector2: class { constructor() { this.x = 0; this.y = 0; } },
      Vector3: Vec3,
      Clock: class { getDelta() { return 0.016; } getElapsedTime() { return 0; } },
      Color: class Color { constructor() {} set() {} getHSL(t) { t.h = 0; t.s = 0; t.l = 0.5; return t; } setHSL() { return this; } clone() { return new Color(); } },
      Shape: class { constructor() { this.holes = []; } moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} closePath() {} },
      Path: class { absarc() {} },
      ExtrudeGeometry: class { rotateX() {} translate() {} dispose() {} },
      ShapeGeometry: class { rotateX() {} translate() {} dispose() {} },
      TubeGeometry: class { dispose() {} },
      CapsuleGeometry: class { dispose() {} },
      CubicBezierCurve3: class {},
      QuadraticBezierCurve3: class {},
      Fog: class {},
      CanvasTexture: class { constructor() { this.offset = { x: 0, y: 0 }; this.repeat = { set: noop }; } },
      BufferGeometry: class { setIndex() {} setAttribute() {} computeVertexNormals() {} },
      BufferAttribute: class {},
      Float32BufferAttribute: class {},
      SRGBColorSpace: 1, DoubleSide: 2, RepeatWrapping: 3, AdditiveBlending: 4, PCFSoftShadowMap: 5, ACESFilmicToneMapping: 6,
    },
    { get(t, p) { return p in t ? t[p] : class extends Obj3D {}; } }
  );
  const sandbox = {
    THREE,
    document: { createElement: () => ({ width: 512, height: 512, getContext: () => mockCtx, style: {} }) },
    window: { innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, addEventListener: noop },
    requestAnimationFrame: noop,
    Float32Array,
    Math,
    Object,
  };
  assert.doesNotThrow(() => {
    vm.runInNewContext(
      '"use strict";\n' +
        [
          tshirtMeshCode,
          studioThemeCode,
          studioStaffCode,
          garmentDressCode,
          sprayHandCode,
          heatPressCode,
          dryersCode,
          ragCode,
          spatulaAndInkCode,
          rotaryPressCode,
          conveyorDryerCode,
          packingCode,
          dtfLineCode,
          touchHandCode,
          sceneCode,
        ].join("\n") +
        '\nnew StudioScene({ style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) });',
      sandbox,
      { filename: "public/js/scene.js" }
    );
  }, "StudioScene constructor must execute cleanly without throwing");
});

test("Every getElementById() in app.js exists in public/index.html", () => {
  const html = fs.readFileSync(HTML_PATH, "utf8");
  const app = fs.readFileSync(APP_PATH, "utf8");
  const ids = [...new Set([...app.matchAll(/getElementById\("([^"]+)"\)/g)].map((m) => m[1]))];
  const missing = ids.filter((id) => !html.includes(`id="${id}"`));
  assert.deepEqual(missing, [], `Missing DOM IDs in public/index.html: ${missing.join(", ")}`);
});

test("Booting on localhost renders all 10 clean order cards with mode switcher bar and shows #dev-entry-box", () => {
  const { elMap, ORDERS } = runAppBoot("localhost");
  assert.equal(ORDERS.length, 10, "ORDERS must contain 10 orders");
  assert.deepEqual(
    ORDERS.map((o) => o.id),
    REQUIRED_ORDER_IDS,
    "All 10 required order IDs must be present"
  );
  const cards = elMap.get("order-grid").children;
  assert.equal(cards.length, 10, "10 order cards must be rendered into #order-grid");
  assert.ok(
    elMap.has("btn-mode-normal") && elMap.has("btn-mode-artisan") && elMap.has("btn-start-tutorial"),
    "Title mode bar must expose normal/artisan switcher and tutorial button"
  );
  assert.ok(
    cards.every((c) => !c.innerHTML.includes("order-artisan-btn") && !c.innerHTML.includes("order-meta")),
    "Order cards must omit per-card artisan buttons and client names"
  );
  assert.equal(
    elMap.get("dev-entry-box").classList.contains("hidden"),
    false,
    "#dev-entry-box must be visible on localhost"
  );
});

test("Title screen still renders all 10 orders and #dev-entry-box even if WebGL / StudioScene throws", () => {
  const { elMap } = runAppBoot("localhost", { throwWebGL: true });
  const cards = elMap.get("order-grid").children;
  assert.equal(cards.length, 10, "10 order cards must still render if WebGL fails");
  assert.ok(
    elMap.has("btn-mode-artisan") && elMap.has("btn-start-tutorial"),
    "Title mode switcher must still exist if WebGL fails"
  );
  assert.equal(
    elMap.get("dev-entry-box").classList.contains("hidden"),
    false,
    "#dev-entry-box must still be visible on localhost if WebGL fails"
  );
});

test("Booting on production hostname renders all 10 order cards and hides #dev-entry-box", () => {
  const { elMap } = runAppBoot("asobe-silkscreen-sim.workers.dev");
  assert.equal(elMap.get("order-grid").children.length, 10, "10 order cards must be rendered in production");
  assert.equal(
    elMap.get("dev-entry-box").classList.contains("hidden"),
    true,
    "#dev-entry-box must remain hidden in production"
  );
});

test("Spec-DSL specs/title-entry.spec.json exists and declares 10 required orders", () => {
  const spec = JSON.parse(fs.readFileSync(SPEC_PATH, "utf8"));
  assert.equal(spec.id, "title-entry");
  assert.deepEqual(spec.types.OrderId.values, REQUIRED_ORDER_IDS);
});

test("Regression: keycapIcons.js never converts numeric counts like (1)/(2) on filter chips or non-shortcut buttons", async () => {
  const { hydrateKeycaps } = await import("../public/js/components/keycapIcons.js");
  function makeMockNode(tag, { id = "", classes = [], text = "", inShortcutScope = false, noKeycap = false } = {}) {
    const childNodes = [];
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      id,
      classList: { contains: (c) => classes.includes(c) },
      childNodes,
      dataset: {},
      attributes: {},
      setAttribute(k, v) {
        this.attributes[k] = v;
      },
      matches: () => true,
      querySelectorAll: () => [],
      querySelector: () => null,
      closest: (sel) => {
        if (noKeycap && sel.includes("data-no-keycap")) return el;
        if (classes.includes("order-filter-chip") && sel.includes(".order-filter-chip")) return el;
        if (inShortcutScope && sel.includes("#tool-switch-bar")) return el;
        return null;
      },
      replaceChild(frag, oldNode) {
        const idx = childNodes.indexOf(oldNode);
        if (idx >= 0) childNodes.splice(idx, 1, ...frag.children);
      },
      appendChild(n) {
        childNodes.push(n);
        return n;
      },
    };
    if (text) childNodes.push({ nodeType: 3, nodeValue: text, parentNode: el });
    return el;
  }

  const prevDoc = globalThis.document;
  globalThis.document = {
    createDocumentFragment() {
      const f = {
        isFragment: true,
        children: [],
        appendChild(c) {
          if (c?.isFragment) this.children.push(...c.children);
          else this.children.push(c);
          return c;
        },
      };
      return f;
    },
    createTextNode(t) {
      return { nodeType: 3, nodeValue: t };
    },
    createElement(tag) {
      return makeMockNode(tag);
    },
  };
  try {
    const filterChip = makeMockNode("button", { classes: ["order-filter-chip"], text: "トート (2)", noKeycap: true });
    const genericCountBtn = makeMockNode("button", { text: "エプロン (1)" });
    const toolShortcutBtn = makeMockNode("button", { id: "ts-pd-touch", text: "手で確認 (1)", inShortcutScope: true });
    const flipShortcutBtn = makeMockNode("button", { id: "btn-reg-side-flip", text: "⇅ 版の上下を反転 (R)" });

    hydrateKeycaps(filterChip);
    hydrateKeycaps(genericCountBtn);
    hydrateKeycaps(toolShortcutBtn);
    hydrateKeycaps(flipShortcutBtn);

    assert.equal(filterChip.childNodes.length, 1);
    assert.equal(filterChip.childNodes[0].nodeValue, "トート (2)");
    assert.equal(genericCountBtn.childNodes.length, 1);
    assert.equal(genericCountBtn.childNodes[0].nodeValue, "エプロン (1)");
    assert.ok(
      toolShortcutBtn.childNodes.some((n) => n.tagName === "KBD" && n.dataset.kbdKey === "1"),
      "In-game shortcut button inside #tool-switch-bar must still render 3D keycap for (1)"
    );
    assert.ok(
      flipShortcutBtn.childNodes.some((n) => n.tagName === "KBD" && n.dataset.kbdKey === "r"),
      "Shortcut button with (R) must render 3D keycap for R"
    );
  } finally {
    globalThis.document = prevDoc;
  }
});
