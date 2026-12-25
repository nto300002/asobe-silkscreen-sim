/**
 * 2-Pane Studio Manager & Live 3D Customizer Modal.
 * Left 65%: Live interactive 3D workshop with horizontal drag-to-orbit & real-time theme/decor preview.
 * Right 35%: 4-tab management panel (工房規模 / スタッフ・教育 / 自動化・機械 / 部屋の模様替え).
 */
import {
  SCALE_LEVELS,
  STAFF_ROLES,
  STAFF_LEVEL_SPECS,
  INTERIOR_THEMES,
  DECOR_ITEMS,
  AUTOMATION_ITEMS,
  FINAL_GOAL_LIFETIME_PROFIT,
  MANUAL_UPGRADE_COST,
  STAFF_OJT_TRAINING_COST,
  getScaleSpec,
  getHiredStaffCount,
  purchaseScaleUpgrade,
  purchaseThemeInEconomy,
  purchaseOrToggleDecorInEconomy,
  purchaseOrToggleAutomationInEconomy,
  hireStaffInEconomy,
  trainStaffOjtInEconomy,
  purchaseManualUpgradeInEconomy,
} from "../economy.js";
import { getBusyStaffMap } from "../staffJobs.js";
import { uiIcon } from "./icons.js";

function fmtYen(n) {
  return `¥${Math.round(Number(n) || 0).toLocaleString("ja-JP")}`;
}

function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function createStudioManagerModal({
  studio,
  getEconomy,
  setEconomy,
  getStudioName,
  getActiveJobs = () => [],
  onOpen,
  onClose,
  playFeedbackSfx,
  isLocalDev = false,
}) {
  let rootEl = null;
  let activeTab = "scale";
  let sideHidden = false;
  let statusRefreshId = null;
  let previewTheme = null;
  let previewDecorExtra = new Set();
  let orbitYaw = -0.14;
  let draggingOrbit = false;
  let dragStartX = 0;
  let dragStartYaw = 0;
  let keyHandler = null;
  let toastMsg = "";
  let toastTimer = null;

  function showToast(msg) {
    toastMsg = msg;
    const el = rootEl?.querySelector("#sm-toast");
    if (el) {
      el.textContent = msg;
      el.classList.remove("hidden");
    }
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastMsg = "";
      rootEl?.querySelector("#sm-toast")?.classList.add("hidden");
    }, 2400);
  }

  function sync3DPreview() {
    const eco = getEconomy();
    const theme = previewTheme || eco.activeTheme || "garage";
    const decorSet = new Set(eco.enabledDecor || []);
    for (const d of previewDecorExtra) decorSet.add(d);
    const activeJobs = typeof getActiveJobs === "function" ? getActiveJobs() : [];
    const busyStaffIds = Array.from(getBusyStaffMap(activeJobs).keys());
    studio?.setStudioAppearance?.({
      theme,
      enabledDecor: Array.from(decorSet),
      studioName: getStudioName?.() || "アソベ印刷工房",
      staff: eco.staff,
      busyStaffIds,
    });
  }

  function setSideHidden(hidden) {
    sideHidden = Boolean(hidden);
    if (!rootEl) return;
    rootEl.classList.toggle("is-side-hidden", sideHidden);
    const showBtn = rootEl.querySelector("#sm-btn-show-side");
    if (showBtn) showBtn.classList.toggle("hidden", !sideHidden);
  }

  function renderStudioStaffStatusHud() {
    if (!rootEl) return;
    const hud = rootEl.querySelector("#sm-staff-status-hud");
    if (!hud) return;
    const eco = getEconomy();
    const hired = (eco.staff || []).filter((s) => s.hired);
    const activeJobs = typeof getActiveJobs === "function" ? getActiveJobs() : [];
    const busyMap = getBusyStaffMap(activeJobs);

    if (hired.length === 0) {
      hud.innerHTML = `<div class="sm-staff-hud-empty">${uiIcon("users", 13)} 雇用中の従業員はいません（スタッフタブから採用可能）</div>`;
      return;
    }
    hud.innerHTML = `
      <div class="sm-staff-hud-title">${uiIcon("users", 13)} 従業員の稼働状況（工房内待機 ${hired.filter((s) => !busyMap.has(s.id)).length}/${hired.length}名）</div>
      <div class="sm-staff-hud-list">
        ${hired
          .map((s) => {
            const role = STAFF_ROLES.find((r) => r.id === s.id);
            const pName = role?.personName || s.id;
            const job = busyMap.get(s.id);
            return `
              <div class="sm-staff-hud-row ${job ? "is-busy" : "is-idle"}">
                <span class="sm-staff-hud-name">${escHtml(pName)} <small>Lv.${s.level}</small></span>
                <span class="sm-staff-hud-state">
                  ${job ? escHtml(job.orderTitle) : "待機中"}
                </span>
              </div>
            `;
          })
          .join("")}
      </div>
    `;
  }

  function renderPanelBody() {
    if (!rootEl) return;
    const eco = getEconomy();
    const scaleSpec = getScaleSpec(eco.scaleLevel);
    const nextScale = SCALE_LEVELS.find((s) => s.level === eco.scaleLevel + 1) || null;
    const hiredCount = getHiredStaffCount(eco);
    const goalPct = Math.min(100, Math.round((eco.lifetimeProfit / FINAL_GOAL_LIFETIME_PROFIT) * 100));

    // Update top budget bar
    const budgetEl = rootEl.querySelector("#sm-budget-val");
    if (budgetEl) budgetEl.textContent = fmtYen(eco.budget);
    const scaleEl = rootEl.querySelector("#sm-scale-badge");
    if (scaleEl) scaleEl.textContent = `Lv.${eco.scaleLevel} ${scaleSpec.name}`;
    const goalEl = rootEl.querySelector("#sm-goal-fill");
    if (goalEl) goalEl.style.width = `${goalPct}%`;
    const goalTextEl = rootEl.querySelector("#sm-goal-text");
    if (goalTextEl) {
      goalTextEl.textContent = `累計純利益 ${fmtYen(eco.lifetimeProfit)} / ${fmtYen(FINAL_GOAL_LIFETIME_PROFIT)} (${goalPct}%)`;
    }
    renderStudioStaffStatusHud();

    // Active tab buttons
    rootEl.querySelectorAll(".sm-tab-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === activeTab);
    });

    const body = rootEl.querySelector("#sm-tab-body");
    if (!body) return;

    if (activeTab === "scale") {
      body.innerHTML = `
        <div class="sm-card sm-card-highlight">
          <div class="sm-card-eyebrow">現在の工房規模</div>
          <div class="sm-card-title">Lv.${scaleSpec.level} ${scaleSpec.name}</div>
          <div class="sm-stat-grid">
            <div><span>最大受注ロット</span><strong>${scaleSpec.maxLot.toLocaleString()}枚</strong></div>
            <div><span>従業員枠</span><strong>${hiredCount} / ${scaleSpec.maxStaffSlots}名</strong></div>
            <div><span>稼働スタジオ</span><strong>${scaleSpec.activeStudioCount}拠点</strong></div>
          </div>
          <p class="sm-card-desc">${scaleSpec.desc}</p>
        </div>

        ${
          nextScale
            ? `
          <div class="sm-card sm-card-upgrade">
            <div class="sm-card-eyebrow">次の拡張マイルストーン</div>
            <div class="sm-card-title">Lv.${nextScale.level} ${nextScale.name}</div>
            <p class="sm-card-desc">${nextScale.desc}</p>
            <div class="sm-stat-grid">
              <div><span>最大ロット</span><strong>${nextScale.maxLot.toLocaleString()}枚</strong></div>
              <div><span>雇用上限</span><strong>${nextScale.maxStaffSlots}名</strong></div>
              <div><span>スタジオ数</span><strong>${nextScale.activeStudioCount}拠点</strong></div>
            </div>
            <button
              class="btn ${eco.budget >= nextScale.cost ? "btn-primary" : "btn-ghost"} btn-full"
              id="sm-btn-upgrade-scale"
              type="button"
              ${eco.budget >= nextScale.cost ? "" : "disabled"}
            >
              ${eco.budget >= nextScale.cost ? `✨ ${fmtYen(nextScale.cost)} で工房を拡張する` : `🔒 資金不足（あと ${fmtYen(nextScale.cost - eco.budget)}）`}
            </button>
          </div>
        `
            : `
          <div class="sm-card sm-card-max">
            <div class="sm-card-title">🏆 最大規模 Lv.5 達成済み！</div>
            <p class="sm-card-desc">3スタジオ並列・2,000枚量産体制が完成しています。累計純利益 ¥10,000,000 達成を目指そう！</p>
            ${
              eco.lifetimeProfit >= FINAL_GOAL_LIFETIME_PROFIT
                ? `<button class="btn btn-primary btn-full" id="sm-btn-view-trophy" type="button" style="margin-top:8px;">🏆 累計¥1,000万 達成トロフィーを見る</button>`
                : ""
            }
          </div>
        `
        }

        ${
          isLocalDev
            ? `
          <div class="sm-card" style="border-color:rgba(167,139,250,0.45);background:rgba(49,46,129,0.28);" data-no-keycap="true">
            <div class="sm-card-eyebrow" style="color:#c4b5fd;">🧪 DEV 工房Lv即切替（資金不要・アップ/ダウン自在）</div>
            <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:5px;margin-top:6px;">
              ${SCALE_LEVELS.map(
                (s) => `
                <button
                  class="btn ${s.level === eco.scaleLevel ? "btn-primary" : "btn-ghost"} btn-sm"
                  data-dev-scale="${s.level}"
                  type="button"
                >Lv.${s.level}</button>
              `
              ).join("")}
            </div>
          </div>
        `
            : ""
        }

        <div class="sm-roadmap-mini">
          ${SCALE_LEVELS.map(
            (s) => `
            <div class="sm-scale-row ${s.level <= eco.scaleLevel ? "is-unlocked" : ""}">
              <span>Lv.${s.level} ${s.name}</span>
              <strong>最大${s.maxLot.toLocaleString()}枚・${s.maxStaffSlots}名</strong>
            </div>
          `
          ).join("")}
        </div>
      `;

      body.querySelector("#sm-btn-upgrade-scale")?.addEventListener("click", () => {
        const res = purchaseScaleUpgrade({
          budget: eco.budget,
          currentScaleLevel: eco.scaleLevel,
          targetScaleLevel: eco.scaleLevel + 1,
        });
        if (!res.ok) return;
        setEconomy({
          ...eco,
          budget: res.budgetAfter,
          scaleLevel: res.newScaleLevel,
        });
        playFeedbackSfx?.();
        showToast(`工房が Lv.${res.newScaleLevel} に拡張されました！`);
        renderPanelBody();
      });
      body.querySelector("#sm-btn-view-trophy")?.addEventListener("click", () => {
        showLegendGoalCelebration({ studioName: getStudioName?.() || "アソベ印刷工房", economy: eco });
      });
      body.querySelectorAll("[data-dev-scale]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const lv = Math.max(1, Math.min(5, Number(btn.dataset.devScale) || 1));
          setEconomy({ ...eco, scaleLevel: lv });
          playFeedbackSfx?.();
          showToast(`🧪 DEV: 工房規模を Lv.${lv} に変更しました（資金消費なし）`);
          renderPanelBody();
        });
      });
    } else if (activeTab === "staff") {
      const activeJobs = typeof getActiveJobs === "function" ? getActiveJobs() : [];
      const busyMap = getBusyStaffMap(activeJobs);
      body.innerHTML = `
        <div class="sm-card">
          <div class="sm-row-head">
            <div>
              <div class="sm-card-title">📖 工房マニュアル整備</div>
              <p class="sm-card-desc">全スタッフの初期歩留まり +3% ＆ OJT成長速度 1.5倍（永続）</p>
            </div>
            ${
              eco.manualUpgraded
                ? `<span class="sm-pill-done">✓ 導入済み</span>`
                : `<button class="btn ${eco.budget >= MANUAL_UPGRADE_COST ? "btn-primary" : "btn-ghost"} btn-sm" id="sm-btn-manual" type="button" ${eco.budget >= MANUAL_UPGRADE_COST ? "" : "disabled"}>${fmtYen(MANUAL_UPGRADE_COST)}</button>`
            }
          </div>
        </div>

        <div class="sm-list">
          ${STAFF_ROLES.map((role) => {
            const st = eco.staff.find((s) => s.id === role.id) || { hired: false, level: 1, exp: 0 };
            const lvSpec = STAFF_LEVEL_SPECS[st.level] || STAFF_LEVEL_SPECS[1];
            const effYield = Math.min(100, Math.round((lvSpec.yieldRate + (eco.manualUpgraded ? 0.03 : 0)) * 100));
            const lockedScale = eco.scaleLevel < role.requiredScaleLevel;
            const expPct = st.level >= 3 ? 100 : Math.min(100, Math.round((st.exp / lvSpec.nextExp) * 100));
            const busyJob = st.hired ? busyMap.get(role.id) : null;
            return `
              <div class="sm-card ${st.hired ? "sm-card-owned" : ""}">
                <div class="sm-row-head">
                  <div>
                    <div class="sm-card-title">${escHtml(role.personName)} <span class="sm-staff-role-sub">（${escHtml(role.name)}）</span></div>
                    <p class="sm-card-desc">${escHtml(role.stationDesc)}</p>
                    ${
                      st.hired
                        ? `<div class="sm-staff-status-line ${busyJob ? "is-busy" : "is-idle"}">${
                            busyJob ? escHtml(busyJob.orderTitle) : "待機中"
                          }</div>`
                        : ""
                    }
                  </div>
                  ${
                    st.hired
                      ? `<span class="sm-pill-lv">Lv.${st.level} ${lvSpec.title}</span>`
                      : lockedScale
                        ? `<span class="sm-pill-lock">要 工房Lv.${role.requiredScaleLevel}</span>`
                        : `<button class="btn ${eco.budget >= role.hireCost ? "btn-primary" : "btn-ghost"} btn-sm" data-hire="${role.id}" type="button" ${eco.budget >= role.hireCost ? "" : "disabled"}>採用 ${fmtYen(role.hireCost)}</button>`
                  }
                </div>
                ${
                  st.hired
                    ? `
                  <div class="sm-stat-grid sm-stat-compact">
                    <div><span>歩留まり</span><strong>${effYield}%</strong></div>
                    <div><span>自律解決</span><strong>${st.level === 3 ? "100%" : st.level === 2 ? "60%" : "0%(停止)"}</strong></div>
                    <div><span>時給</span><strong>${fmtYen(lvSpec.hourlyWage)}</strong></div>
                  </div>
                  <div class="sm-exp-row">
                    <div class="sm-exp-track"><div class="sm-exp-fill" style="width:${expPct}%;"></div></div>
                    ${
                      st.level < 3
                        ? `<button class="btn ${eco.budget >= STAFF_OJT_TRAINING_COST ? "btn-uv" : "btn-ghost"} btn-sm" data-train="${role.id}" type="button" ${eco.budget >= STAFF_OJT_TRAINING_COST ? "" : "disabled"}>OJT研修 ${fmtYen(STAFF_OJT_TRAINING_COST)}</button>`
                        : `<span class="sm-pill-done">★ MAX</span>`
                    }
                  </div>
                `
                    : ""
                }
                ${
                  isLocalDev
                    ? `
                  <div style="display:flex;gap:5px;margin-top:7px;padding-top:7px;border-top:1px dashed rgba(167,139,250,0.35);">
                    <button class="btn btn-uv btn-sm" data-dev-staff-toggle="${role.id}" type="button">${st.hired ? "🧪 解雇" : "🧪 無料採用"}</button>
                    ${
                      st.hired
                        ? `
                      <button class="btn btn-ghost btn-sm" data-dev-staff-lv="${role.id}:down" type="button" ${st.level <= 1 ? "disabled" : ""}>🧪 Lv-</button>
                      <button class="btn btn-ghost btn-sm" data-dev-staff-lv="${role.id}:up" type="button" ${st.level >= 3 ? "disabled" : ""}>🧪 Lv+</button>
                    `
                        : ""
                    }
                  </div>
                `
                    : ""
                }
              </div>
            `;
          }).join("")}
        </div>
      `;

      body.querySelector("#sm-btn-manual")?.addEventListener("click", () => {
        const res = purchaseManualUpgradeInEconomy(eco);
        if (!res.ok) return;
        setEconomy(res.economy);
        playFeedbackSfx?.();
        showToast("工房マニュアルを整備しました！全スタッフの育成効率UP！");
        renderPanelBody();
      });

      body.querySelectorAll("[data-hire]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const res = hireStaffInEconomy(eco, btn.dataset.hire);
          if (!res.ok) return;
          setEconomy(res.economy);
          sync3DPreview();
          playFeedbackSfx?.();
          showToast("新しいスタッフを採用しました！3D工房に配置されました");
          renderPanelBody();
        });
      });

      body.querySelectorAll("[data-train]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const res = trainStaffOjtInEconomy(eco, btn.dataset.train);
          if (!res.ok) return;
          setEconomy(res.economy);
          playFeedbackSfx?.();
          showToast(res.leveledUp ? "✨ スタッフがレベルアップしました！" : "OJT研修で経験値がアップ！");
          renderPanelBody();
        });
      });

      body.querySelectorAll("[data-dev-staff-toggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.devStaffToggle;
          const nextStaff = eco.staff.map((s) =>
            s.id === id ? { ...s, hired: !s.hired, level: s.hired ? 1 : Math.max(1, s.level || 1), exp: 0 } : s
          );
          setEconomy({ ...eco, staff: nextStaff });
          sync3DPreview();
          playFeedbackSfx?.();
          showToast("🧪 DEV: スタッフ雇用状態を切り替えました（資金不要）");
          renderPanelBody();
        });
      });

      body.querySelectorAll("[data-dev-staff-lv]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const [id, dir] = String(btn.dataset.devStaffLv || "").split(":");
          const delta = dir === "up" ? 1 : -1;
          const nextStaff = eco.staff.map((s) =>
            s.id === id ? { ...s, level: Math.max(1, Math.min(3, (s.level || 1) + delta)), exp: 0 } : s
          );
          setEconomy({ ...eco, staff: nextStaff });
          sync3DPreview();
          playFeedbackSfx?.();
          showToast("🧪 DEV: スタッフLvを変更しました");
          renderPanelBody();
        });
      });
    } else if (activeTab === "automation") {
      body.innerHTML = `
        <div class="sm-list">
          ${AUTOMATION_ITEMS.map((item) => {
            const owned = eco.ownedAutomation.includes(item.id);
            const enabled = eco.enabledAutomation.includes(item.id);
            const lockedScale = eco.scaleLevel < item.requiredScaleLevel;
            return `
              <div class="sm-card ${owned ? "sm-card-owned" : ""}">
                <div class="sm-row-head">
                  <div>
                    <div class="sm-card-title">${item.name}</div>
                    <p class="sm-card-desc">${item.desc}</p>
                  </div>
                  ${
                    owned
                      ? `<button class="btn ${enabled ? "btn-ok" : "btn-ghost"} btn-sm" data-auto="${item.id}" type="button">${enabled ? "ON" : "OFF"}</button>`
                      : lockedScale
                        ? `<span class="sm-pill-lock">要 Lv.${item.requiredScaleLevel}</span>`
                        : `<button class="btn ${eco.budget >= item.cost ? "btn-primary" : "btn-ghost"} btn-sm" data-auto="${item.id}" type="button" ${eco.budget >= item.cost ? "" : "disabled"}>${fmtYen(item.cost)}</button>`
                  }
                </div>
                ${
                  isLocalDev
                    ? `
                  <div style="margin-top:6px;padding-top:6px;border-top:1px dashed rgba(167,139,250,0.35);display:flex;justify-content:flex-end;">
                    <button class="btn btn-uv btn-sm" data-dev-auto-toggle="${item.id}" type="button">${owned ? "🧪 DEV未所持に戻す" : "🧪 無料解放＆ON"}</button>
                  </div>
                `
                    : ""
                }
              </div>
            `;
          }).join("")}
        </div>
      `;

      body.querySelectorAll("[data-auto]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const res = purchaseOrToggleAutomationInEconomy(eco, btn.dataset.auto);
          if (!res.ok) return;
          setEconomy(res.economy);
          playFeedbackSfx?.();
          showToast(res.purchased ? "自動化設備を導入しました！" : "自動化設備のON/OFFを切り替えました");
          renderPanelBody();
        });
      });

      body.querySelectorAll("[data-dev-auto-toggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.devAutoToggle;
          const isOwned = eco.ownedAutomation.includes(id);
          const nextOwned = isOwned ? eco.ownedAutomation.filter((x) => x !== id) : [...eco.ownedAutomation, id];
          const nextEnabled = isOwned ? eco.enabledAutomation.filter((x) => x !== id) : [...eco.enabledAutomation, id];
          setEconomy({ ...eco, ownedAutomation: nextOwned, enabledAutomation: nextEnabled });
          playFeedbackSfx?.();
          showToast(isOwned ? "🧪 DEV: 自動化設備を未所持に戻しました" : "🧪 DEV: 自動化設備を無料解放＆ONにしました");
          renderPanelBody();
        });
      });
    } else if (activeTab === "decor") {
      body.innerHTML = `
        <div class="sm-section-label">内装テーマ（壁・床・照明）</div>
        <div class="sm-list">
          ${INTERIOR_THEMES.map((t) => {
            const owned = eco.ownedThemes.includes(t.id);
            const active = eco.activeTheme === t.id;
            const isPreview = previewTheme === t.id;
            return `
              <div class="sm-card ${active ? "sm-card-owned" : ""}">
                <div class="sm-row-head">
                  <div class="sm-theme-meta">
                    <div class="sm-swatches">${t.swatch.map((c) => `<span style="background:${c};"></span>`).join("")}</div>
                    <div>
                      <div class="sm-card-title">${t.name}</div>
                      <p class="sm-card-desc">${t.desc}</p>
                    </div>
                  </div>
                  <div class="sm-btn-col">
                    ${
                      owned
                        ? `<button class="btn ${active ? "btn-ok" : "btn-uv"} btn-sm" data-theme-buy="${t.id}" type="button">${active ? "適用中" : "適用する"}</button>`
                        : `
                          <button class="btn ${isPreview ? "btn-uv" : "btn-ghost"} btn-sm" data-theme-preview="${t.id}" type="button">${isPreview ? "試着中" : "試着"}</button>
                          <button class="btn ${eco.budget >= t.cost ? "btn-primary" : "btn-ghost"} btn-sm" data-theme-buy="${t.id}" type="button" ${eco.budget >= t.cost ? "" : "disabled"}>${fmtYen(t.cost)}</button>
                        `
                    }
                  </div>
                </div>
              </div>
            `;
          }).join("")}
        </div>

        <div class="sm-section-label" style="margin-top:12px;">装飾小物（3D工房に配置）</div>
        <div class="sm-list">
          ${DECOR_ITEMS.map((d) => {
            const owned = eco.ownedDecor.includes(d.id);
            const enabled = eco.enabledDecor.includes(d.id);
            const isPreview = previewDecorExtra.has(d.id);
            return `
              <div class="sm-card ${owned && enabled ? "sm-card-owned" : ""}">
                <div class="sm-row-head">
                  <div>
                    <div class="sm-card-title">${d.name}</div>
                    <p class="sm-card-desc">${d.desc}</p>
                  </div>
                  <div class="sm-btn-col">
                    ${
                      owned
                        ? `<button class="btn ${enabled ? "btn-ok" : "btn-ghost"} btn-sm" data-decor-buy="${d.id}" type="button">${enabled ? "配置中" : "しまう"}</button>`
                        : `
                          <button class="btn ${isPreview ? "btn-uv" : "btn-ghost"} btn-sm" data-decor-preview="${d.id}" type="button">${isPreview ? "試着中" : "試着"}</button>
                          <button class="btn ${eco.budget >= d.cost ? "btn-primary" : "btn-ghost"} btn-sm" data-decor-buy="${d.id}" type="button" ${eco.budget >= d.cost ? "" : "disabled"}>${fmtYen(d.cost)}</button>
                        `
                    }
                  </div>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      `;

      body.querySelectorAll("[data-theme-preview]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.themePreview;
          previewTheme = previewTheme === id ? null : id;
          sync3DPreview();
          renderPanelBody();
        });
      });

      body.querySelectorAll("[data-theme-buy]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const res = purchaseThemeInEconomy(eco, btn.dataset.themeBuy);
          if (!res.ok) return;
          previewTheme = null;
          setEconomy(res.economy);
          sync3DPreview();
          playFeedbackSfx?.();
          showToast("内装テーマを適用しました！");
          renderPanelBody();
        });
      });

      body.querySelectorAll("[data-decor-preview]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.decorPreview;
          if (previewDecorExtra.has(id)) previewDecorExtra.delete(id);
          else previewDecorExtra.add(id);
          sync3DPreview();
          renderPanelBody();
        });
      });

      body.querySelectorAll("[data-decor-buy]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.decorBuy;
          const res = purchaseOrToggleDecorInEconomy(eco, id);
          if (!res.ok) return;
          previewDecorExtra.delete(id);
          setEconomy(res.economy);
          sync3DPreview();
          playFeedbackSfx?.();
          showToast(res.purchased ? "3D工房に小物を配置しました！" : "小物の配置を切り替えました");
          renderPanelBody();
        });
      });
    }
  }

  function close() {
    previewTheme = null;
    previewDecorExtra.clear();
    sideHidden = false;
    if (statusRefreshId) {
      clearInterval(statusRefreshId);
      statusRefreshId = null;
    }
    if (keyHandler) {
      window.removeEventListener("keydown", keyHandler, true);
      keyHandler = null;
    }
    if (rootEl) {
      rootEl.remove();
      rootEl = null;
    }
    sync3DPreview();
    onClose?.();
  }

  function open(initialTab = "scale") {
    if (rootEl) close();
    activeTab = ["scale", "staff", "automation", "decor"].includes(initialTab) ? initialTab : "scale";
    sideHidden = false;
    orbitYaw = -0.14;
    previewTheme = null;
    previewDecorExtra.clear();

    onOpen?.();
    studio?.setPaused?.(false);
    studio?.setStation?.("customize");
    studio?.setCustomizeOrbit?.(orbitYaw);
    sync3DPreview();

    rootEl = document.createElement("div");
    rootEl.id = "studio-manager-overlay";
    rootEl.className = "sm-overlay";
    rootEl.setAttribute("role", "dialog");
    rootEl.setAttribute("aria-modal", "true");
    rootEl.setAttribute("aria-label", "工房管理＆模様替え");

    rootEl.innerHTML = `
      <div class="sm-viewport-pane" id="sm-orbit-pane">
        <div class="sm-top-hud">
          <button class="btn btn-ghost btn-sm" id="sm-btn-close" type="button">← 戻る (Esc)</button>
          <div class="sm-budget-pill">
            <span class="sm-scale-tag" id="sm-scale-badge">Lv.1 ガレージ工房</span>
            <span class="sm-budget-sep">|</span>
            <span class="sm-budget-lbl">予算</span>
            <strong id="sm-budget-val">¥0</strong>
          </div>
          ${
            isLocalDev
              ? `<button class="btn btn-uv btn-sm" id="sm-dev-grant" type="button" title="ローカルテスト用">+¥200,000 (DEV)</button>
                 <button class="btn btn-ghost btn-sm" id="sm-dev-unlock-decor" type="button" title="全内装テーマ＆全装飾小物を即時解放">🎨 全模様替え解放 (DEV)</button>`
              : ""
          }
        </div>
        <button class="btn btn-primary btn-sm sm-show-side-btn hidden" id="sm-btn-show-side" type="button" title="サイドメニューを表示 (H)">
          メニューを表示 (H)
        </button>
        <div class="sm-goal-bar-wrap">
          <div class="sm-goal-text" id="sm-goal-text">累計純利益 ¥0 / ¥10,000,000 (0%)</div>
          <div class="sm-goal-track"><div class="sm-goal-fill" id="sm-goal-fill" style="width:0%;"></div></div>
        </div>
        <div class="sm-staff-status-hud" id="sm-staff-status-hud" data-no-keycap="true"></div>
        <div class="sm-orbit-hint">↔ 3D画面をドラッグして工房を見渡せます（Hキーでメニュー開閉）</div>
        <div class="sm-toast hidden" id="sm-toast"></div>
      </div>

      <aside class="sm-side-panel">
        <div class="sm-panel-head">
          <h2>${uiIcon("sparkles", 17)} 工房管理＆カスタマイズ</h2>
          <button class="btn btn-ghost btn-sm" id="sm-btn-hide-side" type="button" title="サイドメニューを隠す (H)">隠す (H)</button>
        </div>
        <div class="sm-tabs" role="tablist">
          <button class="sm-tab-btn active" data-tab="scale" type="button" role="tab">工房規模</button>
          <button class="sm-tab-btn" data-tab="staff" type="button" role="tab">スタッフ</button>
          <button class="sm-tab-btn" data-tab="automation" type="button" role="tab">自動化</button>
          <button class="sm-tab-btn" data-tab="decor" type="button" role="tab">模様替え</button>
        </div>
        <div class="sm-tab-body" id="sm-tab-body"></div>
      </aside>
    `;

    document.body.appendChild(rootEl);

    rootEl.querySelector("#sm-btn-close")?.addEventListener("click", close);
    rootEl.querySelector("#sm-btn-hide-side")?.addEventListener("click", () => setSideHidden(true));
    rootEl.querySelector("#sm-btn-show-side")?.addEventListener("click", () => setSideHidden(false));
    rootEl.querySelector("#sm-dev-grant")?.addEventListener("click", () => {
      const eco = getEconomy();
      setEconomy({ ...eco, budget: eco.budget + 200_000, lifetimeProfit: eco.lifetimeProfit + 200_000 });
      playFeedbackSfx?.();
      showToast("DEVテスト予算 +¥200,000 を追加しました");
      renderPanelBody();
    });

    rootEl.querySelector("#sm-dev-unlock-decor")?.addEventListener("click", () => {
      const eco = getEconomy();
      const allThemes = INTERIOR_THEMES.map((t) => t.id);
      const allDecor = DECOR_ITEMS.map((d) => d.id);
      previewTheme = null;
      previewDecorExtra.clear();
      setEconomy({
        ...eco,
        ownedThemes: allThemes,
        ownedDecor: allDecor,
        enabledDecor: allDecor,
      });
      playFeedbackSfx?.();
      showToast("DEV: 全4テーマ＆全6装飾小物を解放しました！");
      sync3DPreview();
      renderPanelBody();
    });

    rootEl.querySelectorAll(".sm-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.dataset.tab || "scale";
        renderPanelBody();
      });
    });

    // Drag-to-orbit on left 3D viewport pane
    const orbitPane = rootEl.querySelector("#sm-orbit-pane");
    orbitPane?.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      draggingOrbit = true;
      dragStartX = e.clientX;
      dragStartYaw = orbitYaw;
      orbitPane.setPointerCapture?.(e.pointerId);
    });
    orbitPane?.addEventListener("pointermove", (e) => {
      if (!draggingOrbit) return;
      const dx = e.clientX - dragStartX;
      orbitYaw = Math.max(-0.82, Math.min(0.82, dragStartYaw - dx * 0.0045));
      studio?.setCustomizeOrbit?.(orbitYaw);
    });
    const stopDrag = (e) => {
      if (!draggingOrbit) return;
      draggingOrbit = false;
      orbitPane?.releasePointerCapture?.(e.pointerId);
    };
    orbitPane?.addEventListener("pointerup", stopDrag);
    orbitPane?.addEventListener("pointercancel", stopDrag);

    keyHandler = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation?.();
        close();
      } else if ((e.key === "h" || e.key === "H") && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const tag = e.target?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        e.preventDefault();
        e.stopImmediatePropagation?.();
        setSideHidden(!sideHidden);
      }
    };
    window.addEventListener("keydown", keyHandler, true);

    statusRefreshId = setInterval(() => {
      if (!rootEl) return;
      renderStudioStaffStatusHud();
      sync3DPreview();
      if (activeTab === "staff") renderPanelBody();
    }, 1500);

    renderPanelBody();
  }

  return { open, close, isOpen: () => Boolean(rootEl) };
}

export function showLegendGoalCelebration({ studioName = "アソベ印刷工房", economy = null } = {}) {
  if (typeof document === "undefined" || !document.body) return;
  const existing = document.getElementById("legend-goal-overlay");
  if (existing) existing.remove();

  const hiredCount = economy ? getHiredStaffCount(economy) : 0;
  const lifetime = economy?.lifetimeProfit || FINAL_GOAL_LIFETIME_PROFIT;

  const wrap = document.createElement("div");
  wrap.id = "legend-goal-overlay";
  wrap.className = "lgc-overlay";
  wrap.innerHTML = `
    <div class="lgc-backdrop"></div>
    <div class="lgc-card" role="dialog" aria-modal="true" aria-label="伝説のアパレル拠点 達成" data-no-keycap="true">
      <div class="lgc-trophy">🏆</div>
      <div class="lgc-eyebrow">LEGEND STUDIO MILESTONE CLEARED</div>
      <h2 class="lgc-title">祝！累計純利益 ¥10,000,000 達成！</h2>
      <p class="lgc-desc">
        <strong id="lgc-studio-name"></strong> は、小さなガレージ工房から 3スタジオ並列稼働の「伝説のアパレル拠点」へと成長しました！
      </p>
      <div class="lgc-stats">
        <div><span>累計純利益</span><strong>${fmtYen(lifetime)}</strong></div>
        <div><span>工房規模</span><strong>Lv.${economy?.scaleLevel || 5}</strong></div>
        <div><span>在籍スタッフ</span><strong>${hiredCount}名</strong></div>
      </div>
      <button class="btn btn-primary btn-full" id="lgc-btn-close" type="button">
        これからも工房経営を続ける
      </button>
    </div>
  `;

  const studioNameEl = wrap.querySelector("#lgc-studio-name");
  if (studioNameEl) studioNameEl.textContent = String(studioName || "アソベ印刷工房");
  const closeModal = () => {
    window.removeEventListener("keydown", onEsc);
    wrap.remove();
  };
  const onEsc = (e) => {
    if (e.key === "Escape") closeModal();
  };
  window.addEventListener("keydown", onEsc);
  wrap.querySelector("#lgc-btn-close")?.addEventListener("click", closeModal);
  wrap.querySelector(".lgc-backdrop")?.addEventListener("click", closeModal);
  document.body.appendChild(wrap);
}
