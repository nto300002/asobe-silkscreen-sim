/**
 * Visible 3D Mass-Production & Multi-Studio Parallel Monitor Stage (Phase 2 + Phase 3 + Phase 4).
 * - Runs after the player completes the 2 master copies whenever game.lotSize >= 10.
 * - Phase 3: Honors `auto_carousel` (+60% speed / +3% yield).
 * - Phase 4: When Studio Lv.4+ (2 studios: A/B) or Lv.5 (3 studios: A/B/C), runs parallel studio
 *   state machines with a live Studio Monitor Bar. Only the active studio renders in 3D (60fps),
 *   and switching studios via click, `Tab`, or `Shift+1..3` swaps the 3D station & trouble HUD instantly.
 */
import {
  getLotTier,
  getScaleSpec,
  getStaffTeamMetrics,
  dispatchLineTrouble,
  estimateOrderLotPreview,
  awardStaffOrderExp,
} from "../economy.js";

const TROUBLE_CATALOG = [
  { severity: "MINOR", title: "版の目詰まり（軽微）", desc: "メッシュ端のインクが乾き始めています。ヘラで馴染ませて復旧しましょう。" },
  { severity: "MINOR", title: "インク残量低下（軽微）", desc: "版上のインク溜まりが少なくなっています。インクを補充してください。" },
  { severity: "MAJOR", title: "乾燥ヒーター温度ズレ（重大）", desc: "連続稼働でヒーター温度が低下しました。現場で温度ダイヤルを再調整してください。" },
];

const STUDIO_DEFS = [
  { id: "A", label: "Studio A", sub: "本店シルク", defaultStation: "press_print" },
  { id: "B", label: "Studio B", sub: "第2量産ライン", defaultStation: "press_print" },
  { id: "C", label: "Studio C", sub: "DTF専用ライン", defaultStation: "dry_heatpress" },
];

function fmtYen(n) {
  return `¥${Math.round(Number(n) || 0).toLocaleString("ja-JP")}`;
}

export function renderMassProductionStage({
  game,
  studio,
  stagePanelBody,
  getEconomy,
  setEconomy,
  setStageHeader,
  setHUD,
  setMiniStatus,
  addCleanup,
  notifyStageReady,
  playFeedbackSfx,
  playStepSfx,
  onComplete,
  onDelegateToBackground,
  isDtf = false,
}) {
  const eco = getEconomy();
  const tier = getLotTier(game.lotSize || 10);
  const scaleSpec = getScaleSpec(eco.scaleLevel);
  const team = getStaffTeamMetrics(eco);
  const autoCarouselOn = !game.artisanMode && Boolean(eco.enabledAutomation?.includes("auto_carousel"));
  const effectiveYield = Math.min(0.99, team.effectiveYieldRate + (autoCarouselOn ? 0.03 : 0));

  const totalSheets = tier.size;
  const masterScore = Math.max(
    60,
    Math.min(
      100,
      Math.round(
        isDtf
          ? ((game.dtfScores?.rip || 85) + (game.dtfScores?.press || 85)) / 2
          : ((game.scores?.print || 85) + (game.scores?.exposure || 85)) / 2
      )
    )
  );
  const masterQualityMult = Number((0.88 + (masterScore / 100) * 0.22).toFixed(2));

  // Build active studio lines (Lv.1-3: 1 studio, Lv.4: 2 studios, Lv.5: 3 studios)
  const activeCount = Math.max(1, Math.min(3, scaleSpec.activeStudioCount || 1));
  const remainingTotal = Math.max(1, totalSheets - 2);
  const studios = [];
  for (let i = 0; i < activeCount; i++) {
    const def = STUDIO_DEFS[i];
    const share =
      i === activeCount - 1
        ? remainingTotal - studios.reduce((s, st) => s + st.targetRemaining, 0)
        : Math.floor(remainingTotal / activeCount);
    const baseDone = i === 0 ? 2 : 0;
    studios.push({
      id: def.id,
      label: def.label,
      sub: def.sub,
      station: isDtf ? "dry_heatpress" : def.defaultStation,
      targetTotal: baseDone + Math.max(1, share),
      targetRemaining: Math.max(1, share),
      produced: baseDone,
      defects: 0,
      state: "AUTO_RUNNING",
      activeTrouble: null,
      troubleTriggered: false,
      troubleThreshold: 0.42 + i * 0.14,
      haltSec: 0,
      accum: 0,
    });
  }

  let activeStudioIdx = 0;
  let ojtBonusExp = 0;
  let finished = false;
  let pulsePhase = 0;
  const logs = [
    `✓ 基準2枚の品質確定（${masterScore}点 → 品質係数 x${masterQualityMult.toFixed(2)}）`,
    `▶ ${tier.label}を ${activeCount}スタジオ体制で稼働開始（歩留まり目安 ${Math.round(effectiveYield * 100)}%）`,
  ];
  if (autoCarouselOn) {
    logs.push("⚡ オートカルーセル稼働中（量産速度 +60% / 歩留まり +3%）");
  }

  const baseDurationMs = Math.max(6500, (tier.massSec || 12) * 1000);
  const targetDurationMs = autoCarouselOn ? Math.round(baseDurationMs * 0.65) : baseDurationMs;
  const tickMs = 260;
  const totalTicks = Math.max(16, Math.round(targetDurationMs / tickMs));

  function getActiveStudio() {
    return studios[activeStudioIdx] || studios[0];
  }

  function apply3DStationForActiveStudio() {
    const cur = getActiveStudio();
    studio.setStation(cur.station);
    if (cur.station === "press_print") {
      studio.setScreenArmDown?.(true);
      studio.setSqueegeeProgress?.(0.15);
    } else {
      studio.setHeatPressState?.({ garmentPlaced: true, closed: false, pressing: false, steam: false });
    }
  }

  function switchStudio(nextIdx) {
    if (nextIdx < 0 || nextIdx >= studios.length || nextIdx === activeStudioIdx) return;
    activeStudioIdx = nextIdx;
    apply3DStationForActiveStudio();
    renderUI();
  }

  setStageHeader(
    isDtf ? "DTF量産ライン稼働" : "量産プリント稼働",
    `基準2枚（品質 ${masterScore}点 / 係数 x${masterQualityMult.toFixed(2)}）をもとに ${totalSheets.toLocaleString()}枚を連続生産中！`,
    "量産ライン"
  );
  setHUD(
    `量産稼働中 (${totalSheets.toLocaleString()}枚)`,
    activeCount > 1
      ? `Tab / Shift+1〜${activeCount} でスタジオ切替・トラブル発生時は現場で即復旧！`
      : `3D工房で連続プリント中… トラブル発生時は現場で復旧してください`
  );
  setMiniStatus(`量産ライン稼働中: 2 / ${totalSheets.toLocaleString()}枚`);
  apply3DStationForActiveStudio();

  function getTotals() {
    let producedSum = 0;
    let defectsSum = 0;
    let haltSecSum = 0;
    let anyHalted = false;
    for (const s of studios) {
      producedSum += s.produced;
      defectsSum += s.defects;
      haltSecSum += s.haltSec;
      if (s.state === "HALTED_TROUBLE") anyHalted = true;
    }
    return {
      producedSum: Math.min(totalSheets, producedSum),
      defectsSum,
      haltSecSum,
      anyHalted,
    };
  }

  function renderUI() {
    const cur = getActiveStudio();
    const { producedSum, defectsSum, haltSecSum, anyHalted } = getTotals();
    const totalPct = Math.min(100, Math.round((producedSum / totalSheets) * 100));
    const goodSheets = Math.max(0, producedSum - defectsSum);
    const delayRate = Math.min(0.15, Math.floor(haltSecSum / 4) * 0.01);
    const liveEst = estimateOrderLotPreview(game.order, totalSheets, eco, {
      masterQualityMult,
      haltDelayPenaltyRate: delayRate,
      yieldRateOverride: effectiveYield,
    });

    stagePanelBody.innerHTML = `
      <div class="mp-card" data-no-keycap="true">
        ${
          studios.length > 1
            ? `
          <div class="mp-studio-bar" role="tablist" aria-label="稼働スタジオ切替">
            ${studios
              .map((s, idx) => {
                const spct = Math.min(100, Math.round((s.produced / s.targetTotal) * 100));
                const isAct = idx === activeStudioIdx;
                const isAlert = s.state === "HALTED_TROUBLE";
                const isDone = s.state === "COMPLETED";
                return `
                  <button
                    class="mp-studio-pill ${isAct ? "is-active" : ""} ${isAlert ? "is-alert" : ""} ${isDone ? "is-done" : ""}"
                    type="button"
                    data-studio-idx="${idx}"
                  >
                    <span class="mp-studio-pill-name">${s.label}</span>
                    <strong class="mp-studio-pill-pct" id="mp-pill-pct-${s.id}">
                      ${isAlert ? "⚠ 停止" : isDone ? "✓ 100%" : `${spct}%`}
                    </strong>
                  </button>
                `;
              })
              .join("")}
          </div>
          <div class="mp-shortcut-note">切替: Tab（巡回） / Shift+1〜${studios.length}</div>
        `
            : ""
        }

        <div class="mp-head">
          <div>
            <span class="mp-badge ${cur.state === "HALTED_TROUBLE" ? "is-alert" : finished ? "is-done" : ""}">
              ${
                cur.state === "HALTED_TROUBLE"
                  ? `⚠ ${cur.label} トラブル停止中`
                  : finished
                    ? "✓ 全スタジオ量産完了"
                    : anyHalted
                      ? "⚠ 他スタジオで停止あり！"
                      : `⚙ ${cur.label}（${cur.sub}）稼働中`
              }
            </span>
            <h3 class="mp-title">${tier.label} 生産モニター</h3>
          </div>
          <div class="mp-count"><strong id="mp-total-produced">${producedSum.toLocaleString()}</strong> / ${totalSheets.toLocaleString()} 枚</div>
        </div>

        <div class="mp-progress-track">
          <div class="mp-progress-fill ${anyHalted ? "is-alert" : ""}" id="mp-total-bar" style="width:${totalPct}%;"></div>
        </div>

        ${
          autoCarouselOn
            ? `<div class="mp-carousel-tag">⚡ オートカルーセル稼働中（速度 +60% / 歩留まり +3%）</div>`
            : ""
        }

        <div class="mp-metrics">
          <div><span>良品</span><strong id="mp-good-val">${goodSheets.toLocaleString()}枚</strong></div>
          <div><span>不良ロス</span><strong class="mp-warn" id="mp-defect-val">${defectsSum.toLocaleString()}枚</strong></div>
          <div><span>品質係数</span><strong>x${masterQualityMult.toFixed(2)}</strong></div>
          <div><span>見込み純利益</span><strong class="mp-profit">${fmtYen(liveEst.netProfit)}</strong></div>
        </div>

        ${
          cur.state === "HALTED_TROUBLE" && cur.activeTrouble
            ? `
          <div class="mp-trouble-box">
            <div class="mp-trouble-title">🚨 [${cur.label}] ${cur.activeTrouble.title}</div>
            <p class="mp-trouble-desc">${cur.activeTrouble.desc}</p>
            <div class="mp-trouble-meta" id="mp-halt-sec">停止経過: ${cur.haltSec.toFixed(1)}秒（放置すると納期遅延ペナルティが発生）</div>
            <button class="btn btn-primary btn-full" id="btn-mp-fix-trouble" type="button" data-kbd-shortcut="Space">
              🔧 現場で即復旧する (Space)
            </button>
          </div>
        `
            : ""
        }

        <div class="mp-log-list">
          ${logs.slice(-4).map((l) => `<div class="mp-log-item">${l}</div>`).join("")}
        </div>

        ${
          !finished && typeof onDelegateToBackground === "function"
            ? `
          <button class="btn btn-uv btn-full" id="btn-mp-delegate" type="button" style="margin-top:4px;">
            🏭 スタッフ専任ラインへ委託して別案件を受注する（裏で実時間1〜5分/枚進行）
          </button>
        `
            : ""
        }

        ${
          finished
            ? `
          <button class="btn btn-ok btn-full" id="btn-mp-next" type="button" style="margin-top:8px;">
            梱包・納品工程へ進む (Enter)
          </button>
        `
            : ""
        }
      </div>
    `;

    stagePanelBody.querySelectorAll("[data-studio-idx]").forEach((btn) => {
      btn.addEventListener("click", () => switchStudio(Number(btn.dataset.studioIdx)));
    });
    stagePanelBody.querySelector("#btn-mp-fix-trouble")?.addEventListener("click", fixActiveTrouble);
    stagePanelBody.querySelector("#btn-mp-delegate")?.addEventListener("click", () => {
      const res = onDelegateToBackground({ masterScore });
      if (res && !res.ok) {
        logs.push("⚠ すべてのスタッフ専任ラインが稼働中です（完了後に再委託できます）");
        renderUI();
      }
    });
    stagePanelBody.querySelector("#btn-mp-next")?.addEventListener("click", () => onComplete?.());
  }

  function fixActiveTrouble() {
    const cur = getActiveStudio();
    if (cur.state !== "HALTED_TROUBLE") return;
    cur.state = "AUTO_RUNNING";
    cur.activeTrouble = null;
    ojtBonusExp += 20;
    logs.push(`✓ [${cur.label}] 現場指導で即復旧！（スタッフOJT経験値 +20）`);
    playFeedbackSfx?.();
    renderUI();
  }

  function completeMassProduction() {
    if (finished) return;
    finished = true;
    for (const s of studios) {
      s.produced = s.targetTotal;
      s.state = "COMPLETED";
    }

    const { haltSecSum } = getTotals();
    const delayRate = Math.min(0.15, Math.floor(haltSecSum / 4) * 0.01);
    const finalSettlement = estimateOrderLotPreview(game.order, totalSheets, eco, {
      masterQualityMult,
      haltDelayPenaltyRate: delayRate,
      yieldRateOverride: effectiveYield,
    });

    game.lotSettlement = {
      ...finalSettlement,
      yieldRate: effectiveYield,
      masterScore,
      masterQualityMult,
      haltSec: Number(haltSecSum.toFixed(1)),
      haltDelayPenaltyRate: delayRate,
      studiosUsed: studios.length,
    };
    game.profit = finalSettlement.netProfit;

    if (team.hiredCount > 0) {
      const baseExp = totalSheets >= 500 ? 60 : totalSheets >= 150 ? 45 : 30;
      const expRes = awardStaffOrderExp(eco, baseExp + ojtBonusExp);
      setEconomy(expRes.economy);
      game.lotSettlement.ojtExpGained = expRes.gain;
      game.lotSettlement.leveledUpNames = expRes.leveledUpNames;
      if (expRes.leveledUpNames.length > 0) {
        logs.push(`✨ スタッフ昇格: ${expRes.leveledUpNames.join("・")}`);
      } else {
        logs.push(`✓ スタッフOJT経験値 +${expRes.gain} 獲得！`);
      }
    }

    logs.push(`🎉 全${totalSheets.toLocaleString()}枚の量産完了！ 工房純利益見込み ${fmtYen(finalSettlement.netProfit)}`);
    playFeedbackSfx?.();
    setMiniStatus(`量産完了 (${totalSheets.toLocaleString()}枚) — 梱包・納品へ進めます`);
    renderUI();
    notifyStageReady(`🎉 ${tier.label} 量産完了！ 梱包・納品へ`, () => onComplete?.());
  }

  // Keyboard controls: Space (fix active studio trouble), Tab (cycle studios), Shift+1..3 (direct jump)
  const onKeyDown = (e) => {
    if (e.code === "Space" && getActiveStudio().state === "HALTED_TROUBLE") {
      e.preventDefault();
      fixActiveTrouble();
      return;
    }
    if (studios.length > 1) {
      if (e.key === "Tab") {
        e.preventDefault();
        switchStudio((activeStudioIdx + 1) % studios.length);
      } else if (e.shiftKey && (e.code === "Digit1" || e.code === "Digit2" || e.code === "Digit3")) {
        const idx = Number(e.code.replace("Digit", "")) - 1;
        if (idx >= 0 && idx < studios.length) {
          e.preventDefault();
          switchStudio(idx);
        }
      }
    }
  };
  window.addEventListener("keydown", onKeyDown);

  const timerId = setInterval(() => {
    if (finished) return;

    let needFullRender = false;
    for (const s of studios) {
      if (s.state === "COMPLETED") continue;
      if (s.state === "HALTED_TROUBLE") {
        s.haltSec += tickMs / 1000;
        continue;
      }

      const rate = s.targetRemaining / totalTicks;
      s.accum += rate;
      const add = Math.floor(s.accum);
      if (add > 0) {
        s.accum -= add;
        s.produced = Math.min(s.targetTotal, s.produced + add);
        const expectedDef = Math.round(Math.max(0, s.produced - (s.id === "A" ? 2 : 0)) * (1 - effectiveYield));
        s.defects = Math.max(s.defects, Math.min(s.produced, expectedDef));
      }

      // Trouble trigger for Medium Lot (30+)
      if (!s.troubleTriggered && totalSheets >= 30 && s.produced >= Math.floor(s.targetTotal * s.troubleThreshold)) {
        s.troubleTriggered = true;
        const pick = TROUBLE_CATALOG[Math.floor(Math.random() * TROUBLE_CATALOG.length)];
        const decision = dispatchLineTrouble({
          lineState: "AUTO_RUNNING",
          staffLevel: team.maxLevel,
          severity: pick.severity,
          roll: Math.random(),
        });
        if (decision.requiresPlayerIntervention) {
          s.state = "HALTED_TROUBLE";
          s.activeTrouble = pick;
          logs.push(`⚠ [${s.label}] トラブル発生：${pick.title}（ライン停止）`);
          needFullRender = true;
        } else {
          logs.push(`✨ [${s.label}] スタッフ(Lv.${team.maxLevel})が「${pick.title}」を自律復旧！`);
          playFeedbackSfx?.();
          needFullRender = true;
        }
      }

      if (s.produced >= s.targetTotal) {
        s.produced = s.targetTotal;
        s.state = "COMPLETED";
        logs.push(`✓ [${s.label}] 担当分（${s.targetTotal.toLocaleString()}枚）完了！`);
        needFullRender = true;
      }
    }

    // Drive visible 3D animation ONLY for the currently active studio (if running)
    const cur = getActiveStudio();
    if (cur.state === "AUTO_RUNNING") {
      pulsePhase = (pulsePhase + 1) % 4;
      if (cur.station === "press_print") {
        if (pulsePhase === 0) {
          studio.setScreenArmDown?.(true);
          studio.setSqueegeeProgress?.(0.15);
        } else if (pulsePhase === 1) {
          studio.setSqueegeeProgress?.(0.88);
          playStepSfx?.();
        } else if (pulsePhase === 2) {
          studio.setScreenArmDown?.(false);
        } else {
          studio.setScreenArmDown?.(true);
          studio.setSqueegeeProgress?.(0.15);
        }
      } else {
        const closed = pulsePhase === 1 || pulsePhase === 2;
        studio.setHeatPressState?.({ garmentPlaced: true, closed, pressing: closed, steam: !closed });
        if (pulsePhase === 1) playStepSfx?.();
      }
    }

    const { producedSum, defectsSum } = getTotals();
    setMiniStatus(`量産稼働中: ${producedSum.toLocaleString()} / ${totalSheets.toLocaleString()}枚`);

    if (studios.every((s) => s.state === "COMPLETED")) {
      clearInterval(timerId);
      completeMassProduction();
      return;
    }

    // Avoid destroying #btn-mp-fix-trouble while user is clicking it in HALTED_TROUBLE state!
    if (cur.state === "HALTED_TROUBLE" && !needFullRender) {
      const haltEl = stagePanelBody.querySelector("#mp-halt-sec");
      if (haltEl) {
        haltEl.textContent = `停止経過: ${cur.haltSec.toFixed(1)}秒（放置すると納期遅延ペナルティが発生）`;
      }
      const prodEl = stagePanelBody.querySelector("#mp-total-produced");
      if (prodEl) prodEl.textContent = producedSum.toLocaleString();
      const barEl = stagePanelBody.querySelector("#mp-total-bar");
      if (barEl) barEl.style.width = `${Math.min(100, Math.round((producedSum / totalSheets) * 100))}%`;
      for (const s of studios) {
        const pillPct = stagePanelBody.querySelector(`#mp-pill-pct-${s.id}`);
        if (pillPct && s.state === "AUTO_RUNNING") {
          pillPct.textContent = `${Math.min(100, Math.round((s.produced / s.targetTotal) * 100))}%`;
        }
      }
    } else {
      renderUI();
    }
  }, tickMs);

  addCleanup(() => {
    clearInterval(timerId);
    window.removeEventListener?.("keydown", onKeyDown);
    if (getActiveStudio().station === "press_print") {
      studio.setScreenArmDown?.(false);
    } else {
      studio.setHeatPressState?.({ garmentPlaced: true, closed: false, pressing: false, steam: false });
    }
  });

  renderUI();
}
