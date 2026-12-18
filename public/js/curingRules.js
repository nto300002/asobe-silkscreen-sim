/**
 * Pure Drying, Curing Plan, and Failure-Penalty Rules (Single Source of Truth)
 * Shared by public/js/app.js, public/js/orders.js, and tests/drying-rules.test.mjs.
 */

export const DRYER_TYPES = [
  {
    id: "hairdryer",
    name: "ドライヤー",
    desc: "水性インク専用。風と熱で水分を飛ばして定着させます。",
  },
  {
    id: "heatgun",
    name: "ヒートガン（高温熱風）",
    desc: "油性インク × 薄塗り（ポリエステル等の非吸収素材）に使用。高温スポット熱風で素早く定着します。",
  },
  {
    id: "conveyor",
    name: "コンベアドライヤー（青・ベルト式）",
    desc: "油性インクの標準〜厚塗り・発泡・大ロットの本乾燥に使用。トンネル内を一定温度で芯まで定着します。",
  },
  {
    id: "flash",
    name: "スタンド式フラッシュ乾燥機（黒）",
    desc: "プラテン上で面全体を赤外線加熱。2度刷りの仮乾燥（フラッシュキュア）や厚手生地の定着に最適。",
  },
  {
    id: "heatpress",
    name: "ヒートプレス機（熱＋圧力仕上げ）",
    desc: "仮乾燥後のプリントに熱と圧力をかけ、表面を滑らかに仕上げて洗濯堅牢度を底上げします。",
  },
];

export const OIL_THICKNESS_OPTIONS = [
  {
    id: "thin",
    label: "薄塗り（さっぱり）",
    recommendedFabric: "thin",
    fabricHint: "薄手・非吸収（ポリ等）向け",
    recommendedDryer: "heatgun",
    dryerName: "ヒートガン（高温熱風）",
  },
  {
    id: "standard",
    label: "標準塗り（バランス）",
    recommendedFabric: "standard",
    fabricHint: "標準綿T・作業着向け",
    recommendedDryer: "conveyor",
    dryerName: "コンベアドライヤー（青・ベルト式）",
  },
  {
    id: "thick",
    label: "厚塗り（高発色・盛り）",
    recommendedFabric: "thick",
    fabricHint: "厚手帆布・裏起毛・白2度・発泡向け",
    recommendedDryer: "flash",
    dryerName: "スタンド式フラッシュ乾燥機（黒）",
  },
];

export function isHandheldDryer(dryerId) {
  return dryerId === "hairdryer" || dryerId === "heatgun";
}

/**
 * Available dryers by ink type:
 * - Water-based: ONLY hairdryer
 * - Oil-based: heatgun, conveyor, flash, heatpress (hairdryer automatically omitted)
 */
export function getAvailableDryers(order) {
  if (!order || order.inkType === "water") {
    return DRYER_TYPES.filter((d) => d.id === "hairdryer");
  }
  return DRYER_TYPES.filter((d) => d.id !== "hairdryer");
}

export function getRecommendedOilThickness(order) {
  const t = order?.thickness || "standard";
  return OIL_THICKNESS_OPTIONS.find((opt) => opt.recommendedFabric === t) || OIL_THICKNESS_OPTIONS[1];
}

/**
 * Returns the active curingPlan step for (pass, stepIndex), or synthesizes a clean fallback.
 */
export function getActiveCuringStep(order, pass = 1, stepIndex = 0) {
  const plan = Array.isArray(order?.curingPlan) ? order.curingPlan : [];
  const passSteps = plan.filter((s) => (s.pass || 1) === pass);
  if (passSteps.length > 0) {
    return passSteps[Math.min(stepIndex, passSteps.length - 1)];
  }
  if (order?.inkType === "water") {
    return { pass, stepIndex: 0, role: "final", recommended: ["hairdryer"], label: "水性本乾燥" };
  }
  const rec = getRecommendedOilThickness(order).recommendedDryer;
  return { pass, stepIndex: 0, role: "final", recommended: [rec], label: "油性本乾燥" };
}

export function hasNextCuringStepInPass(order, pass = 1, stepIndex = 0) {
  const plan = Array.isArray(order?.curingPlan) ? order.curingPlan : [];
  const passSteps = plan.filter((s) => (s.pass || 1) === pass);
  return stepIndex + 1 < passSteps.length;
}

/**
 * Single Source of Truth for recommended dryer ID (array-aware).
 */
export function getRecommendedDryerIds(order, oilThicknessId = null, pass = 1, stepIndex = 0) {
  if (!order || order.inkType === "water") return ["hairdryer"];
  const activeStep = getActiveCuringStep(order, pass, stepIndex);
  // If explicit flash or heatpress step in curingPlan, respect its recommended list
  if (activeStep && (activeStep.role === "flash" || activeStep.role === "press")) {
    return Array.isArray(activeStep.recommended) ? activeStep.recommended : [activeStep.recommended];
  }
  // If player explicitly chose an oil thickness, combine thickness rule with order's plan
  if (oilThicknessId) {
    const opt = OIL_THICKNESS_OPTIONS.find((x) => x.id === oilThicknessId);
    if (opt) {
      if (order.inkEffect === "puff_thick") return ["conveyor"];
      return [opt.recommendedDryer];
    }
  }
  if (activeStep && Array.isArray(activeStep.recommended) && activeStep.recommended.length > 0) {
    return activeStep.recommended;
  }
  return [getRecommendedOilThickness(order).recommendedDryer];
}

export function getRecommendedDryerId(order, oilThicknessId = null, pass = 1, stepIndex = 0) {
  return getRecommendedDryerIds(order, oilThicknessId, pass, stepIndex)[0];
}

/**
 * Evaluates drying outcome, score delta, and physical failure drama messages.
 */
export function evaluateCuringResult({
  order,
  dryerId,
  oilThicknessId = null,
  pass = 1,
  stepIndex = 0,
  flashPreCured = false,
  conveyorSpeed = "standard",
  flashTimerOk = true,
}) {
  const recIds = getRecommendedDryerIds(order, oilThicknessId, pass, stepIndex);
  const effectiveThick =
    OIL_THICKNESS_OPTIONS.find((x) => x.id === oilThicknessId) || getRecommendedOilThickness(order);
  const isRightDryer = recIds.includes(dryerId);
  const warnings = [];
  let bonus = isRightDryer ? 15 : 0;

  if (dryerId === "flash" && flashTimerOk) {
    bonus += 5;
  }

  // Failure 1: Direct Heat Press without Flash Pre-Cure -> ink transfer onto release paper!
  const directPressPenalty = order?.inkType === "oil" && dryerId === "heatpress" && !flashPreCured;
  if (directPressPenalty) {
    bonus = Math.max(-10, bonus - 15);
    warnings.push("⚠ 仮乾燥せずに直接ヒートプレスしたため、剥離紙にインクが移行しデザインが潰れました！（-10点）");
  }

  // Failure 2: Non-absorbent polyester with thick oil ink -> peeling risk
  const nonAbsorbentThickPenalty =
    order?.inkType === "oil" && order?.absorption === "non_absorbent" && effectiveThick.id === "thick";
  if (nonAbsorbentThickPenalty) {
    bonus -= 5;
    warnings.push("⚠ 非吸収素材（ポリエステル）に厚塗りしたため、剥がれ・ゴワつきリスクが発生しました（-5点）");
  }

  // Failure 3: Conveyor speed too fast for thick / puff ink -> undercured inside
  const conveyorTooFastPenalty =
    order?.inkType === "oil" &&
    dryerId === "conveyor" &&
    (effectiveThick.id === "thick" || order?.inkEffect === "puff_thick") &&
    conveyorSpeed !== "slow";
  if (conveyorTooFastPenalty) {
    bonus -= 8;
    warnings.push("⚠ 厚塗り／発泡インクに対してコンベア速度が速すぎ、表面だけ乾いて中が生乾きになりました（低速165℃推奨・-8点）");
  }

  return {
    isRightDryer,
    recommendedIds: recIds,
    bonus,
    warnings,
    directPressPenalty,
    nonAbsorbentThickPenalty,
    conveyorTooFastPenalty,
    effectiveThick,
  };
}

/**
 * Returns a concise human-readable reason explaining WHY the recommended dryer(s)
 * should be chosen for this order / thickness / curing step (hidden in Artisan Mode).
 */
export function getRecommendedDryerReason({ order, oilThicknessId = null, pass = 1, stepIndex = 0 }) {
  if (!order || order.inkType === "water") {
    return "水性インクは熱風で水分を飛ばして定着させるため、ドライヤーが最適です。";
  }
  const activeStep = getActiveCuringStep(order, pass, stepIndex);
  const recIds = getRecommendedDryerIds(order, oilThicknessId, pass, stepIndex);
  const primary = recIds[0];
  const effectiveThick =
    OIL_THICKNESS_OPTIONS.find((x) => x.id === oilThicknessId) || getRecommendedOilThickness(order);

  if (activeStep?.role === "press" || primary === "heatpress") {
    return "仮乾燥のあとに熱と圧力を同時にかけることで、摩擦や洗濯に強い高耐久仕上げになります。";
  }
  if (activeStep?.role === "flash") {
    return "次の工程（重ね刷り／ヒートプレス）でインクが滲まないよう、まず表面をフラッシュ乾燥で仮硬化させます。";
  }
  if (order.inkEffect === "puff_thick") {
    return "発泡インクを芯まで均一に膨らませるため、コンベア乾燥機の「低速 165℃」モードが必須です。";
  }
  if (recIds.includes("conveyor") && recIds.includes("flash")) {
    return "厚手の重ね刷り本乾燥のため、フラッシュ乾燥機またはコンベア乾燥機（低速165℃）で芯まで定着させます。";
  }
  if (primary === "heatgun") {
    return order.absorption === "non_absorbent"
      ? "薄塗り・非吸収素材（ポリエステル等）は過熱や剥がれを防ぐため、ヒートガンで素早く定着させます。"
      : "薄塗りの油性インクは小回りの利くヒートガンで均一に熱を当てるのが最適です。";
  }
  if (primary === "flash") {
    return `厚塗り（${order.thicknessLabel || effectiveThick.label}）の油性インクは層が厚いため、フラッシュ乾燥機でしっかり熱を入れて定着させます。`;
  }
  return `標準塗り（${order.thicknessLabel || effectiveThick.label}）の油性インクは、一定温度のコンベア乾燥機でムラなく本乾燥させるのが最適です。`;
}
