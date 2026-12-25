/**
 * Staff Delegation & Lot Selection Modal (Management Mode).
 * Opens when clicking the 「スタッフにお任せ」 button on an order card in Management Mode.
 * - Shows small lot and above (10 / 30 / 150 / 500 / 2,000 sheets).
 * - Allows selecting how many staff members (1..3) to assign to the line, dynamically updating
 *   per-sheet print speed, estimated completion time, labor cost, and net profit.
 * - After confirming, the player crafts the plate and hand-prints the 2 master copies,
 *   then staff automatic printing starts immediately!
 */
import {
  LOT_TIERS,
  AUTOMATION_ITEMS,
  getHiredStaffCount,
  getStaffDisplayName,
  validateLotAcceptance,
  estimateOrderLotPreview,
} from "../economy.js";
import { computeSecPerSheet, getBusyStaffMap } from "../staffJobs.js";
import { uiIcon } from "./icons.js";

const DELEGATE_LOT_TIERS = LOT_TIERS.filter((t) => t.size >= 10);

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

function fmtMinSec(sec) {
  const s = Math.max(1, Math.round(Number(sec) || 60));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? (r > 0 ? `${m}分${r}秒` : `${m}分`) : `${r}秒`;
}

function fmtTotalEta(totalSec) {
  const m = Math.max(1, Math.round((Number(totalSec) || 60) / 60));
  if (m < 60) return `約${m}分`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `約${h}時間${rem}分` : `約${h}時間`;
}

export function createOrderLotModal({
  getEconomy,
  getActiveJobs = () => [],
  onConfirmStart,
  onOpenStudioManager,
}) {
  let rootEl = null;
  let keyHandler = null;
  let currentOrder = null;
  let currentIsDtf = false;
  let selectedLotSize = 10;
  let selectedStaffCount = 1;

  function close() {
    if (keyHandler) {
      window.removeEventListener("keydown", keyHandler);
      keyHandler = null;
    }
    if (rootEl) {
      rootEl.remove();
      rootEl = null;
    }
    currentOrder = null;
  }

  function render() {
    if (!rootEl || !currentOrder) return;
    const eco = getEconomy();
    const hiredCount = getHiredStaffCount(eco);
    const hiredStaff = (eco?.staff || []).filter((s) => s.hired);
    const activeJobs = typeof getActiveJobs === "function" ? getActiveJobs() : [];
    const busyMap = getBusyStaffMap(activeJobs);
    const idleStaff = hiredStaff.filter((s) => !busyMap.has(s.id));
    const idleCount = idleStaff.length;
    const leadLevel = idleStaff.length > 0 ? Math.max(...idleStaff.map((s) => Number(s.level) || 1)) : 1;
    const dtfLineOwned = eco.ownedAutomation.includes("dtf_line");
    const autoCarousel = Boolean(eco.enabledAutomation?.includes("auto_carousel"));
    const autoFlash = Boolean(eco.enabledAutomation?.includes("auto_flash"));
    const isLv1Locked = eco.scaleLevel < 2;

    // Validate selectedLotSize among DELEGATE_LOT_TIERS (>= 10); pick first allowed if current is locked
    let selTier = DELEGATE_LOT_TIERS.find((t) => t.size === selectedLotSize) || DELEGATE_LOT_TIERS[0];
    let selCheck = validateLotAcceptance({
      scaleLevel: eco.scaleLevel,
      hiredStaffCount: hiredCount,
      requestedLot: selTier.key,
      isDtfOrder: currentIsDtf,
      dtfLineOwned,
    });
    if (!selCheck.allowed) {
      const firstAllowed = DELEGATE_LOT_TIERS.find((t) =>
        validateLotAcceptance({
          scaleLevel: eco.scaleLevel,
          hiredStaffCount: hiredCount,
          requestedLot: t.key,
          isDtfOrder: currentIsDtf,
          dtfLineOwned,
        }).allowed
      );
      if (firstAllowed) {
        selectedLotSize = firstAllowed.size;
        selTier = firstAllowed;
        selCheck = { allowed: true };
      }
    }

    // Only idle (non-busy) staff can be assigned! Working staff cannot join another job.
    const allowTempSupport = hiredCount === 0 && selTier.requiredStaffCount === 0;
    const availableCount = allowTempSupport ? 1 : idleCount;
    const minReqStaff = Math.max(1, selTier.requiredStaffCount || 1);
    const hasEnoughIdleStaff = availableCount >= minReqStaff;
    const canConfirmStart = Boolean(selCheck.allowed && hasEnoughIdleStaff);

    if (selectedStaffCount < minReqStaff) selectedStaffCount = minReqStaff;
    if (availableCount > 0 && selectedStaffCount > availableCount) selectedStaffCount = availableCount;
    const effectiveStaffCount = Math.max(1, Math.min(3, selectedStaffCount));
    const assignedPreviewStaff = idleStaff.slice(0, effectiveStaffCount);
    const assignedNamesText =
      assignedPreviewStaff.length > 0
        ? assignedPreviewStaff.map((s) => getStaffDisplayName(s.id)).join("・")
        : allowTempSupport
          ? "見習いサポート"
          : "待機中スタッフなし";

    const secPerSheet = computeSecPerSheet(leadLevel, {
      autoCarousel,
      autoFlash,
      assignedStaffCount: effectiveStaffCount,
    });
    const remainingSheets = Math.max(1, selTier.size - 2);
    const totalAutoSec = remainingSheets * secPerSheet;

    const preview = estimateOrderLotPreview(currentOrder, selTier.size, eco);
    const activeAutoNames = (eco.enabledAutomation || [])
      .map((id) => AUTOMATION_ITEMS.find((a) => a.id === id)?.name)
      .filter(Boolean);

    rootEl.innerHTML = `
      <div class="olm-backdrop" id="olm-backdrop"></div>
      <div class="olm-dialog" role="dialog" aria-modal="true" aria-label="スタッフにお任せ・ロット選択" data-no-keycap="true">
        <div class="olm-head">
          <div>
            <div class="olm-eyebrow">${uiIcon("users", 12)} お任せモード ・ スタッフにお任せ（小ロット〜大型量産）</div>
            <h2 class="olm-title">${escHtml(currentOrder.title)}</h2>
            <p class="olm-sub">${currentOrder.bodyType || currentOrder.fabricLabel || "標準ボディ"} ／ 工房Lv.${eco.scaleLevel}（雇用スタッフ ${hiredCount}名）</p>
          </div>
          <button class="btn btn-ghost btn-sm" id="olm-btn-close" type="button" aria-label="閉じる">✕</button>
        </div>

        <div class="olm-flow-banner">
          <span>📋 進行フロー：</span>
          <span>1. 版作成</span>
          <span>→</span>
          <span>2. お手本2枚を手刷り</span>
          <span>→</span>
          <span>3. スタッフ${effectiveStaffCount}名で残り${remainingSheets.toLocaleString()}枚を自動印刷！</span>
        </div>

        ${
          isLv1Locked
            ? `
          <div class="olm-lv1-banner">
            <div>
              <strong>🔒 スタッフにお任せ（小ロット10枚〜）は工房Lv.2で開放されます</strong>
              <p>工房管理でLv.2へ拡張すると、小ロット以降の自動印刷とスタッフ配置が開放されます。</p>
            </div>
            <button class="btn btn-primary btn-sm" id="olm-btn-open-scale" type="button">工房管理を開く</button>
          </div>
        `
            : ""
        }

        <div class="olm-lot-grid" data-no-keycap="true">
          ${DELEGATE_LOT_TIERS.map((tier) => {
            const check = validateLotAcceptance({
              scaleLevel: eco.scaleLevel,
              hiredStaffCount: hiredCount,
              requestedLot: tier.key,
              isDtfOrder: currentIsDtf,
              dtfLineOwned,
            });
            const est = estimateOrderLotPreview(currentOrder, tier.size, eco);
            const isSelected = selTier.size === tier.size && check.allowed;
            let lockText = "";
            let lockTab = "scale";
            if (!check.allowed) {
              if (check.error === "DTF_LINE_NOT_OWNED") {
                lockText = "要: DTF専用ライン拡張";
                lockTab = "automation";
              } else if (check.error === "INSUFFICIENT_STAFF") {
                lockText = `要: スタッフ${tier.requiredStaffCount}名（現在${hiredCount}名）`;
                lockTab = "staff";
              } else {
                lockText = `要: 工房Lv.${tier.requiredScaleLevel}以上`;
                lockTab = "scale";
              }
            }
            return `
              <button
                class="olm-lot-card ${isSelected ? "is-selected" : ""} ${check.allowed ? "" : "is-locked"}"
                type="button"
                data-lot-size="${tier.size}"
                data-locked="${check.allowed ? "0" : "1"}"
                data-lock-tab="${lockTab}"
                data-no-keycap="true"
              >
                <div class="olm-lot-top">
                  <span class="olm-lot-name">${tier.label}</span>
                  ${
                    check.allowed
                      ? `<span class="olm-lot-badge">自動印刷 ${(tier.size - 2).toLocaleString()}枚</span>`
                      : `<span class="olm-lot-lock">🔒 ${lockText}</span>`
                  }
                </div>
                <div class="olm-lot-nums">
                  <div><span>見込み売上</span><strong>${fmtYen(est.revenue)}</strong></div>
                  <div><span>見込み純利益</span><strong class="olm-profit">${fmtYen(est.netProfit)}</strong></div>
                </div>
                <div class="olm-lot-req">
                  必要: 工房Lv.${tier.requiredScaleLevel}${tier.requiredStaffCount > 0 ? ` ・ スタッフ${tier.requiredStaffCount}名以上` : " ・ 1名から配置OK"}
                </div>
              </button>
            `;
          }).join("")}
        </div>

        <div class="olm-staff-picker" data-no-keycap="true">
          <div class="olm-staff-picker-head">
            <span>${uiIcon("users", 14)} 配置するスタッフ人数を選択（待機中 ${idleCount}/${hiredCount}名）</span>
            <span class="olm-staff-picker-sub">1枚ペース: <strong>${fmtMinSec(secPerSheet)}/枚</strong>（目安 ${fmtTotalEta(totalAutoSec)}）</span>
          </div>
          ${
            hiredStaff.length > 0
              ? `
            <div class="olm-staff-roster">
              ${hiredStaff
                .map((s) => {
                  const busyJob = busyMap.get(s.id);
                  const pName = getStaffDisplayName(s.id);
                  return busyJob
                    ? `<span class="olm-roster-chip is-busy">🔄 ${escHtml(pName)} (Lv.${s.level})：作業中（${escHtml(busyJob.orderTitle)}）</span>`
                    : `<span class="olm-roster-chip is-idle">🟢 ${escHtml(pName)} (Lv.${s.level})：待機中</span>`;
                })
                .join("")}
            </div>
          `
              : ""
          }
          <div class="olm-staff-count-row">
            ${[1, 2, 3]
              .map((cnt) => {
                const isTempSupport = cnt === 1 && allowTempSupport;
                const notHired = cnt > hiredCount && !isTempSupport;
                const busyShortage = !notHired && !isTempSupport && cnt > idleCount;
                const belowTierReq = cnt < selTier.requiredStaffCount;
                const isSelected = !notHired && !busyShortage && !belowTierReq && effectiveStaffCount === cnt;
                const speedHint = cnt === 1 ? "標準ペース" : cnt === 2 ? "約1.4倍速・歩留まりUP" : "約1.8倍速・最高効率";
                const cntSec = computeSecPerSheet(leadLevel, { autoCarousel, autoFlash, assignedStaffCount: cnt });
                let subLabel = `${speedHint} (${fmtMinSec(cntSec)}/枚)`;
                if (isTempSupport) subLabel = `見習いサポート (${fmtMinSec(cntSec)}/枚)`;
                else if (notHired) subLabel = `🔒 未雇用（採用して解放）`;
                else if (busyShortage) subLabel = `🔄 作業中のため配置不可`;
                else if (belowTierReq) subLabel = `このロットは${selTier.requiredStaffCount}名〜`;
                return `
                  <button
                    class="olm-staff-count-btn ${isSelected ? "is-selected" : ""} ${notHired ? "is-locked" : ""} ${busyShortage ? "is-busy" : ""}"
                    type="button"
                    data-staff-count="${cnt}"
                    data-staff-locked="${notHired ? "1" : "0"}"
                    ${belowTierReq || busyShortage ? "disabled" : ""}
                    data-no-keycap="true"
                  >
                    <strong>${cnt}名配置</strong>
                    <span>${subLabel}</span>
                  </button>
                `;
              })
              .join("")}
          </div>
          ${
            !hasEnoughIdleStaff && selCheck.allowed
              ? `<div class="olm-busy-warn">⚠ 待機中スタッフが不足しています（必要: ${minReqStaff}名 ／ 待機中: ${idleCount}名）。作業中の従業員は完了まで他の案件に入れません。</div>`
              : `<div class="olm-assign-preview">担当予定：<strong>${assignedNamesText}</strong></div>`
          }
        </div>

        <div class="olm-summary-box">
          <div class="olm-summary-title">${uiIcon("sparkles", 14)} 選択中：${preview.tier.label}（スタッフ${effectiveStaffCount}名配置）の収支見込み</div>
          <div class="olm-summary-grid">
            <div><span>売上見込み</span><strong>${fmtYen(preview.revenue)}</strong></div>
            <div><span>材料・ボディ原価</span><strong>-${fmtYen(preview.materialCost)}</strong></div>
            <div><span>人件費目安</span><strong>-${fmtYen(preview.laborCost)}</strong></div>
            <div><span>不良ロス目安 (不良率 ${Math.max(0, 100 - Math.round(preview.yieldRate * 100))}%)</span><strong>-${fmtYen(preview.defectLossCost)}</strong></div>
          </div>
          <div class="olm-summary-foot">
            <span>見込み工房純利益</span>
            <strong class="olm-profit-big">${fmtYen(preview.netProfit)}</strong>
          </div>
          ${
            activeAutoNames.length > 0
              ? `<div class="olm-auto-tags">稼働中の自動化設備：${activeAutoNames.map((n) => `<span>✓ ${n}</span>`).join("")}</div>`
              : ""
          }
        </div>

        <div class="olm-actions">
          <button class="btn btn-ghost" id="olm-btn-cancel" type="button">キャンセル</button>
          ${
            canConfirmStart
              ? `<button class="btn btn-primary" id="olm-btn-confirm" type="button">版作成＆お手本2枚 → 自動印刷を開始（${preview.tier.label}・${effectiveStaffCount}名）</button>`
              : !selCheck.allowed
                ? currentIsDtf && !dtfLineOwned
                  ? `<button class="btn btn-uv" id="olm-btn-unlock-dtf" type="button">🔒 DTFライン未導入 — 工房管理（自動化）を開く</button>`
                  : `<button class="btn btn-uv" id="olm-btn-open-scale-foot" type="button">🔒 工房Lv.2へ拡張して解放する</button>`
                : `<button class="btn btn-ghost" type="button" disabled>🔄 待機中スタッフ不足（作業完了待ち）</button>`
          }
        </div>
      </div>
    `;

    rootEl.querySelector("#olm-backdrop")?.addEventListener("click", close);
    rootEl.querySelector("#olm-btn-close")?.addEventListener("click", close);
    rootEl.querySelector("#olm-btn-cancel")?.addEventListener("click", close);

    rootEl.querySelector("#olm-btn-open-scale")?.addEventListener("click", () => {
      close();
      onOpenStudioManager?.("scale");
    });
    rootEl.querySelector("#olm-btn-open-scale-foot")?.addEventListener("click", () => {
      close();
      onOpenStudioManager?.("scale");
    });

    rootEl.querySelectorAll(".olm-lot-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.locked === "1") {
          const tab = btn.dataset.lockTab || "scale";
          close();
          onOpenStudioManager?.(tab);
          return;
        }
        selectedLotSize = Number(btn.dataset.lotSize) || 10;
        render();
      });
    });

    rootEl.querySelectorAll(".olm-staff-count-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.staffLocked === "1") {
          close();
          onOpenStudioManager?.("staff");
          return;
        }
        selectedStaffCount = Math.max(1, Math.min(3, Number(btn.dataset.staffCount) || 1));
        render();
      });
    });

    rootEl.querySelector("#olm-btn-confirm")?.addEventListener("click", () => {
      if (!canConfirmStart) return;
      const orderToStart = currentOrder;
      const isDtf = currentIsDtf;
      const lotSize = selTier.size;
      const assignedStaffCount = effectiveStaffCount;
      const assignedStaffIds = assignedPreviewStaff.map((s) => s.id);
      close();
      onConfirmStart?.(orderToStart, {
        isDtf,
        lotSize,
        assignedStaffCount,
        assignedStaffIds,
        staffAutoDelegate: true,
      });
    });

    rootEl.querySelector("#olm-btn-unlock-dtf")?.addEventListener("click", () => {
      close();
      onOpenStudioManager?.("automation");
    });
  }

  function open(order, { isDtf = false } = {}) {
    if (!order) return;
    if (rootEl) close();
    currentOrder = order;
    currentIsDtf = Boolean(isDtf);

    const eco = getEconomy();
    const hiredCount = getHiredStaffCount(eco);
    selectedLotSize = 10;
    selectedStaffCount = Math.max(1, Math.min(3, hiredCount || 1));

    rootEl = document.createElement("div");
    rootEl.id = "order-lot-modal";
    rootEl.className = "olm-overlay";
    document.body.appendChild(rootEl);

    keyHandler = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    };
    window.addEventListener("keydown", keyHandler);
    render();
  }

  return { open, close, isOpen: () => Boolean(rootEl) };
}
