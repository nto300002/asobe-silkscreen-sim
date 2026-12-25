/**
 * Real-Time Parallel Staff Print Job Engine (Phase 4+ Locked Spec-DSL).
 * Implements Spec-DSL contracts:
 *  - delegateLotToStaffLine
 *  - advanceStaffPrintJob
 * Supports real-time 1..5 min/sheet pacing (60..300s by staffLevel), 6-phase physical cycle
 * (SET_GARMENT -> ARM_DOWN -> PLACE_INK -> SQUEEGEE_PULL -> ARM_UP -> DRY_CURE),
 * offline progression via Date.now(), and localStorage persistence.
 */
import {
  dispatchLineTrouble,
  getStaffTeamMetrics,
  estimateOrderLotPreview,
} from "./economy.js";

export const LOCAL_STAFF_JOBS_KEY = "silkscreen_staff_jobs_v1";

export const STAFF_PRINT_PHASES = [
  { id: "SET_GARMENT", label: "① 生地セット", start: 0.0, end: 0.14 },
  { id: "ARM_DOWN", label: "② 版を下ろす", start: 0.14, end: 0.2 },
  { id: "PLACE_INK", label: "③ インクを置く", start: 0.2, end: 0.34 },
  { id: "SQUEEGEE_PULL", label: "④ スキージ引き (上→下)", start: 0.34, end: 0.56 },
  { id: "ARM_UP", label: "⑤ 版を上げて確認", start: 0.56, end: 0.64 },
  { id: "DRY_CURE", label: "⑥ フラッシュ乾燥定着", start: 0.64, end: 1.0 },
];

const JOB_TROUBLES = [
  { id: "clog", severity: "MINOR", title: "版の目詰まり（軽微）", desc: "連続印刷でメッシュ端のインクが乾いています。現場でヘラ馴染ませ指導をしましょう。" },
  { id: "ink_low", severity: "MINOR", title: "版上インク不足（軽微）", desc: "インク溜まりが減っています。インクを補充して再開しましょう。" },
  { id: "flash_temp", severity: "MAJOR", title: "フラッシュ温度低下（重大）", desc: "連続乾燥でヒーター温度が下がっています。温度ダイヤルを再調整してください。" },
];

export function computeSecPerSheet(
  staffLevel = 1,
  { autoCarousel = false, autoFlash = false, assignedStaffCount = 1 } = {}
) {
  const lv = Math.max(1, Math.min(3, Number(staffLevel) || 1));
  const count = Math.max(1, Math.min(3, Number(assignedStaffCount) || 1));
  let base = lv === 3 ? 75 : lv === 2 ? 150 : 300; // Lv.1: 5m, Lv.2: 2.5m, Lv.3: 1m15s
  if (autoCarousel) base = Math.round(base * 0.8);
  if (autoFlash) base = Math.round(base * 0.88);
  const teamSpeedFactor = count >= 3 ? 0.55 : count === 2 ? 0.72 : 1.0;
  const minSec = count >= 3 ? 35 : count === 2 ? 45 : 60;
  return Math.max(minSec, Math.min(300, Math.round(base * teamSpeedFactor)));
}

export function computeTwoStrokeSqueegeeNormY(phaseProgress) {
  const p = Math.max(0, Math.min(1, Number(phaseProgress) || 0));
  if (p < 0.38) return p / 0.38; // 1st stroke: brisk top -> bottom
  if (p < 0.52) return 1 - (p - 0.38) / 0.14; // quick return: bottom -> top
  if (p < 0.9) return (p - 0.52) / 0.38; // 2nd stroke: brisk top -> bottom
  return 1.0; // finish hold at bottom
}

export function resolvePhaseFromSheetRatio(ratio01) {
  const r = Math.max(0, Math.min(0.9999, Number(ratio01) || 0));
  for (const ph of STAFF_PRINT_PHASES) {
    if (r >= ph.start && r < ph.end) {
      const span = Math.max(0.0001, ph.end - ph.start);
      const phaseProgress = Math.max(0, Math.min(1, (r - ph.start) / span));
      const squeegeeNormY =
        ph.id === "SQUEEGEE_PULL"
          ? computeTwoStrokeSqueegeeNormY(phaseProgress)
          : ph.id === "ARM_UP"
            ? 1.0
            : 0.0;
      const phaseLabel =
        ph.id === "SQUEEGEE_PULL"
          ? phaseProgress < 0.5
            ? "④ スキージ引き (1/2回目)"
            : "④ スキージ引き (2/2回目)"
          : ph.label;
      return {
        phase: ph.id,
        phaseLabel,
        phaseProgress,
        squeegeeNormY,
        inkPlaced: ph.id === "PLACE_INK" || ph.id === "SQUEEGEE_PULL",
        armDown: ph.id === "ARM_DOWN" || ph.id === "PLACE_INK" || ph.id === "SQUEEGEE_PULL",
        flashDryerActive: ph.id === "DRY_CURE",
      };
    }
  }
  const last = STAFF_PRINT_PHASES[STAFF_PRINT_PHASES.length - 1];
  return {
    phase: last.id,
    phaseLabel: last.label,
    phaseProgress: 1,
    squeegeeNormY: 0,
    inkPlaced: false,
    armDown: false,
    flashDryerActive: true,
  };
}

/**
 * Spec-DSL Contract: delegateLotToStaffLine
 */
export function delegateLotToStaffLine({
  orderId,
  lotSize,
  masterCopiesDone = 2,
  targetStudioId = "B",
  staffId = "pack_staff",
  staffLevel = 1,
  studioBusy = false,
  autoCarousel = false,
  autoFlash = false,
} = {}) {
  if (Number(masterCopiesDone) !== 2) {
    return { ok: false, error: "MASTER_COPIES_INCOMPLETE", code: 400 };
  }
  if (studioBusy) {
    return { ok: false, error: "STAFF_LINE_BUSY", code: 409 };
  }
  const secPerSheet = computeSecPerSheet(staffLevel, { autoCarousel, autoFlash });
  return {
    ok: true,
    delegated: true,
    playerCanAcceptAnotherOrder: true,
    secPerSheet,
    initialPhase: "SET_GARMENT",
    orderId: String(orderId || "order-coffee"),
    lotSize: Math.max(10, Math.min(2000, Number(lotSize) || 10)),
    targetStudioId,
    staffId,
    staffLevel: Math.max(1, Math.min(3, Number(staffLevel) || 1)),
  };
}

/**
 * Spec-DSL Contract: advanceStaffPrintJob
 */
export function advanceStaffPrintJob({
  staffLevel = 1,
  secPerSheet = 180,
  completedSheets = 2,
  totalSheets = 30,
  phase = "SET_GARMENT",
  phaseElapsedSec = 0,
  deltaSec = 0,
  lineState = "AUTO_RUNNING",
} = {}) {
  if (lineState !== "AUTO_RUNNING") {
    return { ok: false, error: "INVALID_LINE_TRANSITION", code: 409 };
  }
  const clampedSecPerSheet = Math.max(60, Math.min(300, Number(secPerSheet) || 180));
  const curPhaseSpec = STAFF_PRINT_PHASES.find((p) => p.id === phase) || STAFF_PRINT_PHASES[0];
  const baseSheetElapsed = curPhaseSpec.start * clampedSecPerSheet + Math.max(0, Number(phaseElapsedSec) || 0);
  const totalElapsed = baseSheetElapsed + Math.max(0, Number(deltaSec) || 0);

  const newlyCompleted = Math.floor(totalElapsed / clampedSecPerSheet);
  const nextCompleted = Math.min(totalSheets, Math.max(completedSheets, completedSheets + newlyCompleted));
  const remSec = totalElapsed % clampedSecPerSheet;

  if (nextCompleted >= totalSheets) {
    return {
      ok: true,
      completedSheets: totalSheets,
      phase: "DRY_CURE",
      phaseLabel: "✓ 完了（納品受取待ち）",
      phaseProgress: 1.0,
      phaseElapsedSec: 0,
      sheetElapsedSec: 0,
      lineState: "COMPLETED",
      squeegeeNormY: 0,
      inkPlaced: false,
      armDown: false,
      flashDryerActive: false,
    };
  }

  const resolved = resolvePhaseFromSheetRatio(remSec / clampedSecPerSheet);
  const phSpec = STAFF_PRINT_PHASES.find((p) => p.id === resolved.phase) || STAFF_PRINT_PHASES[0];
  const nextPhaseElapsed = Math.max(0, remSec - phSpec.start * clampedSecPerSheet);

  return {
    ok: true,
    completedSheets: nextCompleted,
    ...resolved,
    phaseElapsedSec: nextPhaseElapsed,
    sheetElapsedSec: remSec,
    lineState: "AUTO_RUNNING",
  };
}

export function getBusyStaffMap(jobs = []) {
  const map = new Map();
  if (!Array.isArray(jobs)) return map;
  for (const job of jobs) {
    if (!job || job.lineState === "COMPLETED") continue;
    const ids =
      Array.isArray(job.assignedStaffIds) && job.assignedStaffIds.length > 0
        ? job.assignedStaffIds
        : job.staffId
          ? [job.staffId]
          : [];
    for (const id of ids) {
      if (id && !map.has(id)) {
        map.set(id, job);
      }
    }
  }
  return map;
}

export function createActiveStaffJob({
  order,
  lotSize,
  masterScore = 90,
  studioId = "B",
  assignedStaffCount = 1,
  assignedStaffIds = null,
  busyStaffIds = [],
  eco,
  nowMs = Date.now(),
} = {}) {
  const team = getStaffTeamMetrics(eco);
  const busySet = new Set(Array.isArray(busyStaffIds) ? busyStaffIds : []);
  const hiredStaff = (eco?.staff || []).filter((s) => s.hired);
  const idleHired = hiredStaff.filter((s) => !busySet.has(s.id));

  let chosenStaff = [];
  if (Array.isArray(assignedStaffIds) && assignedStaffIds.length > 0) {
    chosenStaff = assignedStaffIds
      .filter((id) => !busySet.has(id))
      .map((id) => hiredStaff.find((s) => s.id === id))
      .filter(Boolean);
  }
  const desiredCount = Math.max(1, Math.min(3, Number(assignedStaffCount) || 1));
  if (chosenStaff.length === 0) {
    chosenStaff = idleHired.slice(0, desiredCount);
  }
  const finalIds = chosenStaff.map((s) => s.id);
  const lead = chosenStaff[0] || idleHired[0] || { id: "temp_support", level: 1 };
  const staffCount = Math.max(1, Math.min(3, chosenStaff.length || desiredCount));
  const autoCarousel = Boolean(eco?.enabledAutomation?.includes("auto_carousel"));
  const autoFlash = Boolean(eco?.enabledAutomation?.includes("auto_flash"));
  const secPerSheet = computeSecPerSheet(lead.level, {
    autoCarousel,
    autoFlash,
    assignedStaffCount: staffCount,
  });
  const masterQualityMult = Number((0.88 + (Math.max(60, Math.min(100, masterScore)) / 100) * 0.22).toFixed(2));
  const effectiveYield = Math.min(0.99, team.effectiveYieldRate + (autoCarousel ? 0.03 : 0) + (staffCount - 1) * 0.015);

  const totalSheets = Math.max(10, Math.min(2000, Number(lotSize) || 10));
  const troubleSheet = totalSheets >= 30 ? Math.max(3, Math.floor(totalSheets * 0.45)) : -1;

  return {
    jobId: `job_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
    orderId: order?.id || "order-coffee",
    orderTitle: order?.title || "カスタム案件",
    designId: order?.designId || "coffee",
    garmentColor: order?.garmentColor || "#f3efe6",
    inkColor: order?.inkColor || "#1e3a5f",
    orderBudget: Number(order?.budget) || 45000,
    orderQty: Number(order?.qty) || 30,
    orderTargetUnitPrice: Number(order?.targetUnitPrice) || 0,
    orderUnitMaterialCost: Number(order?.unitMaterialCost) || 0,
    studioId,
    staffId: lead.id,
    assignedStaffIds: finalIds,
    staffLevel: Math.max(1, Math.min(3, Number(lead.level) || 1)),
    assignedStaffCount: staffCount,
    totalSheets,
    completedSheets: 2, // 2 master copies already hand-printed by player
    defectSheets: 0,
    effectiveYield,
    masterScore,
    masterQualityMult,
    secPerSheet,
    phase: "SET_GARMENT",
    phaseLabel: "① 生地セット",
    phaseProgress: 0,
    sheetElapsedSec: 0,
    lineState: "AUTO_RUNNING",
    troubleSheet,
    troubleTriggered: false,
    activeTrouble: null,
    haltSec: 0,
    ojtBonusExp: 0,
    startedAtMs: nowMs,
    lastTickAtMs: nowMs,
  };
}

/**
 * Advances an ActiveStaffJob in real time or offline catch-up.
 * If offline elapsed time crosses the trouble checkpoint, Lv.1 halts cleanly at that point!
 */
export function tickActiveStaffJob(job, nowMs = Date.now(), { timeScale = 1, rng = Math.random } = {}) {
  if (!job || job.lineState === "COMPLETED") return job;
  const rawDeltaSec = Math.max(0, (nowMs - (job.lastTickAtMs || nowMs)) / 1000);
  if (rawDeltaSec <= 0) return job;

  const scaledDelta = rawDeltaSec * Math.max(1, Number(timeScale) || 1);

  if (job.lineState === "HALTED_TROUBLE") {
    return {
      ...job,
      haltSec: Number(((job.haltSec || 0) + rawDeltaSec).toFixed(1)),
      lastTickAtMs: nowMs,
    };
  }

  const totalElapsed = (job.sheetElapsedSec || 0) + scaledDelta;
  const sheetsAdvanced = Math.floor(totalElapsed / job.secPerSheet);
  const remSec = totalElapsed % job.secPerSheet;
  let nextCompleted = Math.min(job.totalSheets, job.completedSheets + sheetsAdvanced);

  // Check trouble checkpoint (works both live AND during long offline browser-closed catch-up!)
  if (
    !job.troubleTriggered &&
    job.troubleSheet > 0 &&
    nextCompleted >= job.troubleSheet
  ) {
    const pick = JOB_TROUBLES[Math.floor(rng() * JOB_TROUBLES.length)] || JOB_TROUBLES[0];
    const decision = dispatchLineTrouble({
      lineState: "AUTO_RUNNING",
      staffLevel: job.staffLevel,
      severity: pick.severity,
      roll: rng(),
    });
    if (decision.requiresPlayerIntervention) {
      return {
        ...job,
        completedSheets: job.troubleSheet,
        defectSheets: Math.round(Math.max(0, job.troubleSheet - 2) * (1 - (job.effectiveYield || 0.84))),
        phase: "PLACE_INK",
        phaseLabel: `⚠ 停止: ${pick.title}`,
        phaseProgress: 0.5,
        sheetElapsedSec: job.secPerSheet * 0.2,
        lineState: "HALTED_TROUBLE",
        troubleTriggered: true,
        activeTrouble: pick,
        lastTickAtMs: nowMs,
      };
    }
    // Lv.2 (60%) / Lv.3 (100%) auto-recovered cleanly
    job = { ...job, troubleTriggered: true, lastAutoRecoverMsg: `✨ スタッフ(Lv.${job.staffLevel})が「${pick.title}」を自律復旧！` };
  }

  const defects = Math.round(Math.max(0, nextCompleted - 2) * (1 - (job.effectiveYield || 0.9)));

  if (nextCompleted >= job.totalSheets) {
    return {
      ...job,
      completedSheets: job.totalSheets,
      defectSheets: defects,
      phase: "DRY_CURE",
      phaseLabel: "✓ 完了（納品受取待ち）",
      phaseProgress: 1,
      sheetElapsedSec: 0,
      lineState: "COMPLETED",
      activeTrouble: null,
      lastTickAtMs: nowMs,
    };
  }

  const resolved = resolvePhaseFromSheetRatio(remSec / job.secPerSheet);
  return {
    ...job,
    completedSheets: nextCompleted,
    defectSheets: defects,
    ...resolved,
    sheetElapsedSec: remSec,
    lastTickAtMs: nowMs,
  };
}

export function computeJobSettlement(job, eco) {
  const delayRate = Math.min(0.15, Math.floor((job.haltSec || 0) / 10) * 0.01);
  const pseudoOrder = {
    id: job.orderId,
    title: job.orderTitle,
    budget: job.orderBudget,
    qty: job.orderQty,
    targetUnitPrice: job.orderTargetUnitPrice,
    unitMaterialCost: job.orderUnitMaterialCost,
  };
  return estimateOrderLotPreview(pseudoOrder, job.totalSheets, eco, {
    masterQualityMult: job.masterQualityMult || 1.0,
    haltDelayPenaltyRate: delayRate,
  });
}

export function loadActiveStaffJobs(nowMs = Date.now()) {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(LOCAL_STAFF_JOBS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Reconcile offline elapsed time immediately on load!
    return parsed
      .filter((j) => j && j.jobId && j.totalSheets >= 10)
      .map((j) => tickActiveStaffJob(j, nowMs));
  } catch {
    return [];
  }
}

export function saveActiveStaffJobs(jobs) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LOCAL_STAFF_JOBS_KEY, JSON.stringify(Array.isArray(jobs) ? jobs : []));
    }
  } catch {
    // ignore quota errors
  }
  return jobs;
}
