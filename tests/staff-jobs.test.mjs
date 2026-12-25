import test from "node:test";
import assert from "node:assert/strict";
import {
  computeSecPerSheet,
  computeTwoStrokeSqueegeeNormY,
  resolvePhaseFromSheetRatio,
  delegateLotToStaffLine,
  advanceStaffPrintJob,
  createActiveStaffJob,
  tickActiveStaffJob,
  getBusyStaffMap,
} from "../public/js/staffJobs.js";
import { createDefaultEconomy, STAFF_ROLES, getStaffDisplayName } from "../public/js/economy.js";

test("Spec-DSL delegateLotToStaffLine: Lv.1 = 300s/sheet, frees player for parallel order, rejects busy/incomplete", () => {
  const ok = delegateLotToStaffLine({
    orderId: "order-coffee",
    lotSize: 30,
    masterCopiesDone: 2,
    targetStudioId: "B",
    staffId: "pack_staff",
    staffLevel: 1,
    studioBusy: false,
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.delegated, true);
  assert.equal(ok.playerCanAcceptAnotherOrder, true);
  assert.equal(ok.secPerSheet, 300);
  assert.equal(ok.initialPhase, "SET_GARMENT");

  const busy = delegateLotToStaffLine({
    orderId: "order-band",
    lotSize: 30,
    masterCopiesDone: 2,
    targetStudioId: "B",
    staffLevel: 2,
    studioBusy: true,
  });
  assert.equal(busy.ok, false);
  assert.equal(busy.error, "STAFF_LINE_BUSY");

  const inc = delegateLotToStaffLine({ masterCopiesDone: 1, studioBusy: false });
  assert.equal(inc.ok, false);
  assert.equal(inc.error, "MASTER_COPIES_INCOMPLETE");
});

test("Spec-DSL advanceStaffPrintJob: steps through all 6 physical phases including SQUEEGEE_PULL (0->1) and DRY_CURE", () => {
  const secPerSheet = computeSecPerSheet(3); // 75s
  assert.ok(secPerSheet >= 60 && secPerSheet <= 90);

  const phArmDown = resolvePhaseFromSheetRatio(0.17);
  assert.equal(phArmDown.phase, "ARM_DOWN");
  assert.equal(phArmDown.armDown, true);
  assert.equal(phArmDown.inkPlaced, false);

  const phInk = resolvePhaseFromSheetRatio(0.25);
  assert.equal(phInk.phase, "PLACE_INK");
  assert.equal(phInk.armDown, true);
  assert.equal(phInk.inkPlaced, true);

  const phSq1 = resolvePhaseFromSheetRatio(0.38); // 1st stroke mid-pull
  assert.equal(phSq1.phase, "SQUEEGEE_PULL");
  assert.equal(phSq1.armDown, true);
  assert.ok(phSq1.squeegeeNormY > 0.3 && phSq1.squeegeeNormY < 0.8);
  assert.ok(computeTwoStrokeSqueegeeNormY(0.19) > 0.45); // 1st stroke
  assert.ok(computeTwoStrokeSqueegeeNormY(0.45) < 0.6); // quick return to top
  assert.ok(computeTwoStrokeSqueegeeNormY(0.71) > 0.45); // 2nd stroke

  const phDry = resolvePhaseFromSheetRatio(0.8);
  assert.equal(phDry.phase, "DRY_CURE");
  assert.equal(phDry.flashDryerActive, true);

  const adv = advanceStaffPrintJob({
    staffLevel: 3,
    secPerSheet: 60,
    completedSheets: 2,
    totalSheets: 10,
    phase: "SET_GARMENT",
    phaseElapsedSec: 0,
    deltaSec: 60 * 8,
    lineState: "AUTO_RUNNING",
  });
  assert.equal(adv.ok, true);
  assert.equal(adv.completedSheets, 10);
  assert.equal(adv.lineState, "COMPLETED");
});

test("Offline browser-closed progression: Lv.1 halts at trouble checkpoint, Lv.3 completes full lot offline", () => {
  const ecoLv1 = createDefaultEconomy();
  ecoLv1.scaleLevel = 2;
  ecoLv1.staff[0] = { ...ecoLv1.staff[0], hired: true, level: 1 };
  const t0 = 1_700_000_000_000;
  const jobLv1 = createActiveStaffJob({
    order: { id: "order-coffee", title: "テスト", budget: 32000 },
    lotSize: 30,
    studioId: "B",
    eco: ecoLv1,
    nowMs: t0,
  });
  // Simulate closing browser for 3 hours (10,800s) -> Lv.1 must halt at troubleSheet!
  const afterOfflineLv1 = tickActiveStaffJob(jobLv1, t0 + 10_800 * 1000, { rng: () => 0.1 });
  assert.equal(afterOfflineLv1.lineState, "HALTED_TROUBLE");
  assert.equal(afterOfflineLv1.completedSheets, jobLv1.troubleSheet);

  // Now simulate Lv.3 Ace closing browser for 2 hours -> auto-recovers and finishes 30/30!
  const ecoLv3 = createDefaultEconomy();
  ecoLv3.scaleLevel = 2;
  ecoLv3.staff[0] = { ...ecoLv3.staff[0], hired: true, level: 3 };
  const jobLv3 = createActiveStaffJob({
    order: { id: "order-coffee", title: "テスト", budget: 32000 },
    lotSize: 30,
    studioId: "B",
    eco: ecoLv3,
    nowMs: t0,
  });
  const afterOfflineLv3 = tickActiveStaffJob(jobLv3, t0 + 7_200 * 1000, { rng: () => 0.9 });
  assert.equal(afterOfflineLv3.lineState, "COMPLETED");
  assert.equal(afterOfflineLv3.completedSheets, 30);
});

test("Assigned staff count (1..3) scales print speed and persists on ActiveStaffJob", () => {
  const s1 = computeSecPerSheet(2, { assignedStaffCount: 1 });
  const s2 = computeSecPerSheet(2, { assignedStaffCount: 2 });
  const s3 = computeSecPerSheet(2, { assignedStaffCount: 3 });
  assert.ok(s2 < s1, `2 staff (${s2}s) should be faster than 1 staff (${s1}s)`);
  assert.ok(s3 < s2, `3 staff (${s3}s) should be faster than 2 staff (${s2}s)`);

  const eco = createDefaultEconomy();
  eco.scaleLevel = 3;
  eco.staff[0] = { ...eco.staff[0], hired: true, level: 2 };
  eco.staff[1] = { ...eco.staff[1], hired: true, level: 2 };
  const job = createActiveStaffJob({
    order: { id: "order-coffee", title: "テスト", budget: 32000 },
    lotSize: 30,
    studioId: "B",
    assignedStaffCount: 2,
    eco,
  });
  assert.equal(job.assignedStaffCount, 2);
  assert.equal(job.secPerSheet, s2);
});

test("Individual staff names and busy-staff exclusivity prevent double assignment", () => {
  for (const role of STAFF_ROLES) {
    assert.ok(role.personName && role.personName.length >= 2, `Missing personName for ${role.id}`);
    assert.equal(getStaffDisplayName(role.id), role.personName);
  }

  const eco = createDefaultEconomy();
  eco.scaleLevel = 3;
  eco.staff[0] = { ...eco.staff[0], hired: true, level: 2 };
  eco.staff[1] = { ...eco.staff[1], hired: true, level: 1 };

  const job1 = createActiveStaffJob({
    order: { id: "order-coffee", title: "案件A", budget: 32000 },
    lotSize: 30,
    studioId: "B",
    assignedStaffCount: 1,
    eco,
  });
  assert.deepEqual(job1.assignedStaffIds, ["pack_staff"]);

  const busyMap = getBusyStaffMap([job1]);
  assert.equal(busyMap.has("pack_staff"), true);
  assert.equal(busyMap.has("plate_staff"), false);

  // Second job must NOT assign pack_staff (busy); it assigns idle plate_staff!
  const job2 = createActiveStaffJob({
    order: { id: "order-band", title: "案件B", budget: 45000 },
    lotSize: 30,
    studioId: "C",
    assignedStaffCount: 1,
    busyStaffIds: Array.from(busyMap.keys()),
    eco,
  });
  assert.deepEqual(job2.assignedStaffIds, ["plate_staff"]);
  assert.equal(job2.staffId, "plate_staff");
});
