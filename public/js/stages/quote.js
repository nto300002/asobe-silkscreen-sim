/**
 * STEP 1 / 8 — StudioMail Inquiry, Market Price Context & Unified Estimate Sheet.
 * Extracted from app.js to keep stage logic modular.
 */
import { ART_SIZE } from "../artwork.js";
import { evaluateQuote, computeQuoteAssessmentProfile } from "../orders.js";
import { uiIcon } from "../components/icons.js";

function resolveEffectiveQuoteOrder(rawOrder, lotSize, isDtf) {
  const baseQty = Math.max(1, Number(rawOrder.quantity) || 1);
  const effectiveQty = Number(lotSize) >= 10 ? Number(lotSize) : baseQty;
  const qtyScale = effectiveQty / baseQty;
  const defaultPlate = isDtf ? 0 : 8000;
  if (qtyScale === 1) {
    return { order: rawOrder, defaultPlate };
  }
  const baseIdeal = Number(rawOrder.idealQuote) || 0;
  const baseBudget = Number(rawOrder.budget ?? rawOrder.maxBudget ?? baseIdeal) || 0;
  const baseMatCost = Number(rawOrder.materialCost) || 0;
  const scaledBudget = Math.round(defaultPlate + ((baseBudget - defaultPlate) / baseQty) * effectiveQty);
  return {
    defaultPlate,
    order: {
      ...rawOrder,
      quantity: effectiveQty,
      idealQuote: Math.round(defaultPlate + ((baseIdeal - defaultPlate) / baseQty) * effectiveQty),
      budget: scaledBudget,
      maxBudget: scaledBudget,
      materialCost: Math.round(baseMatCost * qtyScale),
    },
  };
}

export function renderQuoteStage({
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
  getActiveKeyHandler,
  setActiveKeyHandler,
  setOpenPcQuoteAppFn,
  onAccepted,
}) {
  studio.setStation("desk");
  setHint("3Dデスク上のPC画面をクリックして、顧客からのメール確認＆見積もり作成を行おう！");
  const isDtf = game.order.printMethod === "dtf";
  const { order: o, defaultPlate } = resolveEffectiveQuoteOrder(game.order, game.lotSize, isDtf);
  const budgetVal = Number(o.budget ?? o.maxBudget ?? o.idealQuote) || 0;
  const defaultUnit = Math.round((o.idealQuote - defaultPlate) / o.quantity / 50) * 50;

  const quotePresets = [
    {
      id: "easy",
      label: "Easy",
      sub: "相場・安心査定",
      colorClass: "gm-preset-easy",
      plate: defaultPlate,
      unit: defaultUnit,
    },
    {
      id: "normal",
      label: "Normal",
      sub: "予算目安・やや厳格",
      colorClass: "gm-preset-normal",
      plate: defaultPlate,
      unit: Math.max(defaultUnit + 50, Math.round((o.idealQuote * 1.14 - defaultPlate) / o.quantity / 50) * 50),
    },
    {
      id: "hard",
      label: "Hard",
      sub: "高単価・超厳格",
      colorClass: "gm-preset-hard",
      plate: isDtf ? 0 : defaultPlate + 2000,
      unit: Math.max(
        defaultUnit + 100,
        Math.round((o.idealQuote * 1.28 - (isDtf ? 0 : defaultPlate + 2000)) / o.quantity / 50) * 50
      ),
    },
  ];

  let plateFee = defaultPlate;
  let unitPrice = defaultUnit;
  let quoteHelpOpen = false;

  // Draw desktop inbox notification preview onto the 3D PC monitor (strictly fitted inside box!)
  const mailCan = document.createElement("canvas");
  mailCan.width = ART_SIZE;
  mailCan.height = ART_SIZE;
  const mctx = mailCan.getContext("2d");

  const drawWrappedLine = (text, x, y, maxW, lineH, maxLines = 2) => {
    const chars = Array.from(String(text || ""));
    const lines = [];
    let cur = "";
    for (const ch of chars) {
      const next = cur + ch;
      const w = (typeof mctx.measureText === "function" ? mctx.measureText(next)?.width : null) ?? next.length * 14;
      if (w > maxW && cur.length > 0) {
        lines.push(cur);
        cur = ch;
        if (lines.length >= maxLines) break;
      } else {
        cur = next;
      }
    }
    if (lines.length < maxLines && cur) lines.push(cur);
    if (lines.length === maxLines && chars.join("").length > lines.join("").length) {
      lines[maxLines - 1] = lines[maxLines - 1].slice(0, Math.max(1, lines[maxLines - 1].length - 1)) + "…";
    }
    lines.forEach((ln, idx) => mctx.fillText(ln, x, y + idx * lineH, maxW));
    return y + lines.length * lineH;
  };

  mctx.fillStyle = "#0f172a";
  mctx.fillRect(0, 0, ART_SIZE, ART_SIZE);
  mctx.fillStyle = "#1e3a8a";
  mctx.fillRect(0, 0, ART_SIZE, 62);
  mctx.fillStyle = "#ffffff";
  mctx.font = "bold 22px 'Noto Sans JP', sans-serif";
  mctx.fillText("StudioMail — 受信トレイ (1件の未読)", 20, 40, ART_SIZE - 40);

  const boxX = 24;
  const boxY = 84;
  const boxW = ART_SIZE - 48;
  const boxH = 264;
  const padX = 20;
  const innerW = boxW - padX * 2;

  mctx.fillStyle = "#1e293b";
  mctx.strokeStyle = "#38bdf8";
  mctx.lineWidth = 4;
  mctx.fillRect(boxX, boxY, boxW, boxH);
  mctx.strokeRect(boxX, boxY, boxW, boxH);

  let curY = boxY + 38;
  mctx.fillStyle = "#fde047";
  mctx.font = "bold 20px 'Noto Sans JP', sans-serif";
  curY = drawWrappedLine(`📩 新着：${o.clientName}`, boxX + padX, curY, innerW, 26, 2) + 8;

  mctx.fillStyle = "#e2e8f0";
  mctx.font = "bold 18px 'Noto Sans JP', sans-serif";
  curY = drawWrappedLine(`件名：${o.title}`, boxX + padX, curY, innerW, 24, 2) + 8;

  mctx.fillStyle = "#94a3b8";
  mctx.font = "16px 'Noto Sans JP', sans-serif";
  curY = drawWrappedLine(`仕様：${o.inkTypeLabel} / ${o.thicknessLabel}（${o.quantity}枚）`, boxX + padX, curY, innerW, 22, 2) + 8;
  mctx.fillStyle = "#86efac";
  mctx.font = "bold 17px 'Noto Sans JP', sans-serif";
  mctx.fillText(`予算目安：¥${budgetVal.toLocaleString()}`, boxX + padX, Math.min(curY, boxY + boxH - 18), innerW);

  mctx.fillStyle = "#2563eb";
  mctx.fillRect(68, 376, ART_SIZE - 136, 68);
  mctx.fillStyle = "#ffffff";
  mctx.font = "bold 22px 'Noto Sans JP', sans-serif";
  mctx.textAlign = "center";
  mctx.fillText("PC画面をクリックして開く", ART_SIZE / 2, 418, ART_SIZE - 156);
  studio.updateFilmCanvas(mailCan, true);

  function detachKeyHandler() {
    const cur = getActiveKeyHandler();
    if (cur) {
      window.removeEventListener("keydown", cur);
      setActiveKeyHandler(null);
    }
  }

  function drawGuideCard() {
    panel.innerHTML = `
      <div class="panel-eyebrow">${isDtf ? "STEP 1 / 9 • PCで見積もり & 受注（DTF）" : "STEP 1 / 8 • PCで見積もり & 受注"}</div>
      <h2>${o.clientAvatar} ${o.clientName}</h2>
      <p>3Dデスク上の<strong>PCモニターをクリック</strong>してメール画面を開き、相場感のやり取りを参考に見積金額を決定して送信しましょう。</p>
      <div class="card-box">
        <div class="meter-label"><span>案件</span><strong>${escapeHtml(o.title)}</strong></div>
        <div class="meter-label"><span>仕様</span><span>${o.inkTypeLabel} / ${o.thicknessLabel}</span></div>
        <div class="meter-label"><span>基準相場</span><strong>¥${(defaultPlate + defaultUnit * o.quantity).toLocaleString()}</strong></div>
      </div>
      <button class="btn btn-primary btn-full" id="btn-open-pc-quote">${uiIcon("mail", 16)} PCでメール＆見積書を開く</button>
    `;
    panel.querySelector("#btn-open-pc-quote").addEventListener("click", openPcQuoteApp);
  }

  function drawPcQuoteModal() {
    const total = plateFee + unitPrice * o.quantity;
    const matCost = Number(o.materialCost) || 0;
    const estProfit = total - matCost;
    const defaultTotal = defaultPlate + defaultUnit * o.quantity;
    const prof = computeQuoteAssessmentProfile(o, total);
    const clientEmail = `${o.designId}@client-order.jp`;
    const studioName = (studioNameInput?.value || "アソベ印刷工房").trim() || "アソベ印刷工房";
    if (pcMailClientTab) {
      pcMailClientTab.textContent = `受信トレイ (1) - ${o.title} - StudioMail`;
    }

    pcQuoteBody.innerHTML = `
      <div class="gm-subject-row">
        <h3>${escapeHtml(o.title)}（${o.quantity}枚）</h3>
        <span class="gm-chip gm-chip-blue">${o.inkTypeLabel} / ${o.thicknessLabel}</span>
      </div>

      <!-- Minimal Single-Line Client Message -->
      <div class="gm-msg gm-msg-client-highlight">
        <div class="gm-msg-avatar">${o.clientAvatar}</div>
        <div class="gm-msg-main">
          <div class="gm-msg-meta">
            <span class="gm-msg-sender">${o.clientName}</span>
            <span class="gm-msg-time">10:18</span>
          </div>
          <div class="gm-msg-body" style="color:#e0f2fe;">
            <span class="gm-hl-cyan">${o.garmentLabel} ${o.quantity}枚</span>をお願いします。予算目安は <span class="gm-hl-budget">¥${budgetVal.toLocaleString()}</span> です（${isDtf ? "DTFのため製版代¥0・" : ""}高単価ほど査定厳しめ）。
          </div>
        </div>
      </div>

      <!-- Unified Minimal Estimate Sheet -->
      <div class="gm-reply-composer">
        <div class="gm-reply-header">
          <span>📄 <strong>御見積書</strong></span>
          <button class="btn btn-ghost btn-sm" id="pc-q-reset-default" type="button" style="padding:3px 9px;font-size:11px;">基準額に戻す</button>
        </div>

        <div class="gm-preset-row" id="pc-q-presets" role="group" aria-label="難易度・価格帯プリセット">
          ${quotePresets
            .map((pr) => {
              const prTotal = pr.plate + pr.unit * o.quantity;
              const prProf = computeQuoteAssessmentProfile(o, prTotal);
              const active = plateFee === pr.plate && unitPrice === pr.unit;
              return `
              <button class="gm-preset-btn ${pr.colorClass} ${active ? "active" : ""}" data-preset="${pr.id}" type="button">
                <span class="gm-preset-top">
                  <strong>${pr.label}</strong>
                  <span class="gm-preset-price">¥${prTotal.toLocaleString()}</span>
                </span>
                <span class="gm-preset-sub">目標 ${prProf.targetScore}点〜</span>
              </button>
            `;
            })
            .join("")}
        </div>

        <div id="pc-estimate-inputs" class="${quoteHelpOpen ? "gm-step-highlight" : ""}" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:2px;">
          <div class="gm-estimate-row">
            <div>
              <div style="font-size:13px;font-weight:700;color:#f8fafc;">製版代</div>
              <div style="font-size:11px;color:#94a3b8;">${isDtf ? "DTFは製版不要（固定 ¥0）" : `基準 ¥${defaultPlate.toLocaleString()}`}</div>
            </div>
            <label style="display:inline-flex;align-items:center;gap:5px;">
              <span style="color:#94a3b8;font-weight:700;">¥</span>
              <input id="pc-q-plate-num" class="gm-price-input" type="number" min="0" max="100000" step="100" value="${plateFee}" ${isDtf ? "disabled" : ""} aria-label="製版代" />
            </label>
          </div>

          <div class="gm-estimate-row">
            <div>
              <div style="font-size:13px;font-weight:700;color:#f8fafc;">印刷単価（×${o.quantity}）</div>
              <div style="font-size:11px;color:#94a3b8;">基準 ¥${defaultUnit.toLocaleString()}</div>
            </div>
            <label style="display:inline-flex;align-items:center;gap:5px;">
              <span style="color:#94a3b8;font-weight:700;">¥</span>
              <input id="pc-q-unit-num" class="gm-price-input" type="number" min="0" max="10000" step="10" value="${unitPrice}" aria-label="印刷単価" />
            </label>
          </div>
        </div>

        <div class="gm-quote-summary" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding:8px 12px;border-radius:10px;background:rgba(15,23,42,0.72);border:1px solid rgba(148,163,184,0.22);font-size:12.5px;">
          <span>合計：<strong id="pc-q-total" style="font-size:15px;color:#ffffff;">¥${total.toLocaleString()}</strong></span>
          <span>粗利：<strong id="pc-q-profit" style="color:${estProfit > 5000 ? "#4ade80" : "#f87171"}">¥${estProfit.toLocaleString()}</strong></span>
          <span>🎯 目標：<strong id="pc-q-target" style="color:${prof.tierColor};">${prof.targetScore}点〜</strong></span>
          <span>⚖ 査定：<strong id="pc-q-strict" style="color:${prof.tierColor};">${prof.strictness}倍</strong></span>
        </div>

        <div class="gm-send-row">
          <button class="gm-send-btn" id="pc-btn-send-quote" type="button">
            見積書を送信して受注 (Enter)
          </button>
          <span id="pc-quote-feedback" style="font-size:12px;font-weight:700;color:#fde047;"></span>
        </div>
      </div>
    `;

    const plateNumInput = pcQuoteBody.querySelector("#pc-q-plate-num");
    const unitNumInput = pcQuoteBody.querySelector("#pc-q-unit-num");
    const totalEl = pcQuoteBody.querySelector("#pc-q-total");
    const profitEl = pcQuoteBody.querySelector("#pc-q-profit");
    const targetEl = pcQuoteBody.querySelector("#pc-q-target");
    const strictEl = pcQuoteBody.querySelector("#pc-q-strict");

    const syncQuoteLiveUI = () => {
      const nextTotal = plateFee + unitPrice * o.quantity;
      const nextProfit = nextTotal - matCost;
      const nextProf = computeQuoteAssessmentProfile(o, nextTotal);
      if (totalEl) totalEl.textContent = `¥${nextTotal.toLocaleString()}`;
      if (profitEl) {
        profitEl.textContent = `¥${nextProfit.toLocaleString()}`;
        profitEl.style.color = nextProfit > 5000 ? "#4ade80" : "#f87171";
      }
      if (targetEl) {
        targetEl.textContent = `${nextProf.targetScore}点〜`;
        targetEl.style.color = nextProf.tierColor;
      }
      if (strictEl) {
        strictEl.textContent = `${nextProf.strictness}倍`;
        strictEl.style.color = nextProf.tierColor;
      }
      pcQuoteBody.querySelectorAll(".gm-preset-btn").forEach((btn) => {
        const pr = quotePresets.find((x) => x.id === btn.dataset.preset);
        btn.classList.toggle("active", Boolean(pr && plateFee === pr.plate && unitPrice === pr.unit));
      });
    };

    pcQuoteBody.querySelectorAll(".gm-preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pr = quotePresets.find((x) => x.id === btn.dataset.preset);
        if (!pr) return;
        plateFee = pr.plate;
        unitPrice = pr.unit;
        plateNumInput.value = String(pr.plate);
        unitNumInput.value = String(pr.unit);
        syncQuoteLiveUI();
      });
    });

    plateNumInput.addEventListener("input", (e) => {
      const raw = Number(e.target.value);
      if (Number.isFinite(raw) && raw >= 0) {
        plateFee = Math.round(raw);
        syncQuoteLiveUI();
      }
    });
    plateNumInput.addEventListener("blur", () => {
      if (!Number.isFinite(plateFee) || plateFee < 0) plateFee = defaultPlate;
      plateNumInput.value = String(plateFee);
      syncQuoteLiveUI();
    });
    unitNumInput.addEventListener("input", (e) => {
      const raw = Number(e.target.value);
      if (Number.isFinite(raw) && raw >= 0) {
        unitPrice = Math.round(raw);
        syncQuoteLiveUI();
      }
    });
    unitNumInput.addEventListener("blur", () => {
      if (!Number.isFinite(unitPrice) || unitPrice < 0) unitPrice = defaultUnit;
      unitNumInput.value = String(unitPrice);
      syncQuoteLiveUI();
    });
    pcQuoteBody.querySelector("#pc-q-reset-default").addEventListener("click", () => {
      plateFee = defaultPlate;
      unitPrice = defaultUnit;
      plateNumInput.value = String(defaultPlate);
      unitNumInput.value = String(defaultUnit);
      syncQuoteLiveUI();
    });

    const renderHelpBubble = () => {
      if (!pcQuoteHelpBubble) return;
      pcQuoteHelpBubble.classList.toggle("hidden", !quoteHelpOpen);
      if (!quoteHelpOpen) return;
      pcQuoteHelpBubble.innerHTML = `
        <div style="font-weight:800;color:#fde047;margin-bottom:4px;">見積もり決定の手順</div>
        <div>メールの相場感を参考に、強調された<strong>製版代・印刷単価</strong>を入力して<strong>「見積書を送信して受注する」</strong>（<kbd class="gm-kbd-hint">Enter</kbd>）を押してください。高単価ほど納品時の査定が厳しくなります。</div>
      `;
    };

    if (pcQuoteHelpBtn) {
      pcQuoteHelpBtn.onclick = () => {
        quoteHelpOpen = !quoteHelpOpen;
        const inpWrap = pcQuoteBody.querySelector("#pc-estimate-inputs");
        if (inpWrap) inpWrap.classList.toggle("gm-step-highlight", quoteHelpOpen);
        renderHelpBubble();
      };
    }

    const submitQuoteAction = () => {
      const result = evaluateQuote(o, plateFee, unitPrice, 16);
      const fb = pcQuoteBody.querySelector("#pc-quote-feedback");
      if (fb) fb.textContent = result.message;
      if (result.accepted) {
        game.scores.quote = result.quoteScore;
        game.profit = result.profit;
        game.totalQuote = result.totalQuote;
        game.quoteStrictness = result.strictness;
        game.quoteTargetScore = result.targetScore;
        game.quotePriceRatio = result.priceRatio;
        pcQuoteModal.classList.add("hidden");
        detachKeyHandler();
        if (typeof onAccepted === "function") {
          playStepClearEffect("見積り・受注完了！", () => onAccepted({ ...result, unitPrice, plateFee }));
        } else {
          playStepClearEffect("見積り・受注完了！", () => goToStep("vector"));
        }
      }
    };

    pcQuoteBody.querySelector("#pc-btn-send-quote").addEventListener("click", submitQuoteAction);

    detachKeyHandler();
    const keyHandler = (e) => {
      if (pcQuoteModal.classList.contains("hidden")) return;
      const tag = e.target?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA";

      if (e.key === "?" && !typing) {
        e.preventDefault();
        quoteHelpOpen = !quoteHelpOpen;
        const inpWrap = pcQuoteBody.querySelector("#pc-estimate-inputs");
        if (inpWrap) inpWrap.classList.toggle("gm-step-highlight", quoteHelpOpen);
        renderHelpBubble();
        return;
      }
      if (e.key === "Enter" && !typing) {
        e.preventDefault();
        submitQuoteAction();
      }
    };
    setActiveKeyHandler(keyHandler);
    window.addEventListener("keydown", keyHandler);

    if (pcQuoteBottomTutText) {
      pcQuoteBottomTutText.textContent =
        "メール内の相場感を参考に製版代・印刷単価を入力して送信しよう。高く見積もるほど粗利は増えますが納品時の査定が厳しくなり、目標スコアを超えると⭐評判UP・下回ると評判DOWN！";
    }
    renderHelpBubble();
  }

  function openPcQuoteApp() {
    quoteHelpOpen = false;
    if (pcUrlPill) pcUrlPill.textContent = "🔒  https://mail.silkscreen-studio.jp/mail/u/0/#inbox/FMfcgzGtx";
    pcQuoteModal.classList.remove("hidden");
    drawPcQuoteModal();
  }

  if (pcQuoteClose) {
    pcQuoteClose.onclick = () => {
      pcQuoteModal.classList.add("hidden");
      detachKeyHandler();
      drawGuideCard();
    };
  }

  setOpenPcQuoteAppFn(openPcQuoteApp);
  drawGuideCard();
}
