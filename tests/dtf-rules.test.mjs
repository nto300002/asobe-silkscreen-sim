import test from "node:test";
import assert from "node:assert/strict";

import { ORDERS } from "../public/js/orders.js";
import {
  DTF_DEV_ORDERS,
  isDtfOrder,
  getDtfOrderById,
  checkGangSheetOverlap,
  evaluateYieldTier,
  detectHorizontalSymmetryFromRgba,
  detectVerticalSymmetryFromRgba,
  detectBidirectionalSymmetryFromRgba,
  evaluateScreenRegScore,
  evaluateDtfRipSettings,
  evaluateGangSheetLayout,
  buildAutoRoughLayout,
  evaluateDtfPrintPrep,
  evaluateDtfPressPeel,
  evaluateDtfCleanup,
  computeDtfFinalScore,
} from "../public/js/dtfRules.js";

test("AC-01: DTF_DEV_ORDERS stays strictly isolated from production ORDERS", () => {
  assert.equal(DTF_DEV_ORDERS.length, 4);
  assert.ok(DTF_DEV_ORDERS.every((o) => isDtfOrder(o)));
  assert.ok(ORDERS.every((o) => !isDtfOrder(o)), "Production ORDERS must not contain DTF test orders yet");
  const ids = new Set(DTF_DEV_ORDERS.map((o) => o.id));
  assert.deepEqual([...ids], ["order-dtf-photo", "order-dtf-grad", "order-dtf-poly", "order-dtf-mandala"]);
});

test("AC-04: Gang sheet overlap & 1cm cut-margin detection catches collisions and out-of-bounds", () => {
  // Valid placement with exact 1cm gap (x=1..23, next x=24..46 -> gap = 1cm)
  const ok = checkGangSheetOverlap([
    { id: "a", x: 1, y: 1, w: 22, h: 28 },
    { id: "b", x: 24, y: 1, w: 22, h: 28 },
  ]);
  assert.equal(ok.valid, true);
  assert.equal(ok.collidingIds.length, 0);

  // Gap = 0cm (touching edges -> violates 1cm cut-margin)
  const touching = checkGangSheetOverlap([
    { id: "a", x: 1, y: 1, w: 22, h: 28 },
    { id: "b", x: 23, y: 1, w: 22, h: 28 },
  ]);
  assert.equal(touching.valid, false);
  assert.deepEqual(touching.collidingIds.sort(), ["a", "b"]);

  // Out of 1cm left margin (x=0)
  const oob = checkGangSheetOverlap([{ id: "a", x: 0, y: 1, w: 22, h: 28 }]);
  assert.equal(oob.valid, false);
  assert.deepEqual(oob.outOfBoundsIds, ["a"]);
});

test("AC-05: Yield tier boundaries (75/74/60/59/45/44/0%) map accurately to score and film profit bonus", () => {
  assert.deepEqual(
    { s: evaluateYieldTier(75).baseScore, b: evaluateYieldTier(75).filmBonusProfit },
    { s: 100, b: 1500 }
  );
  assert.equal(evaluateYieldTier(74).filmBonusProfit, 0);
  assert.equal(evaluateYieldTier(74).baseScore, 99);
  assert.deepEqual(
    { s: evaluateYieldTier(60).baseScore, b: evaluateYieldTier(60).filmBonusProfit },
    { s: 85, b: 0 }
  );
  assert.equal(evaluateYieldTier(59).filmBonusProfit, -800);
  assert.equal(evaluateYieldTier(59).baseScore, 84);
  assert.deepEqual(
    { s: evaluateYieldTier(45).baseScore, b: evaluateYieldTier(45).filmBonusProfit },
    { s: 65, b: -800 }
  );
  assert.deepEqual(
    { s: evaluateYieldTier(44).baseScore, b: evaluateYieldTier(44).filmBonusProfit },
    { s: 50, b: -1800 }
  );
  assert.deepEqual(
    { s: evaluateYieldTier(0).baseScore, b: evaluateYieldTier(0).filmBonusProfit },
    { s: 50, b: -1800 }
  );
});

test("AC-06: RIP misconfigurations (mirror OFF, low white underbase, choke OFF) deduct -35 / -15 / -10", () => {
  const gradOrder = getDtfOrderById("order-dtf-grad");
  const layout = buildAutoRoughLayout(gradOrder.gangSheetParts);

  const perfect = evaluateGangSheetLayout(layout, {
    mirrorOn: true,
    whiteUnderbase: 100,
    chokeOn: true,
    order: gradOrder,
  });
  assert.equal(perfect.penalty, 0);
  assert.equal(perfect.issues.length, 0);

  const allWrong = evaluateGangSheetLayout(layout, {
    mirrorOn: false,
    whiteUnderbase: 70,
    chokeOn: false,
    order: gradOrder,
  });
  assert.equal(allWrong.penalty, 60);
  assert.equal(allWrong.issues.length, 3);
  assert.equal(allWrong.vectorScore, Math.max(0, allWrong.baseScore - 60));

  // Direct fast 5-sec print data check (replaces gang-sheet puzzle)
  const fastOk = evaluateDtfRipSettings({ mirrorOn: true, whiteUnderbase: 100, chokeOn: true, order: gradOrder });
  assert.equal(fastOk.vectorScore, 100);
  assert.equal(fastOk.issues.length, 0);
  const fastBad = evaluateDtfRipSettings({ mirrorOn: false, whiteUnderbase: 70, chokeOn: true, order: gradOrder });
  assert.equal(fastBad.vectorScore, 50); // -35 mirror -15 white
  assert.equal(fastBad.issues.length, 2);
});

test("AC-07: DTF print prep, powder, shake, and cure oven deductions trigger accurately", () => {
  const photo = getDtfOrderById("order-dtf-photo");
  const clean = evaluateDtfPrintPrep({
    whiteStirred: true,
    nozzleClogged: false,
    powderPct: 100,
    shakeCleaned: true,
    cureTemp: 130,
    cureSec: 75,
    order: photo,
  });
  assert.equal(clean.plateScore, 100);

  const failed = evaluateDtfPrintPrep({
    whiteStirred: false,
    nozzleClogged: true,
    powderPct: 75,
    shakeCleaned: false,
    cureTemp: 105,
    cureSec: 50,
    order: photo,
  });
  // -15 -20 -20 -15 -20 = -90 -> 10
  assert.equal(failed.plateScore, 10);
  assert.equal(failed.issues.length, 5);
});

test("AC-08 & AC-09 & AC-10: Sublimation bleed (poly >= 150C), cold peel (45/55C), and 2nd press rules", () => {
  const poly = getDtfOrderById("order-dtf-poly");
  const photo = getDtfOrderById("order-dtf-photo");
  const grad = getDtfOrderById("order-dtf-grad");

  // AC-08: Poly at 149C -> NO bleed; at 150C -> bleed (-25)
  const polySafe = evaluateDtfPressPeel({ preheated: true, pressTemp: 149, pressSec: 12, peelTemp: 40, order: poly });
  assert.equal(polySafe.sublimationBleed, false);
  const polyBleed = evaluateDtfPressPeel({ preheated: true, pressTemp: 150, pressSec: 12, peelTemp: 40, order: poly });
  assert.equal(polyBleed.sublimationBleed, true);
  assert.equal(polyBleed.printScore, 75);

  // Cotton photo at 160C -> NO bleed
  const cottonHigh = evaluateDtfPressPeel({ preheated: true, pressTemp: 160, pressSec: 15, peelTemp: 40, order: photo });
  assert.equal(cottonHigh.sublimationBleed, false);

  // AC-09: Cold peel boundaries 45C (0), 50C (-8), 55C (-25)
  assert.equal(
    evaluateDtfPressPeel({ preheated: true, pressTemp: 155, pressSec: 15, peelTemp: 45, order: photo }).printScore,
    100
  );
  assert.equal(
    evaluateDtfPressPeel({ preheated: true, pressTemp: 155, pressSec: 15, peelTemp: 50, order: photo }).printScore,
    92
  );
  const early = evaluateDtfPressPeel({ preheated: true, pressTemp: 155, pressSec: 15, peelTemp: 55, order: photo });
  assert.equal(early.earlyPeelTear, true);
  assert.equal(early.printScore, 75);

  // AC-10: Black hoodie 2nd press recommended (-10 if skipped, 100 if done)
  assert.equal(
    evaluateDtfPressPeel({ preheated: true, pressTemp: 160, pressSec: 15, peelTemp: 40, secondPressDone: false, order: grad }).printScore,
    90
  );
  assert.equal(
    evaluateDtfPressPeel({ preheated: true, pressTemp: 160, pressSec: 15, peelTemp: 40, secondPressDone: true, secondPressTemp: 160, order: grad }).printScore,
    100
  );
});

test("AC-11: DTF final assessment uses shared scoring.js weights & strictness clamp consistently", () => {
  const clean = evaluateDtfCleanup({ packed: true, powderRecovered: true, headCapped: true });
  assert.equal(clean.cleanupScore, 100);

  const assessed = computeDtfFinalScore({
    quoteScore: 84,
    vectorScore: 84,
    plateScore: 84,
    printScore: 84,
    cleanupScore: 84,
    quoteStrictness: 1.6,
  });
  assert.equal(assessed.rawTotalScore, 84);
  assert.equal(assessed.totalScore, 74);
  assert.equal(assessed.stars, 3);
});

test("Regression: dtfController targets existing #stage-panel-body (not missing #panel-content) and valid studio signatures", async () => {
  const fs = await import("node:fs");
  const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const ctrlSrc = fs.readFileSync(new URL("../public/js/stages/dtfController.js", import.meta.url), "utf8");
  assert.ok(html.includes('id="stage-panel-body"'), "index.html must contain #stage-panel-body");
  assert.ok(ctrlSrc.includes('getElementById("stage-panel-body")'), "dtfController must render into #stage-panel-body");
  assert.ok(!ctrlSrc.includes("panel-content"), "dtfController must not reference non-existent #panel-content");
  assert.ok(
    ctrlSrc.includes("setOrderItem?.(order.garmentType, order.garmentColor, order.inkColor)"),
    "dtfController must pass (garmentType, garmentColor, inkColor) to studio.setOrderItem"
  );
  assert.ok(
    ctrlSrc.includes('setStation?.("dry_heatpress")') && !ctrlSrc.includes('setStation?.("heatpress")'),
    "dtfController must target valid dry_heatpress 3D station (not missing heatpress)"
  );
});

test("Symmetry detector: distinguishes symmetric, off-center symmetric, and small-text asymmetric RGBA buffers", () => {
  const W = 32;
  const H = 32;
  const makeBuf = (paintFn) => {
    const buf = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const [r, g, b, a] = paintFn(x, y);
        const i = (y * W + x) * 4;
        buf[i] = r;
        buf[i + 1] = g;
        buf[i + 2] = b;
        buf[i + 3] = a;
      }
    }
    return buf;
  };

  // 1. Perfectly symmetric centered circle
  const sym = makeBuf((x, y) => {
    const d = Math.hypot(x - 15.5, y - 15.5);
    return d < 10 ? [20, 184, 166, 255] : [0, 0, 0, 0];
  });
  assert.equal(detectHorizontalSymmetryFromRgba(sym, W, H).isSymmetric, true);

  // 2. Slightly off-center (1px shift) symmetric circle -> still detected as symmetric
  const shifted = makeBuf((x, y) => {
    const d = Math.hypot(x - 16.5, y - 15.5);
    return d < 10 ? [20, 184, 166, 255] : [0, 0, 0, 0];
  });
  assert.equal(detectHorizontalSymmetryFromRgba(shifted, W, H).isSymmetric, true);

  // 3. Mostly symmetric circle BUT with a small asymmetric block in bottom-right (simulating text!) -> asymmetric!
  const withSmallText = makeBuf((x, y) => {
    if (x >= 24 && x <= 29 && y >= 24 && y <= 29) return [255, 255, 255, 255];
    const d = Math.hypot(x - 15.5, y - 15.5);
    return d < 10 ? [20, 184, 166, 255] : [0, 0, 0, 0];
  });
  const textRes = detectHorizontalSymmetryFromRgba(withSmallText, W, H);
  assert.equal(textRes.isSymmetric, false, "Local block check must catch small asymmetric text region");

  // 4. Bidirectional (H + V) symmetry detector:
  // Centered circle is symmetric BOTH horizontally and vertically
  const biSym = detectBidirectionalSymmetryFromRgba(sym, W, H);
  assert.equal(biSym.isHorizontalSymmetric, true);
  assert.equal(biSym.isVerticalSymmetric, true);
  assert.equal(biSym.isBothSymmetric, true);

  // Horizontal-only symmetric (top half filled, bottom half empty) -> NOT vertically symmetric -> isBothSymmetric === false
  const hOnly = makeBuf((x, y) => (y < 12 && x >= 10 && x <= 21 ? [20, 184, 166, 255] : [0, 0, 0, 0]));
  const biHOnly = detectBidirectionalSymmetryFromRgba(hOnly, W, H);
  assert.equal(biHOnly.isHorizontalSymmetric, true);
  assert.equal(biHOnly.isVerticalSymmetric, false);
  assert.equal(biHOnly.isBothSymmetric, false);

  // 5. STEP 6-1 Screen Registration Score:
  // Upside-down (isInverted180=true) -> full score (0 penalty)
  const okInv = evaluateScreenRegScore({ errXmm: 0, errYmm: 0, isInverted180: true, isBothSymmetric: false });
  assert.equal(okInv.totalScore, 100);
  assert.equal(okInv.orientationOk, true);
  assert.equal(okInv.orientationPenalty, 0);

  // Right-side-up (isInverted180=false) on asymmetric design -> penalized -35
  const wrongAsym = evaluateScreenRegScore({ errXmm: 0, errYmm: 0, isInverted180: false, isBothSymmetric: false });
  assert.equal(wrongAsym.orientationOk, false);
  assert.equal(wrongAsym.orientationPenalty, 35);
  assert.equal(wrongAsym.totalScore, 65);

  // Right-side-up (isInverted180=false) on BOTH H & V symmetric design -> NO orientation penalty!
  const exemptSym = evaluateScreenRegScore({ errXmm: 0, errYmm: 0, isInverted180: false, isBothSymmetric: true });
  assert.equal(exemptSym.orientationOk, true);
  assert.equal(exemptSym.symmetryExempt, true);
  assert.equal(exemptSym.orientationPenalty, 0);
  assert.equal(exemptSym.totalScore, 100);
});

test("Inspection Quiz matrix: handles aligned, flipped, false-symmetric, and true-symmetric orders", () => {
  const photo = getDtfOrderById("order-dtf-photo");
  const mandala = getDtfOrderById("order-dtf-mandala");

  // Asymmetric + already aligned (initiallyFlipped=false, mirrorOn=false) -> 100
  assert.equal(
    evaluateDtfRipSettings({ initiallyFlipped: false, mirrorOn: false, whiteUnderbase: 70, symmetricChecked: false, order: photo }).vectorScore,
    100
  );
  // Asymmetric + flipped on purpose (initiallyFlipped=false, mirrorOn=true) -> -35 = 65
  assert.equal(
    evaluateDtfRipSettings({ initiallyFlipped: false, mirrorOn: true, whiteUnderbase: 70, symmetricChecked: false, order: photo }).vectorScore,
    65
  );
  // Asymmetric + aligned + wrongly checked symmetric -> -10 = 90
  assert.equal(
    evaluateDtfRipSettings({ initiallyFlipped: false, mirrorOn: false, whiteUnderbase: 70, symmetricChecked: true, order: photo }).vectorScore,
    90
  );
  // Symmetric + checked symmetric (even if initiallyFlipped=true and mirrorOn=false!) -> 100
  assert.equal(
    evaluateDtfRipSettings({ initiallyFlipped: true, mirrorOn: false, whiteUnderbase: 70, symmetricChecked: true, order: mandala }).vectorScore,
    100
  );
  // Symmetric + missed symmetric checkbox -> -5 = 95
  assert.equal(
    evaluateDtfRipSettings({ initiallyFlipped: true, mirrorOn: false, whiteUnderbase: 70, symmetricChecked: false, order: mandala }).vectorScore,
    95
  );
});

test("Regression: DTF quote evaluation rejects over-budget prices and computes non-NaN strictness", async () => {
  const { evaluateQuote } = await import("../public/js/orders.js");
  const photo = getDtfOrderById("order-dtf-photo"); // quantity: 8, idealQuote: 26400, maxBudget: 31500
  const okRes = evaluateQuote(photo, 0, 3300);
  assert.equal(okRes.accepted, true);
  assert.equal(Number.isFinite(okRes.quoteScore), true);
  assert.equal(okRes.strictness, 1);

  const highRes = evaluateQuote(photo, 0, 4200);
  assert.equal(highRes.accepted, true);
  assert.ok(highRes.strictness > 1, "Higher quote must increase strictness above 1");

  const overRes = evaluateQuote(photo, 0, 7000); // 56,000 > 31,500 * 1.45 (45,675)
  assert.equal(overRes.accepted, false);
  assert.ok(overRes.message.includes("31,500"), "Rejection message must display maxBudget");
});
