import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  AUTOMATION_ITEMS,
  createDefaultEconomy,
  sanitizeStudioEconomy,
  validateLotAcceptance,
  purchaseScaleUpgrade,
  calculateLotSettlement,
  dispatchLineTrouble,
  applyProfitToEconomy,
  purchaseThemeInEconomy,
  purchaseOrToggleDecorInEconomy,
  purchaseOrToggleAutomationInEconomy,
  hireStaffInEconomy,
  trainStaffOjtInEconomy,
  purchaseManualUpgradeInEconomy,
  countAffordableUpgrades,
} from "../public/js/economy.js";

test("Spec-DSL validateLotAcceptance: rejects lot 30 at Lv.2 with 0 staff (INSUFFICIENT_STAFF)", () => {
  const res = validateLotAcceptance({
    scaleLevel: 2,
    hiredStaffCount: 0,
    requestedLot: "30",
    isDtfOrder: false,
    dtfLineOwned: false,
  });
  assert.equal(res.ok, false);
  assert.equal(res.error, "INSUFFICIENT_STAFF");
});

test("Spec-DSL validateLotAcceptance: allows lot 30 at Lv.2 with 1 staff", () => {
  const res = validateLotAcceptance({
    scaleLevel: 2,
    hiredStaffCount: 1,
    requestedLot: "30",
    isDtfOrder: false,
    dtfLineOwned: false,
  });
  assert.equal(res.ok, true);
  assert.equal(res.allowed, true);
  assert.equal(res.requiredScaleLevel, 2);
  assert.equal(res.requiredStaffCount, 1);
});

test("Spec-DSL validateLotAcceptance: rejects SCALE_TOO_LOW (including lot 10 at Lv.1) and DTF_LINE_NOT_OWNED", () => {
  const rLot10Lv1 = validateLotAcceptance({ scaleLevel: 1, hiredStaffCount: 0, requestedLot: "10" });
  assert.equal(rLot10Lv1.ok, false);
  assert.equal(rLot10Lv1.error, "SCALE_TOO_LOW");

  const rLot10Lv2 = validateLotAcceptance({ scaleLevel: 2, hiredStaffCount: 0, requestedLot: "10" });
  assert.equal(rLot10Lv2.ok, true);
  assert.equal(rLot10Lv2.allowed, true);

  const rScale = validateLotAcceptance({ scaleLevel: 1, hiredStaffCount: 3, requestedLot: "150" });
  assert.equal(rScale.ok, false);
  assert.equal(rScale.error, "SCALE_TOO_LOW");

  const rDtf = validateLotAcceptance({ scaleLevel: 3, hiredStaffCount: 2, requestedLot: "10", isDtfOrder: true, dtfLineOwned: false });
  assert.equal(rDtf.ok, false);
  assert.equal(rDtf.error, "DTF_LINE_NOT_OWNED");
});

test("Spec-DSL purchaseScaleUpgrade: enforces sequential Lv.1->5 steps, locked costs, and budget checks", () => {
  const failBudget = purchaseScaleUpgrade({ budget: 79999, currentScaleLevel: 1, targetScaleLevel: 2 });
  assert.equal(failBudget.ok, false);
  assert.equal(failBudget.error, "INSUFFICIENT_BUDGET");

  const failStep = purchaseScaleUpgrade({ budget: 999999, currentScaleLevel: 1, targetScaleLevel: 3 });
  assert.equal(failStep.ok, false);
  assert.equal(failStep.error, "INVALID_SCALE_STEP");

  const ok2 = purchaseScaleUpgrade({ budget: 100000, currentScaleLevel: 1, targetScaleLevel: 2 });
  assert.equal(ok2.ok, true);
  assert.equal(ok2.budgetAfter, 20000);
  assert.equal(ok2.newScaleLevel, 2);
  assert.equal(ok2.maxStaffSlots, 1);
  assert.equal(ok2.activeStudioCount, 1);

  const ok5 = purchaseScaleUpgrade({ budget: 6500000, currentScaleLevel: 4, targetScaleLevel: 5 });
  assert.equal(ok5.ok, true);
  assert.equal(ok5.budgetAfter, 0);
  assert.equal(ok5.activeStudioCount, 3);
});

test("Spec-DSL calculateLotSettlement: exact 30-sheet Lv.1 84% yield example", () => {
  const res = calculateLotSettlement({
    lotSize: 30,
    revenue: 105000,
    materialCost: 24000,
    unitBodyCost: 600,
    yieldRate: 0.84,
    virtualWorkHours: 2.0,
    staffHourlyWagesSum: 1100,
    haltDelayPenaltyRate: 0.0,
  });
  assert.equal(res.ok, true);
  assert.equal(res.defectUnits, 5);
  assert.equal(res.defectLossCost, 3000);
  assert.equal(res.laborCost, 2200);
  assert.equal(res.delayPenalty, 0);
  assert.equal(res.netProfit, 75800);
});

test("Spec-DSL dispatchLineTrouble: Lv.1 halt, Lv.2 roll=0.59/0.60 boundary, Lv.3 major auto-recover", () => {
  const lv1 = dispatchLineTrouble({ lineState: "AUTO_RUNNING", staffLevel: 1, severity: "MINOR", roll: 0.1 });
  assert.equal(lv1.nextState, "HALTED_TROUBLE");
  assert.equal(lv1.requiresPlayerIntervention, true);

  const lv2Pass = dispatchLineTrouble({ lineState: "AUTO_RUNNING", staffLevel: 2, severity: "MINOR", roll: 0.59 });
  assert.equal(lv2Pass.nextState, "SELF_RECOVERING");
  assert.equal(lv2Pass.requiresPlayerIntervention, false);

  const lv2Fail = dispatchLineTrouble({ lineState: "AUTO_RUNNING", staffLevel: 2, severity: "MINOR", roll: 0.6 });
  assert.equal(lv2Fail.nextState, "HALTED_TROUBLE");
  assert.equal(lv2Fail.requiresPlayerIntervention, true);

  const lv3Major = dispatchLineTrouble({ lineState: "AUTO_RUNNING", staffLevel: 3, severity: "MAJOR", roll: 0.99 });
  assert.equal(lv3Major.nextState, "SELF_RECOVERING");
  assert.equal(lv3Major.requiresPlayerIntervention, false);

  const badState = dispatchLineTrouble({ lineState: "IDLE", staffLevel: 1, severity: "MINOR", roll: 0.1 });
  assert.equal(badState.ok, false);
  assert.equal(badState.error, "INVALID_LINE_TRANSITION");
});

test("Economy state mutations: themes, decor toggle, staff hire/OJT, manual upgrade, sanitization", () => {
  let eco = applyProfitToEconomy(createDefaultEconomy(), 200000);
  assert.equal(eco.budget, 200000);
  assert.equal(countAffordableUpgrades(eco) > 0, true);

  // Buy brick theme (35,000)
  const th = purchaseThemeInEconomy(eco, "brick");
  assert.equal(th.ok, true);
  eco = th.economy;
  assert.equal(eco.activeTheme, "brick");
  assert.equal(eco.budget, 165000);

  // Buy & toggle plants decor (12,000)
  const d1 = purchaseOrToggleDecorInEconomy(eco, "plants");
  assert.equal(d1.ok, true);
  eco = d1.economy;
  assert.deepEqual(eco.enabledDecor, ["plants"]);
  const d2 = purchaseOrToggleDecorInEconomy(eco, "plants");
  assert.deepEqual(d2.economy.enabledDecor, []);

  // Scale Lv.1 -> Lv.2 (80,000) -> hire pack_staff (20,000) -> OJT train (12,000)
  const up = purchaseScaleUpgrade({ budget: eco.budget, currentScaleLevel: eco.scaleLevel, targetScaleLevel: 2 });
  assert.equal(up.ok, true);
  eco = { ...eco, budget: up.budgetAfter, scaleLevel: up.newScaleLevel };

  const hired = hireStaffInEconomy(eco, "pack_staff");
  assert.equal(hired.ok, true);
  eco = hired.economy;
  assert.equal(eco.staff.find((s) => s.id === "pack_staff").hired, true);

  const trained = trainStaffOjtInEconomy(eco, "pack_staff");
  assert.equal(trained.ok, true);
  eco = trained.economy;
  assert.equal(eco.staff.find((s) => s.id === "pack_staff").exp, 40);

  const manual = purchaseManualUpgradeInEconomy(eco);
  assert.equal(manual.ok, true);
  eco = manual.economy;
  assert.equal(eco.manualUpgraded, true);

  // Sanitization clamps invalid/negative values
  const dirty = sanitizeStudioEconomy({ budget: -500, scaleLevel: 99, activeTheme: "hacked", ownedDecor: ["plants", "evil"] });
  assert.equal(dirty.budget, 0);
  assert.equal(dirty.scaleLevel, 5);
  assert.equal(dirty.activeTheme, "garage");
  assert.deepEqual(dirty.ownedDecor, ["plants"]);
});

test("Regression: all referenced automation IDs exist in AUTOMATION_ITEMS and massProduction.js calls real StudioScene methods", () => {
  const root = path.resolve(import.meta.dirname, "..");
  const validAutoIds = new Set(AUTOMATION_ITEMS.map((x) => x.id));
  const filesToScan = [
    path.join(root, "public/js/app.js"),
    path.join(root, "public/js/components/orderLotModal.js"),
    path.join(root, "public/js/stages/massProduction.js"),
  ];
  for (const fp of filesToScan) {
    const src = fs.readFileSync(fp, "utf8");
    for (const m of src.matchAll(/(?:isAutomationEnabled|ownedAutomation\.includes|enabledAutomation\.includes)\(\s*["']([^"']+)["']\s*\)/g)) {
      assert.ok(validAutoIds.has(m[1]), `Unknown automation ID "${m[1]}" referenced in ${path.relative(root, fp)}`);
    }
  }

  const mpSrc = fs.readFileSync(path.join(root, "public/js/stages/massProduction.js"), "utf8");
  const sceneSrc = fs.readFileSync(path.join(root, "public/js/scene.js"), "utf8");
  for (const m of mpSrc.matchAll(/studio\.([a-zA-Z0-9_]+)\s*(?:\?\.)?\(/g)) {
    const methodName = m[1];
    assert.ok(
      new RegExp(`\\b${methodName}\\s*\\(`).test(sceneSrc),
      `massProduction.js calls studio.${methodName}() which does not exist in scene.js`
    );
  }
  assert.ok(mpSrc.includes('"press_print"') && mpSrc.includes('"dry_heatpress"'), "massProduction.js must use real scene.js station names");
});
