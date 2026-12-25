/**
 * Global Floating Staff Line Monitor Bar & Live 3D Spectator View (案A: Camera Switch).
 * - Displays live progress of all background ActiveStaffJobs even while the player is
 *   on the Title screen or hand-printing another order concurrently.
 * - Clicking a job opens the Live 3D Spectator View where the assigned staff avatar performs
 *   all 6 physical silkscreen phases (SET_GARMENT -> ARM_DOWN -> PLACE_INK -> SQUEEGEE_PULL
 *   -> ARM_UP -> DRY_CURE) in full 3D, with Space trouble recovery & localhost DEV speed toggles.
 */
import {
  STAFF_PRINT_PHASES,
  loadActiveStaffJobs,
  saveActiveStaffJobs,
  tickActiveStaffJob,
  computeJobSettlement,
} from "../staffJobs.js";
import { awardStaffOrderExp } from "../economy.js";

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

function fmtDuration(sec) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h}時間${m % 60}分`;
  }
  return m > 0 ? `${m}分${rem > 0 ? `${rem}秒` : ""}` : `${rem}秒`;
}

export function createStaffMonitorController({
  studio,
  getEconomy,
  setEconomy,
  creditProfit,
  playFeedbackSfx,
  isLocalDev = false,
  onSpectateEnter,
  onSpectateExit,
}) {
  let jobs = loadActiveStaffJobs(Date.now());
  let spectatingJobId = null;
  let barMinimized = false;
  let lastBarSignature = "";
  let devTimeScale = 1;
  let customBarPos = null; // { x, y } when user drags the bar
  let suppressNextClick = false;
  try {
    if (typeof localStorage !== "undefined") {
      const savedPos = JSON.parse(localStorage.getItem("silkscreen_smb_pos_v1") || "null");
      if (savedPos && Number.isFinite(savedPos.x) && Number.isFinite(savedPos.y)) {
        customBarPos = { x: savedPos.x, y: savedPos.y };
      }
    }
  } catch {
    customBarPos = null;
  }
  let barEl = null;
  let spectateEl = null;
  let toastEl = null;
  let toastTimer = null;
  let tickTimer = null;
  let keyHandler = null;

  function showToast(msg) {
    if (typeof document === "undefined" || !document.body) return;
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.id = "staff-job-toast";
      toastEl.className = "smb-toast hidden";
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl?.classList.add("hidden"), 3200);
  }

  function clampBarPos(el, x, y) {
    if (typeof window === "undefined") return { x, y };
    const rect = el.getBoundingClientRect?.() || { width: 240, height: 40 };
    const maxX = Math.max(8, (window.innerWidth || 1280) - (rect.width || 240) - 8);
    const maxY = Math.max(8, (window.innerHeight || 720) - (rect.height || 40) - 8);
    return {
      x: Math.max(8, Math.min(maxX, Math.round(x))),
      y: Math.max(8, Math.min(maxY, Math.round(y))),
    };
  }

  function applyBarPosition(el) {
    if (!el) return;
    if (customBarPos && !barMinimized) {
      const clamped = clampBarPos(el, customBarPos.x, customBarPos.y);
      customBarPos = clamped;
      el.classList.add("is-custom-pos");
      el.style.left = `${clamped.x}px`;
      el.style.top = `${clamped.y}px`;
      el.style.right = "auto";
      el.style.transform = "none";
    } else if (customBarPos && barMinimized && customBarPos.forMinimized) {
      const clamped = clampBarPos(el, customBarPos.x, customBarPos.y);
      customBarPos = { ...clamped, forMinimized: true };
      el.classList.add("is-custom-pos");
      el.style.left = `${clamped.x}px`;
      el.style.top = `${clamped.y}px`;
      el.style.right = "auto";
      el.style.transform = "none";
    } else {
      el.classList.remove("is-custom-pos");
      el.style.left = "";
      el.style.top = "";
      el.style.right = "";
      el.style.transform = "";
    }
  }

  function saveBarPos(pos) {
    try {
      if (typeof localStorage !== "undefined") {
        if (pos) localStorage.setItem("silkscreen_smb_pos_v1", JSON.stringify(pos));
        else localStorage.removeItem("silkscreen_smb_pos_v1");
      }
    } catch {
      // ignore
    }
  }

  function attachBarDragHandlers(el) {
    let dragging = false;
    let moved = false;
    let pointerId = null;
    let startClientX = 0;
    let startClientY = 0;
    let startLeft = 0;
    let startTop = 0;

    el.addEventListener("pointerdown", (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      const rect = el.getBoundingClientRect?.();
      if (!rect) return;
      dragging = true;
      moved = false;
      pointerId = e.pointerId;
      startClientX = e.clientX;
      startClientY = e.clientY;
      startLeft = rect.left;
      startTop = rect.top;
    });

    const onMove = (e) => {
      if (!dragging || (pointerId !== null && e.pointerId !== pointerId)) return;
      const dx = e.clientX - startClientX;
      const dy = e.clientY - startClientY;
      if (!moved && Math.hypot(dx, dy) >= 6) {
        moved = true;
        el.classList.add("is-dragging");
        el.setPointerCapture?.(e.pointerId);
      }
      if (!moved) return;
      const next = clampBarPos(el, startLeft + dx, startTop + dy);
      customBarPos = barMinimized ? { ...next, forMinimized: true } : next;
      el.classList.add("is-custom-pos");
      el.style.left = `${next.x}px`;
      el.style.top = `${next.y}px`;
      el.style.right = "auto";
      el.style.transform = "none";
    };

    const onUp = (e) => {
      if (!dragging || (pointerId !== null && e.pointerId !== pointerId)) return;
      dragging = false;
      if (moved) {
        el.classList.remove("is-dragging");
        el.releasePointerCapture?.(e.pointerId);
        saveBarPos(customBarPos);
        suppressNextClick = true;
        setTimeout(() => {
          suppressNextClick = false;
        }, 80);
      }
      pointerId = null;
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("resize", () => {
      if (barEl && !barEl.classList.contains("hidden")) applyBarPosition(barEl);
    });
    el.addEventListener(
      "click",
      (e) => {
        if (suppressNextClick) {
          e.preventDefault();
          e.stopImmediatePropagation?.();
        }
      },
      true
    );
  }

  function ensureBarEl() {
    if (typeof document === "undefined" || !document.body) return null;
    if (!barEl) {
      barEl = document.createElement("div");
      barEl.id = "staff-monitor-bar";
      barEl.className = "smb-bar hidden";
      barEl.setAttribute?.("data-no-keycap", "true");
      barEl.title = "ドラッグして好きな位置へ移動できます";
      attachBarDragHandlers(barEl);
      document.body.appendChild(barEl);
    }
    return barEl;
  }

  function getJobs() {
    return jobs;
  }

  function isStudioBusy(studioId) {
    return jobs.some((j) => j.studioId === studioId && j.lineState !== "COMPLETED");
  }

  function addJob(job) {
    jobs = saveActiveStaffJobs([...jobs.filter((j) => j.studioId !== job.studioId), job]);
    renderBar();
    ensureTicker();
    return job;
  }

  function claimCompletedJob(jobId) {
    const idx = jobs.findIndex((j) => j.jobId === jobId);
    if (idx < 0) return;
    const job = jobs[idx];
    const eco = getEconomy();
    const settlement = computeJobSettlement(job, eco);

    // Remove job BEFORE updating economy so syncStudioAppearanceNow() immediately frees the staff in 3D!
    jobs = saveActiveStaffJobs(jobs.filter((j) => j.jobId !== jobId));
    if (spectatingJobId === jobId) closeSpectate();

    creditProfit?.(settlement.netProfit);
    const baseExp = job.totalSheets >= 500 ? 60 : job.totalSheets >= 150 ? 45 : 30;
    const expRes = awardStaffOrderExp(getEconomy(), baseExp + (job.ojtBonusExp || 0));
    setEconomy(expRes.economy);

    playFeedbackSfx?.();
    const lvMsg = expRes.leveledUpNames?.length ? ` ／ 昇格: ${expRes.leveledUpNames.join("・")}` : "";
    showToast(
      `🎉 [${job.orderTitle} ${job.totalSheets.toLocaleString()}枚] 納品完了！ 純利益 +${fmtYen(settlement.netProfit)} を計上${lvMsg}`
    );
    renderBar();
  }

  function fixJobTrouble(jobId) {
    const idx = jobs.findIndex((j) => j.jobId === jobId);
    if (idx < 0 || jobs[idx].lineState !== "HALTED_TROUBLE") return;
    jobs[idx] = {
      ...jobs[idx],
      lineState: "AUTO_RUNNING",
      activeTrouble: null,
      phaseLabel: "③ インクを置く（再開）",
      ojtBonusExp: (jobs[idx].ojtBonusExp || 0) + 20,
      lastTickAtMs: Date.now(),
    };
    saveActiveStaffJobs(jobs);
    playFeedbackSfx?.();
    showToast("✓ 現場指導でラインを再開しました！（スタッフOJT経験値 +20）");
    renderBar();
    renderSpectateHud(true);
  }

  function openSpectate(jobId) {
    const job = jobs.find((j) => j.jobId === jobId);
    if (!job) return;
    if (job.lineState === "COMPLETED") {
      claimCompletedJob(jobId);
      return;
    }
    spectatingJobId = jobId;
    onSpectateEnter?.();
    studio?.setPaused?.(false);
    studio?.setStation?.("staff_spectate");
    studio?.setActiveInkColor?.(job.inkColor || "#1e3a5f");
    studio?.resetGarmentTexture?.(job.garmentColor || "#f3efe6");
    studio?.resetMeshTexture?.("coated");
    studio?.setStaffSpectateJobState?.(job);

    if (!spectateEl) {
      spectateEl = document.createElement("div");
      spectateEl.id = "staff-spectate-hud";
      spectateEl.className = "smb-spectate-hud";
      spectateEl.setAttribute?.("data-no-keycap", "true");
      document.body.appendChild(spectateEl);
    }

    if (keyHandler) window.removeEventListener("keydown", keyHandler);
    keyHandler = (e) => {
      if (!spectatingJobId) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeSpectate();
      } else if (e.code === "Space") {
        const cur = jobs.find((j) => j.jobId === spectatingJobId);
        if (cur && cur.lineState === "HALTED_TROUBLE") {
          e.preventDefault();
          fixJobTrouble(cur.jobId);
        }
      }
    };
    window.addEventListener("keydown", keyHandler);
    renderSpectateHud(true);
    ensureTicker();
  }

  function closeSpectate() {
    if (!spectatingJobId) return;
    spectatingJobId = null;
    if (keyHandler) {
      window.removeEventListener("keydown", keyHandler);
      keyHandler = null;
    }
    if (spectateEl) {
      spectateEl.remove();
      spectateEl = null;
    }
    studio?.setStaffSpectateJobState?.(null);
    onSpectateExit?.();
    ensureTicker();
  }

  function renderBar() {
    const el = ensureBarEl();
    if (!el) return;
    if (jobs.length === 0) {
      lastBarSignature = "";
      el.classList.add("hidden");
      el.classList.remove("is-minimized");
      el.innerHTML = "";
      return;
    }
    el.classList.remove("hidden");
    el.classList.toggle("is-minimized", barMinimized);

    const sig = `${barMinimized ? 1 : 0}|${spectatingJobId || ""}|${jobs.map((j) => `${j.jobId}:${j.lineState}`).join(",")}`;
    if (sig === lastBarSignature) {
      if (!barMinimized) {
        for (const j of jobs) {
          const statEl = el.querySelector(`[data-job-id="${j.jobId}"] .smb-pill-stat`);
          if (!statEl) continue;
          const isDone = j.lineState === "COMPLETED";
          const isAlert = j.lineState === "HALTED_TROUBLE";
          const pct = Math.min(100, Math.round((j.completedSheets / j.totalSheets) * 100));
          statEl.textContent = isDone
            ? "✓ 完了・受取"
            : isAlert
              ? "⚠ 停止中!"
              : `${j.completedSheets}/${j.totalSheets}枚 (${pct}%)`;
        }
      }
      return;
    }
    lastBarSignature = sig;

    const arrowSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>`;

    if (barMinimized) {
      const hasAlert = jobs.some((j) => j.lineState === "HALTED_TROUBLE");
      const allDone = jobs.every((j) => j.lineState === "COMPLETED");
      const miniLabel = hasAlert ? "⚠ 停止中..." : allDone ? "✓ 完了・受取" : "作業中...";
      el.innerHTML = `
        <button
          class="smb-pill smb-pill-mini ${hasAlert ? "is-alert" : allDone ? "is-done" : "is-working"}"
          id="smb-btn-restore"
          type="button"
          data-no-keycap="true"
          title="クリックして作業進捗を表示"
        >
          ${!hasAlert && !allDone ? `<span class="smb-working-arrow" aria-hidden="true">${arrowSvg}</span>` : ""}
          <strong class="smb-mini-label">${miniLabel}</strong>
        </button>
      `;
      el.querySelector("#smb-btn-restore")?.addEventListener("click", () => {
        barMinimized = false;
        if (customBarPos?.forMinimized) customBarPos = null;
        renderBar();
      });
      applyBarPosition(el);
      return;
    }

    el.innerHTML =
      jobs
        .map((j) => {
          const isDone = j.lineState === "COMPLETED";
          const isAlert = j.lineState === "HALTED_TROUBLE";
          const isWorking = !isDone && !isAlert;
          const pct = Math.min(100, Math.round((j.completedSheets / j.totalSheets) * 100));
          const workingArrowHtml = isWorking
            ? `<span class="smb-working-arrow" aria-hidden="true" title="お任せ作業中">${arrowSvg}</span><span class="smb-working-tag">作業中</span>`
            : "";
          return `
            <button
              class="smb-pill ${isWorking ? "is-working" : ""} ${isAlert ? "is-alert" : ""} ${isDone ? "is-done" : ""} ${spectatingJobId === j.jobId ? "is-active" : ""}"
              type="button"
              data-job-id="${j.jobId}"
              data-no-keycap="true"
            >
              ${workingArrowHtml}
              <span class="smb-pill-studio">Studio ${escHtml(j.studioId)}</span>
              <span class="smb-pill-title">${escHtml(j.orderTitle)}</span>
              <strong class="smb-pill-stat">
                ${isDone ? "✓ 完了・受取" : isAlert ? "⚠ 停止中!" : `${j.completedSheets}/${j.totalSheets}枚 (${pct}%)`}
              </strong>
            </button>
          `;
        })
        .join("") +
      `
        <button
          class="smb-hide-hover-btn"
          id="smb-btn-minimize"
          type="button"
          data-no-keycap="true"
          title="作業進捗を右上に小さく折りたたむ"
        >作業進捗を隠す</button>
      `;

    el.querySelectorAll("[data-job-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.jobId;
        if (spectatingJobId === id) closeSpectate();
        else openSpectate(id);
      });
    });

    el.querySelector("#smb-btn-minimize")?.addEventListener("click", (e) => {
      e.stopPropagation();
      barMinimized = true;
      if (customBarPos && !customBarPos.forMinimized) {
        // Dock cleanly to top-right when clicking 「作業進捗を隠す」
        customBarPos = { ...customBarPos, forMinimized: false };
      }
      renderBar();
    });
    applyBarPosition(el);
  }

  function renderSpectateHud(fullRebuild = false) {
    if (!spectateEl || !spectatingJobId) return;
    const job = jobs.find((j) => j.jobId === spectatingJobId);
    if (!job) {
      closeSpectate();
      return;
    }

    // Avoid destroying the fix button mid-click while halted unless fullRebuild requested
    if (!fullRebuild && job.lineState === "HALTED_TROUBLE") {
      const haltEl = spectateEl.querySelector("#smb-halt-sec");
      if (haltEl) haltEl.textContent = `停止経過: ${Math.round(job.haltSec || 0)}秒`;
      return;
    }

    const remSheets = Math.max(0, job.totalSheets - job.completedSheets);
    const remSec = Math.max(0, remSheets * job.secPerSheet - (job.sheetElapsedSec || 0));
    const pct = Math.min(100, Math.round((job.completedSheets / job.totalSheets) * 100));

    spectateEl.innerHTML = `
      <div class="smb-spec-top">
        <button class="btn btn-ghost btn-sm" id="smb-btn-back" type="button">← 元の画面へ戻る (Esc)</button>
        <div class="smb-spec-badge">Studio ${escHtml(job.studioId)} ライブ観戦 ・ ${escHtml(job.orderTitle)}</div>
        ${
          isLocalDev
            ? `
          <div class="smb-dev-controls">
            <button class="btn ${devTimeScale > 1 ? "btn-primary" : "btn-uv"} btn-sm" id="smb-dev-speed" type="button">
              ${devTimeScale === 1 ? "⏩ 10倍速 (DEV)" : devTimeScale === 10 ? "⏩ 30倍速 (DEV)" : "▶ 等速に戻す"}
            </button>
            <button class="btn btn-ghost btn-sm" id="smb-dev-trouble" type="button">⚠ トラブル発生 (DEV)</button>
            <button class="btn btn-ghost btn-sm" id="smb-dev-complete" type="button">⚡ 即完了 (DEV)</button>
          </div>
        `
            : ""
        }
      </div>

      <div class="smb-spec-card">
        <div class="smb-spec-head">
          <div>
            <div class="smb-spec-phase">${job.phaseLabel || "稼働中"}</div>
            <div class="smb-spec-sub">1枚あたり ${fmtDuration(job.secPerSheet)}（スタッフ${job.assignedStaffCount || 1}名・Lv.${job.staffLevel}） ／ 残り目安 ${fmtDuration(remSec)}</div>
          </div>
          <div class="smb-spec-count"><strong>${job.completedSheets}</strong> / ${job.totalSheets} 枚 (${pct}%)</div>
        </div>

        <div class="smb-phase-steps">
          ${STAFF_PRINT_PHASES.map(
            (ph) => `
            <button
              class="smb-phase-chip ${job.phase === ph.id ? "is-now" : ""}"
              type="button"
              ${isLocalDev ? `data-dev-phase="${ph.id}" title="DEV: 完了を待たずにこの動作へ即切替"` : "disabled"}
              style="${isLocalDev ? "cursor:pointer;" : "cursor:default;"}"
            >${ph.label}</button>
          `
          ).join("")}
        </div>
        ${
          isLocalDev && job.lineState !== "COMPLETED"
            ? `
          <div style="display:flex;justify-content:flex-end;margin-top:8px;">
            <button class="btn btn-uv btn-sm" id="smb-dev-next-phase" type="button" title="現在の動作完了を待たずに次のフェーズへ進む">
              ▶ 次の動作へ進む (DEV)
            </button>
          </div>
        `
            : ""
        }

        ${
          job.lineState === "HALTED_TROUBLE" && job.activeTrouble
            ? `
          <div class="mp-trouble-box" style="margin-top:8px;">
            <div class="mp-trouble-title">🚨 ${job.activeTrouble.title}</div>
            <p class="mp-trouble-desc">${job.activeTrouble.desc}</p>
            <div class="mp-trouble-meta" id="smb-halt-sec">停止経過: ${Math.round(job.haltSec || 0)}秒</div>
            <button class="btn btn-primary btn-full" id="smb-btn-fix" type="button" data-kbd-shortcut="Space">
              🔧 現場で即復旧する (Space)
            </button>
          </div>
        `
            : job.lineState === "COMPLETED"
              ? `
          <button class="btn btn-ok btn-full" id="smb-btn-claim" type="button" style="margin-top:8px;">
            🎉 全${job.totalSheets.toLocaleString()}枚 完了！ 納品して純利益を受け取る
          </button>
        `
              : ""
        }
      </div>
    `;

    spectateEl.querySelector("#smb-btn-back")?.addEventListener("click", closeSpectate);
    spectateEl.querySelector("#smb-btn-fix")?.addEventListener("click", () => fixJobTrouble(job.jobId));
    spectateEl.querySelector("#smb-btn-claim")?.addEventListener("click", () => claimCompletedJob(job.jobId));
    spectateEl.querySelector("#smb-dev-speed")?.addEventListener("click", () => {
      devTimeScale = devTimeScale === 1 ? 10 : devTimeScale === 10 ? 30 : 1;
      renderSpectateHud(true);
    });
    spectateEl.querySelector("#smb-dev-trouble")?.addEventListener("click", () => {
      const i = jobs.findIndex((j) => j.jobId === job.jobId);
      if (i >= 0) {
        jobs[i] = {
          ...jobs[i],
          lineState: "HALTED_TROUBLE",
          phase: "PLACE_INK",
          phaseLabel: "⚠ 停止: 版の目詰まり（DEVテスト）",
          activeTrouble: {
            id: "dev_clog",
            severity: "MINOR",
            title: "版の目詰まり（DEVテスト）",
            desc: "DEVテストで発生させたトラブルです。Spaceキーまたは下のボタンで現場復旧を確認できます。",
          },
          lastTickAtMs: Date.now(),
        };
        saveActiveStaffJobs(jobs);
        studio?.setStaffSpectateJobState?.(jobs[i]);
        renderBar();
        renderSpectateHud(true);
      }
    });
    const jumpToPhase = (phId) => {
      const phSpec = STAFF_PRINT_PHASES.find((p) => p.id === phId);
      const i = jobs.findIndex((j) => j.jobId === job.jobId);
      if (!phSpec || i < 0) return;
      jobs[i] = {
        ...jobs[i],
        lineState: "AUTO_RUNNING",
        activeTrouble: null,
        phase: phSpec.id,
        phaseLabel: phSpec.id === "SQUEEGEE_PULL" ? "④ スキージ引き (1/2回目)" : phSpec.label,
        phaseProgress: 0.0,
        sheetElapsedSec: phSpec.start * jobs[i].secPerSheet,
        squeegeeNormY: phSpec.id === "ARM_UP" ? 1.0 : 0.0,
        inkPlaced: phSpec.id === "PLACE_INK" || phSpec.id === "SQUEEGEE_PULL",
        armDown: phSpec.id === "ARM_DOWN" || phSpec.id === "PLACE_INK" || phSpec.id === "SQUEEGEE_PULL",
        flashDryerActive: phSpec.id === "DRY_CURE",
        lastTickAtMs: Date.now(),
      };
      saveActiveStaffJobs(jobs);
      studio?.setStaffSpectateJobState?.(jobs[i]);
      renderBar();
      renderSpectateHud(true);
    };

    spectateEl.querySelectorAll("[data-dev-phase]").forEach((btn) => {
      btn.addEventListener("click", () => jumpToPhase(btn.dataset.devPhase));
    });

    spectateEl.querySelector("#smb-dev-next-phase")?.addEventListener("click", () => {
      const curIdx = STAFF_PRINT_PHASES.findIndex((p) => p.id === job.phase);
      const nextIdx = (curIdx + 1) % STAFF_PRINT_PHASES.length;
      if (nextIdx === 0) {
        // Advancing past DRY_CURE completes 1 sheet and starts SET_GARMENT for next sheet
        const i = jobs.findIndex((j) => j.jobId === job.jobId);
        if (i >= 0) {
          jobs[i] = { ...jobs[i], completedSheets: Math.min(jobs[i].totalSheets, jobs[i].completedSheets + 1) };
        }
      }
      jumpToPhase(STAFF_PRINT_PHASES[nextIdx].id);
    });
    spectateEl.querySelector("#smb-dev-complete")?.addEventListener("click", () => {
      const i = jobs.findIndex((j) => j.jobId === job.jobId);
      if (i >= 0) {
        jobs[i] = {
          ...jobs[i],
          completedSheets: jobs[i].totalSheets,
          lineState: "COMPLETED",
          phaseLabel: "✓ 完了（納品受取待ち）",
          activeTrouble: null,
        };
        saveActiveStaffJobs(jobs);
        renderBar();
        renderSpectateHud(true);
      }
    });
  }

  function tickAll() {
    if (jobs.length === 0) return;
    const now = Date.now();
    let changed = false;
    let stateFlipped = false;

    jobs = jobs.map((j) => {
      const prevState = j.lineState;
      const prevSheets = j.completedSheets;
      const prevPhase = j.phase;
      const next = tickActiveStaffJob(j, now, { timeScale: devTimeScale });
      if (next.lastAutoRecoverMsg) {
        showToast(next.lastAutoRecoverMsg);
        delete next.lastAutoRecoverMsg;
      }
      if (next.lineState !== prevState) stateFlipped = true;
      if (next.completedSheets !== prevSheets || next.phase !== prevPhase || next.lineState !== prevState) {
        changed = true;
      }
      return next;
    });

    if (changed) {
      saveActiveStaffJobs(jobs);
      renderBar();
    }

    if (spectatingJobId) {
      const cur = jobs.find((j) => j.jobId === spectatingJobId);
      if (cur) {
        studio?.setStaffSpectateJobState?.(cur);
        renderSpectateHud(stateFlipped || changed);
      }
    }
  }

  function ensureTicker() {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    if (jobs.length === 0) return;
    const intervalMs = spectatingJobId ? 90 : 1000;
    tickTimer = setInterval(tickAll, intervalMs);
  }

  // Boot: render any restored offline-reconciled jobs immediately!
  renderBar();
  ensureTicker();

  return {
    getJobs,
    isStudioBusy,
    addJob,
    openSpectate,
    closeSpectate,
    claimCompletedJob,
    isSpectating: () => Boolean(spectatingJobId),
  };
}
