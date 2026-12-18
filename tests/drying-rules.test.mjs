/**
 * Combinatorial Unit Tests for Drying, Curing Plan, and Failure-Penalty Rules
 */
import test from "node:test";
import assert from "node:assert/strict";
import { ORDERS, orderRequiresInkMix } from "../public/js/orders.js";
import {
  getAvailableDryers,
  getRecommendedOilThickness,
  getActiveCuringStep,
  hasNextCuringStepInPass,
  getRecommendedDryerIds,
  getRecommendedDryerId,
  getRecommendedDryerReason,
  evaluateCuringResult,
  isHandheldDryer,
} from "../public/js/curingRules.js";

test("Oil-based orders exclude hairdryer and offer heatgun, conveyor, flash, heatpress", () => {
  const oilOrders = ORDERS.filter((o) => o.inkType === "oil");
  assert.equal(oilOrders.length, 7, "Expected 7 oil-based orders");
  for (const order of oilOrders) {
    const ids = getAvailableDryers(order).map((d) => d.id);
    assert.ok(!ids.includes("hairdryer"), `hairdryer must be excluded for ${order.id}`);
    assert.deepEqual(ids, ["heatgun", "conveyor", "flash", "heatpress"]);
  }
});

test("Water-based orders offer ONLY hairdryer", () => {
  const waterOrders = ORDERS.filter((o) => o.inkType === "water");
  assert.equal(waterOrders.length, 3, "Expected 3 water-based orders");
  for (const order of waterOrders) {
    const ids = getAvailableDryers(order).map((d) => d.id);
    assert.deepEqual(ids, ["hairdryer"]);
    assert.equal(getRecommendedDryerId(order, "thick"), "hairdryer");
    assert.equal(getRecommendedDryerId(order, null), "hairdryer");
  }
});

test("Oil-based thickness (thin / standard / thick) maps to heatgun / conveyor / flash", () => {
  const oilOrder = { inkType: "oil", thickness: "standard" };
  assert.equal(getRecommendedDryerId(oilOrder, "thin"), "heatgun");
  assert.equal(getRecommendedDryerId(oilOrder, "standard"), "conveyor");
  assert.equal(getRecommendedDryerId(oilOrder, "thick"), "flash");
});

test("Null/undefined oilThicknessId safely falls back to order.thickness without throwing", () => {
  assert.equal(getRecommendedDryerId({ inkType: "oil", thickness: "thin" }, undefined), "heatgun");
  assert.equal(getRecommendedDryerId({ inkType: "oil", thickness: "standard" }, null), "conveyor");
  assert.equal(getRecommendedDryerId({ inkType: "oil", thickness: "thick" }, undefined), "flash");
  assert.equal(getRecommendedOilThickness({ thickness: "thin" }).id, "thin");
  assert.equal(getRecommendedOilThickness(null).id, "standard");
});

test("Workwear order supports 2-step same-pass curing (flash -> heatpress) and direct-press penalty", () => {
  const workwear = ORDERS.find((o) => o.id === "order-workwear");
  assert.ok(workwear, "order-workwear must exist");
  assert.equal(hasNextCuringStepInPass(workwear, 1, 0), true);
  assert.equal(hasNextCuringStepInPass(workwear, 1, 1), false);
  assert.deepEqual(getActiveCuringStep(workwear, 1, 0).recommended, ["flash"]);
  assert.deepEqual(getActiveCuringStep(workwear, 1, 1).recommended, ["heatpress"]);

  // Direct heatpress without flash pre-cure triggers failure penalty!
  const failRes = evaluateCuringResult({
    order: workwear,
    dryerId: "heatpress",
    oilThicknessId: "standard",
    pass: 1,
    stepIndex: 0,
    flashPreCured: false,
  });
  assert.equal(failRes.directPressPenalty, true);
  assert.ok(failRes.warnings.length > 0);

  // Heatpress AFTER flash pre-cure succeeds with bonus!
  const okRes = evaluateCuringResult({
    order: workwear,
    dryerId: "heatpress",
    oilThicknessId: "standard",
    pass: 1,
    stepIndex: 1,
    flashPreCured: true,
  });
  assert.equal(okRes.directPressPenalty, false);
  assert.equal(okRes.isRightDryer, true);
  assert.ok(okRes.bonus >= 15);
});

test("Polyester non-absorbent thick-ink penalty and puff fast-conveyor penalty trigger accurately", () => {
  const dryfit = ORDERS.find((o) => o.id === "order-dryfit");
  const polyThick = evaluateCuringResult({
    order: dryfit,
    dryerId: "heatgun",
    oilThicknessId: "thick",
  });
  assert.equal(polyThick.nonAbsorbentThickPenalty, true);

  const puff = ORDERS.find((o) => o.id === "order-puff");
  const puffFast = evaluateCuringResult({
    order: puff,
    dryerId: "conveyor",
    oilThicknessId: "thick",
    conveyorSpeed: "standard",
  });
  assert.equal(puffFast.conveyorTooFastPenalty, true);

  const puffSlow = evaluateCuringResult({
    order: puff,
    dryerId: "conveyor",
    oilThicknessId: "thick",
    conveyorSpeed: "slow",
  });
  assert.equal(puffSlow.conveyorTooFastPenalty, false);
  assert.equal(puffSlow.isRightDryer, true);
});

test("Hoodie 2-coat pass 2 accepts both conveyor and flash in recommended array", () => {
  const hoodie = ORDERS.find((o) => o.id === "order-hoodie");
  const pass2Recs = getRecommendedDryerIds(hoodie, null, 2, 0);
  assert.deepEqual(pass2Recs, ["conveyor", "flash"]);
  assert.equal(isHandheldDryer("hairdryer"), true);
  assert.equal(isHandheldDryer("heatgun"), true);
  assert.equal(isHandheldDryer("heatpress"), false);
});

test("orderRequiresInkMix returns true ONLY when target inkColor is not in INK_PALETTE", () => {
  const sakura = ORDERS.find((o) => o.id === "order-sakura");
  assert.ok(sakura, "order-sakura must exist");
  assert.equal(orderRequiresInkMix(sakura), true);

  for (const order of ORDERS.filter((o) => o.id !== "order-sakura")) {
    assert.equal(
      orderRequiresInkMix(order),
      false,
      `${order.id} uses a preset palette color and should not require mixing`
    );
  }
});

test("getRecommendedDryerReason returns specific Japanese rationale for each material/ink scenario", () => {
  const coffee = ORDERS.find((o) => o.id === "order-coffee");
  const bakery = ORDERS.find((o) => o.id === "order-bakery");
  const puff = ORDERS.find((o) => o.id === "order-puff");
  const workwear = ORDERS.find((o) => o.id === "order-workwear");

  assert.match(getRecommendedDryerReason({ order: coffee }), /フラッシュ/);
  assert.match(getRecommendedDryerReason({ order: bakery }), /ドライヤー/);
  assert.match(getRecommendedDryerReason({ order: puff }), /低速 165℃/);
  assert.match(getRecommendedDryerReason({ order: workwear, pass: 1, stepIndex: 1 }), /熱と圧力/);
});
