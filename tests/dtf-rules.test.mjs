import test from "node:test";
import assert from "node:assert/strict";

import { ORDERS } from "../public/js/orders.js";
import {
  DTF_DEV_ORDERS,
  isDtfOrder,
  getDtfOrderById,
  checkGangSheetOverlap,
  evaluateYieldTier,
  evaluateGangSheetLayout,
  buildAutoRoughLayout,
  evaluateDtfPrintPrep,
  evaluateDtfPressPeel,
  evaluateDtfCleanup,
  computeDtfFinalScore,
} from "../public/js/dtfRules.js";

test("AC-01: DTF_DEV_ORDERS stays strictly isolated from production ORDERS", () => {
  assert.equal(DTF_DEV_ORDERS.length, 3);
  assert.ok(DTF_DEV_ORDERS.every((o) => isDtfOrder(o)));
  assert.ok(ORDERS.every((o) => !isDtfOrder(o)), "Production ORDERS must not contain DTF test orders yet");
  const ids = new Set(DTF_DEV_ORDERS.map((o) => o.id));
  assert.deepEqual([...ids], ["order-dtf-photo", "order-dtf-grad", "order-dtf-poly"]);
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
