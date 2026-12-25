/**
 * Local-only DEV Test Toolbar & Stage Jumper (never shown in production).
 * Extracted from app.js to keep core orchestration lean.
 */
import {
  ART_SIZE,
  drawDesignMotif,
  drawCenterRegistrationMarks,
  buildPrintableStencil,
} from "./artwork.js";
import { ORDERS } from "./orders.js";
import { DTF_DEV_ORDERS, isDtfOrder } from "./dtfRules.js";
import { DEV_STAGES_DTF, createDtfTestController } from "./stages/dtfController.js";

export { DEV_STAGES_DTF };

export const DEV_STAGES = [
  { label: "1.見積り", step: "quote" },
  { label: "2.PCベクター", step: "vector" },
  { label: "3-1.22.5cm印", step: "emulsion", sub: "mark" },
  { label: "3-2.フィルム貼", step: "emulsion", sub: "tape" },
  { label: "4.UV露光", step: "exposure" },
  { label: "5-1.現像", step: "washout", sub: "rub" },
  { label: "5-2.版ドライヤー", step: "washout", sub: "dry" },
  { label: "5-3.2回目露光", step: "washout", sub: "post_expose" },
  { label: "5-4.マスキング", step: "washout", sub: "mask" },
  { label: "6-1.トンボ合", step: "print", sub: "reg" },
  { label: "6-2.スプレー糊", step: "print", sub: "glue" },
  { label: "6-3.生地＆曲尺", step: "print", sub: "fabric" },
  { label: "6-4.インク", step: "print", sub: "ink" },
  { label: "6-5.スキージ", step: "print", sub: "squeegee" },
  { label: "6-6.乾燥機", step: "print", sub: "dry" },
  { label: "6-7.量産ライン", step: "print", sub: "mass_production" },
  { label: "6-8.納品梱包", step: "print", sub: "pack" },
  { label: "7-1.インク回収", step: "cleanup", sub: "scrape" },
  { label: "7-2.雑巾版洗", step: "cleanup", sub: "wash" },
  { label: "7-3.乾燥収納", step: "cleanup", sub: "tidy" },
  { label: "8.納品", step: "result" },
];

export function createDevTools(deps) {
  const {
    isLocalDev,
    game,
    studio,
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
    onDevTestActiveChange,
    openStudioManager,
    openDevStaffWatch,
    getEconomy,
    setEconomy,
    onDevAppearanceChange,
    getStudioAppearance,
    dtfCtrl: injectedDtfCtrl,
  } = deps;

  const devEntryBox = document.getElementById("dev-entry-box");
  const devBar = document.getElementById("dev-bar");
  const devOrderSelect = document.getElementById("dev-order-select");
  const devLotSelect = document.getElementById("dev-lot-select");
  const devScaleSelect = document.getElementById("dev-scale-select");
  const devStageBtns = document.getElementById("dev-stage-btns");
  const devBtnModeSilk = document.getElementById("dev-btn-mode-silk");
  const devBtnModeDtf = document.getElementById("dev-btn-mode-dtf");
  const dtfOrders = typeof DTF_DEV_ORDERS !== "undefined" ? DTF_DEV_ORDERS : [];
  const checkIsDtf = typeof isDtfOrder === "function" ? isDtfOrder : () => false;
  const dtfStagesList = typeof DEV_STAGES_DTF !== "undefined" ? DEV_STAGES_DTF : [];
  const allDevOrders = [...ORDERS, ...dtfOrders];
  let activeDevMethod = "silkscreen";

  const dtfCtrl =
    injectedDtfCtrl ||
    (typeof createDtfTestController === "function"
      ? createDtfTestController({
          game,
          studio,
          showTitleOverlay,
          setGuideHidden,
          onStepChange: (dtfStep) => {
            devStageBtns?.querySelectorAll(".dev-stage-btn").forEach((b) => {
              b.classList.toggle("active", b.dataset.step === dtfStep);
            });
          },
        })
      : { startDtfOrder() {}, jumpToDtfStep() {}, triggerDtfTrouble() {}, cleanup() {} });

  function getSelectedDevOrder() {
    const val = devOrderSelect?.value;
    if (val) {
      const byId = allDevOrders.find((o) => o.id === val);
      if (byId) return byId;
      const byIdx = allDevOrders[Number(val)];
      if (byIdx) return byIdx;
    }
    return activeDevMethod === "dtf" ? dtfOrders[0] || ORDERS[0] : ORDERS[0];
  }

  function syncDevMethodButtons() {
    if (devBtnModeSilk) {
      devBtnModeSilk.className = `btn btn-sm ${activeDevMethod === "silkscreen" ? "btn-primary" : "btn-ghost"}`;
    }
    if (devBtnModeDtf) {
      devBtnModeDtf.className = `btn btn-sm ${activeDevMethod === "dtf" ? "btn-uv" : "btn-ghost"}`;
    }
  }

  function populateDevOrderSelect(method, preferredOrderId = null) {
    activeDevMethod = method === "dtf" ? "dtf" : "silkscreen";
    syncDevMethodButtons();
    if (!devOrderSelect) return;
    const list = activeDevMethod === "dtf" ? dtfOrders : ORDERS;
    devOrderSelect.innerHTML = "";
    list.forEach((o) => {
      const opt = document.createElement("option");
      opt.value = o.id;
      opt.textContent = checkIsDtf(o)
        ? `[🧪DTF TEST] ${o.clientAvatar} ${o.title} (${o.inkTypeLabel})`
        : `${o.clientAvatar} ${o.title} (${o.inkTypeLabel})`;
      devOrderSelect.appendChild(opt);
    });
    const fallbackId = activeDevMethod === "dtf" ? "order-dtf-photo" : "order-coffee";
    const targetId =
      (preferredOrderId && list.some((o) => o.id === preferredOrderId) && preferredOrderId) ||
      (list.some((o) => o.id === fallbackId) ? fallbackId : list[0]?.id || "");
    devOrderSelect.value = targetId;
  }

  function getSelectedDevLot() {
    const val = Number(devLotSelect?.value);
    return Number.isFinite(val) && val >= 2 ? val : 2;
  }

  function launchSelectedDevOrder() {
    const order = getSelectedDevOrder();
    const lotSize = getSelectedDevLot();
    renderDevStageButtons(order);
    devBar?.classList.remove("hidden");
    if (checkIsDtf(order)) {
      cleanupActiveStage();
      game.lotSize = lotSize;
      dtfCtrl.startDtfOrder(order, "dtf_quote");
      return;
    }
    dtfCtrl.cleanup();
    const curStep = String(game.step || "").startsWith("dtf_") ? "quote" : game.step || "quote";
    const curSub = curStep === "print" ? game.printSubstep : curStep === "cleanup" ? game.cleanupSubstep : null;
    startOrder(order, false, lotSize);
    jumpToDevStage(curStep, curSub);
  }

  function renderDevStageButtons(order) {
    if (!devStageBtns) return;
    const isDtf = checkIsDtf(order);
    const stages = isDtf ? dtfStagesList : DEV_STAGES;
    devStageBtns.innerHTML = "";
    stages.forEach((st) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "dev-stage-btn";
      b.textContent = st.label;
      b.dataset.step = st.step;
      if (st.sub) b.dataset.sub = st.sub;
      b.addEventListener("click", () => jumpToDevStage(st.step, st.sub || null));
      devStageBtns.appendChild(b);
    });
    const clogBtn = document.getElementById("dev-trig-clog");
    const bleedBtn = document.getElementById("dev-trig-bleed");
    const fadedBtn = document.getElementById("dev-trig-faded");
    const allBtn = document.getElementById("dev-trig-all");
    if (clogBtn) clogBtn.textContent = isDtf ? "ノズル詰まり" : "版詰まり発生";
    if (bleedBtn) bleedBtn.textContent = isDtf ? "白フチはみ出し" : "はみ出し発生";
    if (fadedBtn) fadedBtn.textContent = isDtf ? "早剥離ミス" : "かすれ発生";
    if (allBtn) allBtn.textContent = isDtf ? "全DTFトラブル" : "全トラブル同時";
  }

  function seedDevPrerequisites(order, targetStep, targetSub) {
    const sharp = document.createElement("canvas");
    sharp.width = ART_SIZE;
    sharp.height = ART_SIZE;
    const sctx = sharp.getContext("2d");
    drawDesignMotif(sctx, order.designId, ART_SIZE);
    drawCenterRegistrationMarks(sctx, ART_SIZE);
    game.stencilCanvas = sharp;
    game.printableStencil = buildPrintableStencil(sharp);
    studio.updateFilmCanvas(sharp, true);

    if (!game.scores.quote) game.scores.quote = 90;
    if (!game.scores.vector) game.scores.vector = 100;
    if (!game.scores.emulsion) game.scores.emulsion = 92;
    if (!game.scores.exposure) game.scores.exposure = 95;
    if (!game.scores.washout) game.scores.washout = 96;
    if (!game.scores.print) game.scores.print = 90;
    if (!game.scores.cleanup) game.scores.cleanup = 94;
    if (!game.profit) game.profit = order.idealQuote - order.materialCost;

    if (targetStep === "print" || targetStep === "cleanup" || targetStep === "result") {
      studio.resetMeshTexture("coated");
      const mctx = studio.meshCanvas.getContext("2d");
      mctx.save();
      mctx.globalCompositeOperation = "destination-out";
      mctx.drawImage(game.stencilCanvas, 0, 0, ART_SIZE, ART_SIZE);
      mctx.restore();
      studio.refreshMeshTexture();
    }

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
    if (!isLocalDev) return;
    if (!game.order) {
      startOrder(ORDERS[0]);
    }
    if (checkIsDtf(game.order)) {
      cleanupActiveStage();
      const target = String(step || "").startsWith("dtf_") ? step : "dtf_quote";
      dtfCtrl.jumpToDtfStep(game.order, target);
      return;
    }
    dtfCtrl.cleanup();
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
      if (sub === "reg") {
        game.screenInverted180 = false;
        game.designBidirectionalSymmetry = null;
      } else {
        game.screenInverted180 = true;
      }
      studio.setScreenRegOffset(game.screenRegX, game.screenRegY);
      syncPressPlateOrientation?.();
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
      if (sub === "dry") {
        game.activeInkHex = game.order.inkColor;
        studio.setActiveInkColor(game.activeInkHex);
        game.printIssues = { faded: false, clog: false, bleed: false };
        studio.setScreenArmDown(false);
        redrawGarmentWithIssues?.();
      }
      if (sub === "mass_production") {
        let lot = getSelectedDevLot();
        if (lot < 10) {
          lot = 30;
          if (devLotSelect) devLotSelect.value = "30";
        }
        game.lotSize = lot;
        game.massProductionDone = false;
        game.lotSettlement = null;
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

    devStageBtns?.querySelectorAll(".dev-stage-btn").forEach((b) => {
      const match = b.dataset.step === step && (b.dataset.sub || "") === (sub || "");
      b.classList.toggle("active", match);
    });
  }

  function initLocalDevTools() {
    if (!isLocalDev) return;
    devEntryBox?.classList.remove("hidden");

    populateDevOrderSelect("silkscreen", "order-coffee");
    renderDevStageButtons(ORDERS[0]);

    devBtnModeSilk?.addEventListener("click", () => {
      populateDevOrderSelect("silkscreen", "order-coffee");
      const order = getSelectedDevOrder();
      renderDevStageButtons(order);
      devBar?.classList.remove("hidden");
      dtfCtrl.cleanup();
      startOrder(order, false, getSelectedDevLot());
      jumpToDevStage("quote");
    });

    devBtnModeDtf?.addEventListener("click", () => {
      populateDevOrderSelect("dtf", "order-dtf-photo");
      const order = getSelectedDevOrder();
      renderDevStageButtons(order);
      devBar?.classList.remove("hidden");
      cleanupActiveStage();
      game.lotSize = getSelectedDevLot();
      dtfCtrl.startDtfOrder(order, "dtf_quote");
    });

    devOrderSelect?.addEventListener("change", () => {
      launchSelectedDevOrder();
    });

    devLotSelect?.addEventListener("change", () => {
      const lot = getSelectedDevLot();
      game.lotSize = lot;
      game.massProductionDone = false;
      game.lotSettlement = null;
      if (game.step === "print" && game.printSubstep === "mass_production") {
        if (lot >= 10) {
          jumpToDevStage("print", "mass_production");
        } else {
          jumpToDevStage("print", "pack");
        }
      }
    });

    if (devScaleSelect && typeof getEconomy === "function") {
      const curEco = getEconomy();
      if (curEco?.scaleLevel) devScaleSelect.value = String(curEco.scaleLevel);
      devScaleSelect.addEventListener("change", () => {
        const nextLv = Math.max(1, Math.min(5, Number(devScaleSelect.value) || 1));
        const eco = getEconomy();
        if (!eco) return;
        setEconomy?.({ ...eco, scaleLevel: nextLv });
        if (game.step === "print" && game.printSubstep === "mass_production") {
          jumpToDevStage("print", "mass_production");
        }
      });
    }

    document.getElementById("btn-open-dev-test")?.addEventListener("click", () => {
      onDevTestActiveChange(true);
      populateDevOrderSelect("silkscreen", "order-coffee");
      const order = getSelectedDevOrder();
      renderDevStageButtons(order);
      syncDevAppearanceControls();
      devBar?.classList.remove("hidden");
      dtfCtrl.cleanup();
      startOrder(order, false, getSelectedDevLot());
      jumpToDevStage("quote");
    });

    document.getElementById("btn-open-dev-test-dtf")?.addEventListener("click", () => {
      onDevTestActiveChange(true);
      populateDevOrderSelect("dtf", "order-dtf-photo");
      const order = getSelectedDevOrder();
      renderDevStageButtons(order);
      syncDevAppearanceControls();
      devBar?.classList.remove("hidden");
      cleanupActiveStage();
      game.lotSize = getSelectedDevLot();
      dtfCtrl.startDtfOrder(order, "dtf_quote");
    });

    const devThemeSelect = document.getElementById("dev-theme-select");
    const devBtnDecorToggle = document.getElementById("dev-btn-decor-toggle");
    let devDecorAllOn = false;

    const syncDevAppearanceControls = () => {
      const cur = typeof getStudioAppearance === "function" ? getStudioAppearance() : null;
      if (devThemeSelect && cur?.theme) {
        devThemeSelect.value = cur.theme;
      }
      devDecorAllOn = Boolean(cur?.enabledDecor?.length);
      if (devBtnDecorToggle) {
        devBtnDecorToggle.textContent = devDecorAllOn ? "🪴 装飾: ON (全6種)" : "🪴 装飾: OFF";
        devBtnDecorToggle.className = `btn btn-sm ${devDecorAllOn ? "btn-ok" : "btn-ghost"}`;
      }
    };
    syncDevAppearanceControls();

    devThemeSelect?.addEventListener("change", () => {
      onDevAppearanceChange?.({
        theme: devThemeSelect.value,
        allDecor: devDecorAllOn,
      });
    });

    devBtnDecorToggle?.addEventListener("click", () => {
      devDecorAllOn = !devDecorAllOn;
      devBtnDecorToggle.textContent = devDecorAllOn ? "🪴 装飾: ON (全6種)" : "🪴 装飾: OFF";
      devBtnDecorToggle.className = `btn btn-sm ${devDecorAllOn ? "btn-ok" : "btn-ghost"}`;
      onDevAppearanceChange?.({
        theme: devThemeSelect?.value || "garage",
        allDecor: devDecorAllOn,
      });
    });

    document.getElementById("btn-open-dev-decor")?.addEventListener("click", () => {
      openStudioManager?.("decor");
    });

    document.getElementById("dev-btn-decor")?.addEventListener("click", () => {
      openStudioManager?.("decor");
    });

    document.getElementById("dev-btn-staff-watch")?.addEventListener("click", () => {
      const order = getSelectedDevOrder();
      const lot = Math.max(10, getSelectedDevLot());
      openDevStaffWatch?.(order, lot);
    });

    document.getElementById("dev-btn-reset")?.addEventListener("click", () => {
      const order = getSelectedDevOrder();
      renderDevStageButtons(order);
      devBar?.classList.remove("hidden");
      if (checkIsDtf(order)) {
        const curDtfStep = String(game.step || "").startsWith("dtf_") ? game.step : "dtf_quote";
        cleanupActiveStage();
        dtfCtrl.resetDtfProgress?.(order, curDtfStep);
        return;
      }
      dtfCtrl.cleanup();
      const curStep = String(game.step || "").startsWith("dtf_") ? "quote" : game.step || "quote";
      const curSub = curStep === "print" ? game.printSubstep : curStep === "cleanup" ? game.cleanupSubstep : null;
      startOrder(order, false, getSelectedDevLot());
      jumpToDevStage(curStep, curSub);
    });

    document.getElementById("dev-btn-exit")?.addEventListener("click", () => {
      dtfCtrl.cleanup();
      onDevTestActiveChange(false);
      devBar?.classList.add("hidden");
      showTitleOverlay();
    });

    function triggerDevPrintTrouble({ clog = false, bleed = false, faded = false }) {
      if (checkIsDtf(game.order)) {
        dtfCtrl.triggerDtfTrouble(game.order, {
          nozzle: clog,
          bleed,
          earlyPeel: faded,
        });
        return;
      }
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

  return {
    jumpToDevStage,
    initLocalDevTools,
    cleanupDtf: () => dtfCtrl.cleanup(),
  };
}
