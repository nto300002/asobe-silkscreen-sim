/**
 * DTF (Direct to Film) Print — Self-Contained DEV Test Mode Controller.
 * Runs all 7 DTF steps cleanly inside the existing stage panel + dynamic
 * gang-sheet puzzle modal, without modifying production silkscreen files.
 */
import {
  detectCanvasHorizontalSymmetry,
  evaluateDtfRipSettings,
  evaluateDtfPrintPrep,
  evaluateDtfPressPeel,
  evaluateDtfCleanup,
  computeDtfFinalScore,
  drawDtfFullColorArtwork,
} from "../dtfRules.js";
import { evaluateQuote, computeQuoteAssessmentProfile } from "../orders.js";
import { createDtfTempTimerDials } from "../components/dtfTempTimerDials.js";

export const DEV_STAGES_DTF = [
  { label: "1.DTF見積", step: "dtf_quote" },
  { label: "2.印刷データ確認", step: "dtf_rip" },
  { label: "3.DTF出力", step: "dtf_print" },
  { label: "4.パウダー", step: "dtf_powder" },
  { label: "5.キュア乾燥", step: "dtf_cure" },
  { label: "6.プレス＆ピール", step: "dtf_press" },
  { label: "7.梱包", step: "dtf_pack" },
  { label: "8.メンテ", step: "dtf_maint" },
  { label: "9.納品・査定", step: "dtf_result" },
];

function ensureDtfStyles() {
  if (typeof document === "undefined" || !document.head || document.getElementById("dtf-test-styles")) return;
  const style = document.createElement("style");
  style.id = "dtf-test-styles";
  style.textContent = `
    .dtf-badge { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:800; background:rgba(56,189,248,0.18); color:#7dd3fc; border:1px solid rgba(56,189,248,0.45); }
    .dtf-q-tip { display:inline-flex; align-items:center; justify-content:center; width:15px; height:15px; border-radius:50%; background:rgba(148,163,184,0.22); color:#cbd5e1; font-size:10px; font-weight:800; cursor:help; margin-left:4px; }
    .dtf-check-row { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:5px 7px; border-radius:8px; background:rgba(15,23,42,0.55); border:1px solid transparent; }
    .dtf-check-row.is-warn { border-color:rgba(250,204,21,0.6); background:rgba(250,204,21,0.09); }
    .dtf-body-dot { display:inline-block; width:12px; height:12px; border-radius:50%; border:1px solid rgba(255,255,255,0.6); vertical-align:middle; margin-right:4px; }
    .dtf-row { display:flex; align-items:center; justify-content:space-between; gap:8px; }
    .dtf-preview-box { width:100%; border-radius:10px; border:1px solid rgba(148,163,184,0.25); background:#0b1220; padding:8px; display:flex; flex-direction:column; align-items:center; gap:6px; }
    .dtf-temp-meter { height:12px; border-radius:999px; background:#1e293b; overflow:hidden; border:1px solid rgba(255,255,255,0.12); }
    .dtf-temp-fill { height:100%; transition:width 0.12s linear; }
    .dtf-warn { color:#fca5a5; font-size:12px; font-weight:700; }
    .dtf-ok { color:#86efac; font-size:12px; font-weight:700; }
    .dtf-noguide-hud { position:fixed; left:50%; bottom:74px; transform:translateX(-50%); z-index:38; width:min(560px, calc(100vw - 32px)); background:rgba(15,23,42,0.93); backdrop-filter:blur(8px); border:1.5px solid rgba(56,189,248,0.55); border-radius:14px; padding:10px 14px; box-shadow:0 14px 40px rgba(0,0,0,0.65), 0 0 18px rgba(56,189,248,0.18); display:flex; flex-direction:column; gap:8px; color:#f8fafc; pointer-events:auto; }
    .dtf-noguide-hud.hidden { display:none !important; }
    .dtf-ng-head { display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:12.5px; font-weight:800; color:#e0f2fe; }
    .dtf-ng-actions { display:flex; align-items:center; flex-wrap:wrap; gap:6px; }
    .dtf-ng-pill { font-size:11.5px; font-weight:700; padding:3px 9px; border-radius:999px; background:rgba(30,41,59,0.9); border:1px solid rgba(148,163,184,0.3); color:#fde68a; }
    .dtf-float-preview { position:fixed; right:16px; top:var(--topbar-offset, 104px); z-index:38; width:218px; background:rgba(15,23,42,0.93); backdrop-filter:blur(8px); border:1.5px solid rgba(56,189,248,0.5); border-radius:14px; padding:10px; box-shadow:0 14px 40px rgba(0,0,0,0.65); display:flex; flex-direction:column; align-items:center; gap:6px; color:#f8fafc; pointer-events:none; }
    .dtf-float-preview.hidden { display:none !important; }
  `;
  document.head.appendChild(style);
}

export function createDtfTestController({ game, studio, showTitleOverlay, setGuideHidden, onStepChange, onOpenCraftGuide }) {
  ensureDtfStyles();

  let state = null;
  let coolTimerId = null;
  let pressAnimTimerId = null;
  let printAnimTimerId = null;
  let noGuideHudEl = null;
  let floatPreviewEl = null;
  let panelClassObserver = null;
  let canvasPointerDownHandler = null;
  let canvasPointerMoveHandler = null;
  let canvasPointerUpHandler = null;
  let outlineKeyHandler = null;
  let pressDrag = null;

  const centerDials = createDtfTempTimerDials({
    onTempChange(val) {
      if (!state) return;
      if (state.step === "dtf_cure") {
        state.cureTemp = val;
        const pVal = document.getElementById("dtf-cure-t-val");
        const pInp = document.getElementById("dtf-cure-temp");
        const ngPill = document.getElementById("dtf-ng-cure-pill");
        if (pVal) pVal.textContent = `${val}℃`;
        if (pInp) pInp.value = String(val);
        if (ngPill) ngPill.textContent = `🌡 ${state.cureTemp}℃ / ⏱ ${state.cureSec}秒`;
        studio?.setDtfLineState?.({ cureTemp: state.cureTemp, cureSec: state.cureSec });
      } else if (state.step === "dtf_press" && !state.mainPressed) {
        state.pressTemp = val;
        const pVal = document.getElementById("dtf-p-temp-val");
        const pInp = document.getElementById("dtf-p-temp");
        const ngPill = document.getElementById("dtf-ng-press-pill");
        if (pVal) pVal.textContent = `${val}℃`;
        if (pInp) pInp.value = String(val);
        if (ngPill) ngPill.textContent = `🌡 ${state.pressTemp}℃ / ⏱ ${state.pressSec}秒`;
      }
    },
    onSecChange(val) {
      if (!state) return;
      if (state.step === "dtf_cure") {
        state.cureSec = val;
        const pVal = document.getElementById("dtf-cure-s-val");
        const pInp = document.getElementById("dtf-cure-sec");
        const ngPill = document.getElementById("dtf-ng-cure-pill");
        if (pVal) pVal.textContent = `${val}秒`;
        if (pInp) pInp.value = String(val);
        if (ngPill) ngPill.textContent = `🌡 ${state.cureTemp}℃ / ⏱ ${state.cureSec}秒`;
        studio?.setDtfLineState?.({ cureTemp: state.cureTemp, cureSec: state.cureSec });
      } else if (state.step === "dtf_press" && !state.mainPressed) {
        state.pressSec = val;
        const pVal = document.getElementById("dtf-p-sec-val");
        const pInp = document.getElementById("dtf-p-sec");
        const ngPill = document.getElementById("dtf-ng-press-pill");
        if (pVal) pVal.textContent = `${val}秒`;
        if (pInp) pInp.value = String(val);
        if (ngPill) ngPill.textContent = `🌡 ${state.pressTemp}℃ / ⏱ ${state.pressSec}秒`;
      }
    },
    onOutsideDismiss() {
      if (!state || state.step !== "dtf_press") return;
      state.pressDialsCollapsed = true;
      renderDtfNoGuideHud();
    },
  });

  function getActiveDtf3dTargetKey() {
    if (!state) return null;
    if (state.step === "dtf_press") {
      return state.pressOutlineVisible ? "heatpress" : null;
    }
    if (state.outlineEnabled === false) return null;
    if (state.step === "dtf_print") {
      return state.whiteStirPct < 100 ? "dtf_bottle" : "dtf_printer";
    }
    if (state.step === "dtf_powder") {
      return state.powderPct < 100 ? "dtf_hopper" : "dtf_shaker";
    }
    if (state.step === "dtf_cure") return "dtf_oven";
    if (state.step === "dtf_pack") {
      const pk = state.packState;
      if (pk?.mode === "hanger") return pk.hungCount >= 2 ? null : "hanger";
      // Hide white outline once item is placed inside the cardboard box!
      if (pk?.boxed) return null;
      return pk && !pk.bagOpened ? "opp_bag" : "pack_item";
    }
    if (state.step === "dtf_maint") {
      return !state.powderRecovered ? "dtf_shaker" : "dtf_printer";
    }
    return null;
  }

  function isHitMatchingCurrentStep(hitKey) {
    if (!hitKey || !state) return false;
    if (state.step === "dtf_print") {
      return state.whiteStirPct < 100 ? hitKey === "bottle" : hitKey === "printer";
    }
    if (state.step === "dtf_powder") {
      return hitKey === "hopper" || hitKey === "shaker";
    }
    if (state.step === "dtf_cure") return hitKey === "oven";
    if (state.step === "dtf_press") return hitKey === "heatpress";
    if (state.step === "dtf_maint") {
      return !state.powderRecovered ? hitKey === "hopper" || hitKey === "shaker" : hitKey === "printer";
    }
    return false;
  }

  function handleDtf3dObjectClick(hitKey) {
    if (!state || !hitKey) return;
    if (state.step === "dtf_print") {
      if (state.whiteStirPct < 100 && hitKey === "bottle") {
        triggerPanelBtn("dtf-btn-stir");
      } else if (state.whiteStirPct >= 100 && hitKey === "printer") {
        if (!state.nozzleChecked) triggerPanelBtn("dtf-btn-nozzle");
        else if (state.nozzleClogged) triggerPanelBtn("dtf-btn-clean");
        else triggerPanelBtn("dtf-btn-run-print");
      }
      return;
    }
    if (state.step === "dtf_powder" && (hitKey === "hopper" || hitKey === "shaker")) {
      if (state.powderPct < 100) triggerPanelBtn("dtf-btn-scatter");
      else if (!state.shakeCleaned) triggerPanelBtn("dtf-btn-shake");
      else triggerPanelBtn("dtf-to-cure");
      return;
    }
    if (state.step === "dtf_cure" && hitKey === "oven") {
      triggerPanelBtn("dtf-btn-cure");
      return;
    }
    if (state.step === "dtf_press" && hitKey === "heatpress") {
      if (!state.preheated) triggerPanelBtn("dtf-btn-preheat");
      else if (!state.mainPressed) triggerPanelBtn("dtf-btn-main-press");
      else if (!state.peeled) {
        if (state.surfaceTemp > 45 && !state.fanOn) triggerPanelBtn("dtf-btn-fan");
        else if (state.surfaceTemp <= 45) triggerPanelBtn("dtf-btn-peel");
      }
      else if (!state.secondPressDone && state.order?.dtfSpec?.secondPressRecommended) triggerPanelBtn("dtf-btn-2nd");
      else triggerPanelBtn("dtf-to-result");
      return;
    }
    if (state.step === "dtf_maint") {
      if (!state.powderRecovered && (hitKey === "hopper" || hitKey === "shaker")) {
        triggerPanelBtn("dtf-m-recover");
      } else if (state.powderRecovered && !state.headCapped && hitKey === "printer") {
        triggerPanelBtn("dtf-m-cap");
      } else if (state.powderRecovered && state.headCapped) {
        triggerPanelBtn("dtf-maint-to-result");
      }
    }
  }

  function startCanvasInteraction() {
    const dom = studio?.renderer?.domElement;
    if (!dom || canvasPointerDownHandler) return;
    canvasPointerDownHandler = (e) => {
      if (!state || game.order?.printMethod !== "dtf") return;
      const titleOverlay = document.getElementById("title-overlay");
      if (titleOverlay && !titleOverlay.classList.contains("hidden")) return;
      if (state.step === "dtf_pack") {
        const pk = state.packState;
        if (pk && pk.mode !== "hanger" && pk.slidIn && !pk.boxed) {
          // Step 4: Drag rightward toward the open cardboard box mouth to place item inside!
          e.preventDefault();
          e.stopPropagation();
          pressDrag = { mode: "pack_box", startX: e.clientX, startY: e.clientY, pointerId: e.pointerId, progress: 0 };
          dom.setPointerCapture?.(e.pointerId);
          dom.style.cursor = "grabbing";
          return;
        }
        e.stopPropagation();
        advanceDtfPackAction();
        return;
      }
      // STEP 6 Heat Press: drag handle downward to press, or drag across garment to peel PET film
      if (state.step === "dtf_press") {
        if (!state.mainPressed) {
          e.preventDefault();
          e.stopPropagation();
          pressDrag = { mode: "lever_main", startX: e.clientX, startY: e.clientY, pointerId: e.pointerId, progress: 0 };
          dom.setPointerCapture?.(e.pointerId);
          dom.style.cursor = "grabbing";
          return;
        }
        if (state.mainPressed && !state.peeled) {
          e.preventDefault();
          e.stopPropagation();
          pressDrag = { mode: "peel", startX: e.clientX, startY: e.clientY, pointerId: e.pointerId, progress: 0 };
          dom.setPointerCapture?.(e.pointerId);
          dom.style.cursor = "grabbing";
          return;
        }
        if (state.peeled && !state.secondPressDone) {
          e.preventDefault();
          e.stopPropagation();
          pressDrag = { mode: "lever_2nd", startX: e.clientX, startY: e.clientY, pointerId: e.pointerId, progress: 0 };
          dom.setPointerCapture?.(e.pointerId);
          dom.style.cursor = "grabbing";
          return;
        }
      }
      const hit = studio?.hitTestDtfObject?.(e.clientX, e.clientY);
      if (isHitMatchingCurrentStep(hit)) {
        e.stopPropagation();
        handleDtf3dObjectClick(hit);
      }
    };
    canvasPointerMoveHandler = (e) => {
      if (!state || game.order?.printMethod !== "dtf") return;
      if (pressDrag && state.step === "dtf_pack" && pressDrag.mode === "pack_box") {
        e.preventDefault();
        const dx = e.clientX - pressDrag.startX;
        const dy = e.clientY - pressDrag.startY;
        // Dragging rightward (or up-right) toward the open cardboard box mouth
        const pull = Math.max(dx, dx * 0.85 - dy * 0.45);
        const p = Math.max(0, Math.min(1, pull / 130));
        pressDrag.progress = p;
        studio?.setPackingBoxDrag?.(p);
        const statusEl = document.getElementById("dtf-ng-drag-status");
        if (statusEl) {
          statusEl.textContent = `📦 段ボール口へドラッグ中… ${Math.round(p * 100)}%`;
        }
        if (p >= 0.9) {
          dom.releasePointerCapture?.(pressDrag.pointerId);
          pressDrag = null;
          dom.style.cursor = "";
          advanceDtfPackAction("box");
        }
        return;
      }
      if (pressDrag && state.step === "dtf_press") {
        e.preventDefault();
        const dx = e.clientX - pressDrag.startX;
        const dy = e.clientY - pressDrag.startY;
        const statusEl = document.getElementById("dtf-ng-drag-status");
        if (pressDrag.mode === "lever_main" || pressDrag.mode === "lever_2nd") {
          const p = Math.max(0, Math.min(1, dy / 150));
          pressDrag.progress = p;
          studio?.setHeatPressState?.({ leverProgress: p });
          if (statusEl) {
            statusEl.textContent = `⬇ レバーを下にドラッグ… ${Math.round(p * 100)}%`;
          }
          if (p >= 0.92) {
            const doneMode = pressDrag.mode;
            dom.releasePointerCapture?.(pressDrag.pointerId);
            pressDrag = null;
            dom.style.cursor = "";
            studio?.setHeatPressState?.({ leverProgress: null });
            triggerPanelBtn(doneMode === "lever_main" ? "dtf-btn-main-press" : "dtf-btn-2nd");
          }
        } else if (pressDrag.mode === "peel") {
          // Pull toward the player camera (downward or diagonal down-left) with ~1.7x sensitivity (88px full peel)
          const pullDist = Math.max(dy, -dx * 0.6 + dy * 0.85);
          const p = Math.max(0, Math.min(1, pullDist / 88));
          pressDrag.progress = p;
          studio?.setHeatPressState?.({ peelProgress: Math.max(0.03, p) });
          if (statusEl) {
            statusEl.textContent = `✋ フィルムを手前へ引いて剥がす… ${Math.round(p * 100)}%`;
          }
          if (p >= 0.92) {
            dom.releasePointerCapture?.(pressDrag.pointerId);
            pressDrag = null;
            dom.style.cursor = "";
            triggerPanelBtn("dtf-btn-peel");
          }
        }
        return;
      }
      if (state.step === "dtf_pack") {
        const pk = state.packState;
        dom.style.cursor = pk && pk.mode !== "hanger" && pk.slidIn && !pk.boxed ? "grab" : "pointer";
        return;
      }
      if (state.step === "dtf_press") {
        dom.style.cursor = !state.peeled || !state.secondPressDone ? "grab" : "";
        return;
      }
      const hit = studio?.hitTestDtfObject?.(e.clientX, e.clientY);
      dom.style.cursor = isHitMatchingCurrentStep(hit) ? "pointer" : "";
    };
    canvasPointerUpHandler = (e) => {
      if (!pressDrag) return;
      const prevMode = pressDrag.mode;
      dom.releasePointerCapture?.(e.pointerId);
      pressDrag = null;
      dom.style.cursor = "";
      if (prevMode === "lever_main" || prevMode === "lever_2nd") {
        studio?.setHeatPressState?.({ leverProgress: null });
      } else if (prevMode === "peel" && state && !state.peeled) {
        studio?.setHeatPressState?.({ peelProgress: 0 });
      } else if (prevMode === "pack_box" && state && !state.packState?.boxed) {
        studio?.setPackingBoxDrag?.(null);
      }
      const statusEl = document.getElementById("dtf-ng-drag-status");
      if (statusEl) {
        statusEl.textContent =
          prevMode === "peel"
            ? "✋ 光る丸を手前へ引いて剥がす"
            : prevMode === "pack_box"
              ? "📦 右の段ボール口へドラッグしてしまう"
              : "⬇ 持ち手を下へドラッグして圧着";
      }
    };
    dom.addEventListener("pointerdown", canvasPointerDownHandler);
    dom.addEventListener("pointermove", canvasPointerMoveHandler);
    dom.addEventListener("pointerup", canvasPointerUpHandler);
    dom.addEventListener("pointercancel", canvasPointerUpHandler);

    if (!outlineKeyHandler && typeof window !== "undefined") {
      outlineKeyHandler = (e) => {
        if (!state || game.order?.printMethod !== "dtf") return;
        const tag = e.target?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if (e.key === "o" || e.key === "O") {
          e.preventDefault();
          if (state.step === "dtf_press") {
            state.pressOutlineVisible = !state.pressOutlineVisible;
          } else {
            state.outlineEnabled = state.outlineEnabled === false;
          }
          studio?.setTutorialHighlight?.(getActiveDtf3dTargetKey());
          renderDtfNoGuideHud();
        }
      };
      window.addEventListener("keydown", outlineKeyHandler);
    }
  }

  function stopCanvasInteraction() {
    const dom = studio?.renderer?.domElement;
    if (dom) {
      if (canvasPointerDownHandler) dom.removeEventListener("pointerdown", canvasPointerDownHandler);
      if (canvasPointerMoveHandler) dom.removeEventListener("pointermove", canvasPointerMoveHandler);
      if (canvasPointerUpHandler) {
        dom.removeEventListener("pointerup", canvasPointerUpHandler);
        dom.removeEventListener("pointercancel", canvasPointerUpHandler);
      }
      dom.style.cursor = "";
    }
    if (outlineKeyHandler && typeof window !== "undefined") {
      window.removeEventListener("keydown", outlineKeyHandler);
      outlineKeyHandler = null;
    }
    pressDrag = null;
    canvasPointerDownHandler = null;
    canvasPointerMoveHandler = null;
    canvasPointerUpHandler = null;
    studio?.setHeatPressState?.({ leverProgress: null, peelProgress: null, peelReady: false });
    studio?.setTutorialHighlight?.(null);
  }

  function ensureNoGuideHud() {
    if (typeof document === "undefined" || !document.body) return null;
    if (!noGuideHudEl) {
      noGuideHudEl = document.getElementById("dtf-noguide-hud");
      if (!noGuideHudEl) {
        noGuideHudEl = document.createElement("div");
        noGuideHudEl.id = "dtf-noguide-hud";
        noGuideHudEl.className = "dtf-noguide-hud hidden";
        noGuideHudEl.setAttribute("aria-live", "polite");
        document.body.appendChild(noGuideHudEl);
      }
    }
    return noGuideHudEl;
  }

  function hideNoGuideHud() {
    if (noGuideHudEl) noGuideHudEl.classList.add("hidden");
    if (floatPreviewEl) floatPreviewEl.classList.add("hidden");
    centerDials.hide();
  }

  function ensureFloatPreview() {
    if (typeof document === "undefined" || !document.body) return null;
    if (!floatPreviewEl) {
      floatPreviewEl = document.getElementById("dtf-floating-preview");
      if (!floatPreviewEl) {
        floatPreviewEl = document.createElement("div");
        floatPreviewEl.id = "dtf-floating-preview";
        floatPreviewEl.className = "dtf-float-preview hidden";
        document.body.appendChild(floatPreviewEl);
      }
    }
    return floatPreviewEl;
  }

  function drawPowderChamberPreview(canvas) {
    const pctx = canvas?.getContext?.("2d");
    if (!pctx || !state) return;
    const o = state.order;
    const W = canvas.width;
    const H = canvas.height;
    const frac = Math.max(0, Math.min(1, state.powderPct / 100));
    pctx.clearRect(0, 0, W, H);

    pctx.fillStyle = "#0b1120";
    pctx.fillRect(0, 0, W, H);
    pctx.fillStyle = "#475569";
    pctx.fillRect(30, 0, W - 60, 11);
    pctx.fillStyle = "#94a3b8";
    pctx.fillRect(46, 11, W - 92, 4);

    const fx = 20;
    const fy = 24;
    const fw = W - 40;
    const fh = H - 34;
    pctx.fillStyle = "#111827";
    pctx.fillRect(fx, fy, fw, fh);
    pctx.strokeStyle = state.shakeCleaned ? "#4ade80" : "rgba(56,189,248,0.55)";
    pctx.lineWidth = 1.5;
    pctx.strokeRect(fx, fy, fw, fh);

    const artSz = Math.min(82, fh - 12);
    const ax = Math.round((W - artSz) / 2);
    const ay = Math.round(fy + (fh - artSz) / 2);
    const artTmp = document.createElement("canvas");
    artTmp.width = artSz;
    artTmp.height = artSz;
    drawDtfFullColorArtwork(artTmp.getContext("2d"), o.designId, artSz, {
      mirrored: state.detectedSymmetric || Boolean(state.initiallyFlipped) === Boolean(state.mirrorOn),
    });
    pctx.drawImage(artTmp, ax, ay);

    if (frac < 1) {
      pctx.save();
      pctx.globalAlpha = (1 - frac) * 0.42;
      const sheen = pctx.createLinearGradient(ax, ay, ax + artSz, ay + artSz);
      sheen.addColorStop(0.25, "rgba(255,255,255,0)");
      sheen.addColorStop(0.45, "rgba(255,255,255,0.95)");
      sheen.addColorStop(0.58, "rgba(255,255,255,0)");
      pctx.fillStyle = sheen;
      pctx.fillRect(ax, ay, artSz, artSz);
      pctx.restore();
    }

    if (frac > 0) {
      pctx.fillStyle = `rgba(248, 250, 252, ${frac * 0.55})`;
      pctx.fillRect(ax + 7, ay + 7, artSz - 14, artSz - 14);

      const inkGrainCount = Math.round(frac * 150);
      pctx.fillStyle = "rgba(255, 255, 255, 0.92)";
      for (let i = 0; i < inkGrainCount; i++) {
        const gx = ax + 7 + ((i * 37) % Math.max(1, artSz - 14));
        const gy = ay + 7 + ((i * 53) % Math.max(1, artSz - 14));
        const gr = 1.1 + (i % 3) * 0.5;
        pctx.beginPath();
        pctx.arc(gx, gy, gr, 0, Math.PI * 2);
        pctx.fill();
      }

      if (frac < 1) {
        pctx.fillStyle = "rgba(248, 250, 252, 0.78)";
        for (let i = 0; i < 16; i++) {
          const dx = 48 + ((i * 29) % Math.max(1, W - 96));
          const dy = 16 + ((i * 19) % 22);
          pctx.fillRect(dx, dy, 2, 4);
        }
      }
    }

    if (frac > 0 && !state.shakeCleaned) {
      const marginCount = Math.round(frac * 44);
      pctx.fillStyle = "rgba(253, 224, 71, 0.9)";
      for (let i = 0; i < marginCount; i++) {
        const leftSide = i % 2 === 0;
        const leftSpan = Math.max(4, ax - fx - 10);
        const rightSpan = Math.max(4, fx + fw - (ax + artSz) - 10);
        const mx = leftSide ? fx + 5 + ((i * 13) % leftSpan) : ax + artSz + 5 + ((i * 17) % rightSpan);
        const my = fy + 5 + ((i * 23) % Math.max(4, fh - 10));
        pctx.beginPath();
        pctx.arc(mx, my, 1.5, 0, Math.PI * 2);
        pctx.fill();
      }
    }
  }

  function renderFloatingInternalPreview(visible) {
    const box = ensureFloatPreview();
    if (!box) return;
    if (!visible || !state) {
      box.classList.add("hidden");
      return;
    }
    const o = state.order;
    const step = state.step;
    if (step !== "dtf_powder") {
      box.classList.add("hidden");
      return;
    }

    const coated = state.powderPct >= 100;
    const cap =
      state.powderPct === 0
        ? "💧 未塗布（濡れツヤあり）"
        : !coated
          ? `❄ 散布中（${game.artisanMode ? "塗布中" : `${state.powderPct}%`}）`
          : !state.shakeCleaned
            ? "⚠ 余白に粉あり → シェイク！"
            : "✨ 余白クリーン・均一コート";
    box.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;width:100%;font-size:11px;color:#94a3b8;">
        <span>🔬 パウダー槽 内部プレビュー</span>
        <strong style="color:${state.shakeCleaned ? "#86efac" : coated ? "#fde047" : "#7dd3fc"};">${
          state.shakeCleaned ? "完了" : coated ? "シェイク" : game.artisanMode ? "散布中" : `${state.powderPct}%`
        }</strong>
      </div>
      <canvas id="dtf-float-preview-canvas" width="232" height="128" style="width:100%;border-radius:8px;background:#090d16;border:1px solid rgba(148,163,184,0.3);"></canvas>
      <span style="font-size:11px;font-weight:700;color:${state.shakeCleaned ? "#86efac" : coated ? "#fde047" : "#cbd5e1"};text-align:center;">${cap}</span>
    `;
    drawPowderChamberPreview(box.querySelector("#dtf-float-preview-canvas"));
    box.classList.remove("hidden");
  }

  function startPanelObserver() {
    if (panelClassObserver || typeof MutationObserver === "undefined") return;
    const panelWrap = getPanelWrap();
    if (!panelWrap) return;
    panelClassObserver = new MutationObserver(() => {
      renderDtfNoGuideHud();
    });
    panelClassObserver.observe(panelWrap, { attributes: true, attributeFilter: ["class"] });
  }

  function stopPanelObserver() {
    if (panelClassObserver) {
      panelClassObserver.disconnect();
      panelClassObserver = null;
    }
  }

  function triggerPanelBtn(id) {
    const panel = getPanel();
    const btn = panel?.querySelector(`#${id}`);
    if (btn && !btn.disabled) btn.click();
  }

  function renderDtfNoGuideHud() {
    const hud = ensureNoGuideHud();
    if (!hud) return;
    const titleOverlay = document.getElementById("title-overlay");
    const panelWrap = getPanelWrap();
    const inGame = Boolean(titleOverlay && titleOverlay.classList.contains("hidden"));
    const guideIsHidden = Boolean(game.guideHidden || (panelWrap && panelWrap.classList.contains("hidden")));
    const isDtfActive = Boolean(state && game.order?.printMethod === "dtf" && String(game.step || "").startsWith("dtf_"));

    if (!inGame || !guideIsHidden || !isDtfActive) {
      hud.classList.add("hidden");
      centerDials.hide();
      renderFloatingInternalPreview(false);
      if (!isDtfActive) studio?.setTutorialHighlight?.(null);
      return;
    }

    // Highlight the next clickable 3D object with a luminous white outline + show right-edge internal preview!
    studio?.setTutorialHighlight?.(getActiveDtf3dTargetKey());
    renderFloatingInternalPreview(true);

    // Center rotary temperature knob + clock timer UI for Cure Oven & Heat Press
    const o = state.order;
    const spec = o.dtfSpec;
    const step = state.step;
    if (step === "dtf_cure" && !state.cured) {
      centerDials.show({
        mode: "cure",
        hasRightPreview: false,
        temp: state.cureTemp,
        tempMin: 100,
        tempMax: 160,
        tempStep: 5,
        recTemp: spec.cureTemp,
        tempTol: 5,
        dangerTemp: null,
        sec: state.cureSec,
        secMin: 40,
        secMax: 110,
        secStep: 5,
        recSec: spec.cureSec,
        secTol: 10,
        artisanMode: Boolean(game.artisanMode),
      });
    } else if (step === "dtf_press" && !state.mainPressed && !state.pressDialsCollapsed) {
      centerDials.show({
        mode: "press",
        hasRightPreview: false,
        dismissOnOutsideClick: true,
        temp: state.pressTemp,
        tempMin: 120,
        tempMax: 175,
        tempStep: 5,
        recTemp: spec.pressTemp,
        tempTol: 5,
        dangerTemp: spec.sublimationBleedTemp || null,
        sec: state.pressSec,
        secMin: 8,
        secMax: 22,
        secStep: 1,
        recSec: spec.pressSec,
        secTol: 2,
        artisanMode: Boolean(game.artisanMode),
      });
    } else {
      centerDials.hide();
    }
    const isArtisan = Boolean(game.artisanMode);
    let guideText = "";
    let actionsHtml = "";

    if (step === "dtf_quote") {
      const total = state.unitPrice * o.quantity;
      guideText = "💬 製版代¥0！1枚あたり単価を調整してDTF見積もりを送信しよう";
      actionsHtml = `
        <button class="btn btn-ghost btn-sm" data-ng="q-minus" type="button">-¥100</button>
        <span class="dtf-ng-pill">単価 ¥${state.unitPrice.toLocaleString()} / 合計 ¥${total.toLocaleString()}</span>
        <button class="btn btn-ghost btn-sm" data-ng="q-plus" type="button">+¥100</button>
        <button class="btn btn-primary btn-sm" data-ng="click:dtf-q-submit" type="button">📩 見積もり送信</button>
      `;
    } else if (step === "dtf_rip") {
      guideText = "🔍 原本と印刷データを見比べて、向き（反転）・左右対称・白下地を確認しよう";
      actionsHtml = `
        <button class="btn ${state.mirrorOn ? "btn-ok" : "btn-ghost"} btn-sm" data-ng="rip-mirror" type="button">🔄 左右反転: ${state.mirrorOn ? "ON" : "OFF"}</button>
        <button class="btn ${state.symmetricChecked ? "btn-ok" : "btn-ghost"} btn-sm" data-ng="rip-sym" type="button">🪞 左右対称: ${state.symmetricChecked ? "ON" : "OFF"}</button>
        <button class="btn btn-ghost btn-sm" data-ng="rip-white" type="button">🎨 白下地: ${state.whiteUnderbase}%</button>
        <button class="btn btn-primary btn-sm" data-ng="click:dtf-rip-commit" type="button">🖨 確認完了・出力へ</button>
      `;
    } else if (step === "dtf_print") {
      const stirred = state.whiteStirPct >= 100;
      if (!stirred) {
        guideText = isArtisan
          ? "🫧 光っている白いボトルをクリックしてしっかり振ろう！"
          : `🫧 光っている白いボトルをクリックして100%まで振ろう！（現在 ${state.whiteStirPct}%）`;
        actionsHtml = `
          <span class="dtf-ng-pill">👆 3Dボトルをクリック（またはボタン）</span>
          <button class="btn btn-ghost btn-sm" data-ng="click:dtf-btn-stir" type="button">🫧 振る (+25%)</button>
        `;
      } else if (state.nozzleRunning) {
        guideText = isArtisan
          ? "🔍 ノズルチェックパターンを印刷中…（C・M・Y・K・白）"
          : `🔍 ノズルチェック印刷中… ${Math.round(state.nozzleProgress || 0)}%（C・M・Y・K・白 出力中）`;
        actionsHtml = `<span class="dtf-ng-pill" id="dtf-ng-print-prog">🖨 印刷中 ${Math.round(state.nozzleProgress || 0)}%</span>`;
      } else if (state.printRunning) {
        const p = Math.round(state.printProgress || 0);
        const phaseTxt = p < 55 ? "🎨 第1層 CMYK フルカラー印刷中…" : "⬜ 第2層 白インク下地 オーバープリント中…";
        guideText = isArtisan ? phaseTxt : `${phaseTxt} ${p}%`;
        actionsHtml = `<span class="dtf-ng-pill" id="dtf-ng-print-prog">🖨 2層出力中 ${p}%</span>`;
      } else if (!state.nozzleChecked || state.nozzleClogged) {
        guideText = state.nozzleClogged
          ? "⚠ ノズル欠けを検出！プリンターをクリックしてヘッドクリーニングを実行しよう"
          : "🔍 攪拌完了！プリンターをクリックしてノズルチェックを実行しよう";
        actionsHtml = `
          <button class="btn btn-ghost btn-sm" data-ng="click:dtf-btn-nozzle" type="button">🔍 ノズルチェック</button>
          ${state.nozzleClogged ? `<button class="btn btn-primary btn-sm" data-ng="click:dtf-btn-clean" type="button">🧼 クリーニング</button>` : ""}
          <button class="btn btn-primary btn-sm" data-ng="click:dtf-btn-run-print" type="button">🖨 2層出力</button>
        `;
      } else {
        guideText = state.printedFilm
          ? "✓ フィルム出力完了！プリンターをクリックしてパウダー工程へ進もう"
          : "🖨 プリンターをクリックして CMYK＋白 の2層フィルムを出力しよう";
        actionsHtml = `
          <button class="btn btn-primary btn-sm" data-ng="click:dtf-btn-run-print" type="button">
            ${state.printedFilm ? "➡ STEP 4 パウダーへ" : "🖨 2層フィルム出力"}
          </button>
        `;
      }
    } else if (step === "dtf_powder") {
      const coated = state.powderPct >= 100;
      if (!coated) {
        guideText = isArtisan
          ? "❄ 光っているパウダーホッパー／フィルムをクリックして粉を散布しよう！"
          : `❄ ホッパー／フィルムをクリックしてパウダーを100%まで散布しよう！（現在 ${state.powderPct}%）`;
        actionsHtml = `
          <span class="dtf-ng-pill">👆 3Dホッパーをクリック</span>
          <button class="btn btn-ghost btn-sm" data-ng="click:dtf-btn-scatter" type="button">❄ 散布 (+25%)</button>
        `;
      } else if (!state.shakeCleaned) {
        guideText = "👋 フィルム／振動バーをクリックして余白の余分な粉をシェイクで落とそう！";
        actionsHtml = `
          <button class="btn btn-primary btn-sm" data-ng="click:dtf-btn-shake" type="button">👋 シェイクして粉を落とす</button>
          <button class="btn btn-ghost btn-sm" data-ng="click:dtf-to-cure" type="button">🔥 キュア乾燥へ</button>
        `;
      } else {
        guideText = "✓ 余白クリーン！クリックしてオーブン（キュア乾燥）へ進もう";
        actionsHtml = `<button class="btn btn-primary btn-sm" data-ng="click:dtf-to-cure" type="button">🔥 STEP 5 キュア乾燥へ進む</button>`;
      }
    } else if (step === "dtf_cure") {
      guideText = state.cured
        ? "✨ オレンジピール状に溶融完了！オーブンをクリックしてヒートプレスへ"
        : `🔥 中央のつまみ・タイマーで合わせて加熱開始！（推奨 ${spec.cureTemp}℃ / ${spec.cureSec}秒）`;
      actionsHtml = state.cured
        ? `<button class="btn btn-primary btn-sm" data-ng="click:dtf-btn-cure" type="button">➡ STEP 6 プレス＆ピールへ</button>`
        : `
          <span class="dtf-ng-pill" id="dtf-ng-cure-pill">🌡 ${state.cureTemp}℃ / ⏱ ${state.cureSec}秒</span>
          <button class="btn btn-primary btn-sm" data-ng="click:dtf-btn-cure" type="button">🔥 キュア加熱を実行</button>
        `;
    } else if (step === "dtf_press") {
      if (!state.mainPressed) {
        guideText = spec.sublimationBleedTemp
          ? `⬇ 予熱後、温度を${spec.pressTemp}℃（${spec.sublimationBleedTemp}℃未満）に合わせ、持ち手を下へドラッグして圧着！`
          : `⬇ 予熱後、温度・タイマーを合わせ、プレス機の持ち手を下方向へドラッグして圧着！`;
        actionsHtml = `
          <button class="btn ${state.preheated ? "btn-ok" : "btn-ghost"} btn-sm" data-ng="click:dtf-btn-preheat" type="button">${state.preheated ? "✓ 予熱済" : "🔥 予熱(3秒)"}</button>
          ${
            state.pressDialsCollapsed
              ? `<button class="btn btn-uv btn-sm" data-ng="press-dials-open" type="button">⚙ ヒートプレス設定を開く (${state.pressTemp}℃ / ${state.pressSec}秒)</button>`
              : `<span class="dtf-ng-pill" id="dtf-ng-press-pill">🌡 ${state.pressTemp}℃ / ⏱ ${state.pressSec}秒</span>`
          }
          <span class="dtf-ng-pill" id="dtf-ng-drag-status" style="color:#7dd3fc;">⬇ 持ち手を下へドラッグして圧着</span>
        `;
      } else if (!state.peeled) {
        const ngCoolReady = state.surfaceTemp <= 45;
        guideText = "❄ 45℃以下まで冷却 → フィルム手前の光る丸を手前（下方向）へドラッグして剥がそう！";
        actionsHtml = `
          <span class="dtf-ng-pill" id="dtf-ng-temp" style="color:${ngCoolReady ? "#86efac" : "#fca5a5"};">表面 ${Math.round(state.surfaceTemp)}℃</span>
          <button class="btn ${state.fanOn ? "btn-ok" : !ngCoolReady ? "btn-primary" : "btn-ghost"} btn-sm" data-ng="click:dtf-btn-fan" type="button">🌀 冷却ファン ${state.fanOn ? "ON" : "OFF"}</button>
          <span class="dtf-ng-pill" id="dtf-ng-drag-status" style="color:${ngCoolReady ? "#86efac" : "#cbd5e1"};">${ngCoolReady ? "✋ 光る丸を手前へ引いて剥がす (OK!)" : "✋ 冷却後、光る丸を手前へ引く"}</span>
        `;
      } else {
        guideText = spec.secondPressRecommended
          ? "✨ 剥がし完了！持ち手を下へドラッグして仕上げ2度プレスを行ってから梱包へ進もう"
          : "✨ 剥がし完了！納品梱包工程へ進もう（持ち手下ドラッグで2度プレスも可）";
        actionsHtml = `
          ${
            state.secondPressDone
              ? `<span class="dtf-ng-pill" style="color:#86efac;">✓ 2度プレス済</span>`
              : `<span class="dtf-ng-pill" id="dtf-ng-drag-status" style="color:#c4b5fd;">⬇ 持ち手を下ドラッグで2度プレス</span>`
          }
          <button class="btn btn-primary btn-sm" data-ng="click:dtf-to-result" type="button">📦 STEP 7 納品梱包へ</button>
        `;
      }
    } else if (step === "dtf_pack") {
      const pk = state.packState || { mode: "pack", hungCount: 0 };
      const isHanger = pk.mode === "hanger";
      const packDone = isHanger ? pk.hungCount >= 2 : Boolean(pk.taped);
      if (packDone) {
        guideText = `✓ ${isHanger ? "ハンガー掛け" : "段ボール梱包"}完了！次はDTFメンテナンスへ進もう`;
        actionsHtml = `<button class="btn btn-primary btn-sm" data-ng="click:dtf-pack-to-maint" type="button">🧹 STEP 8 メンテナンスへ</button>`;
      } else if (isHanger) {
        guideText = `👕 3Dの衣類をクリックしてハンガーラックへ掛けよう（${pk.hungCount}/2着）`;
        actionsHtml = `<button class="btn btn-primary btn-sm" data-ng="click:dtf-pk-hang" type="button">👕 ハンガーに掛ける (${pk.hungCount}/2着)</button>`;
      } else if (pk.slidIn && !pk.boxed) {
        guideText = "📦 袋詰めした納品物を右の段ボール口へ向かってドラッグしてしまおう！";
        actionsHtml = `
          <span class="dtf-ng-pill" id="dtf-ng-drag-status" style="color:#7dd3fc;">📦 右の段ボール口へドラッグしてしまう</span>
          <button class="btn btn-ghost btn-sm" data-ng="pack-next" type="button">④ ボタンでしまう</button>
        `;
      } else {
        const nextLabel = !pk.bagOpened
          ? "① OPP袋の口を広げる"
          : !pk.folded
            ? "② 納品物を畳む"
            : !pk.slidIn
              ? "③ OPP袋に入れる"
              : "⑤ テープで封かん";
        guideText = `📦 3D梱包台をクリック（または下のボタン）で梱包を進めよう：${nextLabel}`;
        actionsHtml = `<button class="btn btn-primary btn-sm" data-ng="pack-next" type="button">${nextLabel}</button>`;
      }
    } else if (step === "dtf_maint") {
      if (!state.powderRecovered) {
        guideText = isArtisan
          ? "❄ 光っているシェイカーをクリックして余剰パウダーを回収しよう"
          : `❄ シェイカーをクリックして余剰パウダーを回収しよう（現在 ${state.powderRecoverPct}%）`;
        actionsHtml = `<button class="btn btn-primary btn-sm" data-ng="click:dtf-m-recover" type="button">❄ 余剰パウダー回収 (+25%)</button>`;
      } else if (state.cappingRunning) {
        guideText = `🔒 プリントヘッドをキャッピングステーションへ格納保護中… ${Math.round(state.cappingProgress || 0)}%`;
        actionsHtml = `<span class="dtf-ng-pill" id="dtf-ng-cap-prog">🔒 キャッピング中 ${Math.round(state.cappingProgress || 0)}%</span>`;
      } else if (!state.headCapped) {
        guideText = "🔒 パウダー回収完了！プリンターをクリックしてヘッドをキャッピング保護しよう";
        actionsHtml = `<button class="btn btn-primary btn-sm" data-ng="click:dtf-m-cap" type="button">🔒 ヘッドキャッピング実行</button>`;
      } else {
        guideText = "✓ DTFメンテナンス完了！最終納品・査定を確認しよう";
        actionsHtml = `<button class="btn btn-primary btn-sm" data-ng="click:dtf-maint-to-result" type="button">🏆 STEP 9 納品・査定へ</button>`;
      }
    } else if (step === "dtf_result") {
      guideText = "🏆 DTF納品・査定完了！";
      actionsHtml = `
        <button class="btn btn-primary btn-sm" data-ng="click:dtf-retry" type="button">↺ もう一度挑戦</button>
        <button class="btn btn-ghost btn-sm" data-ng="click:dtf-exit" type="button">タイトルへ戻る</button>
      `;
    }

    const outlineShown = step === "dtf_press" ? Boolean(state.pressOutlineVisible) : state.outlineEnabled !== false;
    hud.innerHTML = `
      <div class="dtf-ng-head">
        <span>${guideText}</span>
        <span style="font-size:10.5px;color:#94a3b8;white-space:nowrap;">O: 白枠${outlineShown ? "非表示" : "表示"} • H: 詳細ガイド</span>
      </div>
      <div class="dtf-ng-actions">${actionsHtml}</div>
    `;
    hud.classList.remove("hidden");

    hud.querySelectorAll("[data-ng]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.ng || "";
        if (act.startsWith("click:")) {
          triggerPanelBtn(act.slice(6));
          return;
        }
        if (act === "q-minus") { state.unitPrice = Math.max(500, state.unitPrice - 100); renderDtfQuote(); }
        else if (act === "q-plus") { state.unitPrice = Math.min(9000, state.unitPrice + 100); renderDtfQuote(); }
        else if (act === "rip-mirror") { state.mirrorOn = !state.mirrorOn; renderDtfRip(); }
        else if (act === "rip-sym") { state.symmetricChecked = !state.symmetricChecked; renderDtfRip(); }
        else if (act === "rip-white") {
          state.whiteUnderbase = state.whiteUnderbase === 0 ? 70 : state.whiteUnderbase === 70 ? 100 : 0;
          renderDtfRip();
        }
        else if (act === "pack-next") { advanceDtfPackAction(); }
        else if (act === "press-dials-open") {
          state.pressDialsCollapsed = false;
          renderDtfNoGuideHud();
        }
      });
    });
  }

  function getPanel() {
    return document.getElementById("stage-panel-body");
  }
  function getPanelWrap() {
    return document.getElementById("stage-panel");
  }
  function getHintEl() {
    return document.getElementById("canvas-hint");
  }
  function setDtfHint(msg) {
    const el = getHintEl();
    if (!el) return;
    el.textContent = msg || "";
    el.classList.toggle("hidden", !msg || Boolean(game.guideHidden));
  }

  function stopCoolTimer() {
    if (coolTimerId) {
      clearInterval(coolTimerId);
      coolTimerId = null;
    }
    if (pressAnimTimerId) {
      clearTimeout(pressAnimTimerId);
      pressAnimTimerId = null;
    }
  }

  function syncDtfGarmentTexture({ transferred = false, bleed = false, tear = false, nozzleStreaks = false } = {}) {
    if (!state || !studio?.garmentCanvas) return;
    const o = state.order;
    studio.resetGarmentTexture?.(o.garmentColor);
    if (transferred) {
      const gctx = studio.garmentCanvas.getContext?.("2d");
      if (gctx) {
        const sz = studio.garmentCanvas.width || 512;
        const pad = Math.round(sz * 0.14);
        const drawSz = sz - pad * 2;
        const tmp = document.createElement("canvas");
        tmp.width = drawSz;
        tmp.height = drawSz;
        const tctx = tmp.getContext?.("2d");
        if (tctx) {
          drawDtfFullColorArtwork(tctx, o.designId, drawSz, {
            mirrored: state.detectedSymmetric || Boolean(state.initiallyFlipped) === Boolean(state.mirrorOn),
            bleed,
            tear,
            nozzleStreaks,
          });
          gctx.drawImage(tmp, pad, pad);
        }
      }
    }
    studio.refreshGarmentTexture?.();
  }

  function stopPrintAnimTimer() {
    if (printAnimTimerId) {
      clearInterval(printAnimTimerId);
      printAnimTimerId = null;
    }
  }

  function cleanup(exitDtf = false) {
    stopCoolTimer();
    stopPrintAnimTimer();
    if (exitDtf) {
      hideNoGuideHud();
      stopPanelObserver();
      stopCanvasInteraction();
    }
  }

  function initOrderState(order) {
    cleanup();
    const spec = order.dtfSpec;
    state = {
      order,
      step: "dtf_quote",
      // STEP 1 Quote
      unitPrice: Math.round(order.idealQuote / order.quantity / 50) * 50,
      quoteScore: 90,
      quoteStrictness: 1,
      quoteProfit: order.idealQuote - order.materialCost,
      // STEP 2 Print Data Inspection Quiz (randomly starts flipped or aligned; player verifies orientation & symmetry)
      initiallyFlipped: Math.random() < 0.6,
      mirrorOn: false,
      symmetricChecked: false,
      detectedSymmetric: Boolean(order.isSymmetric),
      whiteUnderbase: 70,
      chokeOn: true,
      ripEval: null,
      // STEP 3-5 Print / Powder / Cure
      whiteStirPct: 0,
      nozzleChecked: false,
      nozzleRunning: false,
      nozzleProgress: 0,
      nozzleClogged: false,
      printRunning: false,
      printProgress: 0,
      printedFilm: false,
      powderPct: 0,
      shakeCleaned: false,
      cureTemp: spec.cureTemp,
      cureSec: spec.cureSec,
      cured: false,
      prepEval: null,
      // STEP 6 Press & Peel
      preheated: false,
      positioned: false,
      pressDialsCollapsed: false,
      pressOutlineVisible: false,
      outlineEnabled: true,
      pressTemp: spec.pressTemp,
      pressSec: spec.pressSec,
      mainPressed: false,
      surfaceTemp: spec.pressTemp,
      fanOn: false,
      peeled: false,
      peelTempCaptured: null,
      secondPressDone: false,
      secondPressTemp: spec.pressTemp,
      pressEval: null,
      // STEP 7-9 Packing, Maintenance & Result
      packState: {
        mode: order.packingMethod || "pack",
        hungCount: 0,
        bagOpened: false,
        folded: false,
        slidIn: false,
        boxed: false,
        taped: false,
      },
      packed: false,
      powderRecoverPct: 0,
      powderRecovered: false,
      cappingRunning: false,
      cappingProgress: 0,
      headCapped: false,
      dtfWorkStartMs: null,
      dtfWorkSec: 0,
    };
  }

  function ensureActiveOrder(order) {
    if (!state || state.order.id !== order.id) {
      initOrderState(order);
    }
    game.order = order;
    const titleOverlay = document.getElementById("title-overlay");
    if (titleOverlay) titleOverlay.classList.add("hidden");
    const topbar = document.getElementById("topbar");
    if (topbar) topbar.classList.remove("hidden");
    const homeBtn = document.getElementById("btn-home");
    if (homeBtn) homeBtn.classList.remove("hidden");
    const panelWrap = getPanelWrap();
    if (panelWrap) panelWrap.classList.remove("hidden");
    const badge = document.getElementById("order-badge");
    if (badge) badge.textContent = `🖨 DTF • ${order.clientAvatar} ${order.title}`;
    studio?.setOrderItem?.(order.garmentType, order.garmentColor, order.inkColor);
    startPanelObserver();
    startCanvasInteraction();
  }

  function goToDtfStep(step) {
    if (!state) return;
    cleanup();
    state.step = step;
    game.step = step;
    if (step === "dtf_print" && !state.dtfWorkStartMs) {
      state.dtfWorkStartMs = performance.now();
    }
    if (step === "dtf_result" && state.dtfWorkStartMs && !state.dtfWorkSec) {
      state.dtfWorkSec = Math.max(1, (performance.now() - state.dtfWorkStartMs) / 1000);
    }
    onStepChange?.(step);

    if (step === "dtf_quote") renderDtfQuote();
    else if (step === "dtf_rip") renderDtfRip();
    else if (step === "dtf_print") renderDtfPrint();
    else if (step === "dtf_powder") renderDtfPowder();
    else if (step === "dtf_cure") renderDtfCure();
    else if (step === "dtf_press") renderDtfPressPeel();
    else if (step === "dtf_pack") renderDtfPack();
    else if (step === "dtf_maint") renderDtfMaint();
    else if (step === "dtf_result") renderDtfResult();
    renderDtfNoGuideHud();
  }

  /* ---------------- STEP 1: DTF QUOTE (Plate Fee = ¥0) ---------------- */
  function renderDtfQuote() {
    studio?.setStation?.("desk");
    setDtfHint("🖨 DTFモード：製版代 ¥0 でDTF見積もりを作成しよう");
    const o = state.order;
    const panel = getPanel();
    if (!panel) return;
    renderDtfNoGuideHud();

    const total = state.unitPrice * o.quantity;
    const profit = total - o.materialCost;
    const prof = computeQuoteAssessmentProfile(o, total);

    panel.innerHTML = `
      <div class="panel-eyebrow"><span class="dtf-badge">🖨 DTFプリント</span> STEP 1 / 9 • 見積もり・受注</div>
      <h2>${o.clientAvatar} ${o.title}</h2>
      <div class="chat-bubble">
        <div class="chat-client">${o.clientName}</div>
        ${o.dtfSpec.clientBrief}
      </div>
      <div class="card-box">
        <div class="dtf-row"><span>製版代（DTFは製版不要）</span><strong style="color:#7dd3fc;">¥0（固定）</strong></div>
        <div class="dtf-row"><span>ボディ / 数量</span><strong>${o.garmentLabel} × ${o.quantity}枚</strong></div>
        <div class="dtf-row" style="margin-top:6px;">
          <label for="dtf-unit-price">1枚あたり単価（円）</label>
          <input id="dtf-unit-price" type="number" step="50" min="1500" max="9000" value="${state.unitPrice}" style="width:110px;padding:4px 8px;border-radius:6px;background:#0f172a;color:#fff;border:1px solid #475569;" />
        </div>
        <div class="dtf-row"><span>見積合計</span><strong id="dtf-q-total">¥${total.toLocaleString()}</strong></div>
        <div class="dtf-row"><span>予定粗利（資材費 ¥${o.materialCost.toLocaleString()}）</span><strong id="dtf-q-profit" style="color:${profit >= 0 ? "#86efac" : "#fca5a5"};">¥${profit.toLocaleString()}</strong></div>
        <div class="dtf-row"><span>査定厳しさ</span><strong id="dtf-q-strict" style="color:${prof.tierColor};">${prof.strictness}倍 • ${prof.tierLabel}</strong></div>
      </div>
      <div id="dtf-q-msg" style="font-size:12px;color:#fde68a;"></div>
      <button class="btn btn-primary btn-full" id="dtf-q-submit" type="button">📩 このDTF見積もりを送信して受注</button>
    `;

    const inp = panel.querySelector("#dtf-unit-price");
    inp.addEventListener("input", () => {
      state.unitPrice = Math.max(500, Math.round(Number(inp.value) || 0));
      const t = state.unitPrice * o.quantity;
      const p = t - o.materialCost;
      const pr = computeQuoteAssessmentProfile(o, t);
      panel.querySelector("#dtf-q-total").textContent = `¥${t.toLocaleString()}`;
      const pEl = panel.querySelector("#dtf-q-profit");
      pEl.textContent = `¥${p.toLocaleString()}`;
      pEl.style.color = p >= 0 ? "#86efac" : "#fca5a5";
      const sEl = panel.querySelector("#dtf-q-strict");
      sEl.textContent = `${pr.strictness}倍 • ${pr.tierLabel}`;
      sEl.style.color = pr.tierColor;
    });

    panel.querySelector("#dtf-q-submit").addEventListener("click", () => {
      const t = state.unitPrice * o.quantity;
      const res = evaluateQuote(o, 0, state.unitPrice);
      if (!res.accepted) {
        panel.querySelector("#dtf-q-msg").textContent = `❌ ${res.message}（単価を少し下げて再送信してください）`;
        return;
      }
      state.quoteScore = res.quoteScore ?? 90;
      state.quoteStrictness = res.strictness;
      state.quoteProfit = t - o.materialCost;
      goToDtfStep("dtf_rip");
    });
  }

  /* ---------------- STEP 2: MINIMAL-HINT PRINT DATA INSPECTION QUIZ (ORIENTATION & SYMMETRY) ---------------- */
  function renderDtfRip() {
    studio?.setStation?.("desk");
    setDtfHint("🖨 STEP 2：原本と印刷データの向きが合っているか確認しよう");
    const o = state.order;
    const panel = getPanel();
    if (!panel) return;
    renderDtfNoGuideHud();
    const recWhite = o.dtfSpec?.recommendedWhite ?? 70;
    const isCurrentlyFlipped = Boolean(state.initiallyFlipped) !== Boolean(state.mirrorOn);

    panel.innerHTML = `
      <div class="panel-eyebrow"><span class="dtf-badge">🖨 DTFプリント</span> STEP 2 / 9 • 印刷データ検品</div>
      <h2>原本と印刷データの向きは合っていますか？</h2>
      <p style="font-size:12px;color:#cbd5e1;margin:0;">
        原本と印刷データを見比べて確認してください。逆向きなら反転、左右対称のデザインなら対称チェックを入れます。
      </p>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px;">
        <div class="dtf-preview-box">
          <span style="font-size:11px;font-weight:700;color:#cbd5e1;">原本（お客様データ）</span>
          <canvas id="dtf-rip-orig-prev" width="136" height="136" style="border-radius:6px;background:${o.garmentColor};border:1px solid rgba(148,163,184,0.35);"></canvas>
        </div>
        <div class="dtf-preview-box">
          <span style="font-size:11px;font-weight:700;color:#cbd5e1;">印刷データ（出力プレビュー）</span>
          <canvas id="dtf-rip-print-prev" width="136" height="136" style="border-radius:6px;background:${o.garmentColor};border:1px dashed #38bdf8;"></canvas>
        </div>
      </div>

      <div class="card-box">
        <label class="dtf-check-row" style="cursor:pointer;">
          <span><strong>🔄 印刷データを左右反転する</strong></span>
          <input type="checkbox" id="dtf-chk-mirror" ${state.mirrorOn ? "checked" : ""} />
        </label>
        <label class="dtf-check-row" style="cursor:pointer;">
          <span><strong>🪞 左右対称デザイン</strong><span class="dtf-q-tip" title="左右反転しても同じ見た目になるデザインならチェック">?</span></span>
          <input type="checkbox" id="dtf-chk-sym" ${state.symmetricChecked ? "checked" : ""} />
        </label>
        <div class="dtf-check-row">
          <span><strong>🎨 白インク下地</strong><span class="dtf-q-tip" title="濃い色の生地ほど白下地を強くします">?</span></span>
          <select id="dtf-sel-white" style="background:#0f172a;color:#fff;border:1px solid #475569;border-radius:6px;padding:4px 8px;">
            <option value="0" ${state.whiteUnderbase === 0 ? "selected" : ""}>なし (0%)</option>
            <option value="70" ${state.whiteUnderbase === 70 ? "selected" : ""}>標準 (70%)</option>
            <option value="100" ${state.whiteUnderbase === 100 ? "selected" : ""}>濃色用 (100%)</option>
          </select>
        </div>
        <div style="font-size:11.5px;color:#94a3b8;padding:2px 4px;">
          <span class="dtf-body-dot" style="background:${o.garmentColor};"></span>${o.garmentLabel}（推奨白下地：${recWhite}%）
        </div>
      </div>

      <div style="display:flex;gap:8px;align-items:center;">
        <button class="btn btn-primary btn-full" id="dtf-rip-commit" type="button">
          🖨 確認完了！STEP 3 DTF出力へ進む
        </button>
        <button class="craft-info-btn is-dtf" id="dtf-rip-help" type="button" style="white-space:nowrap;padding:8px 10px;font-size:11.5px;"><svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg> HELP</button>
      </div>
    `;

    // Left: Original customer artwork (always normal orientation)
    const origCan = panel.querySelector("#dtf-rip-orig-prev");
    drawDtfFullColorArtwork(origCan.getContext("2d"), o.designId, 136, { mirrored: true });

    // Auto-detect horizontal symmetry via 1ms pixel+block logic (also works on custom images!)
    const symRes = detectCanvasHorizontalSymmetry(origCan);
    state.detectedSymmetric = Boolean(o.isSymmetric || symRes.isSymmetric);

    // Right: Print data preview (flipped when isCurrentlyFlipped is true — no red spoiler hints!)
    const printCan = panel.querySelector("#dtf-rip-print-prev");
    const pctx = printCan.getContext("2d");
    drawDtfFullColorArtwork(pctx, o.designId, 136, { mirrored: !isCurrentlyFlipped });
    if (Number(state.whiteUnderbase) < recWhite) {
      pctx.fillStyle = "rgba(15, 23, 42, 0.42)";
      pctx.fillRect(0, 0, 136, 136);
    }

    panel.querySelector("#dtf-chk-mirror").addEventListener("change", (e) => {
      state.mirrorOn = e.target.checked;
      renderDtfRip();
    });
    panel.querySelector("#dtf-chk-sym").addEventListener("change", (e) => {
      state.symmetricChecked = e.target.checked;
    });
    panel.querySelector("#dtf-sel-white").addEventListener("change", (e) => {
      state.whiteUnderbase = Number(e.target.value);
      renderDtfRip();
    });
    panel.querySelector("#dtf-rip-help")?.addEventListener("click", () => {
      onOpenCraftGuide?.("dtf", "dtf_rip");
    });
    panel.querySelector("#dtf-rip-commit").addEventListener("click", () => {
      state.ripEval = evaluateDtfRipSettings({
        mirrorOn: state.mirrorOn,
        initiallyFlipped: state.initiallyFlipped,
        whiteUnderbase: state.whiteUnderbase,
        chokeOn: state.chokeOn,
        symmetricChecked: state.symmetricChecked,
        isDesignSymmetric: state.detectedSymmetric,
        order: o,
      });
      goToDtfStep("dtf_print");
    });
  }

  /* ---------------- STEP 3: DTF PRINTER PREP & LIVE 5.5s NOZZLE / 8s 2-LAYER FILM OUTPUT ---------------- */
  function drawNozzleCheckProgress(canvas, progress01, clogged) {
    const ctx = canvas?.getContext?.("2d");
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(0, 0, W, H);

    const revealY = Math.round(H * Math.max(0, Math.min(1, progress01)));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, revealY);
    ctx.clip();

    ctx.fillStyle = "#0f172a";
    ctx.font = "800 10px sans-serif";
    ctx.fillText("DTF NOZZLE CHECK (C / M / Y / K / W)", 10, 16);

    const bands = [
      { label: "C", color: "#06b6d4", y: 26 },
      { label: "M", color: "#ec4899", y: 54 },
      { label: "Y", color: "#eab308", y: 82 },
      { label: "K", color: "#18181b", y: 110 },
      { label: "W", color: "#ffffff", y: 138, darkBg: true },
    ];
    for (const b of bands) {
      if (b.darkBg) {
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(10, b.y - 2, W - 20, 22);
      }
      ctx.fillStyle = b.darkBg ? "#ffffff" : "#0f172a";
      ctx.font = "800 10px sans-serif";
      ctx.fillText(b.label, 14, b.y + 13);
      ctx.fillStyle = b.color;
      for (let i = 0; i < 16; i++) {
        // Simulate missing nozzles when clogged
        if (clogged && (b.label === "W" || b.label === "C") && (i === 4 || i === 5 || i === 11)) continue;
        const bx = 32 + i * 8.5;
        const by = b.y + (i % 2 === 0 ? 2 : 10);
        ctx.fillRect(bx, by, 6, 4);
      }
    }
    ctx.restore();

    // Active print-head scan line
    if (progress01 > 0 && progress01 < 1) {
      ctx.fillStyle = "rgba(14, 165, 233, 0.9)";
      ctx.fillRect(0, Math.max(0, revealY - 2), W, 3);
    }
  }

  function drawTwoLayerFilmProgress(canvas, order, progress01, opts) {
    const ctx = canvas?.getContext?.("2d");
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(0, 0, W, H);

    // Full artwork source
    const srcCan = document.createElement("canvas");
    srcCan.width = W;
    srcCan.height = H;
    drawDtfFullColorArtwork(srcCan.getContext("2d"), order.designId, W, opts);

    // Phase 1 (0..0.55): CMYK full-color pass top->bottom
    const cmykFrac = Math.max(0, Math.min(1, progress01 / 0.55));
    const cmykY = Math.round(H * cmykFrac);
    if (cmykY > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, cmykY);
      ctx.clip();
      ctx.drawImage(srcCan, 0, 0, W, H);
      ctx.restore();
    }

    // Phase 2 (0.55..1.0): White ink underbase overprint pass top->bottom
    if (progress01 > 0.55) {
      const whiteFrac = Math.max(0, Math.min(1, (progress01 - 0.55) / 0.45));
      const whiteY = Math.round(H * whiteFrac);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, whiteY);
      ctx.clip();
      ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
      ctx.fillRect(W * 0.1, H * 0.1, W * 0.8, H * 0.8);
      ctx.restore();

      if (whiteFrac < 1) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
        ctx.fillRect(0, Math.max(0, whiteY - 2), W, 3);
      }
    } else if (cmykFrac > 0 && cmykFrac < 1) {
      ctx.fillStyle = "rgba(236, 72, 153, 0.9)";
      ctx.fillRect(0, Math.max(0, cmykY - 2), W, 3);
    }
  }

  function renderDtfPrint() {
    studio?.setStation?.("dtf_print");
    setDtfHint("🖨 DTFモード：白インク攪拌 → ノズルチェック（約5.5秒）→ 2層フィルム出力（約8秒）");
    const o = state.order;
    const panel = getPanel();
    if (!panel) return;
    renderDtfNoGuideHud();

    const stirred = state.whiteStirPct >= 100;
    const busy = Boolean(state.nozzleRunning || state.printRunning);
    const activePct = state.nozzleRunning
      ? Math.round(state.nozzleProgress || 0)
      : state.printRunning
        ? Math.round(state.printProgress || 0)
        : 0;
    const activePhaseLabel = state.nozzleRunning
      ? `🔍 ノズルチェック印刷中… ${activePct}%`
      : state.printRunning
        ? activePct < 55
          ? `🎨 第1層 CMYK フルカラー印刷中… ${activePct}%`
          : `⬜ 第2層 白インク下地 オーバープリント中… ${activePct}%`
        : state.printedFilm
          ? "✓ 2層フィルム出力完了"
          : state.nozzleChecked
            ? "ノズルチェック完了・出力待機中"
            : "待機中";

    panel.innerHTML = `
      <div class="panel-eyebrow"><span class="dtf-badge">🖨 DTFプリント</span> STEP 3 / 9 • DTFプリンター準備 & 出力</div>
      <h2>白インク攪拌 & ノズルチェック</h2>
      <div class="card-box">
        <div class="dtf-row">
          <span>① 白インク攪拌（沈殿防止）</span>
          <strong style="color:${stirred ? "#86efac" : "#fde047"};">${game.artisanMode ? (stirred ? "完了" : "未完了") : `${state.whiteStirPct}%`}</strong>
        </div>
        <button class="btn ${stirred ? "btn-ok" : "btn-primary"} btn-sm" id="dtf-btn-stir" type="button" ${busy ? "disabled" : ""}>
          ${stirred ? "✓ 白インク攪拌完了" : "🫧 白インクボトルを振る (+25%)"}
        </button>
      </div>
      <div class="card-box">
        <div class="dtf-row">
          <span>② ノズルチェック状態</span>
          <strong style="color:${state.nozzleRunning ? "#7dd3fc" : !state.nozzleChecked ? "#94a3b8" : state.nozzleClogged ? "#fca5a5" : "#86efac"};">
            ${state.nozzleRunning ? `印刷中 (${activePct}%)` : !state.nozzleChecked ? "未確認" : state.nozzleClogged ? "⚠ ノズル欠け検出！" : "✓ 全ノズル正常"}
          </strong>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-ghost btn-sm" id="dtf-btn-nozzle" type="button" ${busy ? "disabled" : ""}>
            ${state.nozzleRunning ? "🔍 ノズル印刷中..." : "🔍 ノズルチェック印刷"}
          </button>
          ${state.nozzleClogged && !busy ? `<button class="btn btn-primary btn-sm" id="dtf-btn-clean" type="button">🧼 ヘッドクリーニング</button>` : ""}
        </div>
      </div>
      <div class="dtf-preview-box">
        <canvas id="dtf-print-preview" width="180" height="180" style="border-radius:6px;background:${o.garmentColor};"></canvas>
        ${
          busy && !game.artisanMode
            ? `<div class="dtf-temp-meter" style="width:100%;"><div class="dtf-temp-fill" id="dtf-print-bar" style="width:${activePct}%;background:linear-gradient(90deg,#06b6d4,#ec4899,#f8fafc);"></div></div>`
            : ""
        }
        <span id="dtf-print-status-txt" style="font-size:11px;font-weight:700;color:${busy ? "#7dd3fc" : "#94a3b8"};">${activePhaseLabel}</span>
      </div>
      <button class="btn btn-primary btn-full" id="dtf-btn-run-print" type="button" ${busy ? "disabled" : ""}>
        ${
          state.printRunning
            ? "🖨 2層フィルム出力中..."
            : state.printedFilm
              ? "✓ 出力完了 → STEP 4 パウダー塗布へ"
              : "🖨 CMYK＋白 2層フィルム出力を実行"
        }
      </button>
    `;

    const prevCan = panel.querySelector("#dtf-print-preview");
    const artOpts = {
      mirrored: state.detectedSymmetric || Boolean(state.initiallyFlipped) === Boolean(state.mirrorOn),
      nozzleStreaks: state.nozzleClogged,
    };

    if (state.nozzleRunning) {
      drawNozzleCheckProgress(prevCan, (state.nozzleProgress || 0) / 100, state.nozzleClogged);
    } else if (state.printRunning) {
      drawTwoLayerFilmProgress(prevCan, o, (state.printProgress || 0) / 100, artOpts);
    } else if (state.nozzleChecked && !state.printedFilm) {
      drawNozzleCheckProgress(prevCan, 1, state.nozzleClogged);
    } else {
      drawDtfFullColorArtwork(prevCan.getContext("2d"), o.designId, 180, artOpts);
    }

    studio?.setDtfLineState?.({
      printing: Boolean(state.nozzleRunning || state.printRunning),
      whiteStirred: stirred,
      whiteStirPct: state.whiteStirPct,
      whiteBottleVisible: !state.printedFilm && !state.printRunning,
      cleaningHead: Boolean(state.cleaningHeadAnim),
      nozzleCheckMode: "none",
      powderActive: false,
      shaking: false,
      curing: false,
      filmCanvas: state.nozzleRunning || state.printRunning || state.nozzleChecked || state.printedFilm ? prevCan : null,
    });

    panel.querySelector("#dtf-btn-stir").addEventListener("click", () => {
      if (state.nozzleRunning || state.printRunning) return;
      state.whiteStirPct = Math.min(100, state.whiteStirPct + 25);
      studio?.setDtfLineState?.({
        whiteBottleVisible: true,
        whiteStirPct: state.whiteStirPct,
        whiteStirred: state.whiteStirPct >= 100,
        shakeBottlePulse: true,
      });
      renderDtfPrint();
    });

    panel.querySelector("#dtf-btn-nozzle").addEventListener("click", () => {
      if (state.nozzleRunning || state.printRunning) return;
      stopPrintAnimTimer();
      state.nozzleRunning = true;
      state.nozzleProgress = 0;
      state.cleaningHeadAnim = false;
      const startMs = performance.now();
      const DURATION_MS = 5500; // ~5.5 seconds realistic nozzle-check print sweep
      renderDtfPrint();

      printAnimTimerId = setInterval(() => {
        if (!state || state.step !== "dtf_print") {
          stopPrintAnimTimer();
          return;
        }
        const elapsed = performance.now() - startMs;
        const frac = Math.min(1, elapsed / DURATION_MS);
        state.nozzleProgress = Math.round(frac * 100);

        const c = document.getElementById("dtf-print-preview");
        if (c) {
          drawNozzleCheckProgress(c, frac, state.nozzleClogged);
          studio?.setDtfLineState?.({ printing: true, filmCanvas: c });
        }
        const fc = document.getElementById("dtf-float-preview-canvas");
        if (fc && !floatPreviewEl?.classList.contains("hidden")) {
          drawNozzleCheckProgress(fc, frac, state.nozzleClogged);
        }
        const fTxt = document.getElementById("dtf-float-print-txt");
        if (fTxt) fTxt.textContent = `🔍 ノズルチェック中 ${state.nozzleProgress}%`;
        const bar = document.getElementById("dtf-print-bar");
        if (bar) bar.style.width = `${state.nozzleProgress}%`;
        const txt = document.getElementById("dtf-print-status-txt");
        if (txt) txt.textContent = `🔍 ノズルチェック印刷中… ${state.nozzleProgress}%`;
        const ngPill = document.getElementById("dtf-ng-print-prog");
        if (ngPill) ngPill.textContent = `🖨 印刷中 ${state.nozzleProgress}%`;

        if (frac >= 1) {
          stopPrintAnimTimer();
          state.nozzleRunning = false;
          state.nozzleChecked = true;
          studio?.setDtfLineState?.({ printing: false, filmCanvas: c || null });
          renderDtfPrint();
        }
      }, 100);
    });

    panel.querySelector("#dtf-btn-clean")?.addEventListener("click", () => {
      if (state.nozzleRunning || state.printRunning) return;
      state.nozzleClogged = false;
      state.nozzleChecked = true;
      state.cleaningHeadAnim = true;
      studio?.setDtfLineState?.({ cleaningHead: true });
      if (pressAnimTimerId) clearTimeout(pressAnimTimerId);
      pressAnimTimerId = setTimeout(() => {
        if (!state) return;
        state.cleaningHeadAnim = false;
        studio?.setDtfLineState?.({ cleaningHead: false });
        renderDtfPrint();
      }, 900);
      renderDtfPrint();
    });

    panel.querySelector("#dtf-btn-run-print").addEventListener("click", () => {
      if (state.nozzleRunning || state.printRunning) return;
      if (!state.printedFilm) {
        stopPrintAnimTimer();
        state.printRunning = true;
        state.printProgress = 0;
        const startMs = performance.now();
        const DURATION_MS = 8000; // ~8 seconds realistic 2-layer CMYK + White overprint
        renderDtfPrint();

        printAnimTimerId = setInterval(() => {
          if (!state || state.step !== "dtf_print") {
            stopPrintAnimTimer();
            return;
          }
          const elapsed = performance.now() - startMs;
          const frac = Math.min(1, elapsed / DURATION_MS);
          state.printProgress = Math.round(frac * 100);

          const c = document.getElementById("dtf-print-preview");
          if (c) {
            drawTwoLayerFilmProgress(c, o, frac, artOpts);
            studio?.setDtfLineState?.({ printing: true, whiteBottleVisible: false, filmCanvas: c });
          }
          const fc = document.getElementById("dtf-float-preview-canvas");
          if (fc && !floatPreviewEl?.classList.contains("hidden")) {
            drawTwoLayerFilmProgress(fc, o, frac, artOpts);
          }
          const fTxt = document.getElementById("dtf-float-print-txt");
          if (fTxt) {
            fTxt.textContent =
              state.printProgress < 55
                ? `🎨 第1層 CMYK ${state.printProgress}%`
                : `⬜ 第2層 白下地 ${state.printProgress}%`;
          }
          const bar = document.getElementById("dtf-print-bar");
          if (bar) bar.style.width = `${state.printProgress}%`;
          const phaseTxt =
            state.printProgress < 55
              ? `🎨 第1層 CMYK フルカラー印刷中… ${state.printProgress}%`
              : `⬜ 第2層 白インク下地 オーバープリント中… ${state.printProgress}%`;
          const txt = document.getElementById("dtf-print-status-txt");
          if (txt) txt.textContent = phaseTxt;
          const ngPill = document.getElementById("dtf-ng-print-prog");
          if (ngPill) ngPill.textContent = `🖨 2層出力中 ${state.printProgress}%`;

          if (frac >= 1) {
            stopPrintAnimTimer();
            state.printRunning = false;
            state.printedFilm = true;
            studio?.setDtfLineState?.({ printing: false, whiteBottleVisible: false, filmCanvas: c || null });
            renderDtfPrint();
          }
        }, 100);
        return;
      }
      goToDtfStep("dtf_powder");
    });
  }

  /* ---------------- STEP 4: HOT-MELT POWDER & SHAKE ---------------- */
  function renderDtfPowder() {
    studio?.setStation?.("dtf_powder");
    setDtfHint("🖨 DTFモード：ホットメルトパウダーを均一に散布し、余白の余分な粉をシェイクで落とそう");
    const panel = getPanel();
    if (!panel) return;
    renderDtfNoGuideHud();
    const coated = state.powderPct >= 100;
    studio?.setDtfLineState?.({
      printing: false,
      whiteBottleVisible: false,
      cleaningHead: false,
      powderActive: state.powderPct > 0 && !state.shakeCleaned,
      powderPct: state.powderPct,
      shaking: Boolean(state.shakeCleaned),
      shakeCleaned: Boolean(state.shakeCleaned),
      curing: false,
    });

    const o = state.order;
    const visualStatus =
      state.powderPct === 0
        ? "💧 濡れたインク面（未塗布・ツヤあり）"
        : !coated
          ? `❄ パウダー散布中（${game.artisanMode ? "塗布中" : `${state.powderPct}%`}・白い粉がインクに付着中）`
          : !state.shakeCleaned
            ? "⚠ インク面は均一コート済・外側の余白に余分な粉あり"
            : "✨ 余白の粉を完全除去！インク面のみ均一コート完了";

    panel.innerHTML = `
      <div class="panel-eyebrow"><span class="dtf-badge">🖨 DTFプリント</span> STEP 4 / 9 • パウダー塗布 & シェイク</div>
      <h2>ホットメルトパウダー定着準備</h2>

      <div class="dtf-preview-box" style="padding:8px;">
        <div style="display:flex;align-items:center;justify-content:space-between;width:100%;font-size:11px;color:#94a3b8;">
          <span>🔬 パウダー槽 内部プレビュー</span>
          <strong style="color:${state.shakeCleaned ? "#86efac" : coated ? "#fde047" : "#7dd3fc"};">${
            state.shakeCleaned ? "余白クリーン" : coated ? "シェイク待ち" : game.artisanMode ? "散布中" : `${state.powderPct}%`
          }</strong>
        </div>
        <canvas id="dtf-powder-chamber-preview" width="260" height="136" style="width:100%;max-width:260px;height:auto;border-radius:8px;background:#090d16;border:1px solid rgba(148,163,184,0.28);"></canvas>
        <span style="font-size:11px;font-weight:700;color:${state.shakeCleaned ? "#86efac" : coated ? "#fde047" : "#cbd5e1"};text-align:center;">${visualStatus}</span>
      </div>

      <div class="card-box">
        <div class="dtf-row">
          <span>① パウダー散布（濡れたインク面）</span>
          <strong style="color:${coated ? "#86efac" : "#fde047"};">${game.artisanMode ? (coated ? "完了" : "塗布中") : `${state.powderPct}%`}</strong>
        </div>
        ${
          game.artisanMode
            ? ""
            : `<div class="dtf-temp-meter"><div class="dtf-temp-fill" style="width:${state.powderPct}%;background:${coated ? "#4ade80" : "linear-gradient(90deg,#38bdf8,#e0f2fe)"};"></div></div>`
        }
        <button class="btn ${coated ? "btn-ok" : "btn-primary"} btn-full" id="dtf-btn-scatter" type="button">
          ${coated ? "✓ パウダー均一塗布完了" : "❄ パウダーを振りかける (+25%)"}
        </button>
      </div>
      <div class="card-box">
        <div class="dtf-row">
          <span>② 余白の粉落とし（シェイク）</span>
          <strong style="color:${state.shakeCleaned ? "#86efac" : "#fca5a5"};">${state.shakeCleaned ? "✓ 余白クリーン" : "⚠ 余白に粉残りあり"}</strong>
        </div>
        <button class="btn ${state.shakeCleaned ? "btn-ok" : "btn-ghost"} btn-full" id="dtf-btn-shake" type="button" ${!coated ? "disabled" : ""}>
          ${state.shakeCleaned ? "✓ シェイク完了" : "👋 フィルムを振って余分な粉を落とす"}
        </button>
      </div>
      <button class="btn btn-primary btn-full" id="dtf-to-cure" type="button" ${!coated ? "disabled" : ""}>
        🔥 STEP 5 キュア乾燥（オーブン）へ進む
      </button>
    `;

    // Render live internal powder chamber visualization (wet sheen -> dusting -> coated + margin stray -> clean!)
    const pCan = panel.querySelector("#dtf-powder-chamber-preview");
    const pctx = pCan?.getContext?.("2d");
    if (pctx) {
      const W = 260;
      const H = 136;
      const frac = Math.max(0, Math.min(1, state.powderPct / 100));
      pctx.clearRect(0, 0, W, H);

      // Chamber interior + top stainless hopper nozzle
      pctx.fillStyle = "#0b1120";
      pctx.fillRect(0, 0, W, H);
      pctx.fillStyle = "#475569";
      pctx.fillRect(34, 0, W - 68, 12);
      pctx.fillStyle = "#94a3b8";
      pctx.fillRect(52, 12, W - 104, 4);

      // PET film sheet sitting on belt
      const fx = 24;
      const fy = 26;
      const fw = W - 48;
      const fh = H - 36;
      pctx.fillStyle = "#111827";
      pctx.fillRect(fx, fy, fw, fh);
      pctx.strokeStyle = state.shakeCleaned ? "#4ade80" : "rgba(56,189,248,0.55)";
      pctx.lineWidth = 1.5;
      pctx.strokeRect(fx, fy, fw, fh);

      // Center printed full-color artwork on PET film
      const artSz = 84;
      const ax = Math.round((W - artSz) / 2);
      const ay = Math.round(fy + (fh - artSz) / 2);
      const artTmp = document.createElement("canvas");
      artTmp.width = artSz;
      artTmp.height = artSz;
      drawDtfFullColorArtwork(artTmp.getContext("2d"), o.designId, artSz, {
        mirrored: state.detectedSymmetric || Boolean(state.initiallyFlipped) === Boolean(state.mirrorOn),
      });
      pctx.drawImage(artTmp, ax, ay);

      // 1) Wet ink glossy specular reflection (strong at 0%, fades out as TPU powder absorbs moisture)
      if (frac < 1) {
        pctx.save();
        pctx.globalAlpha = (1 - frac) * 0.42;
        const sheen = pctx.createLinearGradient(ax, ay, ax + artSz, ay + artSz);
        sheen.addColorStop(0.25, "rgba(255,255,255,0)");
        sheen.addColorStop(0.45, "rgba(255,255,255,0.95)");
        sheen.addColorStop(0.58, "rgba(255,255,255,0)");
        pctx.fillStyle = sheen;
        pctx.fillRect(ax, ay, artSz, artSz);
        pctx.restore();
      }

      // 2) Deterministic frosted white TPU powder coating on the ink area (grows 0% -> 100%)
      if (frac > 0) {
        pctx.fillStyle = `rgba(248, 250, 252, ${frac * 0.55})`;
        pctx.fillRect(ax + 8, ay + 8, artSz - 16, artSz - 16);

        const inkGrainCount = Math.round(frac * 150);
        pctx.fillStyle = "rgba(255, 255, 255, 0.92)";
        for (let i = 0; i < inkGrainCount; i++) {
          const gx = ax + 8 + ((i * 37) % (artSz - 16));
          const gy = ay + 8 + ((i * 53) % (artSz - 16));
          const gr = 1.1 + (i % 3) * 0.55;
          pctx.beginPath();
          pctx.arc(gx, gy, gr, 0, Math.PI * 2);
          pctx.fill();
        }

        // Falling powder stream from hopper while actively dusting (<100%)
        if (frac < 1) {
          pctx.fillStyle = "rgba(248, 250, 252, 0.78)";
          for (let i = 0; i < 18; i++) {
            const dx = 56 + ((i * 29) % (W - 112));
            const dy = 17 + ((i * 19) % 24);
            pctx.fillRect(dx, dy, 2, 4);
          }
        }
      }

      // 3) Stray white powder grains on outer PET film margins (cleared completely when shakeCleaned = true!)
      if (frac > 0 && !state.shakeCleaned) {
        const marginCount = Math.round(frac * 44);
        pctx.fillStyle = "rgba(253, 224, 71, 0.9)";
        for (let i = 0; i < marginCount; i++) {
          const leftSide = i % 2 === 0;
          const mx = leftSide ? fx + 6 + ((i * 13) % (ax - fx - 12)) : ax + artSz + 6 + ((i * 17) % (fx + fw - (ax + artSz) - 12));
          const my = fy + 6 + ((i * 23) % (fh - 12));
          pctx.beginPath();
          pctx.arc(mx, my, 1.5, 0, Math.PI * 2);
          pctx.fill();
        }
      }
    }

    panel.querySelector("#dtf-btn-scatter").addEventListener("click", () => {
      state.powderPct = Math.min(100, state.powderPct + 25);
      renderDtfPowder();
    });
    panel.querySelector("#dtf-btn-shake").addEventListener("click", () => {
      state.shakeCleaned = true;
      renderDtfPowder();
    });
    panel.querySelector("#dtf-to-cure").addEventListener("click", () => {
      goToDtfStep("dtf_cure");
    });
  }

  /* ---------------- STEP 5: CURE OVEN (ORANGE-PEEL MELT) ---------------- */
  function renderDtfCure() {
    studio?.setStation?.("dtf_cure");
    studio?.setDtfLineState?.({
      printing: false,
      whiteBottleVisible: false,
      cleaningHead: false,
      powderActive: false,
      shaking: false,
      curing: Boolean(state.cured),
      cureTemp: state.cureTemp,
      cureSec: state.cureSec,
    });
    setDtfHint("🖨 DTFモード：キュアオーブンでパウダーをオレンジピール状に溶融定着させよう");
    const o = state.order;
    const panel = getPanel();
    if (!panel) return;
    renderDtfNoGuideHud();

    panel.innerHTML = `
      <div class="panel-eyebrow"><span class="dtf-badge">🖨 DTFプリント</span> STEP 5 / 9 • キュア乾燥</div>
      <h2>パウダーを溶融定着（オレンジピール状）</h2>
      <div class="card-box">
        <div class="dtf-row">
          <span>オーブン温度（推奨 ${o.dtfSpec.cureTemp}℃ 前後）</span>
          <strong id="dtf-cure-t-val">${state.cureTemp}℃</strong>
        </div>
        <input id="dtf-cure-temp" type="range" min="100" max="160" step="5" value="${state.cureTemp}" style="width:100%;" />
        <div class="dtf-row">
          <span>加熱時間（推奨 ${o.dtfSpec.cureSec}秒 前後）</span>
          <strong id="dtf-cure-s-val">${state.cureSec}秒</strong>
        </div>
        <input id="dtf-cure-sec" type="range" min="40" max="110" step="5" value="${state.cureSec}" style="width:100%;" />
      </div>
      <div id="dtf-cure-status" style="font-size:12px;color:${state.cured ? "#86efac" : "#cbd5e1"};">
        ${state.cured ? "✨ パウダーが半光沢のオレンジピール状に溶融定着しました！" : "温度と時間を合わせてオーブン加熱を実行してください。"}
      </div>
      <button class="btn btn-primary btn-full" id="dtf-btn-cure" type="button">
        ${state.cured ? "➡ STEP 6 ヒートプレス＆ピールへ" : "🔥 キュア加熱を実行する"}
      </button>
    `;

    panel.querySelector("#dtf-cure-temp").addEventListener("input", (e) => {
      state.cureTemp = Number(e.target.value);
      panel.querySelector("#dtf-cure-t-val").textContent = `${state.cureTemp}℃`;
    });
    panel.querySelector("#dtf-cure-sec").addEventListener("input", (e) => {
      state.cureSec = Number(e.target.value);
      panel.querySelector("#dtf-cure-s-val").textContent = `${state.cureSec}秒`;
    });
    panel.querySelector("#dtf-btn-cure").addEventListener("click", () => {
      if (!state.cured) {
        state.cured = true;
        state.prepEval = evaluateDtfPrintPrep({
          whiteStirred: state.whiteStirPct >= 100,
          nozzleClogged: state.nozzleClogged,
          powderPct: state.powderPct,
          shakeCleaned: state.shakeCleaned,
          cureTemp: state.cureTemp,
          cureSec: state.cureSec,
          order: o,
        });
        renderDtfCure();
        return;
      }
      goToDtfStep("dtf_press");
    });
  }

  /* ---------------- STEP 6: HEAT PRESS & COLD PEEL (+ 2ND PRESS) ---------------- */
  function renderDtfPressPeel() {
    studio?.setStation?.("dry_heatpress");
    setDtfHint("🖨 DTFモード：予熱 → 本プレス → 45℃以下まで冷却 → コールドピール！");
    const o = state.order;
    const spec = o.dtfSpec;
    const panel = getPanel();
    if (!panel) return;
    renderDtfNoGuideHud();

    const tempPct = Math.max(0, Math.min(100, Math.round(((state.surfaceTemp - 25) / 145) * 100)));
    const coolReady = state.surfaceTemp <= 45;
    const bleedNow = typeof spec.sublimationBleedTemp === "number" && state.mainPressed && state.pressTemp >= spec.sublimationBleedTemp;
    const tearNow = state.peeled && state.peelTempCaptured >= 55;

    syncDtfGarmentTexture({
      transferred: Boolean(state.mainPressed),
      bleed: bleedNow,
      tear: tearNow,
      nozzleStreaks: state.nozzleClogged,
    });
    studio?.setHeatPressState?.({
      garmentPlaced: true,
      closed: Boolean(state.pressAnimClosing),
      pressing: Boolean(state.pressAnimClosing),
      steam: Boolean(state.pressAnimClosing || (state.mainPressed && !state.peeled)),
      leverProgress: null,
      peelReady: Boolean(state.mainPressed && !state.peeled),
      peelCoolReady: coolReady,
      peelProgress: state.peeled ? 1 : 0,
    });

    panel.innerHTML = `
      <div class="panel-eyebrow"><span class="dtf-badge">🖨 DTFプリント</span> STEP 6 / 9 • 圧着プレス & コールドピール</div>
      <h2>代表1着をプレス転写しよう（${o.garmentLabel}）</h2>

      <div class="card-box">
        <div class="dtf-row">
          <span>① 予熱空プレス（湿気・シワ飛ばし 3秒）</span>
          <button class="btn ${state.preheated ? "btn-ok" : "btn-ghost"} btn-sm" id="dtf-btn-preheat" type="button">
            ${state.preheated ? "✓ 予熱済" : "🔥 予熱する"}
          </button>
        </div>
        <div class="dtf-row">
          <span>② プレス温度（${spec.sublimationBleedTemp ? `⚠ ポリ生地 ${spec.sublimationBleedTemp}℃以上で昇華ブリード` : `推奨 ${spec.pressTemp}℃`}）</span>
          <strong id="dtf-p-temp-val">${state.pressTemp}℃</strong>
        </div>
        <input id="dtf-p-temp" type="range" min="120" max="175" step="5" value="${state.pressTemp}" ${state.mainPressed ? "disabled" : ""} style="width:100%;" />
        <div class="dtf-row">
          <span>プレス時間（推奨 ${spec.pressSec}秒）</span>
          <strong id="dtf-p-sec-val">${state.pressSec}秒</strong>
        </div>
        <input id="dtf-p-sec" type="range" min="8" max="22" step="1" value="${state.pressSec}" ${state.mainPressed ? "disabled" : ""} style="width:100%;" />
        <button class="btn ${state.mainPressed ? "btn-ok" : "btn-primary"} btn-full" id="dtf-btn-main-press" type="button" ${state.mainPressed ? "disabled" : ""}>
          ${state.mainPressed ? `✓ 本プレス完了（${state.pressTemp}℃ / ${state.pressSec}秒）` : "⬇ レバーを閉じて本プレス圧着"}
        </button>
      </div>

      ${
        state.mainPressed
          ? `
        <div class="card-box">
          <div class="dtf-row">
            <span>③ コールドピール冷却（45℃以下で剥がす）</span>
            <strong id="dtf-surf-temp" style="color:${coolReady ? "#86efac" : state.surfaceTemp >= 55 ? "#fca5a5" : "#fde047"};">${Math.round(state.surfaceTemp)}℃</strong>
          </div>
          <div class="dtf-temp-meter"><div class="dtf-temp-fill" id="dtf-temp-fill" style="width:${tempPct}%;background:${coolReady ? "#4ade80" : state.surfaceTemp >= 55 ? "#ef4444" : "#facc15"};"></div></div>
          <div style="display:flex;gap:6px;">
            <button class="btn ${state.fanOn ? "btn-ok" : !coolReady ? "btn-primary" : "btn-ghost"} btn-sm" id="dtf-btn-fan" type="button" ${state.peeled ? "disabled" : ""}>
              ${state.fanOn ? "🌀 冷却ファン稼働中" : "🌀 冷却ファンON"}
            </button>
            <button class="btn ${state.peeled ? "btn-ok" : coolReady ? "btn-primary" : "btn-ghost"} btn-sm" id="dtf-btn-peel" type="button" ${state.peeled ? "disabled" : ""}>
              ${state.peeled ? `✓ 剥がし完了 (${Math.round(state.peelTempCaptured)}℃)` : coolReady ? "✋ フィルムを剥がす (OK!)" : "✋ フィルムを剥がす"}
            </button>
          </div>
        </div>
      `
          : ""
      }

      ${
        state.peeled
          ? `
        <div class="card-box">
          <div class="dtf-row">
            <span>④ 仕上げ2度プレス（離型紙5秒${spec.secondPressRecommended ? "・推奨！" : "・任意"}）</span>
            <button class="btn ${state.secondPressDone ? "btn-ok" : "btn-ghost"} btn-sm" id="dtf-btn-2nd" type="button" ${state.secondPressDone ? "disabled" : ""}>
              ${state.secondPressDone ? "✓ 2度プレス済" : "✨ 仕上げプレス"}
            </button>
          </div>
        </div>
      `
          : ""
      }

      <div class="dtf-preview-box">
        <canvas id="dtf-garment-preview" width="170" height="170" style="border-radius:6px;background:${o.garmentColor};"></canvas>
        <span style="font-size:11px;color:${bleedNow || tearNow ? "#fca5a5" : "#94a3b8"};">
          ${bleedNow ? "⚠ 昇華ブリード発生（濃紺が白インクへ滲み）" : tearNow ? "⚠ 早剥がしによるデザイン欠け発生" : "転写プレビュー"}
        </span>
      </div>

      <button class="btn btn-primary btn-full" id="dtf-to-result" type="button" ${!state.peeled ? "disabled" : ""}>
        📦 STEP 7 納品梱包へ進む（残ロット自動量産）
      </button>
    `;

    const gCan = panel.querySelector("#dtf-garment-preview");
    drawDtfFullColorArtwork(gCan.getContext("2d"), o.designId, 170, {
      mirrored: state.detectedSymmetric || Boolean(state.initiallyFlipped) === Boolean(state.mirrorOn),
      bleed: bleedNow,
      tear: tearNow,
      nozzleStreaks: state.nozzleClogged,
    });

    panel.querySelector("#dtf-btn-preheat").addEventListener("click", () => {
      state.preheated = true;
      state.pressAnimClosing = true;
      studio?.setHeatPressState?.({ garmentPlaced: true, closed: true, pressing: true, steam: true });
      if (pressAnimTimerId) clearTimeout(pressAnimTimerId);
      pressAnimTimerId = setTimeout(() => {
        if (!state) return;
        state.pressAnimClosing = false;
        studio?.setHeatPressState?.({ garmentPlaced: true, closed: false, pressing: false, steam: false });
      }, 850);
      renderDtfPressPeel();
    });
    panel.querySelector("#dtf-p-temp").addEventListener("input", (e) => {
      state.pressTemp = Number(e.target.value);
      panel.querySelector("#dtf-p-temp-val").textContent = `${state.pressTemp}℃`;
    });
    panel.querySelector("#dtf-p-sec").addEventListener("input", (e) => {
      state.pressSec = Number(e.target.value);
      panel.querySelector("#dtf-p-sec-val").textContent = `${state.pressSec}秒`;
    });
    panel.querySelector("#dtf-btn-main-press").addEventListener("click", () => {
      state.mainPressed = true;
      state.surfaceTemp = state.pressTemp;
      state.pressAnimClosing = true;
      studio?.setHeatPressState?.({ garmentPlaced: true, closed: true, pressing: true, steam: true });
      stopCoolTimer();
      pressAnimTimerId = setTimeout(() => {
        if (!state) return;
        state.pressAnimClosing = false;
        studio?.setHeatPressState?.({ garmentPlaced: true, closed: false, pressing: false, steam: true });
      }, 1200);
      coolTimerId = setInterval(() => {
        if (!state || state.peeled) {
          stopCoolTimer();
          return;
        }
        const rate = state.fanOn ? 50 : 20; // -50°C/s with fan, -20°C/s natural
        state.surfaceTemp = Math.max(28, state.surfaceTemp - rate * 0.1);
        const tEl = document.getElementById("dtf-surf-temp");
        const fEl = document.getElementById("dtf-temp-fill");
        const ngTemp = document.getElementById("dtf-ng-temp");
        if (tEl) {
          tEl.textContent = `${Math.round(state.surfaceTemp)}℃`;
          tEl.style.color = state.surfaceTemp <= 45 ? "#86efac" : state.surfaceTemp >= 55 ? "#fca5a5" : "#fde047";
        }
        if (ngTemp) {
          ngTemp.textContent = `表面 ${Math.round(state.surfaceTemp)}℃`;
          ngTemp.style.color = state.surfaceTemp <= 45 ? "#86efac" : state.surfaceTemp >= 55 ? "#fca5a5" : "#fde047";
        }
        if (fEl) {
          const pct = Math.max(0, Math.min(100, Math.round(((state.surfaceTemp - 25) / 145) * 100)));
          fEl.style.width = `${pct}%`;
          fEl.style.background = state.surfaceTemp <= 45 ? "#4ade80" : state.surfaceTemp >= 55 ? "#ef4444" : "#facc15";
        }
        if (state.surfaceTemp <= 45) {
          studio?.setHeatPressState?.({ peelCoolReady: true });
          const peelBtn = document.getElementById("dtf-btn-peel");
          if (peelBtn && !peelBtn.classList.contains("btn-primary")) {
            peelBtn.classList.remove("btn-ghost");
            peelBtn.classList.add("btn-primary");
            peelBtn.textContent = "✋ フィルムを剥がす (OK!)";
          }
          const dragStat = document.getElementById("dtf-ng-drag-status");
          if (dragStat && !pressDrag) {
            dragStat.textContent = "✋ 光る丸を手前へ引いて剥がす (OK!)";
            dragStat.style.color = "#86efac";
          }
        }
      }, 100);
      renderDtfPressPeel();
    });

    panel.querySelector("#dtf-btn-fan")?.addEventListener("click", () => {
      state.fanOn = !state.fanOn;
      renderDtfPressPeel();
    });
    panel.querySelector("#dtf-btn-peel")?.addEventListener("click", () => {
      stopCoolTimer();
      state.peeled = true;
      state.peelTempCaptured = state.surfaceTemp;
      renderDtfPressPeel();
    });
    panel.querySelector("#dtf-btn-2nd")?.addEventListener("click", () => {
      state.secondPressDone = true;
      state.secondPressTemp = state.pressTemp;
      state.pressAnimClosing = true;
      studio?.setHeatPressState?.({ garmentPlaced: true, closed: true, pressing: true, steam: true });
      if (pressAnimTimerId) clearTimeout(pressAnimTimerId);
      pressAnimTimerId = setTimeout(() => {
        if (!state) return;
        state.pressAnimClosing = false;
        studio?.setHeatPressState?.({ garmentPlaced: true, closed: false, pressing: false, steam: false });
      }, 850);
      renderDtfPressPeel();
    });
    panel.querySelector("#dtf-to-result").addEventListener("click", () => {
      stopCoolTimer();
      state.pressEval = evaluateDtfPressPeel({
        preheated: state.preheated,
        pressTemp: state.pressTemp,
        pressSec: state.pressSec,
        peelTemp: state.peelTempCaptured ?? state.surfaceTemp,
        secondPressDone: state.secondPressDone,
        secondPressTemp: state.secondPressTemp,
        order: o,
      });
      goToDtfStep("dtf_pack");
    });
  }

  /* ---------------- STEP 7: PACKING (REUSES 3D PACKING STATION) ---------------- */
  function advanceDtfPackAction(action = "next") {
    if (!state || state.step !== "dtf_pack") return;
    const pk = state.packState;
    if (!pk) return;
    if (pk.mode === "hanger") {
      if (pk.hungCount < 2) {
        pk.hungCount += 1;
        if (pk.hungCount >= 2) state.packed = true;
        renderDtfPack();
      }
      return;
    }
    if (action === "open_bag" || (action === "next" && !pk.bagOpened)) {
      pk.bagOpened = true;
    } else if (action === "fold" || (action === "next" && !pk.folded)) {
      if (pk.bagOpened) pk.folded = true;
    } else if (action === "slide" || (action === "next" && !pk.slidIn)) {
      if (pk.folded) pk.slidIn = true;
    } else if (action === "box" || (action === "next" && !pk.boxed)) {
      if (pk.slidIn) pk.boxed = true;
    } else if (action === "tape" || (action === "next" && !pk.taped)) {
      if (pk.boxed) {
        pk.taped = true;
        state.packed = true;
      }
    }
    renderDtfPack();
  }

  function renderDtfPack() {
    const o = state.order;
    const spec = o.dtfSpec;
    const pk = state.packState;
    const isHanger = pk.mode === "hanger";
    const bleedFinal =
      typeof spec.sublimationBleedTemp === "number" &&
      ((state.mainPressed && state.pressTemp >= spec.sublimationBleedTemp) ||
        (state.secondPressDone && state.secondPressTemp >= spec.sublimationBleedTemp));
    const tearFinal = Boolean(state.peeled && state.peelTempCaptured >= 55);
    syncDtfGarmentTexture({
      transferred: true,
      bleed: bleedFinal,
      tear: tearFinal,
      nozzleStreaks: state.nozzleClogged,
    });
    studio?.setStation?.("packing");
    studio?.setPackingState?.(pk);
    setDtfHint(
      isHanger
        ? "🖨 STEP 7：シワ防止のため3Dハンガーラックへ1着ずつ掛けよう！"
        : "🖨 STEP 7：①OPP袋開封 → ②畳む → ③袋詰め → ④段ボール → ⑤テープ封かん！"
    );

    const panel = getPanel();
    if (!panel) return;
    renderDtfNoGuideHud();

    const done = isHanger ? pk.hungCount >= 2 : Boolean(pk.taped);
    if (done) state.packed = true;

    if (isHanger) {
      const pct = Math.round((pk.hungCount / 2) * 100);
      panel.innerHTML = `
        <div class="panel-eyebrow"><span class="dtf-badge">🖨 DTFプリント</span> STEP 7 / 9 • 納品仕上げ（ハンガー掛け）</div>
        <h2>納品物をハンガーに掛けよう</h2>
        <div class="card-box">
          <div class="dtf-row"><span>ボディ</span><strong>${o.garmentLabel}</strong></div>
          <div class="dtf-row"><span>仕上げ方法</span><strong>ハンガー掛け（ラック収納）</strong></div>
        </div>
        <div class="card-box">
          <div class="dtf-row"><span>ハンガー掛け進捗</span><strong>${pk.hungCount} / 2着 (${pct}%)</strong></div>
          <div class="dtf-temp-meter"><div class="dtf-temp-fill" style="width:${pct}%;background:#38bdf8;"></div></div>
        </div>
        <button class="btn ${done ? "btn-ok" : "btn-primary"} btn-full" id="dtf-pk-hang" type="button" ${done ? "disabled" : ""}>
          ${done ? "✓ 2着すべてハンガー掛け完了！" : `👕 ハンガーに掛ける (${pk.hungCount}/2着)`}
        </button>
        <button class="btn ${done ? "btn-primary" : "btn-ghost"} btn-full" id="dtf-pack-to-maint" type="button">
          ${done ? "🧹 STEP 8 DTFメンテナンスへ進む" : "スキップしてメンテナンスへ（減点あり）"}
        </button>
      `;
      panel.querySelector("#dtf-pk-hang")?.addEventListener("click", () => advanceDtfPackAction("hanger"));
    } else {
      const stepCount =
        (pk.bagOpened ? 1 : 0) +
        (pk.folded ? 1 : 0) +
        (pk.slidIn ? 1 : 0) +
        (pk.boxed ? 1 : 0) +
        (pk.taped ? 1 : 0);
      const pct = Math.round((stepCount / 5) * 100);
      panel.innerHTML = `
        <div class="panel-eyebrow"><span class="dtf-badge">🖨 DTFプリント</span> STEP 7 / 9 • 納品仕上げ（袋詰め・段ボール梱包）</div>
        <h2>OPP袋詰め＆納品段ボール梱包</h2>
        <div class="card-box">
          <div class="dtf-row"><span>梱包進捗</span><strong>${stepCount} / 5工程 (${pct}%)</strong></div>
          <div class="dtf-temp-meter"><div class="dtf-temp-fill" style="width:${pct}%;background:#38bdf8;"></div></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          <button class="btn ${pk.bagOpened ? "btn-ok" : "btn-primary"} btn-full" id="dtf-pk-open" type="button" ${pk.bagOpened ? "disabled" : ""}>
            ${pk.bagOpened ? "✓ ① OPP袋を手に取り、口を広げた" : "① OPP袋を手に取り、口を広げる"}
          </button>
          <button class="btn ${pk.folded ? "btn-ok" : pk.bagOpened ? "btn-primary" : "btn-ghost"} btn-full" id="dtf-pk-fold" type="button" ${!pk.bagOpened || pk.folded ? "disabled" : ""}>
            ${pk.folded ? "✓ ② 納品物を綺麗に畳んだ" : "② 納品物を綺麗に畳む"}
          </button>
          <button class="btn ${pk.slidIn ? "btn-ok" : pk.folded ? "btn-primary" : "btn-ghost"} btn-full" id="dtf-pk-slide" type="button" ${!pk.folded || pk.slidIn ? "disabled" : ""}>
            ${pk.slidIn ? "✓ ③ 袋に入れた" : "③ 袋に入れる"}
          </button>
          <button class="btn ${pk.boxed ? "btn-ok" : pk.slidIn ? "btn-primary" : "btn-ghost"} btn-full" id="dtf-pk-box" type="button" ${!pk.slidIn || pk.boxed ? "disabled" : ""}>
            ${pk.boxed ? "✓ ④ 納品用段ボールにしまった" : "④ 納品用段ボールにしまう"}
          </button>
          <button class="btn ${pk.taped ? "btn-ok" : pk.boxed ? "btn-primary" : "btn-ghost"} btn-full" id="dtf-pk-tape" type="button" ${!pk.boxed || pk.taped ? "disabled" : ""}>
            ${pk.taped ? "✓ ⑤ 蓋を閉じてクラフトテープで封かん完了" : "⑤ 蓋を閉じてテープで封をする"}
          </button>
        </div>
        <button class="btn ${done ? "btn-primary" : "btn-ghost"} btn-full" id="dtf-pack-to-maint" type="button">
          ${done ? "🧹 STEP 8 DTFメンテナンスへ進む" : "スキップしてメンテナンスへ（減点あり）"}
        </button>
      `;
      panel.querySelector("#dtf-pk-open")?.addEventListener("click", () => advanceDtfPackAction("open_bag"));
      panel.querySelector("#dtf-pk-fold")?.addEventListener("click", () => advanceDtfPackAction("fold"));
      panel.querySelector("#dtf-pk-slide")?.addEventListener("click", () => advanceDtfPackAction("slide"));
      panel.querySelector("#dtf-pk-box")?.addEventListener("click", () => advanceDtfPackAction("box"));
      panel.querySelector("#dtf-pk-tape")?.addEventListener("click", () => advanceDtfPackAction("tape"));
    }

    panel.querySelector("#dtf-pack-to-maint")?.addEventListener("click", () => {
      goToDtfStep("dtf_maint");
    });
  }

  /* ---------------- STEP 8: DTF MAINTENANCE (POWDER RECOVERY & HEAD CAPPING) ---------------- */
  function renderDtfMaint() {
    const recovered = Boolean(state.powderRecovered);
    const capped = Boolean(state.headCapped);
    const allDone = recovered && capped;

    // Switch 3D camera between Powder Shaker (Phase 1) and DTF Printer Capping Station (Phase 2)
    studio?.setStation?.(!recovered ? "dtf_powder" : "dtf_print");
    studio?.setDtfLineState?.({
      printing: false,
      whiteBottleVisible: false,
      cleaningHead: Boolean(state.cappingRunning || capped),
      powderActive: false,
      powderPct: Math.max(0, 100 - state.powderRecoverPct),
      shaking: !recovered && state.powderRecoverPct > 0 && state.powderRecoverPct < 100,
      shakeCleaned: recovered,
      curing: false,
    });
    setDtfHint(
      !recovered
        ? "🧹 STEP 8-1：シェイカー下の余剰TPUパウダーを回収ボックスへ戻そう"
        : !capped
          ? "🔒 STEP 8-2：白インク乾燥防止のため、プリンターヘッドをキャッピングステーションへ格納保護しよう"
          : "✓ DTFメンテナンス完了！最終納品・査定へ進もう"
    );

    const panel = getPanel();
    if (!panel) return;
    renderDtfNoGuideHud();

    panel.innerHTML = `
      <div class="panel-eyebrow"><span class="dtf-badge">🖨 DTFプリント</span> STEP 8 / 9 • DTFライン・メンテナンス</div>
      <h2>余剰パウダー回収 & ヘッド保護</h2>

      <div class="card-box">
        <div class="dtf-row">
          <span>① 余剰TPUパウダー回収</span>
          <strong style="color:${recovered ? "#86efac" : "#fde047"};">${game.artisanMode ? (recovered ? "完了" : "作業中") : `${state.powderRecoverPct}%`}</strong>
        </div>
        ${
          !game.artisanMode
            ? `<div class="dtf-temp-meter"><div class="dtf-temp-fill" style="width:${state.powderRecoverPct}%;background:${recovered ? "#4ade80" : "#38bdf8"};"></div></div>`
            : ""
        }
        <button class="btn ${recovered ? "btn-ok" : "btn-primary"} btn-full" id="dtf-m-recover" type="button" ${recovered ? "disabled" : ""}>
          ${recovered ? "✓ 余剰パウダー回収完了" : "❄ 余剰パウダーを回収する (+25%)"}
        </button>
      </div>

      <div class="card-box">
        <div class="dtf-row">
          <span>② プリントヘッド・キャッピング保護</span>
          <strong style="color:${capped ? "#86efac" : state.cappingRunning ? "#7dd3fc" : "#94a3b8"};">
            ${capped ? "✓ 格納・密閉済み" : state.cappingRunning ? `格納中 (${Math.round(state.cappingProgress || 0)}%)` : "待機中"}
          </strong>
        </div>
        ${
          state.cappingRunning && !game.artisanMode
            ? `<div class="dtf-temp-meter"><div class="dtf-temp-fill" id="dtf-cap-bar" style="width:${Math.round(state.cappingProgress || 0)}%;background:#a855f7;"></div></div>`
            : ""
        }
        <button class="btn ${capped ? "btn-ok" : recovered ? "btn-primary" : "btn-ghost"} btn-full" id="dtf-m-cap" type="button" ${capped || state.cappingRunning ? "disabled" : ""}>
          ${capped ? "✓ ヘッドキャッピング完了" : state.cappingRunning ? "🔒 キャッピングステーションへ格納中..." : "🔒 プリンターヘッドをキャッピング保護"}
        </button>
      </div>

      <button class="btn ${allDone ? "btn-primary" : "btn-ghost"} btn-full" id="dtf-maint-to-result" type="button" ${state.cappingRunning ? "disabled" : ""}>
        ${allDone ? "🏆 STEP 9 納品・査定を確認する" : "スキップして納品へ（メンテ減点あり）"}
      </button>
    `;

    panel.querySelector("#dtf-m-recover")?.addEventListener("click", () => {
      if (state.powderRecovered) return;
      state.powderRecoverPct = Math.min(100, state.powderRecoverPct + 25);
      if (state.powderRecoverPct >= 100) state.powderRecovered = true;
      renderDtfMaint();
    });

    panel.querySelector("#dtf-m-cap")?.addEventListener("click", () => {
      if (state.headCapped || state.cappingRunning) return;
      stopPrintAnimTimer();
      state.cappingRunning = true;
      state.cappingProgress = 0;
      const startMs = performance.now();
      const DURATION_MS = 1800;
      renderDtfMaint();
      printAnimTimerId = setInterval(() => {
        if (!state || state.step !== "dtf_maint") {
          stopPrintAnimTimer();
          return;
        }
        const frac = Math.min(1, (performance.now() - startMs) / DURATION_MS);
        state.cappingProgress = Math.round(frac * 100);
        const bar = document.getElementById("dtf-cap-bar");
        const ng = document.getElementById("dtf-ng-cap-prog");
        if (bar) bar.style.width = `${state.cappingProgress}%`;
        if (ng) ng.textContent = `🔒 キャッピング中 ${state.cappingProgress}%`;
        if (frac >= 1) {
          stopPrintAnimTimer();
          state.cappingRunning = false;
          state.headCapped = true;
          renderDtfMaint();
        }
      }, 60);
    });

    panel.querySelector("#dtf-maint-to-result")?.addEventListener("click", () => {
      stopPrintAnimTimer();
      goToDtfStep("dtf_result");
    });
  }

  /* ---------------- STEP 9: DELIVERY & FINAL ASSESSMENT ---------------- */
  function renderDtfResult() {
    const o = state.order;
    const spec = o.dtfSpec;
    const bleedFinal =
      typeof spec.sublimationBleedTemp === "number" &&
      ((state.mainPressed && state.pressTemp >= spec.sublimationBleedTemp) ||
        (state.secondPressDone && state.secondPressTemp >= spec.sublimationBleedTemp));
    const tearFinal = Boolean(state.peeled && state.peelTempCaptured >= 55);
    syncDtfGarmentTexture({
      transferred: true,
      bleed: bleedFinal,
      tear: tearFinal,
      nozzleStreaks: state.nozzleClogged,
    });
    studio?.setStation?.("showcase");
    if (game.artisanMode) setGuideHidden?.(false);
    setDtfHint("🏆 DTF納品完了！仕上がりと査定結果を確認しよう");
    const panel = getPanel();
    if (!panel) return;
    renderDtfNoGuideHud();

    const ripEv =
      state.ripEval ||
      evaluateDtfRipSettings({
        mirrorOn: state.mirrorOn,
        initiallyFlipped: state.initiallyFlipped,
        whiteUnderbase: state.whiteUnderbase,
        chokeOn: state.chokeOn,
        symmetricChecked: state.symmetricChecked,
        isDesignSymmetric: state.detectedSymmetric,
        order: o,
      });
    const prepEv =
      state.prepEval ||
      evaluateDtfPrintPrep({
        whiteStirred: state.whiteStirPct >= 100,
        nozzleClogged: state.nozzleClogged,
        powderPct: state.powderPct,
        shakeCleaned: state.shakeCleaned,
        cureTemp: state.cureTemp,
        cureSec: state.cureSec,
        order: o,
      });
    const pressEv =
      state.pressEval ||
      evaluateDtfPressPeel({
        preheated: state.preheated,
        pressTemp: state.pressTemp,
        pressSec: state.pressSec,
        peelTemp: state.peelTempCaptured ?? 40,
        secondPressDone: state.secondPressDone,
        secondPressTemp: state.secondPressTemp,
        order: o,
      });
    const cleanEv = evaluateDtfCleanup({
      packed: state.packed,
      powderRecovered: state.powderRecovered,
      headCapped: state.headCapped,
    });

    const assessed = computeDtfFinalScore({
      quoteScore: state.quoteScore,
      vectorScore: ripEv.vectorScore,
      plateScore: prepEv.plateScore,
      printScore: pressEv.printScore,
      cleanupScore: cleanEv.cleanupScore,
      quoteStrictness: state.quoteStrictness,
    });

    const allIssues = [...ripEv.issues, ...prepEv.issues, ...pressEv.issues, ...cleanEv.issues];
    const finalProfit = state.quoteProfit;
    const starStr = "★".repeat(assessed.stars) + "☆".repeat(5 - assessed.stars);

    panel.innerHTML = `
      <div class="panel-eyebrow"><span class="dtf-badge">🖨 DTFプリント</span> STEP 9 / 9 • 納品 & 最終査定</div>
      <h2>DTF査定 ${assessed.totalScore} 点 <span style="font-size:15px;">${starStr}</span></h2>

      <div class="card-box">
        <div class="score-grid">
          <span>印刷データ確認（反転・白下地 20%）</span><strong>${ripEv.vectorScore} 点</strong>
          <span>DTF出力・パウダー・キュア (30%)</span><strong>${prepEv.plateScore} 点</strong>
          <span>ヒートプレス・ピール (35%)</span><strong>${pressEv.printScore} 点</strong>
          <span>梱包・DTFメンテ (15%)</span><strong>${cleanEv.cleanupScore} 点</strong>
          <span>査定厳しさ倍率</span><strong>×${assessed.strictness}</strong>
          <span>最終粗利</span><strong style="color:#86efac;">¥${finalProfit.toLocaleString()}</strong>
        </div>
      </div>

      ${
        allIssues.length > 0
          ? `<div class="card-box" style="border-color:rgba(248,113,113,0.45);">
               <strong style="color:#fca5a5;">⚠ 検出されたDTFトラブル / 減点要因</strong>
               <ul style="margin:4px 0 0 16px;font-size:11.5px;color:#fecaca;">
                 ${allIssues.map((x) => `<li>${x}</li>`).join("")}
               </ul>
             </div>`
          : `<div class="dtf-ok">🎉 パーフェクト！DTFトラブルゼロで納品完了です！</div>`
      }

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button class="btn btn-primary" id="dtf-retry" type="button">↺ もう一度挑戦</button>
        <button class="btn btn-ghost" id="dtf-exit" type="button">タイトルへ戻る</button>
      </div>
    `;

    panel.querySelector("#dtf-retry").addEventListener("click", () => {
      initOrderState(o);
      goToDtfStep("dtf_quote");
    });
    panel.querySelector("#dtf-exit").addEventListener("click", () => {
      cleanup(true);
      showTitleOverlay();
    });
  }

  function startDtfOrder(order, targetStep = "dtf_quote") {
    initOrderState(order);
    ensureActiveOrder(order);
    goToDtfStep(targetStep);
  }

  function jumpToDtfStep(order, step) {
    ensureActiveOrder(order);
    // Seed sensible defaults when jumping directly past earlier steps
    if (step !== "dtf_quote" && step !== "dtf_rip" && !state.ripEval) {
      state.mirrorOn = Boolean(state.initiallyFlipped);
      state.symmetricChecked = Boolean(order.isSymmetric);
      state.whiteUnderbase = order.dtfSpec.recommendedWhite;
      state.chokeOn = true;
    }
    if ((step === "dtf_press" || step === "dtf_pack" || step === "dtf_maint" || step === "dtf_result") && !state.cured) {
      state.whiteStirPct = 100;
      state.nozzleChecked = true;
      state.printedFilm = true;
      state.powderPct = 100;
      state.shakeCleaned = true;
      state.cured = true;
    }
    if ((step === "dtf_pack" || step === "dtf_maint" || step === "dtf_result") && !state.peeled) {
      state.preheated = true;
      state.mainPressed = true;
      state.peeled = true;
      state.peelTempCaptured = 38;
    }
    if (step === "dtf_result") {
      state.packed = true;
      state.powderRecoverPct = 100;
      state.powderRecovered = true;
      state.headCapped = true;
    }
    goToDtfStep(step);
  }

  function triggerDtfTrouble(order, { nozzle = false, earlyPeel = false, bleed = false } = {}) {
    ensureActiveOrder(order);
    if (nozzle) {
      state.nozzleChecked = true;
      state.nozzleClogged = true;
      goToDtfStep("dtf_print");
      return;
    }
    if (bleed) {
      state.preheated = true;
      state.pressTemp = Math.max(160, order.dtfSpec.sublimationBleedTemp || 160);
      state.mainPressed = true;
      state.surfaceTemp = 40;
      state.peeled = true;
      state.peelTempCaptured = 40;
      goToDtfStep("dtf_press");
      return;
    }
    if (earlyPeel) {
      state.preheated = true;
      state.mainPressed = true;
      state.surfaceTemp = 78;
      state.peeled = true;
      state.peelTempCaptured = 78;
      goToDtfStep("dtf_press");
    }
  }

  return {
    startDtfOrder,
    jumpToDtfStep,
    triggerDtfTrouble,
    cleanup: () => cleanup(true),
    getState: () => state,
  };
}
