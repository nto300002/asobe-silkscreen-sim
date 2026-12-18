/**
 * DTF (Direct to Film) Print — Self-Contained DEV Test Mode Controller.
 * Runs all 7 DTF steps cleanly inside the existing stage panel + dynamic
 * gang-sheet puzzle modal, without modifying production silkscreen files.
 */
import {
  DTF_ROLL_WIDTH_CM,
  DTF_ROLL_MARGIN_CM,
  DTF_ROLL_MAX_LENGTH_CM,
  checkGangSheetOverlap,
  evaluateGangSheetLayout,
  buildAutoRoughLayout,
  evaluateDtfPrintPrep,
  evaluateDtfPressPeel,
  evaluateDtfCleanup,
  computeDtfFinalScore,
  drawDtfFullColorArtwork,
} from "../dtfRules.js";
import { evaluateQuote, computeQuoteAssessmentProfile } from "../orders.js";

export const DEV_STAGES_DTF = [
  { label: "1.DTF見積", step: "dtf_quote" },
  { label: "2.RIP面付け", step: "dtf_rip" },
  { label: "3.DTF出力", step: "dtf_print" },
  { label: "4.パウダー", step: "dtf_powder" },
  { label: "5.キュア乾燥", step: "dtf_cure" },
  { label: "6.プレス＆ピール", step: "dtf_press" },
  { label: "7.梱包・納品", step: "dtf_result" },
];

function ensureDtfStyles() {
  if (typeof document === "undefined" || document.getElementById("dtf-test-styles")) return;
  const style = document.createElement("style");
  style.id = "dtf-test-styles";
  style.textContent = `
    .dtf-badge { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:800; background:rgba(56,189,248,0.18); color:#7dd3fc; border:1px solid rgba(56,189,248,0.45); }
    .dtf-modal-backdrop { position:fixed; inset:0; z-index:90; background:rgba(9,13,24,0.88); backdrop-filter:blur(6px); display:flex; align-items:center; justify-content:center; padding:16px; }
    .dtf-modal-backdrop.hidden { display:none !important; }
    .dtf-rip-shell { width:min(980px, 96vw); max-height:92vh; background:#0f172a; border:1px solid rgba(148,163,184,0.3); border-radius:14px; display:flex; flex-direction:column; overflow:hidden; color:#f1f5f9; box-shadow:0 24px 60px rgba(0,0,0,0.65); }
    .dtf-rip-head { display:flex; align-items:center; justify-content:space-between; padding:10px 14px; background:#1e293b; border-bottom:1px solid rgba(148,163,184,0.2); }
    .dtf-rip-body { display:grid; grid-template-columns:1fr 310px; gap:12px; padding:12px; overflow:auto; }
    .dtf-roll-wrap { background:#020617; border:1px solid rgba(148,163,184,0.25); border-radius:10px; padding:10px; overflow:auto; max-height:70vh; display:flex; flex-direction:column; align-items:center; gap:8px; }
    .dtf-roll-canvas { background:#0b1220; border:2px dashed #38bdf8; border-radius:6px; cursor:grab; touch-action:none; }
    .dtf-side { display:flex; flex-direction:column; gap:10px; font-size:12.5px; }
    .dtf-card { background:rgba(30,41,59,0.75); border:1px solid rgba(148,163,184,0.2); border-radius:10px; padding:10px; display:flex; flex-direction:column; gap:8px; }
    .dtf-row { display:flex; align-items:center; justify-content:space-between; gap:8px; }
    .dtf-preview-box { width:100%; border-radius:10px; border:1px solid rgba(148,163,184,0.25); background:#0b1220; padding:8px; display:flex; flex-direction:column; align-items:center; gap:6px; }
    .dtf-temp-meter { height:12px; border-radius:999px; background:#1e293b; overflow:hidden; border:1px solid rgba(255,255,255,0.12); }
    .dtf-temp-fill { height:100%; transition:width 0.12s linear; }
    .dtf-warn { color:#fca5a5; font-size:12px; font-weight:700; }
    .dtf-ok { color:#86efac; font-size:12px; font-weight:700; }
  `;
  document.head.appendChild(style);
}

export function createDtfTestController({ game, studio, showTitleOverlay, setGuideHidden, onStepChange }) {
  ensureDtfStyles();

  let state = null;
  let coolTimerId = null;
  let ripModalEl = null;
  let ripKeyHandler = null;

  function getPanel() {
    return document.getElementById("panel-content");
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
  }

  function closeRipModal() {
    if (ripKeyHandler) {
      window.removeEventListener("keydown", ripKeyHandler);
      ripKeyHandler = null;
    }
    if (ripModalEl) {
      ripModalEl.remove();
      ripModalEl = null;
    }
  }

  function cleanup() {
    stopCoolTimer();
    closeRipModal();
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
      // STEP 2 RIP & Gang Sheet
      placedParts: buildAutoRoughLayout(order.gangSheetParts, DTF_ROLL_WIDTH_CM).map((p, idx) => ({
        ...p,
        x: DTF_ROLL_MARGIN_CM + 1 + (idx % 2) * 28,
        y: DTF_ROLL_MARGIN_CM + 1 + Math.floor(idx / 2) * 36,
      })),
      selectedPartId: order.gangSheetParts[0]?.id || null,
      mirrorOn: false, // Player must consciously enable!
      whiteUnderbase: 70,
      chokeOn: true,
      ripEval: null,
      filmBonusProfit: 0,
      // STEP 3-5 Print / Powder / Cure
      whiteStirPct: 0,
      nozzleChecked: false,
      nozzleClogged: false,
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
      // STEP 7 Cleanup & Result
      packed: false,
      powderRecovered: false,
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
    const panelWrap = getPanelWrap();
    if (panelWrap) panelWrap.classList.remove("hidden");
    const badge = document.getElementById("order-badge");
    if (badge) badge.textContent = `🖨 [DTF TEST] ${order.clientAvatar} ${order.title}`;
    studio?.setOrderItem?.(order);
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
    else if (step === "dtf_result") renderDtfResult();
  }

  /* ---------------- STEP 1: DTF QUOTE (Plate Fee = ¥0) ---------------- */
  function renderDtfQuote() {
    studio?.setStation?.("desk");
    setDtfHint("🧪 [DTF TEST] 製版代 ¥0 でDTF見積もりを作成しよう");
    const o = state.order;
    const panel = getPanel();
    if (!panel) return;

    const total = state.unitPrice * o.quantity;
    const profit = total - o.materialCost;
    const prof = computeQuoteAssessmentProfile(o, total);

    panel.innerHTML = `
      <div class="panel-eyebrow"><span class="dtf-badge">🧪 DTF TEST MODE</span> STEP 1 / 7 • 見積もり・受注</div>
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
        <div class="dtf-row"><span>査定厳しさ</span><strong id="dtf-q-strict" style="color:${prof.tierColor};">${prof.strictness}倍（${prof.tierLabel}）</strong></div>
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
      sEl.textContent = `${pr.strictness}倍（${pr.tierLabel}）`;
      sEl.style.color = pr.tierColor;
    });

    panel.querySelector("#dtf-q-submit").addEventListener("click", () => {
      const t = state.unitPrice * o.quantity;
      const res = evaluateQuote(o, t);
      if (!res.accepted) {
        panel.querySelector("#dtf-q-msg").textContent = `❌ ${res.message}（単価を少し下げて再送信してください）`;
        return;
      }
      state.quoteScore = res.score;
      state.quoteStrictness = res.strictness;
      state.quoteProfit = t - o.materialCost;
      goToDtfStep("dtf_rip");
    });
  }

  /* ---------------- STEP 2: RIP & MANUAL GANG SHEET NESTING PUZZLE ---------------- */
  function openGangSheetModal() {
    closeRipModal();
    const o = state.order;
    const isArtisan = Boolean(game.artisanMode);
    const PX_PER_CM = 7;

    const backdrop = document.createElement("div");
    backdrop.className = "dtf-modal-backdrop";
    backdrop.id = "dtf-rip-modal";
    backdrop.innerHTML = `
      <div class="dtf-rip-shell">
        <div class="dtf-rip-head">
          <div>
            <span class="dtf-badge">STEP 2 / 7 • DTF RIP & ギャングシート面付けパズル</span>
            <strong style="margin-left:8px;">幅60cm ロールフィルム（左右1cm余白・パーツ間隔1cm以上）</strong>
          </div>
          <button class="btn btn-ghost btn-sm" id="dtf-rip-close" type="button">✕ 閉じる</button>
        </div>
        <div class="dtf-rip-body">
          <div class="dtf-roll-wrap">
            <div style="font-size:11.5px;color:#94a3b8;">
              ドラッグで移動 ／ 選択して <strong>Rキー（または回転ボタン）</strong> で90°回転 ／ 赤枠は重なり・余白違反
            </div>
            <canvas class="dtf-roll-canvas" id="dtf-roll-canvas" width="${DTF_ROLL_WIDTH_CM * PX_PER_CM}" height="${140 * PX_PER_CM}"></canvas>
          </div>
          <div class="dtf-side">
            <div class="dtf-card">
              <strong>📐 面付けステータス</strong>
              <div class="dtf-row"><span>使用ロール長</span><strong id="dtf-stat-len">-</strong></div>
              ${
                isArtisan
                  ? `<div style="font-size:11.5px;color:#fb923c;">🔥 職人モード：歩留まり％非表示（目視で詰めて配置）</div>`
                  : `<div class="dtf-row"><span>フィルム歩留まり</span><strong id="dtf-stat-yield">-</strong></div>
                     <div class="dtf-row"><span>資材コスト調整</span><strong id="dtf-stat-bonus">-</strong></div>`
              }
              <div id="dtf-stat-valid" class="dtf-ok"></div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn btn-ghost btn-sm" id="dtf-btn-rotate" type="button">↻ 選択パーツを90°回転 (R)</button>
                ${
                  isArtisan
                    ? ""
                    : `<button class="btn btn-ghost btn-sm" id="dtf-btn-auto" type="button">🪄 仮自動配置（粗め）</button>`
                }
              </div>
            </div>

            <div class="dtf-card">
              <strong>⚙ RIP 出力設定（超重要）</strong>
              <label class="dtf-row" style="cursor:pointer;">
                <span>左右反転（ミラー出力）</span>
                <input type="checkbox" id="dtf-chk-mirror" ${state.mirrorOn ? "checked" : ""} />
              </label>
              <div class="dtf-row">
                <span>白インク下地</span>
                <select id="dtf-sel-white" style="background:#0f172a;color:#fff;border:1px solid #475569;border-radius:6px;padding:3px 6px;">
                  <option value="0" ${state.whiteUnderbase === 0 ? "selected" : ""}>なし (0%)</option>
                  <option value="70" ${state.whiteUnderbase === 70 ? "selected" : ""}>標準 (70%)</option>
                  <option value="100" ${state.whiteUnderbase === 100 ? "selected" : ""}>濃色用 (100%)</option>
                </select>
              </div>
              <label class="dtf-row" style="cursor:pointer;">
                <span>白チョーク（フチはみ出し防止）</span>
                <input type="checkbox" id="dtf-chk-choke" ${state.chokeOn ? "checked" : ""} />
              </label>
              <div style="font-size:11px;color:#94a3b8;">ボディ：${o.garmentLabel}</div>
            </div>

            <button class="btn btn-primary btn-full" id="dtf-rip-commit" type="button">🖨 RIP確定 → STEP 3 DTF出力へ</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    ripModalEl = backdrop;

    const canvas = backdrop.querySelector("#dtf-roll-canvas");
    const ctx = canvas.getContext("2d");

    function redrawRoll() {
      const ev = evaluateGangSheetLayout(state.placedParts, {
        rollWidth: DTF_ROLL_WIDTH_CM,
        mirrorOn: state.mirrorOn,
        whiteUnderbase: state.whiteUnderbase,
        chokeOn: state.chokeOn,
        order: o,
      });
      state.ripEval = ev;

      const canvasHcm = Math.min(DTF_ROLL_MAX_LENGTH_CM, Math.max(110, ev.usedLengthCm + 25));
      if (canvas.height !== canvasHcm * PX_PER_CM) {
        canvas.height = canvasHcm * PX_PER_CM;
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // Grid 5cm
      ctx.strokeStyle = "rgba(148,163,184,0.12)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= DTF_ROLL_WIDTH_CM; x += 5) {
        ctx.beginPath();
        ctx.moveTo(x * PX_PER_CM, 0);
        ctx.lineTo(x * PX_PER_CM, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y <= canvasHcm; y += 5) {
        ctx.beginPath();
        ctx.moveTo(0, y * PX_PER_CM);
        ctx.lineTo(canvas.width, y * PX_PER_CM);
        ctx.stroke();
      }

      // 1cm non-printable side margins
      ctx.fillStyle = "rgba(239,68,68,0.12)";
      ctx.fillRect(0, 0, DTF_ROLL_MARGIN_CM * PX_PER_CM, canvas.height);
      ctx.fillRect((DTF_ROLL_WIDTH_CM - DTF_ROLL_MARGIN_CM) * PX_PER_CM, 0, DTF_ROLL_MARGIN_CM * PX_PER_CM, canvas.height);

      // Used cut line
      const cutY = ev.usedLengthCm * PX_PER_CM;
      ctx.strokeStyle = "#facc15";
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(0, cutY);
      ctx.lineTo(canvas.width, cutY);
      ctx.stroke();
      ctx.setLineDash([]);

      const badSet = new Set([...ev.overlap.collidingIds, ...ev.overlap.outOfBoundsIds]);
      for (const p of state.placedParts) {
        const px = p.x * PX_PER_CM;
        const py = p.y * PX_PER_CM;
        const pw = p.w * PX_PER_CM;
        const ph = p.h * PX_PER_CM;
        const isBad = badSet.has(p.id);
        const isSel = state.selectedPartId === p.id;

        ctx.fillStyle = isBad ? "rgba(239,68,68,0.45)" : `${p.color}55`;
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeStyle = isBad ? "#ef4444" : isSel ? "#fde047" : p.color;
        ctx.lineWidth = isSel || isBad ? 3 : 1.5;
        ctx.strokeRect(px, py, pw, ph);

        ctx.fillStyle = "#f8fafc";
        ctx.font = "700 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(p.label, px + pw / 2, py + ph / 2 - 4);
        ctx.font = "600 10px sans-serif";
        ctx.fillStyle = "#cbd5e1";
        ctx.fillText(`${p.w}×${p.h}cm`, px + pw / 2, py + ph / 2 + 10);
      }

      backdrop.querySelector("#dtf-stat-len").textContent = `${ev.usedLengthCm} cm`;
      const yEl = backdrop.querySelector("#dtf-stat-yield");
      if (yEl) {
        yEl.textContent = `${ev.yieldPct}%（${ev.tierLabel}）`;
        yEl.style.color = ev.yieldPct >= 75 ? "#86efac" : ev.yieldPct >= 60 ? "#fde047" : "#fca5a5";
      }
      const bEl = backdrop.querySelector("#dtf-stat-bonus");
      if (bEl) {
        bEl.textContent = ev.filmBonusProfit >= 0 ? `+¥${ev.filmBonusProfit.toLocaleString()}` : `-¥${Math.abs(ev.filmBonusProfit).toLocaleString()}`;
        bEl.style.color = ev.filmBonusProfit >= 0 ? "#86efac" : "#fca5a5";
      }
      const vEl = backdrop.querySelector("#dtf-stat-valid");
      vEl.textContent = ev.valid ? "✓ 重なり・余白違反なし（出力可能）" : "⚠ 赤枠の重なり／1cm余白違反を解消してください";
      vEl.className = ev.valid ? "dtf-ok" : "dtf-warn";
      backdrop.querySelector("#dtf-rip-commit").disabled = !ev.valid;
    }

    function rotateSelected() {
      const p = state.placedParts.find((x) => x.id === state.selectedPartId);
      if (!p) return;
      const tmp = p.w;
      p.w = p.h;
      p.h = tmp;
      p.rotated = !p.rotated;
      p.x = Math.max(DTF_ROLL_MARGIN_CM, Math.min(DTF_ROLL_WIDTH_CM - DTF_ROLL_MARGIN_CM - p.w, p.x));
      redrawRoll();
    }

    let draggingPart = null;
    let dragOffX = 0;
    let dragOffY = 0;

    function getCanvasCm(e) {
      const rect = canvas.getBoundingClientRect();
      const sx = canvas.width / rect.width;
      const sy = canvas.height / rect.height;
      return {
        cx: ((e.clientX - rect.left) * sx) / PX_PER_CM,
        cy: ((e.clientY - rect.top) * sy) / PX_PER_CM,
      };
    }

    canvas.addEventListener("pointerdown", (e) => {
      const { cx, cy } = getCanvasCm(e);
      for (let i = state.placedParts.length - 1; i >= 0; i--) {
        const p = state.placedParts[i];
        if (cx >= p.x && cx <= p.x + p.w && cy >= p.y && cy <= p.y + p.h) {
          draggingPart = p;
          state.selectedPartId = p.id;
          dragOffX = cx - p.x;
          dragOffY = cy - p.y;
          canvas.setPointerCapture?.(e.pointerId);
          redrawRoll();
          return;
        }
      }
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!draggingPart) return;
      const { cx, cy } = getCanvasCm(e);
      draggingPart.x = Math.max(0, Math.min(DTF_ROLL_WIDTH_CM - draggingPart.w, Math.round(cx - dragOffX)));
      draggingPart.y = Math.max(0, Math.min(DTF_ROLL_MAX_LENGTH_CM - draggingPart.h, Math.round(cy - dragOffY)));
      redrawRoll();
    });

    canvas.addEventListener("pointerup", () => {
      draggingPart = null;
    });

    ripKeyHandler = (e) => {
      if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        rotateSelected();
      }
    };
    window.addEventListener("keydown", ripKeyHandler);

    backdrop.querySelector("#dtf-btn-rotate").addEventListener("click", rotateSelected);
    backdrop.querySelector("#dtf-btn-auto")?.addEventListener("click", () => {
      state.placedParts = buildAutoRoughLayout(o.gangSheetParts, DTF_ROLL_WIDTH_CM);
      redrawRoll();
    });
    backdrop.querySelector("#dtf-chk-mirror").addEventListener("change", (e) => {
      state.mirrorOn = e.target.checked;
      redrawRoll();
    });
    backdrop.querySelector("#dtf-sel-white").addEventListener("change", (e) => {
      state.whiteUnderbase = Number(e.target.value);
      redrawRoll();
    });
    backdrop.querySelector("#dtf-chk-choke").addEventListener("change", (e) => {
      state.chokeOn = e.target.checked;
      redrawRoll();
    });
    backdrop.querySelector("#dtf-rip-close").addEventListener("click", closeRipModal);
    backdrop.querySelector("#dtf-rip-commit").addEventListener("click", () => {
      redrawRoll();
      if (!state.ripEval?.valid) return;
      state.filmBonusProfit = state.ripEval.filmBonusProfit;
      closeRipModal();
      goToDtfStep("dtf_print");
    });

    redrawRoll();
  }

  function renderDtfRip() {
    studio?.setStation?.("desk");
    setDtfHint("🧪 [DTF TEST] RIP設定＆ギャングシート面付けパズルでフィルム歩留まりを最適化しよう");
    const panel = getPanel();
    if (!panel) return;
    panel.innerHTML = `
      <div class="panel-eyebrow"><span class="dtf-badge">🧪 DTF TEST MODE</span> STEP 2 / 7 • RIP設定 & 面付けパズル</div>
      <h2>ギャングシートを手動面付けしよう</h2>
      <p>幅60cmのロールフィルムにパーツを隙間なく並べて歩留まりを上げましょう。<strong>左右反転（ミラー）</strong>・白インク下地・白チョークも忘れずに！</p>
      <button class="btn btn-primary btn-full" id="dtf-open-rip" type="button">📐 面付けパズル＆RIP画面を開く</button>
    `;
    panel.querySelector("#dtf-open-rip").addEventListener("click", openGangSheetModal);
    openGangSheetModal();
  }

  /* ---------------- STEP 3: DTF PRINTER PREP & OUTPUT ---------------- */
  function renderDtfPrint() {
    studio?.setStation?.("desk");
    setDtfHint("🧪 [DTF TEST] 白インク攪拌 → ノズルチェック → PETフィルムへ2層出力");
    const o = state.order;
    const panel = getPanel();
    if (!panel) return;

    const stirred = state.whiteStirPct >= 100;
    panel.innerHTML = `
      <div class="panel-eyebrow"><span class="dtf-badge">🧪 DTF TEST MODE</span> STEP 3 / 7 • DTFプリンター準備 & 出力</div>
      <h2>白インク攪拌 & ノズルチェック</h2>
      <div class="card-box">
        <div class="dtf-row">
          <span>① 白インク攪拌（沈殿防止）</span>
          <strong style="color:${stirred ? "#86efac" : "#fde047"};">${game.artisanMode ? (stirred ? "完了" : "未完了") : `${state.whiteStirPct}%`}</strong>
        </div>
        <button class="btn ${stirred ? "btn-ok" : "btn-primary"} btn-sm" id="dtf-btn-stir" type="button">
          ${stirred ? "✓ 白インク攪拌完了" : "🫧 白インクボトルを振る (+25%)"}
        </button>
      </div>
      <div class="card-box">
        <div class="dtf-row">
          <span>② ノズルチェック状態</span>
          <strong style="color:${!state.nozzleChecked ? "#94a3b8" : state.nozzleClogged ? "#fca5a5" : "#86efac"};">
            ${!state.nozzleChecked ? "未確認" : state.nozzleClogged ? "⚠ ノズル欠け検出！" : "✓ 全ノズル正常"}
          </strong>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-ghost btn-sm" id="dtf-btn-nozzle" type="button">🔍 ノズルチェック印刷</button>
          ${state.nozzleClogged ? `<button class="btn btn-primary btn-sm" id="dtf-btn-clean" type="button">🧼 ヘッドクリーニング</button>` : ""}
        </div>
      </div>
      <div class="dtf-preview-box">
        <canvas id="dtf-print-preview" width="180" height="180" style="border-radius:6px;background:${o.garmentColor};"></canvas>
        <span style="font-size:11px;color:#94a3b8;">PETフィルム出力プレビュー（${state.printedFilm ? "出力完了" : "待機中"}）</span>
      </div>
      <button class="btn btn-primary btn-full" id="dtf-btn-run-print" type="button">
        ${state.printedFilm ? "✓ 出力完了 → STEP 4 パウダー塗布へ" : "🖨 CMYK＋白 2層フィルム出力を実行"}
      </button>
    `;

    const prevCan = panel.querySelector("#dtf-print-preview");
    drawDtfFullColorArtwork(prevCan.getContext("2d"), o.designId, 180, {
      mirrored: state.mirrorOn,
      nozzleStreaks: state.nozzleClogged,
    });

    panel.querySelector("#dtf-btn-stir").addEventListener("click", () => {
      state.whiteStirPct = Math.min(100, state.whiteStirPct + 25);
      renderDtfPrint();
    });
    panel.querySelector("#dtf-btn-nozzle").addEventListener("click", () => {
      state.nozzleChecked = true;
      renderDtfPrint();
    });
    panel.querySelector("#dtf-btn-clean")?.addEventListener("click", () => {
      state.nozzleClogged = false;
      state.nozzleChecked = true;
      renderDtfPrint();
    });
    panel.querySelector("#dtf-btn-run-print").addEventListener("click", () => {
      if (!state.printedFilm) {
        state.printedFilm = true;
        renderDtfPrint();
        return;
      }
      goToDtfStep("dtf_powder");
    });
  }

  /* ---------------- STEP 4: HOT-MELT POWDER & SHAKE ---------------- */
  function renderDtfPowder() {
    studio?.setStation?.("desk");
    setDtfHint("🧪 [DTF TEST] ホットメルトパウダーを均一に散布し、余白の余分な粉をシェイクで落とそう");
    const panel = getPanel();
    if (!panel) return;
    const coated = state.powderPct >= 100;

    panel.innerHTML = `
      <div class="panel-eyebrow"><span class="dtf-badge">🧪 DTF TEST MODE</span> STEP 4 / 7 • パウダー塗布 & シェイク</div>
      <h2>ホットメルトパウダー定着準備</h2>
      <div class="card-box">
        <div class="dtf-row">
          <span>① パウダー散布（濡れたインク面）</span>
          <strong style="color:${coated ? "#86efac" : "#fde047"};">${game.artisanMode ? (coated ? "完了" : "塗布中") : `${state.powderPct}%`}</strong>
        </div>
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
    studio?.setStation?.("desk");
    setDtfHint("🧪 [DTF TEST] キュアオーブンでパウダーをオレンジピール状に溶融定着させよう");
    const o = state.order;
    const panel = getPanel();
    if (!panel) return;

    panel.innerHTML = `
      <div class="panel-eyebrow"><span class="dtf-badge">🧪 DTF TEST MODE</span> STEP 5 / 7 • キュア乾燥</div>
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
    studio?.setStation?.("heatpress");
    setDtfHint("🧪 [DTF TEST] 予熱 → 本プレス → 45℃以下まで冷却 → コールドピール！");
    const o = state.order;
    const spec = o.dtfSpec;
    const panel = getPanel();
    if (!panel) return;

    const tempPct = Math.max(0, Math.min(100, Math.round(((state.surfaceTemp - 25) / 145) * 100)));
    const coolReady = state.surfaceTemp <= 45;
    const bleedNow = typeof spec.sublimationBleedTemp === "number" && state.mainPressed && state.pressTemp >= spec.sublimationBleedTemp;
    const tearNow = state.peeled && state.peelTempCaptured >= 55;

    panel.innerHTML = `
      <div class="panel-eyebrow"><span class="dtf-badge">🧪 DTF TEST MODE</span> STEP 6 / 7 • 圧着プレス & コールドピール</div>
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
            <button class="btn ${state.fanOn ? "btn-ok" : "btn-ghost"} btn-sm" id="dtf-btn-fan" type="button" ${state.peeled ? "disabled" : ""}>
              ${state.fanOn ? "🌀 冷却ファン稼働中" : "🌀 冷却ファンON"}
            </button>
            <button class="btn ${state.peeled ? "btn-ok" : "btn-primary"} btn-sm" id="dtf-btn-peel" type="button" ${state.peeled ? "disabled" : ""}>
              ${state.peeled ? `✓ 剥がし完了 (${Math.round(state.peelTempCaptured)}℃)` : "✋ フィルムを剥がす"}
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
        📦 STEP 7 梱包・メンテ＆納品へ（残ロット自動量産）
      </button>
    `;

    const gCan = panel.querySelector("#dtf-garment-preview");
    drawDtfFullColorArtwork(gCan.getContext("2d"), o.designId, 170, {
      mirrored: state.mirrorOn,
      bleed: bleedNow,
      tear: tearNow,
      nozzleStreaks: state.nozzleClogged,
    });

    panel.querySelector("#dtf-btn-preheat").addEventListener("click", () => {
      state.preheated = true;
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
      studio?.setHeatPressState?.({ closed: false, progress: 1 });
      stopCoolTimer();
      coolTimerId = setInterval(() => {
        if (!state || state.peeled) {
          stopCoolTimer();
          return;
        }
        const rate = state.fanOn ? 50 : 20; // -50°C/s with fan, -20°C/s natural
        state.surfaceTemp = Math.max(28, state.surfaceTemp - rate * 0.1);
        const tEl = document.getElementById("dtf-surf-temp");
        const fEl = document.getElementById("dtf-temp-fill");
        if (tEl) {
          tEl.textContent = `${Math.round(state.surfaceTemp)}℃`;
          tEl.style.color = state.surfaceTemp <= 45 ? "#86efac" : state.surfaceTemp >= 55 ? "#fca5a5" : "#fde047";
        }
        if (fEl) {
          const pct = Math.max(0, Math.min(100, Math.round(((state.surfaceTemp - 25) / 145) * 100)));
          fEl.style.width = `${pct}%`;
          fEl.style.background = state.surfaceTemp <= 45 ? "#4ade80" : state.surfaceTemp >= 55 ? "#ef4444" : "#facc15";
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
      goToDtfStep("dtf_result");
    });
  }

  /* ---------------- STEP 7: PACKING, MAINTENANCE & TEST RESULT ---------------- */
  function renderDtfResult() {
    studio?.setStation?.("showcase");
    if (game.artisanMode) setGuideHidden?.(false);
    setDtfHint("🧪 [DTF TEST] 梱包・メンテナンスを完了して評価を確認しよう（本番ランキング非反映）");
    const o = state.order;
    const panel = getPanel();
    if (!panel) return;

    const ripEv =
      state.ripEval ||
      evaluateGangSheetLayout(state.placedParts, {
        mirrorOn: state.mirrorOn,
        whiteUnderbase: state.whiteUnderbase,
        chokeOn: state.chokeOn,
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
    const finalProfit = state.quoteProfit + (ripEv.filmBonusProfit || 0);
    const starStr = "★".repeat(assessed.stars) + "☆".repeat(5 - assessed.stars);

    panel.innerHTML = `
      <div class="panel-eyebrow"><span class="dtf-badge">🧪 DTF TEST MODE（本番非反映）</span> STEP 7 / 7 • 梱包・メンテ & 査定</div>
      <h2>DTF査定 ${assessed.totalScore} 点 <span style="font-size:15px;">${starStr}</span></h2>

      <div class="card-box">
        <strong>🧹 納品梱包 & DTFメンテナンス</strong>
        <button class="btn ${state.packed ? "btn-ok" : "btn-ghost"} btn-sm" id="dtf-c-pack" type="button">
          ${state.packed ? `✓ ${o.packingLabel} 完了` : `📦 ${o.packingLabel}`}
        </button>
        <button class="btn ${state.powderRecovered ? "btn-ok" : "btn-ghost"} btn-sm" id="dtf-c-powder" type="button">
          ${state.powderRecovered ? "✓ 余剰パウダー回収済み" : "❄ 余剰パウダーを回収する"}
        </button>
        <button class="btn ${state.headCapped ? "btn-ok" : "btn-ghost"} btn-sm" id="dtf-c-cap" type="button">
          ${state.headCapped ? "✓ ヘッドキャッピング完了" : "🔒 プリンターヘッドをキャッピング"}
        </button>
      </div>

      <div class="card-box">
        <div class="score-grid">
          <span>見積もり (20%)</span><strong>${state.quoteScore} 点</strong>
          <span>RIP・面付け歩留まり ${ripEv.yieldPct}% (15%)</span><strong>${ripEv.vectorScore} 点</strong>
          <span>DTF出力・パウダー・キュア (25%)</span><strong>${prepEv.plateScore} 点</strong>
          <span>ヒートプレス・ピール (25%)</span><strong>${pressEv.printScore} 点</strong>
          <span>梱包・メンテ (15%)</span><strong>${cleanEv.cleanupScore} 点</strong>
          <span>フィルム歩留まり粗利調整</span><strong style="color:${ripEv.filmBonusProfit >= 0 ? "#86efac" : "#fca5a5"};">${ripEv.filmBonusProfit >= 0 ? `+¥${ripEv.filmBonusProfit.toLocaleString()}` : `-¥${Math.abs(ripEv.filmBonusProfit).toLocaleString()}`}</strong>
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
        <button class="btn btn-primary" id="dtf-retry" type="button">↺ 最初から再テスト</button>
        <button class="btn btn-ghost" id="dtf-exit" type="button">タイトルへ戻る</button>
      </div>
    `;

    panel.querySelector("#dtf-c-pack").addEventListener("click", () => {
      state.packed = true;
      renderDtfResult();
    });
    panel.querySelector("#dtf-c-powder").addEventListener("click", () => {
      state.powderRecovered = true;
      renderDtfResult();
    });
    panel.querySelector("#dtf-c-cap").addEventListener("click", () => {
      state.headCapped = true;
      renderDtfResult();
    });
    panel.querySelector("#dtf-retry").addEventListener("click", () => {
      initOrderState(o);
      goToDtfStep("dtf_quote");
    });
    panel.querySelector("#dtf-exit").addEventListener("click", () => {
      cleanup();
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
      state.mirrorOn = true;
      state.whiteUnderbase = order.dtfSpec.recommendedWhite;
      state.chokeOn = true;
    }
    if ((step === "dtf_press" || step === "dtf_result") && !state.cured) {
      state.whiteStirPct = 100;
      state.nozzleChecked = true;
      state.printedFilm = true;
      state.powderPct = 100;
      state.shakeCleaned = true;
      state.cured = true;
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
    cleanup,
    getState: () => state,
  };
}
