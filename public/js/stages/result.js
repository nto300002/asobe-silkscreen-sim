/**
 * STEP 8 / 8 — Delivery Showcase, Strict Assessment, Reputation Update & Save Choice.
 * Extracted from app.js to keep stage logic modular.
 */
import { submitScore } from "../api.js";
import { computeFinalAssessment } from "../scoring.js";
import { uiIcon } from "../components/icons.js";

export function renderResultStage({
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
  openStudioManager,
}) {
  studio.setStation("showcase");
  setGuideHidden(false);
  setHint("完成作品を3D展示中！「保存して終了」または「保存せず終了」を選んでください");

  const plateScore = Math.round((game.scores.emulsion + game.scores.exposure + game.scores.washout) / 3);
  const { rawTotalScore, strictness, totalScore, stars } = computeFinalAssessment({
    quoteScore: game.scores.quote,
    vectorScore: game.scores.vector,
    plateScore,
    printScore: game.scores.print,
    cleanupScore: game.scores.cleanup,
    quoteStrictness: game.quoteStrictness,
  });
  const targetScore = Math.max(70, Math.min(96, Number(game.quoteTargetScore) || 74));
  const priceRatio = Math.max(0.5, Number(game.quotePriceRatio) || 1);
  const passedTarget = totalScore >= targetScore;

  if (!game.reputationAppliedForOrder) {
    game.reputationAppliedForOrder = true;
    const prevRep = loadStudioReputation();
    if (game.tutorialMode) {
      game.lastRepResult = { prevRep, nextRep: prevRep, repDelta: 0, isTutorial: true };
    } else {
      const repDelta = passedTarget
        ? Math.min(14, Math.max(3, Math.round(4 + (totalScore - targetScore) * 0.45 + Math.max(0, priceRatio - 1) * 12)))
        : -Math.min(16, Math.max(4, Math.round(4 + (targetScore - totalScore) * 0.55 + Math.max(0, priceRatio - 1) * 14)));
      const nextRep = saveStudioReputation(prevRep + repDelta);
      game.lastRepResult = { prevRep, nextRep, repDelta, isTutorial: false };
      renderReputationUI();
    }
  }
  const repInfo = game.lastRepResult || {
    prevRep: loadStudioReputation(),
    nextRep: loadStudioReputation(),
    repDelta: 0,
    isTutorial: Boolean(game.tutorialMode),
  };

  const starStr = "★".repeat(stars) + "☆".repeat(5 - stars);

  const clientComment = passedTarget
    ? stars >= 5
      ? "「想像以上のくっきりした仕上がりです！この金額を出した甲斐がありました！また必ずお願いします！」"
      : "「期待以上の綺麗な仕上がりですね！スタッフ全員で喜んで使います。ありがとうございました！」"
    : strictness > 1.05
      ? "「少し高めの見積もりだったので期待していましたが、仕上がりが目標基準に届きませんでした…」"
      : "「少し滲みやズレが気になりました。次回はさらに綺麗な仕上がりを期待しています。」";

  let updatedBudget = null;
  let skippedForDevTest = false;
  if (!game.profitCreditedForOrder && typeof creditOrderProfitToEconomy === "function") {
    game.profitCreditedForOrder = true;
    const eco = creditOrderProfitToEconomy(game.profit);
    if (eco?.skippedForDevTest) {
      skippedForDevTest = true;
    } else if (!eco?.skippedForNonManagement) {
      updatedBudget = eco?.budget ?? null;
    }
  }

  const st = computeHourlyWageStats();
  const printTimeJp = formatRealTimeJp(st.totalSec);
  const drySum = game.lastDryingSummary;
  const dryBadgeHtml = drySum
    ? drySum.isRightDryer
      ? ` <span style="font-size:10.5px;padding:1px 6px;border-radius:999px;background:rgba(34,197,94,0.2);color:#86efac;border:1px solid rgba(74,222,128,0.45);font-weight:700;margin-left:4px;">✓ 乾燥OK（${drySum.dryerName}）</span>`
      : ` <span style="font-size:10.5px;padding:1px 6px;border-radius:999px;background:rgba(248,113,113,0.2);color:#fca5a5;border:1px solid rgba(248,113,113,0.45);font-weight:700;margin-left:4px;">⚠ 乾燥ミスマッチ（推奨: ${drySum.recommendedNames}）</span>`
    : "";

  panel.innerHTML = `
    <div class="panel-eyebrow">STEP 8 / 8 • 納品 & 顧客評価</div>
    <h2>納品完了！査定 ${totalScore} 点${strictness > 1.02 ? ` <span style="font-size:13px;color:#fde047;">（厳格査定 ${strictness}倍）</span>` : ""}</h2>
    <div class="stars">${starStr}</div>
    <div class="chat-bubble">
      <div class="chat-client">${game.order.clientAvatar} ${game.order.clientName}</div>
      ${clientComment}
    </div>

    <div class="card-box" style="border-color:${repInfo.isTutorial ? "rgba(56,189,248,0.5)" : passedTarget ? "rgba(74,222,128,0.55)" : "rgba(248,113,113,0.55)"};">
      ${(() => {
        const prevTier = typeof getReputationTierInfo === "function" ? getReputationTierInfo(repInfo.prevRep) : null;
        const nextTier = typeof getReputationTierInfo === "function" ? getReputationTierInfo(repInfo.nextRep) : null;
        const rankedUp = prevTier && nextTier && nextTier.level > prevTier.level;
        const barPct = nextTier ? nextTier.pct : Math.min(100, repInfo.nextRep);
        const capStr = nextTier ? (nextTier.isMax ? `${nextTier.max} (MAX)` : `${nextTier.next}`) : "1000";
        return `
      <div class="meter-label">
        <span>⭐ 工房の評判ゲージ（目標 ${targetScore}点 vs 査定 ${totalScore}点）</span>
        <strong style="color:${repInfo.isTutorial ? "#7dd3fc" : repInfo.repDelta >= 0 ? "#4ade80" : "#f87171"};">
          ${repInfo.isTutorial ? `${repInfo.nextRep} / ${capStr}（変動なし）` : `${repInfo.prevRep} → ${repInfo.nextRep} / ${capStr} (${repInfo.repDelta >= 0 ? `+${repInfo.repDelta}` : repInfo.repDelta})`}
        </strong>
      </div>
      <div class="rep-track"><div class="rep-fill" style="width:${barPct}%;"></div></div>
      <div style="font-size:11.5px;color:${repInfo.isTutorial ? "#bae6fd" : rankedUp ? "#fde047" : passedTarget ? "#86efac" : "#fca5a5"};margin-top:4px;font-weight:700;">
        ${
          repInfo.isTutorial
            ? `🔰 チュートリアルモードのため、評判ゲージは増減しません（現在：${getReputationRank(repInfo.nextRep)}）`
            : rankedUp
              ? `🏆 ランクアップ！「${getReputationRank(repInfo.nextRep)}」に昇格しました！${nextTier.isMax ? "（最高ランク到達！）" : `（次まであと ${nextTier.remaining} pt）`}`
              : passedTarget
                ? `🎉 目標スコア（${targetScore}点）を上回り、工房の評判が上がりました！（現在：${getReputationRank(repInfo.nextRep)}${nextTier && !nextTier.isMax ? `・次まであと ${nextTier.remaining} pt` : ""}）`
                : `📉 目標スコア（${targetScore}点）に届かず、工房の評判が下がりました…（現在：${getReputationRank(repInfo.nextRep)}）`
        }
      </div>`;
      })()}
    </div>

    <div class="card-box">
      <div class="score-grid">
        <span>ベクター版下・トンボ (20%)</span><strong>${game.scores.vector} 点</strong>
        <span>製版（フィルム貼り・露光・現像 30%)</span><strong>${plateScore} 点</strong>
        <span>回転台印刷・乾燥定着 (35%)${dryBadgeHtml}</span><strong>${game.scores.print} 点</strong>
        <span>片付け・雑巾版洗い (15%)</span><strong>${game.scores.cleanup} 点</strong>
        ${strictness > 1.02 ? `<span>高単価による厳格査定補正</span><strong style="color:#fde047;">素点 ${rawTotalScore}点 → ${totalScore}点（${strictness}倍）</strong>` : ""}
        <span style="padding-top:6px;border-top:1px solid rgba(255,255,255,0.1);">${game.lotSize >= 10 ? `ロット純利益（${game.lotSize.toLocaleString()}枚）` : "獲得粗利"}</span>
        <strong style="padding-top:6px;border-top:1px solid rgba(255,255,255,0.1);color:#86efac;">¥${game.profit.toLocaleString()}</strong>
        <span style="padding-top:6px;border-top:1px solid rgba(255,255,255,0.1);">${uiIcon("timer", 14)} 印刷時給${st.isArtisan ? `【${uiIcon("flame", 13)} 職人厳格基準】` : ""}（印刷〜梱包 ${printTimeJp}）</span>
        <strong style="padding-top:6px;border-top:1px solid rgba(255,255,255,0.1);color:#fde047;">¥${st.hourlyWage.toLocaleString()} / 時（${st.rank}）</strong>
      </div>
    </div>

    ${
      game.lotSize >= 10 && game.lotSettlement
        ? `
      <div class="card-box" style="border-color:rgba(251,191,36,0.45);">
        <div class="meter-label">
          <span>🏭 ロット量産 収支内訳（${game.lotSettlement.tier?.label || `${game.lotSize}枚`}）</span>
          <strong style="color:#fde68a;">歩留まり ${Math.round((game.lotSettlement.yieldRate || 0) * 100)}%</strong>
        </div>
        <div class="score-grid" style="margin-top:6px;">
          <span>売上（品質係数 x${(game.lotSettlement.masterQualityMult || 1).toFixed(2)}）</span><strong>¥${(game.lotSettlement.revenue || 0).toLocaleString()}</strong>
          <span>材料・ボディ原価</span><strong>-¥${(game.lotSettlement.materialCost || 0).toLocaleString()}</strong>
          <span>不良ロス（予備ボディ ${game.lotSettlement.defectUnits || 0}枚分）</span><strong style="color:#fca5a5;">-¥${(game.lotSettlement.defectLossCost || 0).toLocaleString()}</strong>
          <span>スタッフ人件費</span><strong>-¥${(game.lotSettlement.laborCost || 0).toLocaleString()}</strong>
          ${game.lotSettlement.delayPenalty > 0 ? `<span>トラブル停止遅延ペナルティ</span><strong style="color:#fca5a5;">-¥${game.lotSettlement.delayPenalty.toLocaleString()}</strong>` : ""}
          <span style="padding-top:4px;border-top:1px solid rgba(255,255,255,0.1);">工房純利益</span>
          <strong style="padding-top:4px;border-top:1px solid rgba(255,255,255,0.1);color:#4ade80;">¥${(game.lotSettlement.netProfit || 0).toLocaleString()}</strong>
        </div>
        ${
          game.lotSettlement.ojtExpGained
            ? `<div style="margin-top:6px;font-size:11.5px;color:#7dd3fc;">✨ スタッフOJT経験値 +${game.lotSettlement.ojtExpGained}${game.lotSettlement.leveledUpNames?.length ? ` ／ 昇格: ${game.lotSettlement.leveledUpNames.join("・")}` : ""}</div>`
            : ""
        }
      </div>
    `
        : ""
    }

    <div id="save-status" style="font-size:12px;color:#cbd5e1;text-align:center;">
      ${
        skippedForDevTest
          ? `<span style="color:#94a3b8;">DEVテスト中のため工房資金への自動計上はスキップされました</span><br />`
          : updatedBudget !== null
            ? `<strong style="color:#fde68a;">工房資金に +¥${Math.max(0, Math.round(game.profit || 0)).toLocaleString()} を計上！（所持予算：¥${updatedBudget.toLocaleString()}）</strong><br />`
            : ""
      }
      未保存です（作品コレクション・スコアは自動保存されません）
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <button class="btn btn-ok btn-full" id="btn-save-and-exit" type="button">💾 保存して終了する</button>
      <button class="btn btn-ghost btn-full" id="btn-exit-without-save" type="button">保存せず終了する</button>
    </div>
    ${
      typeof openStudioManager === "function"
        ? `<button class="btn btn-primary btn-full btn-sm" id="btn-result-studio-manager" type="button">${uiIcon("sparkles", 14)} 工房をアップグレード・模様替えする</button>`
        : ""
    }
    <button class="btn btn-ghost btn-full btn-sm" id="btn-result-collection" type="button">🖼 コレクションを見る</button>
  `;

  let resultSaving = false;
  const btnSaveExit = panel.querySelector("#btn-save-and-exit");
  const btnNoSaveExit = panel.querySelector("#btn-exit-without-save");
  const statusEl = panel.querySelector("#save-status");

  panel.querySelector("#btn-result-collection").addEventListener("click", () => {
    openCollectionModal();
  });
  panel.querySelector("#btn-result-studio-manager")?.addEventListener("click", () => {
    openStudioManager?.("scale");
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
        quoteStrictness: strictness,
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
