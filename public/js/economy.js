/**
 * Studio Expansion, Economy, Staff, Automation & Interior Customization Core Module.
 * Implements all locked Spec-DSL contracts from specs/studio-expansion.spec.json:
 *  - validateLotAcceptance
 *  - purchaseScaleUpgrade
 *  - calculateLotSettlement
 *  - dispatchLineTrouble
 * Pure, side-effect-safe logic shared between browser UI, 3D scene, worker, and unit tests.
 */

export const LOCAL_ECONOMY_STORAGE_KEY = "silkscreen_studio_economy_v1";
export const FINAL_GOAL_LIFETIME_PROFIT = 10_000_000;
export const MANUAL_UPGRADE_COST = 25_000;
export const STAFF_OJT_TRAINING_COST = 12_000;

export const SCALE_LEVELS = [
  {
    level: 1,
    name: "ガレージ工房",
    cost: 0,
    maxLot: 2,
    maxStaffSlots: 0,
    activeStudioCount: 1,
    desc: "初期工房。基準2枚の手刷り制作で資金を貯め、Lv.2でロット量産を開放しよう。",
  },
  {
    level: 2,
    name: "街のプリント工房",
    cost: 80_000,
    maxLot: 30,
    maxStaffSlots: 1,
    activeStudioCount: 1,
    desc: "ロット選択＆小ロット10枚・中ロット30枚・従業員1枠を開放！（※初回採用¥20,000）",
  },
  {
    level: 3,
    name: "プロ量産スタジオ",
    cost: 450_000,
    maxLot: 150,
    maxStaffSlots: 2,
    activeStudioCount: 1,
    desc: "大ロット150枚＆従業員2枠解放。製版・仕上げの本格分業へ。",
  },
  {
    level: 4,
    name: "大型プリント工場",
    cost: 2_200_000,
    maxLot: 500,
    maxStaffSlots: 3,
    activeStudioCount: 2,
    desc: "特大ロット500枚・従業員3枠・第2スタジオ（Studio B）並列稼働を解放。",
  },
  {
    level: 5,
    name: "伝説のアパレル拠点",
    cost: 6_500_000,
    maxLot: 2000,
    maxStaffSlots: 3,
    activeStudioCount: 3,
    desc: "大型量産2,000枚＆第3スタジオ（Studio C: DTFライン）並列稼働を解放！",
  },
];

export const LOT_TIERS = [
  { size: 2, key: "2", label: "標準 (2枚)", requiredScaleLevel: 1, requiredStaffCount: 0, massSec: 0, virtualHours: 0.4, unitPriceMultiplier: 1.0 },
  { size: 10, key: "10", label: "小ロット (10枚)", requiredScaleLevel: 2, requiredStaffCount: 0, massSec: 11, virtualHours: 1.0, unitPriceMultiplier: 0.92 },
  { size: 30, key: "30", label: "中ロット (30枚)", requiredScaleLevel: 2, requiredStaffCount: 1, massSec: 16, virtualHours: 2.2, unitPriceMultiplier: 0.82 },
  { size: 150, key: "150", label: "大ロット (150枚)", requiredScaleLevel: 3, requiredStaffCount: 2, massSec: 22, virtualHours: 5.5, unitPriceMultiplier: 0.72 },
  { size: 500, key: "500", label: "特大ロット (500枚)", requiredScaleLevel: 4, requiredStaffCount: 3, massSec: 28, virtualHours: 11.0, unitPriceMultiplier: 0.64 },
  { size: 2000, key: "2000", label: "大型量産 (2,000枚)", requiredScaleLevel: 5, requiredStaffCount: 3, massSec: 34, virtualHours: 22.0, unitPriceMultiplier: 0.56 },
];

export function getLotTier(lotSize) {
  const key = String(lotSize ?? "2");
  return LOT_TIERS.find((t) => t.key === key || t.size === Number(lotSize)) || LOT_TIERS[0];
}

export const STAFF_ROLES = [
  {
    id: "pack_staff",
    personName: "佐藤 ハル",
    name: "仕上げ・梱包スタッフ",
    requiredScaleLevel: 2,
    hireCost: 20_000,
    defaultStudio: "A",
    stationDesc: "乾燥・OPP袋詰め・段ボール梱包・片付けを分業",
  },
  {
    id: "plate_staff",
    personName: "高橋 レン",
    name: "製版・現像スタッフ",
    requiredScaleLevel: 3,
    hireCost: 35_000,
    defaultStudio: "A",
    stationDesc: "フィルム貼り・露光・現像・マスキングを分業",
  },
  {
    id: "print_assist",
    personName: "鈴木 カナ",
    name: "プリントアシスタント",
    requiredScaleLevel: 4,
    hireCost: 50_000,
    defaultStudio: "B",
    stationDesc: "インク補充・生地セット・量産刷りを並走",
  },
];

export function getStaffDisplayName(staffId) {
  const role = STAFF_ROLES.find((r) => r.id === staffId);
  return role?.personName || staffId || "スタッフ";
}

export const STAFF_LEVEL_SPECS = {
  1: { title: "新人見習い", yieldRate: 0.84, speedMult: 1.0, hourlyWage: 1100, autoResolveMinor: 0.0, autoResolveMajor: 0.0, nextExp: 100 },
  2: { title: "独り立ち", yieldRate: 0.94, speedMult: 1.35, hourlyWage: 1300, autoResolveMinor: 0.6, autoResolveMajor: 0.0, nextExp: 250 },
  3: { title: "工房エース", yieldRate: 0.99, speedMult: 1.8, hourlyWage: 1550, autoResolveMinor: 1.0, autoResolveMajor: 1.0, nextExp: 250 },
};

export const INTERIOR_THEMES = [
  {
    id: "garage",
    name: "ガレージコンクリ",
    cost: 0,
    swatch: ["#232936", "#475569", "#94a3b8"],
    desc: "初期の無骨なコンクリート床＆スレート壁の作業場。",
  },
  {
    id: "brick",
    name: "ブルックリン・レンガ工房",
    cost: 35_000,
    swatch: ["#7c2d12", "#b45309", "#fde68a"],
    desc: "赤レンガ壁と暖色ペンダントライトが映えるクラフト空間。",
  },
  {
    id: "nordic",
    name: "北欧ウッドスタジオ",
    cost: 45_000,
    swatch: ["#f1f5f9", "#d4a373", "#e2e8f0"],
    desc: "明るい白壁とナチュラル木目フローリングの清潔なスタジオ。",
  },
  {
    id: "neon",
    name: "ネオンストリート工房",
    cost: 75_000,
    swatch: ["#0f172a", "#06b6d4", "#ec4899"],
    desc: "ダークスレート壁にシアン＆マゼンタの間接LEDが光る最先端空間。",
  },
];

export const DECOR_ITEMS = [
  { id: "plants", name: "観葉植物セット", cost: 12_000, desc: "モンステラ＆サボテンで工房に爽やかな彩りをプラス。" },
  { id: "pegboard", name: "壁掛け工具ペグボード", cost: 18_000, desc: "スキージやヘラが整然と並ぶプロ仕様の壁面収納。" },
  { id: "art_frames", name: "過去作品ウォールフレーム", cost: 25_000, desc: "壁面にオリジナル額装アートを3枚ディスプレイ。" },
  { id: "coffee_bar", name: "エスプレッソ＆コーヒーコーナー", cost: 30_000, desc: "作業の合間に一息つける本格的なコーヒーステーション。" },
  { id: "neon_sign", name: "工房名ネオン看板", cost: 40_000, desc: "設定した工房名が3D背面壁で鮮やかに発光！" },
  { id: "vinyl_rig", name: "レコード＆大型スピーカー", cost: 55_000, desc: "工房の雰囲気を格上げするアナログ音響セット。" },
];

export const AUTOMATION_ITEMS = [
  { id: "auto_trace", name: "オートトレースソフト", cost: 35_000, requiredScaleLevel: 1, desc: "STEP 2 ベクター化をワンクリック高速完了。" },
  { id: "uv_timer", name: "デジタルタイマー露光機", cost: 70_000, requiredScaleLevel: 1, desc: "STEP 4 UV露光を適正秒数（92.0秒）で自動停止。" },
  { id: "ink_mixer", name: "電動インクミキサー", cost: 80_000, requiredScaleLevel: 2, desc: "STEP 6-4 インク練りを3D自動攪拌で時短。" },
  { id: "auto_flash", name: "オートフラッシュ連動ユニット", cost: 130_000, requiredScaleLevel: 2, desc: "乾燥機移動＆タイマーを自動制御、乾燥時間 -30%。" },
  { id: "auto_carousel", name: "自動回転プレス機（オートカルーセル）", cost: 450_000, requiredScaleLevel: 4, desc: "量産サイクルの3D自動スキージ高速化（速度+60%・歩留まり+3%）。" },
  { id: "dtf_line", name: "DTFプリントライン正式導入", cost: 600_000, requiredScaleLevel: 3, desc: "通常モードでも高単価DTF案件を受注可能に！" },
];

const VALID_THEME_IDS = new Set(INTERIOR_THEMES.map((x) => x.id));
const VALID_DECOR_IDS = new Set(DECOR_ITEMS.map((x) => x.id));
const VALID_AUTO_IDS = new Set(AUTOMATION_ITEMS.map((x) => x.id));
const VALID_STUDIOS = new Set(["A", "B", "C"]);

export function createDefaultEconomy() {
  return {
    budget: 0,
    lifetimeProfit: 0,
    scaleLevel: 1,
    activeTheme: "garage",
    ownedThemes: ["garage"],
    ownedDecor: [],
    enabledDecor: [],
    ownedAutomation: [],
    enabledAutomation: [],
    manualUpgraded: false,
    staff: STAFF_ROLES.map((r) => ({
      id: r.id,
      hired: false,
      level: 1,
      exp: 0,
      studio: r.defaultStudio,
    })),
  };
}

export function sanitizeStudioEconomy(raw) {
  const base = createDefaultEconomy();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;

  const clampInt = (v, min, max, fb = min) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fb;
    return Math.max(min, Math.min(max, Math.round(n)));
  };

  const budget = clampInt(raw.budget, 0, 999_999_999, 0);
  const lifetimeProfit = clampInt(raw.lifetimeProfit, 0, 999_999_999, 0);
  const scaleLevel = clampInt(raw.scaleLevel, 1, 5, 1);

  const ownedThemesSet = new Set(["garage"]);
  if (Array.isArray(raw.ownedThemes)) {
    for (const id of raw.ownedThemes) {
      if (VALID_THEME_IDS.has(id)) ownedThemesSet.add(id);
    }
  }
  const activeTheme = ownedThemesSet.has(raw.activeTheme) ? raw.activeTheme : "garage";

  const ownedDecorSet = new Set();
  if (Array.isArray(raw.ownedDecor)) {
    for (const id of raw.ownedDecor) {
      if (VALID_DECOR_IDS.has(id)) ownedDecorSet.add(id);
    }
  }
  const enabledDecorSet = new Set();
  if (Array.isArray(raw.enabledDecor)) {
    for (const id of raw.enabledDecor) {
      if (ownedDecorSet.has(id)) enabledDecorSet.add(id);
    }
  }

  const ownedAutoSet = new Set();
  if (Array.isArray(raw.ownedAutomation)) {
    for (const id of raw.ownedAutomation) {
      if (VALID_AUTO_IDS.has(id)) ownedAutoSet.add(id);
    }
  }
  const enabledAutoSet = new Set();
  if (Array.isArray(raw.enabledAutomation)) {
    for (const id of raw.enabledAutomation) {
      if (ownedAutoSet.has(id)) enabledAutoSet.add(id);
    }
  }

  const rawStaffMap = new Map();
  if (Array.isArray(raw.staff)) {
    for (const st of raw.staff) {
      if (st && typeof st.id === "string") rawStaffMap.set(st.id, st);
    }
  }
  const staff = STAFF_ROLES.map((role) => {
    const s = rawStaffMap.get(role.id);
    return {
      id: role.id,
      hired: Boolean(s?.hired),
      level: clampInt(s?.level, 1, 3, 1),
      exp: clampInt(s?.exp, 0, 9999, 0),
      studio: VALID_STUDIOS.has(s?.studio) ? s.studio : role.defaultStudio,
    };
  });

  return {
    budget,
    lifetimeProfit,
    scaleLevel,
    activeTheme,
    ownedThemes: Array.from(ownedThemesSet),
    ownedDecor: Array.from(ownedDecorSet),
    enabledDecor: Array.from(enabledDecorSet),
    ownedAutomation: Array.from(ownedAutoSet),
    enabledAutomation: Array.from(enabledAutoSet),
    manualUpgraded: Boolean(raw.manualUpgraded),
    staff,
  };
}

export function loadLocalEconomy() {
  try {
    if (typeof localStorage === "undefined") return createDefaultEconomy();
    const raw = localStorage.getItem(LOCAL_ECONOMY_STORAGE_KEY);
    if (!raw) return createDefaultEconomy();
    return sanitizeStudioEconomy(JSON.parse(raw));
  } catch {
    return createDefaultEconomy();
  }
}

export function saveLocalEconomy(eco) {
  const clean = sanitizeStudioEconomy(eco);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LOCAL_ECONOMY_STORAGE_KEY, JSON.stringify(clean));
    }
  } catch {
    // ignore quota errors
  }
  return clean;
}

export function getScaleSpec(level) {
  return SCALE_LEVELS.find((s) => s.level === Number(level)) || SCALE_LEVELS[0];
}

export function getHiredStaffCount(eco) {
  return (eco?.staff || []).filter((s) => s.hired).length;
}

/* ============================================================================
 * Spec-DSL v1.0 Contracts (specs/studio-expansion.spec.json)
 * ============================================================================ */

/**
 * Contract 1: validateLotAcceptance
 */
export function validateLotAcceptance({
  scaleLevel = 1,
  hiredStaffCount = 0,
  requestedLot = "2",
  isDtfOrder = false,
  dtfLineOwned = false,
} = {}) {
  const tier = LOT_TIERS.find((t) => t.key === String(requestedLot)) || LOT_TIERS[0];
  const reqScale = tier.requiredScaleLevel;
  const reqStaff = tier.requiredStaffCount;

  if (tier.key !== "2" && Number(scaleLevel) < reqScale) {
    return {
      ok: false,
      error: "SCALE_TOO_LOW",
      code: 403,
      allowed: false,
      requiredScaleLevel: reqScale,
      requiredStaffCount: reqStaff,
    };
  }
  if (Number(hiredStaffCount) < reqStaff) {
    return {
      ok: false,
      error: "INSUFFICIENT_STAFF",
      code: 403,
      allowed: false,
      requiredScaleLevel: reqScale,
      requiredStaffCount: reqStaff,
    };
  }
  if (isDtfOrder && !dtfLineOwned) {
    return {
      ok: false,
      error: "DTF_LINE_NOT_OWNED",
      code: 403,
      allowed: false,
      requiredScaleLevel: reqScale,
      requiredStaffCount: reqStaff,
    };
  }
  return {
    ok: true,
    allowed: true,
    requiredScaleLevel: reqScale,
    requiredStaffCount: reqStaff,
  };
}

/**
 * Contract 2: purchaseScaleUpgrade
 */
export function purchaseScaleUpgrade({
  budget = 0,
  currentScaleLevel = 1,
  targetScaleLevel = 2,
  cost,
} = {}) {
  const cur = Number(currentScaleLevel);
  const tgt = Number(targetScaleLevel);
  if (!Number.isInteger(cur) || !Number.isInteger(tgt) || tgt !== cur + 1 || tgt > 5 || cur < 1) {
    return { ok: false, error: "INVALID_SCALE_STEP", code: 400 };
  }
  const spec = getScaleSpec(tgt);
  const effectiveCost = Number.isFinite(Number(cost)) && Number(cost) > 0 ? Math.round(Number(cost)) : spec.cost;
  const curBudget = Math.round(Number(budget) || 0);
  if (curBudget < effectiveCost) {
    return { ok: false, error: "INSUFFICIENT_BUDGET", code: 400 };
  }
  const maxStaffSlots = Math.min(3, Math.max(0, tgt - 1));
  const activeStudioCount = tgt >= 5 ? 3 : tgt >= 4 ? 2 : 1;
  return {
    ok: true,
    budgetAfter: curBudget - effectiveCost,
    newScaleLevel: tgt,
    maxStaffSlots,
    activeStudioCount,
  };
}

/**
 * Contract 3: calculateLotSettlement
 */
export function calculateLotSettlement({
  lotSize = 2,
  revenue = 0,
  materialCost = 0,
  unitBodyCost = 0,
  yieldRate = 1.0,
  virtualWorkHours = 0,
  staffHourlyWagesSum = 0,
  haltDelayPenaltyRate = 0,
} = {}) {
  const clampedYield = Math.max(0, Math.min(1, Number(yieldRate) || 0));
  const clampedDelay = Math.max(0, Math.min(0.3, Number(haltDelayPenaltyRate) || 0));
  const defectUnits = Math.round(Number(lotSize) * (1 - clampedYield));
  const defectLossCost = Math.round(defectUnits * (Number(unitBodyCost) || 0));
  const laborCost = Math.round((Number(staffHourlyWagesSum) || 0) * Math.max(0, Number(virtualWorkHours) || 0));
  const delayPenalty = Math.round((Number(revenue) || 0) * clampedDelay);
  const netProfit = Math.round((Number(revenue) || 0) - (Number(materialCost) || 0) - defectLossCost - laborCost - delayPenalty);
  return {
    ok: true,
    defectUnits,
    defectLossCost,
    laborCost,
    delayPenalty,
    netProfit,
  };
}

/**
 * Contract 4: dispatchLineTrouble
 */
export function dispatchLineTrouble({
  lineState = "IDLE",
  staffLevel = 1,
  severity = "MINOR",
  roll = 0.5,
} = {}) {
  if (lineState !== "AUTO_RUNNING") {
    return { ok: false, error: "INVALID_LINE_TRANSITION", code: 409 };
  }
  const lv = Number(staffLevel);
  if (lv >= 3) {
    return { ok: true, nextState: "SELF_RECOVERING", requiresPlayerIntervention: false };
  }
  if (lv === 2 && severity === "MINOR" && Number(roll) < 0.6) {
    return { ok: true, nextState: "SELF_RECOVERING", requiresPlayerIntervention: false };
  }
  return { ok: true, nextState: "HALTED_TROUBLE", requiresPlayerIntervention: true };
}

/* ============================================================================
 * High-Level Economy Mutation Helpers (Immutable-style returns)
 * ============================================================================ */

export function applyProfitToEconomy(eco, profitDelta) {
  const clean = sanitizeStudioEconomy(eco);
  const delta = Math.round(Number(profitDelta) || 0);
  const nextBudget = Math.max(0, clean.budget + delta);
  const nextLifetime = delta > 0 ? clean.lifetimeProfit + delta : clean.lifetimeProfit;
  return {
    ...clean,
    budget: nextBudget,
    lifetimeProfit: nextLifetime,
    reachedFinalGoal: nextLifetime >= FINAL_GOAL_LIFETIME_PROFIT,
  };
}

export function purchaseThemeInEconomy(eco, themeId) {
  const clean = sanitizeStudioEconomy(eco);
  const item = INTERIOR_THEMES.find((t) => t.id === themeId);
  if (!item) return { ok: false, error: "INVALID_ITEM", economy: clean };
  if (clean.ownedThemes.includes(themeId)) {
    return { ok: true, economy: { ...clean, activeTheme: themeId } };
  }
  if (clean.budget < item.cost) {
    return { ok: false, error: "INSUFFICIENT_BUDGET", economy: clean };
  }
  return {
    ok: true,
    economy: {
      ...clean,
      budget: clean.budget - item.cost,
      ownedThemes: [...clean.ownedThemes, themeId],
      activeTheme: themeId,
    },
  };
}

export function purchaseOrToggleDecorInEconomy(eco, decorId) {
  const clean = sanitizeStudioEconomy(eco);
  const item = DECOR_ITEMS.find((d) => d.id === decorId);
  if (!item) return { ok: false, error: "INVALID_ITEM", economy: clean };
  if (clean.ownedDecor.includes(decorId)) {
    const enabled = clean.enabledDecor.includes(decorId)
      ? clean.enabledDecor.filter((id) => id !== decorId)
      : [...clean.enabledDecor, decorId];
    return { ok: true, toggled: true, economy: { ...clean, enabledDecor: enabled } };
  }
  if (clean.budget < item.cost) {
    return { ok: false, error: "INSUFFICIENT_BUDGET", economy: clean };
  }
  return {
    ok: true,
    purchased: true,
    economy: {
      ...clean,
      budget: clean.budget - item.cost,
      ownedDecor: [...clean.ownedDecor, decorId],
      enabledDecor: [...clean.enabledDecor, decorId],
    },
  };
}

export function purchaseOrToggleAutomationInEconomy(eco, autoId) {
  const clean = sanitizeStudioEconomy(eco);
  const item = AUTOMATION_ITEMS.find((a) => a.id === autoId);
  if (!item) return { ok: false, error: "INVALID_ITEM", economy: clean };
  if (clean.ownedAutomation.includes(autoId)) {
    const enabled = clean.enabledAutomation.includes(autoId)
      ? clean.enabledAutomation.filter((id) => id !== autoId)
      : [...clean.enabledAutomation, autoId];
    return { ok: true, toggled: true, economy: { ...clean, enabledAutomation: enabled } };
  }
  if (clean.scaleLevel < item.requiredScaleLevel) {
    return { ok: false, error: "SCALE_TOO_LOW", economy: clean };
  }
  if (clean.budget < item.cost) {
    return { ok: false, error: "INSUFFICIENT_BUDGET", economy: clean };
  }
  return {
    ok: true,
    purchased: true,
    economy: {
      ...clean,
      budget: clean.budget - item.cost,
      ownedAutomation: [...clean.ownedAutomation, autoId],
      enabledAutomation: [...clean.enabledAutomation, autoId],
    },
  };
}

export function hireStaffInEconomy(eco, staffId) {
  const clean = sanitizeStudioEconomy(eco);
  const role = STAFF_ROLES.find((r) => r.id === staffId);
  if (!role) return { ok: false, error: "INVALID_STAFF", economy: clean };
  const target = clean.staff.find((s) => s.id === staffId);
  if (!target || target.hired) return { ok: false, error: "ALREADY_HIRED", economy: clean };
  if (clean.scaleLevel < role.requiredScaleLevel) {
    return { ok: false, error: "SCALE_TOO_LOW", economy: clean };
  }
  if (clean.budget < role.hireCost) {
    return { ok: false, error: "INSUFFICIENT_BUDGET", economy: clean };
  }
  return {
    ok: true,
    economy: {
      ...clean,
      budget: clean.budget - role.hireCost,
      staff: clean.staff.map((s) => (s.id === staffId ? { ...s, hired: true, level: 1, exp: 0 } : s)),
    },
  };
}

export function trainStaffOjtInEconomy(eco, staffId) {
  const clean = sanitizeStudioEconomy(eco);
  const target = clean.staff.find((s) => s.id === staffId && s.hired);
  if (!target) return { ok: false, error: "NOT_HIRED", economy: clean };
  if (target.level >= 3) return { ok: false, error: "MAX_LEVEL", economy: clean };
  if (clean.budget < STAFF_OJT_TRAINING_COST) {
    return { ok: false, error: "INSUFFICIENT_BUDGET", economy: clean };
  }
  const spec = STAFF_LEVEL_SPECS[target.level];
  const gain = Math.round(spec.nextExp * 0.4 * (clean.manualUpgraded ? 1.5 : 1.0));
  let nextExp = target.exp + gain;
  let nextLv = target.level;
  if (nextExp >= spec.nextExp && nextLv < 3) {
    nextLv += 1;
    nextExp = nextLv >= 3 ? 0 : nextExp - spec.nextExp;
  }
  return {
    ok: true,
    leveledUp: nextLv > target.level,
    economy: {
      ...clean,
      budget: clean.budget - STAFF_OJT_TRAINING_COST,
      staff: clean.staff.map((s) => (s.id === staffId ? { ...s, level: nextLv, exp: nextExp } : s)),
    },
  };
}

export function purchaseManualUpgradeInEconomy(eco) {
  const clean = sanitizeStudioEconomy(eco);
  if (clean.manualUpgraded) return { ok: false, error: "ALREADY_OWNED", economy: clean };
  if (clean.budget < MANUAL_UPGRADE_COST) return { ok: false, error: "INSUFFICIENT_BUDGET", economy: clean };
  return {
    ok: true,
    economy: {
      ...clean,
      budget: clean.budget - MANUAL_UPGRADE_COST,
      manualUpgraded: true,
    },
  };
}

export function countAffordableUpgrades(eco) {
  const clean = sanitizeStudioEconomy(eco);
  let count = 0;
  const nextScale = SCALE_LEVELS.find((s) => s.level === clean.scaleLevel + 1);
  if (nextScale && clean.budget >= nextScale.cost) count++;
  for (const r of STAFF_ROLES) {
    const st = clean.staff.find((s) => s.id === r.id);
    if (st && !st.hired && clean.scaleLevel >= r.requiredScaleLevel && clean.budget >= r.hireCost) count++;
  }
  for (const t of INTERIOR_THEMES) {
    if (!clean.ownedThemes.includes(t.id) && clean.budget >= t.cost) count++;
  }
  for (const d of DECOR_ITEMS) {
    if (!clean.ownedDecor.includes(d.id) && clean.budget >= d.cost) count++;
  }
  for (const a of AUTOMATION_ITEMS) {
    if (!clean.ownedAutomation.includes(a.id) && clean.scaleLevel >= a.requiredScaleLevel && clean.budget >= a.cost) count++;
  }
  return count;
}

export function getStaffTeamMetrics(eco) {
  const clean = sanitizeStudioEconomy(eco);
  const hired = clean.staff.filter((s) => s.hired);
  if (hired.length === 0) {
    return {
      hiredCount: 0,
      avgLevel: 1,
      maxLevel: 1,
      effectiveYieldRate: Math.min(0.99, 0.94 + (clean.manualUpgraded ? 0.03 : 0)),
      hourlyWagesSum: 0,
    };
  }
  const manualBonus = clean.manualUpgraded ? 0.03 : 0;
  let yieldSum = 0;
  let wageSum = 0;
  let lvSum = 0;
  let maxLv = 1;
  for (const s of hired) {
    const sp = STAFF_LEVEL_SPECS[s.level] || STAFF_LEVEL_SPECS[1];
    yieldSum += Math.min(0.99, sp.yieldRate + manualBonus);
    wageSum += sp.hourlyWage;
    lvSum += s.level;
    if (s.level > maxLv) maxLv = s.level;
  }
  return {
    hiredCount: hired.length,
    avgLevel: lvSum / hired.length,
    maxLevel: maxLv,
    effectiveYieldRate: Math.min(0.99, yieldSum / hired.length),
    hourlyWagesSum: wageSum,
  };
}

export function estimateOrderLotPreview(
  order,
  lotSize,
  eco,
  { masterQualityMult = 1.0, haltDelayPenaltyRate = 0, yieldRateOverride = null } = {}
) {
  const tier = getLotTier(lotSize);
  const baseQty = Math.max(1, Number(order?.qty) || 30);
  const baseUnitSell =
    Number(order?.targetUnitPrice) ||
    Math.round((Number(order?.budget) || 45000) / baseQty) ||
    1500;
  const baseUnitCost =
    Number(order?.unitMaterialCost) ||
    Math.round(baseUnitSell * 0.36);

  // For standard 2-sheet baseline, keep classic order economics scaled cleanly
  const unitSell = Math.round(baseUnitSell * tier.unitPriceMultiplier * masterQualityMult);
  const unitBodyCost = Math.max(200, Math.round(baseUnitCost * 0.72));
  const revenue =
    tier.size <= 2
      ? Math.round(Math.max(12000, Number(order?.budget) ? Number(order.budget) * 0.45 : unitSell * 10) * masterQualityMult)
      : unitSell * tier.size;
  const materialCost =
    tier.size <= 2
      ? Math.round(revenue * 0.35)
      : baseUnitCost * tier.size;

  const team = getStaffTeamMetrics(eco);
  const autoCarouselBonus = eco?.enabledAutomation?.includes("auto_carousel") ? 0.03 : 0;
  const computedYield =
    tier.size <= 2
      ? 1.0
      : typeof yieldRateOverride === "number" && Number.isFinite(yieldRateOverride)
        ? Math.max(0, Math.min(1, yieldRateOverride))
        : Math.min(0.99, team.effectiveYieldRate + autoCarouselBonus);

  const settlement = calculateLotSettlement({
    lotSize: tier.size,
    revenue,
    materialCost,
    unitBodyCost,
    yieldRate: computedYield,
    virtualWorkHours: tier.size <= 2 ? 0 : tier.virtualHours,
    staffHourlyWagesSum: tier.size <= 2 ? 0 : team.hourlyWagesSum,
    haltDelayPenaltyRate,
  });

  return {
    tier,
    unitSell,
    unitBodyCost,
    revenue,
    materialCost,
    yieldRate: computedYield,
    virtualWorkHours: tier.virtualHours,
    hourlyWagesSum: team.hourlyWagesSum,
    ...settlement,
  };
}

export function awardStaffOrderExp(eco, baseExp = 35) {
  const clean = sanitizeStudioEconomy(eco);
  const mult = clean.manualUpgraded ? 1.5 : 1.0;
  const gain = Math.max(5, Math.round(baseExp * mult));
  const leveledUpNames = [];
  const nextStaff = clean.staff.map((s) => {
    if (!s.hired || s.level >= 3) return s;
    const spec = STAFF_LEVEL_SPECS[s.level] || STAFF_LEVEL_SPECS[1];
    let nextExp = s.exp + gain;
    let nextLv = s.level;
    if (nextExp >= spec.nextExp && nextLv < 3) {
      nextLv += 1;
      nextExp = nextLv >= 3 ? 0 : nextExp - spec.nextExp;
      const role = STAFF_ROLES.find((r) => r.id === s.id);
      leveledUpNames.push(`${role?.name || s.id} (Lv.${nextLv})`);
    }
    return { ...s, level: nextLv, exp: nextExp };
  });
  return {
    economy: { ...clean, staff: nextStaff },
    gain,
    leveledUpNames,
  };
}
