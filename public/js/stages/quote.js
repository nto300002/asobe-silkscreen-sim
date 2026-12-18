/**
 * STEP 1 / 8 — StudioMail Inquiry, Market Price Context & Unified Estimate Sheet.
 * Extracted from app.js to keep stage logic modular.
 */
import { ART_SIZE } from "../artwork.js";
import { evaluateQuote, computeQuoteAssessmentProfile } from "../orders.js";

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
}) {
  studio.setStation("desk");
  setHint("3Dデスク上のPC画面をクリックして、顧客からのメール確認＆見積もり作成を行おう！");
  const o = game.order;
  const defaultPlate = 8000;
  const defaultUnit = Math.round((o.idealQuote - defaultPlate) / o.quantity / 50) * 50;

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
  mctx.fillText("✉ StudioMail — 受信トレイ (1件の未読)", 20, 40, ART_SIZE - 40);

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
  mctx.fillText(`予算目安：¥${o.budget.toLocaleString()}`, boxX + padX, Math.min(curY, boxY + boxH - 18), innerW);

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
      <div class="panel-eyebrow">STEP 1 / 8 • PCで見積もり & 受注</div>
      <h2>${o.clientAvatar} ${o.clientName}</h2>
      <p>3Dデスク上の<strong>PCモニターをクリック</strong>してメール画面を開き、相場感のやり取りを参考に見積金額を決定して送信しましょう。</p>
      <div class="card-box">
        <div class="meter-label"><span>案件</span><strong>${escapeHtml(o.title)}</strong></div>
        <div class="meter-label"><span>仕様</span><span>${o.inkTypeLabel} / ${o.thicknessLabel}</span></div>
        <div class="meter-label"><span>基準相場</span><strong>¥${(defaultPlate + defaultUnit * o.quantity).toLocaleString()}</strong></div>
      </div>
      <button class="btn btn-primary btn-full" id="btn-open-pc-quote">✉ PCでメール＆見積書を開く</button>
    `;
    panel.querySelector("#btn-open-pc-quote").addEventListener("click", openPcQuoteApp);
  }

  function drawPcQuoteModal() {
    const total = plateFee + unitPrice * o.quantity;
    const estProfit = total - o.materialCost;
    const defaultTotal = defaultPlate + defaultUnit * o.quantity;
    const prof = computeQuoteAssessmentProfile(o, total);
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
            <span class="gm-msg-time">10:12 (8分前)</span>
          </div>
          <div style="font-size:11px;color:#6b7280;margin-bottom:6px;">To: ${studioName} ▾</div>
          <div class="gm-msg-body">${o.greeting}</div>
        </div>
      </div>

      <!-- Message 2: Studio's Market Price Context -->
      <div class="gm-msg">
        <div class="gm-msg-avatar gm-msg-avatar-me">工</div>
        <div class="gm-msg-main">
          <div class="gm-msg-meta">
            <span class="gm-msg-sender">${studioName} <span class="gm-msg-addr">&lt;info@asobe-studio.jp&gt;</span></span>
            <span class="gm-msg-time">10:15 (5分前)</span>
          </div>
          <div class="gm-msg-body">
            お問い合わせありがとうございます！<strong>${o.garmentLabel}（${o.quantity}枚）</strong>の一般的な相場は、
            製版代 <strong>¥${defaultPlate.toLocaleString()}</strong>・印刷単価 <strong>¥${defaultUnit.toLocaleString()}</strong>
            （合計 <strong>¥${defaultTotal.toLocaleString()}</strong> 前後）となっております。ご予算やご希望のクオリティ感をお聞かせください。
          </div>
        </div>
      </div>

      <!-- Message 3: Client's Market Expectation & Strictness Note -->
      <div class="gm-msg" style="background:rgba(56,189,248,0.1);border-radius:10px;padding:10px 12px;border:1px solid rgba(56,189,248,0.32);">
        <div class="gm-msg-avatar">${o.clientAvatar}</div>
        <div class="gm-msg-main">
          <div class="gm-msg-meta">
            <span class="gm-msg-sender">${o.clientName} <span class="gm-msg-addr">&lt;${clientEmail}&gt;</span></span>
            <span class="gm-msg-time">10:18 (新着)</span>
          </div>
          <div class="gm-msg-body" style="color:#e0f2fe;">
            相場のご案内ありがとうございます！こちらとしては <strong>¥${o.budget.toLocaleString()} 前後</strong> を目安に考えています。
            相場より高めの価格でも仕上がりが完璧ならお願いしたいですが、<strong>金額が高いぶん納品時の検品・評価は厳しめに見させていただきます</strong>ね！正式なお見積書をお待ちしています。
          </div>
        </div>
      </div>

      <!-- Unified Single-Screen Estimate Sheet -->
      <div class="gm-reply-composer">
        <div class="gm-reply-header">
          <span>📄 <strong>御見積書（${o.title} / ${o.quantity}枚）</strong></span>
          <button class="btn btn-ghost btn-sm" id="pc-q-reset-default" type="button" style="padding:3px 9px;font-size:11px;">基準額に戻す</button>
        </div>

        <div id="pc-estimate-inputs" class="${quoteHelpOpen ? "gm-step-highlight" : ""}" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:4px;">
          <div class="gm-estimate-row">
            <div>
              <div style="font-size:13px;font-weight:700;color:#f8fafc;">製版代</div>
              <div style="font-size:11px;color:#94a3b8;">基準額：¥${defaultPlate.toLocaleString()}</div>
            </div>
            <label style="display:inline-flex;align-items:center;gap:5px;">
              <span style="color:#94a3b8;font-weight:700;">¥</span>
              <input id="pc-q-plate-num" class="gm-price-input" type="number" min="0" max="100000" step="100" value="${plateFee}" aria-label="製版代" />
            </label>
          </div>

          <div class="gm-estimate-row">
            <div>
              <div style="font-size:13px;font-weight:700;color:#f8fafc;">印刷単価（×${o.quantity}枚）</div>
              <div style="font-size:11px;color:#94a3b8;">基準単価：¥${defaultUnit.toLocaleString()}</div>
            </div>
            <label style="display:inline-flex;align-items:center;gap:5px;">
              <span style="color:#94a3b8;font-weight:700;">¥</span>
              <input id="pc-q-unit-num" class="gm-price-input" type="number" min="0" max="10000" step="10" value="${unitPrice}" aria-label="印刷単価" />
            </label>
          </div>
        </div>

        <div class="gm-quote-summary" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:rgba(15,23,42,0.72);border:1px solid rgba(148,163,184,0.22);font-size:12.5px;">
          <span>お見積り合計：<strong id="pc-q-total" style="font-size:16px;color:#ffffff;">¥${total.toLocaleString()}</strong></span>
          <span>資材原価：¥${o.materialCost.toLocaleString()}</span>
          <span>見込み粗利：<strong id="pc-q-profit" style="color:${estProfit > 5000 ? "#4ade80" : "#f87171"}">¥${estProfit.toLocaleString()}</strong></span>
          <span style="width:100%;padding-top:6px;border-top:1px solid rgba(148,163,184,0.18);display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;font-size:12px;">
            <span>🎯 顧客期待スコア（評判UPライン）：<strong id="pc-q-target" style="color:${prof.tierColor};">${prof.targetScore}点以上</strong></span>
            <span>⚖ 査定厳しさ：<strong id="pc-q-strict" style="color:${prof.tierColor};">${prof.strictness}倍（${prof.tierLabel}）</strong></span>
          </span>
        </div>

        <div class="gm-send-row">
          <button class="gm-send-btn" id="pc-btn-send-quote" type="button">
            見積書を送信して受注する ➤ (Enter)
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
      const nextProfit = nextTotal - o.materialCost;
      const nextProf = computeQuoteAssessmentProfile(o, nextTotal);
      if (totalEl) totalEl.textContent = `¥${nextTotal.toLocaleString()}`;
      if (profitEl) {
        profitEl.textContent = `¥${nextProfit.toLocaleString()}`;
        profitEl.style.color = nextProfit > 5000 ? "#4ade80" : "#f87171";
      }
      if (targetEl) {
        targetEl.textContent = `${nextProf.targetScore}点以上`;
        targetEl.style.color = nextProf.tierColor;
      }
      if (strictEl) {
        strictEl.textContent = `${nextProf.strictness}倍（${nextProf.tierLabel}）`;
        strictEl.style.color = nextProf.tierColor;
      }
    };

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
        playStepClearEffect("見積り・受注完了！", () => goToStep("vector"));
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
