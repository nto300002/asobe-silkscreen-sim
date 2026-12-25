/**
 * DTF (Direct to Film) Print — Pure Rules, Orders & Full-Color Artwork Module.
 * Isolated for DEV Test Mode (NOT exposed on the production title screen).
 *
 * Compatible with public/js/scoring.js (computeFinalAssessment) so all 5-axis
 * score weights (20/15/25/25/15) and strictness rules stay 100% consistent.
 */
import { computeFinalAssessment } from "./scoring.js";

export const DTF_ROLL_WIDTH_CM = 60;
export const DTF_ROLL_MARGIN_CM = 1;
export const DTF_EFFECTIVE_WIDTH_CM = DTF_ROLL_WIDTH_CM - DTF_ROLL_MARGIN_CM * 2; // 58cm
export const DTF_PART_GAP_CM = 1;
export const DTF_ROLL_MAX_LENGTH_CM = 200;

/**
 * 3 DTF-only test orders (selectable ONLY inside local DEV Test Mode).
 * Kept separate from production ORDERS in orders.js so production is unaffected.
 */
export const DTF_DEV_ORDERS = [
  {
    id: "order-dtf-photo",
    printMethod: "dtf",
    isFullColor: true,
    title: "フォトグラファー個展のフルカラーTシャツ",
    clientName: "写真家・白石ミナ",
    clientAvatar: "📷",
    designId: "dtf_photo",
    garmentType: "tshirt",
    garmentLabel: "綿Tシャツ（5.6oz・白）",
    garmentColor: "#f8fafc",
    packingMethod: "pack",
    packingLabel: "OPP袋詰め → 納品用段ボール梱包",
    thickness: "standard",
    thicknessLabel: "標準（5.6oz綿）",
    inkType: "dtf",
    inkTypeLabel: "DTF（フルカラー＋白）",
    inkColor: "#38bdf8",
    inkName: "フルカラーCMYK＋白下地",
    quantity: 8,
    idealQuote: 26400,
    maxBudget: 31500,
    materialCost: 7200,
    gangSheetParts: [
      { id: "p1", label: "写真A-1", w: 22, h: 28, color: "#38bdf8" },
      { id: "p2", label: "写真A-2", w: 22, h: 28, color: "#0ea5e9" },
      { id: "p3", label: "写真B-1", w: 22, h: 28, color: "#f59e0b" },
      { id: "p4", label: "写真B-2", w: 22, h: 28, color: "#fb923c" },
      { id: "p5", label: "写真C-1", w: 22, h: 28, color: "#a855f7" },
      { id: "p6", label: "写真C-2", w: 22, h: 28, color: "#ec4899" },
    ],
    dtfSpec: {
      recommendedWhite: 70,
      requireChalk: true,
      cureTemp: 130,
      cureSec: 75,
      pressTemp: 155,
      pressSec: 15,
      sublimationBleedTemp: null,
      peelType: "cold",
      secondPressRecommended: false,
      clientBrief:
        "個展の物販用に、夕暮れの海を撮影したフルカラー写真Tシャツを8枚作りたいです。小ロットなので版代のかからないDTFプリントでお願いできますか？",
    },
  },
  {
    id: "order-dtf-grad",
    printMethod: "dtf",
    isFullColor: true,
    title: "音楽フェス限定・ネオングラデパーカー",
    clientName: "NEON PULSE 運営",
    clientAvatar: "🎧",
    designId: "dtf_grad",
    garmentType: "tshirt",
    garmentLabel: "裏起毛パーカー（10oz・黒）",
    garmentColor: "#18181b",
    packingMethod: "hanger",
    packingLabel: "ハンガー掛け納品（厚手衣類）",
    thickness: "thick",
    thicknessLabel: "厚手（10oz裏起毛・黒）",
    inkType: "dtf",
    inkTypeLabel: "DTF（濃色白下地＋2度プレス）",
    inkColor: "#e879f9",
    inkName: "ネオンCMYK＋濃色白下地100%",
    quantity: 10,
    idealQuote: 48000,
    maxBudget: 56000,
    materialCost: 16500,
    gangSheetParts: [
      { id: "g1", label: "背中大判1", w: 28, h: 34, color: "#e879f9" },
      { id: "g2", label: "背中大判2", w: 28, h: 34, color: "#c084fc" },
      { id: "g3", label: "背中大判3", w: 28, h: 34, color: "#a855f7" },
      { id: "g4", label: "左胸1", w: 12, h: 12, color: "#22d3ee" },
      { id: "g5", label: "左胸2", w: 12, h: 12, color: "#06b6d4" },
      { id: "g6", label: "左胸3", w: 12, h: 12, color: "#38bdf8" },
      { id: "g7", label: "左胸4", w: 12, h: 12, color: "#f472b6" },
      { id: "g8", label: "左胸5", w: 12, h: 12, color: "#fb7185" },
    ],
    dtfSpec: {
      recommendedWhite: 100,
      requireChalk: true,
      cureTemp: 135,
      cureSec: 80,
      pressTemp: 160,
      pressSec: 15,
      sublimationBleedTemp: null,
      peelType: "cold",
      secondPressRecommended: true,
      clientBrief:
        "黒の裏起毛パーカーにネオングラデーションの背中大判＋左胸ロゴを10枚入れたいです。黒地に負けない発色と、洗濯に強いマットな仕上げをお願いします！",
    },
  },
  {
    id: "order-dtf-poly",
    printMethod: "dtf",
    isFullColor: true,
    title: "フットサルチームのドライユニフォーム",
    clientName: "FCアソベ・主将",
    clientAvatar: "⚽",
    designId: "dtf_poly",
    garmentType: "tshirt",
    garmentLabel: "ドライポリエステルT（濃紺）",
    garmentColor: "#1e293b",
    packingMethod: "pack",
    packingLabel: "OPP袋詰め → 納品用段ボール梱包",
    thickness: "thin",
    thicknessLabel: "薄手（ポリエステル100%・濃紺）",
    inkType: "dtf",
    inkTypeLabel: "DTF（低温プレス・昇華ブリード対策）",
    inkColor: "#facc15",
    inkName: "チームエンブレム＋白下地100%",
    quantity: 8,
    idealQuote: 28800,
    maxBudget: 34000,
    materialCost: 8800,
    gangSheetParts: [
      { id: "u1", label: "背番号1", w: 22, h: 26, color: "#facc15" },
      { id: "u2", label: "背番号2", w: 22, h: 26, color: "#eab308" },
      { id: "u3", label: "背番号3", w: 22, h: 26, color: "#38bdf8" },
      { id: "u4", label: "背番号4", w: 22, h: 26, color: "#60a5fa" },
      { id: "u5", label: "胸章1", w: 12, h: 14, color: "#34d399" },
      { id: "u6", label: "胸章2", w: 12, h: 14, color: "#10b981" },
      { id: "u7", label: "胸章3", w: 12, h: 14, color: "#f97316" },
      { id: "u8", label: "胸章4", w: 12, h: 14, color: "#fb923c" },
    ],
    dtfSpec: {
      recommendedWhite: 100,
      requireChalk: true,
      cureTemp: 125,
      cureSec: 70,
      pressTemp: 135,
      pressSec: 12,
      sublimationBleedTemp: 150,
      peelType: "cold",
      secondPressRecommended: false,
      clientBrief:
        "濃紺のポリエステルドライTにフルカラーエンブレムと背番号を8枚入れたいです。高温だと生地の色が白に滲む（昇華ブリード）と聞いたので低温プレスで綺麗にお願いします！",
    },
  },
  {
    id: "order-dtf-mandala",
    printMethod: "dtf",
    isFullColor: true,
    isSymmetric: true,
    title: "ボヘミアン・シンメトリー幾何学トート",
    clientName: "雑貨店・月光堂",
    clientAvatar: "🪷",
    designId: "dtf_mandala",
    garmentType: "tote",
    garmentLabel: "キャンバストート（12oz・生成り）",
    garmentColor: "#f3ece0",
    packingMethod: "pack",
    packingLabel: "OPP袋詰め → 納品用段ボール梱包",
    thickness: "thick",
    thicknessLabel: "厚手（12ozキャンバス）",
    inkType: "dtf",
    inkTypeLabel: "DTF（左右対称デザイン）",
    inkColor: "#14b8a6",
    inkName: "フルカラー幾何学＋白下地70%",
    quantity: 10,
    idealQuote: 31000,
    maxBudget: 36500,
    materialCost: 9200,
    gangSheetParts: [
      { id: "m1", label: "曼荼羅1", w: 22, h: 22, color: "#14b8a6" },
      { id: "m2", label: "曼荼羅2", w: 22, h: 22, color: "#0ea5e9" },
      { id: "m3", label: "曼荼羅3", w: 22, h: 22, color: "#f59e0b" },
      { id: "m4", label: "曼荼羅4", w: 22, h: 22, color: "#a855f7" },
    ],
    dtfSpec: {
      recommendedWhite: 70,
      requireChalk: true,
      cureTemp: 130,
      cureSec: 75,
      pressTemp: 155,
      pressSec: 15,
      sublimationBleedTemp: null,
      peelType: "cold",
      secondPressRecommended: false,
      clientBrief:
        "生成りキャンバストートにカラフルな左右対称の幾何学モチーフを10枚プリントしたいです。文字は入っていないので反転しても見た目は同じはずですが、綺麗に仕上げてください！",
    },
  },
];

export function isDtfOrder(order) {
  return Boolean(order && order.printMethod === "dtf");
}

export function getDtfOrderById(id) {
  return DTF_DEV_ORDERS.find((o) => o.id === id) || null;
}

/**
 * Checks bounds and 1cm cut-margin overlap for placed gang sheet parts.
 * Each placed part: { id, x, y, w, h, rotated? }
 */
export function checkGangSheetOverlap(parts, rollWidth = DTF_ROLL_WIDTH_CM) {
  const collidingIds = new Set();
  const outOfBoundsIds = new Set();
  const minX = DTF_ROLL_MARGIN_CM;
  const maxX = rollWidth - DTF_ROLL_MARGIN_CM;

  for (const p of parts) {
    if (
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      p.x < minX ||
      p.x + p.w > maxX ||
      p.y < DTF_ROLL_MARGIN_CM ||
      p.y + p.h > DTF_ROLL_MAX_LENGTH_CM
    ) {
      outOfBoundsIds.add(p.id);
    }
  }

  for (let i = 0; i < parts.length; i++) {
    const a = parts[i];
    for (let j = i + 1; j < parts.length; j++) {
      const b = parts[j];
      const overlaps =
        a.x - DTF_PART_GAP_CM < b.x + b.w &&
        a.x + a.w + DTF_PART_GAP_CM > b.x &&
        a.y - DTF_PART_GAP_CM < b.y + b.h &&
        a.y + a.h + DTF_PART_GAP_CM > b.y;
      if (overlaps) {
        collidingIds.add(a.id);
        collidingIds.add(b.id);
      }
    }
  }

  return {
    valid: collidingIds.size === 0 && outOfBoundsIds.size === 0,
    collidingIds: [...collidingIds],
    outOfBoundsIds: [...outOfBoundsIds],
  };
}

/**
 * Pure yield -> baseScore & filmBonusProfit mapping (AC-05).
 */
export function evaluateYieldTier(yieldPct) {
  const y = Number.isFinite(Number(yieldPct)) ? Math.max(0, Math.min(100, Math.round(Number(yieldPct)))) : 0;
  if (y >= 75) {
    return { yieldPct: y, baseScore: 100, filmBonusProfit: 1500, tierLabel: "S級歩留まり（フィルム節約！）" };
  }
  if (y >= 60) {
    const baseScore = Math.round(85 + ((y - 60) / 14) * 14);
    return { yieldPct: y, baseScore, filmBonusProfit: 0, tierLabel: "標準歩留まり" };
  }
  if (y >= 45) {
    const baseScore = Math.round(65 + ((y - 45) / 14) * 19);
    return { yieldPct: y, baseScore, filmBonusProfit: -800, tierLabel: "やや余白過多（資材ロス）" };
  }
  return { yieldPct: y, baseScore: 50, filmBonusProfit: -1800, tierLabel: "歩留まり低下（フィルム無駄）" };
}

/**
 * Pure 1ms horizontal symmetry detector using pixel-mirror comparison + 8x8 local block check.
 * Works on any RGBA buffer (including user-imported custom images) to detect whether a design
 * is horizontally symmetric while catching small asymmetric text/details via worst-block similarity.
 */
export function detectHorizontalSymmetryFromRgba(
  rgba,
  width,
  height,
  { globalThreshold = 0.94, blockThreshold = 0.84, maxShiftPx = 2, blockGrid = 8 } = {}
) {
  if (!rgba || width < 4 || height < 4) {
    return { isSymmetric: false, globalSimilarity: 0, minBlockSimilarity: 0, bestShift: 0 };
  }

  let bestGlobalSim = 0;
  let bestMinBlockSim = 0;
  let bestShift = 0;

  const blockW = Math.max(1, Math.floor(width / blockGrid));
  const blockH = Math.max(1, Math.floor(height / blockGrid));

  for (let shift = -maxShiftPx; shift <= maxShiftPx; shift++) {
    let totalDiff = 0;
    let totalCount = 0;
    const blockDiffs = new Float64Array(blockGrid * blockGrid);
    const blockCounts = new Uint32Array(blockGrid * blockGrid);

    for (let y = 0; y < height; y++) {
      const by = Math.min(blockGrid - 1, Math.floor(y / blockH));
      for (let x = 0; x < width; x++) {
        const mx = width - 1 - x + shift;
        if (mx < 0 || mx >= width) continue;
        const i1 = (y * width + x) * 4;
        const i2 = (y * width + mx) * 4;
        const diff =
          (Math.abs(rgba[i1] - rgba[i2]) +
            Math.abs(rgba[i1 + 1] - rgba[i2 + 1]) +
            Math.abs(rgba[i1 + 2] - rgba[i2 + 2]) +
            Math.abs(rgba[i1 + 3] - rgba[i2 + 3])) /
          (4 * 255);

        totalDiff += diff;
        totalCount += 1;

        const bx = Math.min(blockGrid - 1, Math.floor(x / blockW));
        const bIdx = by * blockGrid + bx;
        blockDiffs[bIdx] += diff;
        blockCounts[bIdx] += 1;
      }
    }

    const globalSim = totalCount > 0 ? 1 - totalDiff / totalCount : 0;
    let minBlockSim = 1;
    for (let b = 0; b < blockDiffs.length; b++) {
      if (blockCounts[b] > 0) {
        const sim = 1 - blockDiffs[b] / blockCounts[b];
        if (sim < minBlockSim) minBlockSim = sim;
      }
    }

    if (globalSim > bestGlobalSim) {
      bestGlobalSim = globalSim;
      bestMinBlockSim = minBlockSim;
      bestShift = shift;
    }
  }

  return {
    isSymmetric: bestGlobalSim >= globalThreshold && bestMinBlockSim >= blockThreshold,
    globalSimilarity: Math.round(bestGlobalSim * 1000) / 1000,
    minBlockSimilarity: Math.round(bestMinBlockSim * 1000) / 1000,
    bestShift,
  };
}

/**
 * Pixel-based vertical (top-bottom) symmetry detector with global + local block verification.
 */
export function detectVerticalSymmetryFromRgba(
  rgba,
  width,
  height,
  { globalThreshold = 0.94, blockThreshold = 0.84, maxShiftPx = 2, blockGrid = 8 } = {}
) {
  if (!rgba || width < 4 || height < 4) {
    return { isSymmetric: false, globalSimilarity: 0, minBlockSimilarity: 0, bestShift: 0 };
  }

  let bestGlobalSim = 0;
  let bestMinBlockSim = 0;
  let bestShift = 0;

  const blockW = Math.max(1, Math.floor(width / blockGrid));
  const blockH = Math.max(1, Math.floor(height / blockGrid));

  for (let shift = -maxShiftPx; shift <= maxShiftPx; shift++) {
    let totalDiff = 0;
    let totalCount = 0;
    const blockDiffs = new Float64Array(blockGrid * blockGrid);
    const blockCounts = new Uint32Array(blockGrid * blockGrid);

    for (let y = 0; y < height; y++) {
      const my = height - 1 - y + shift;
      if (my < 0 || my >= height) continue;
      const by = Math.min(blockGrid - 1, Math.floor(y / blockH));
      for (let x = 0; x < width; x++) {
        const i1 = (y * width + x) * 4;
        const i2 = (my * width + x) * 4;
        const diff =
          (Math.abs(rgba[i1] - rgba[i2]) +
            Math.abs(rgba[i1 + 1] - rgba[i2 + 1]) +
            Math.abs(rgba[i1 + 2] - rgba[i2 + 2]) +
            Math.abs(rgba[i1 + 3] - rgba[i2 + 3])) /
          (4 * 255);

        totalDiff += diff;
        totalCount += 1;

        const bx = Math.min(blockGrid - 1, Math.floor(x / blockW));
        const bIdx = by * blockGrid + bx;
        blockDiffs[bIdx] += diff;
        blockCounts[bIdx] += 1;
      }
    }

    const globalSim = totalCount > 0 ? 1 - totalDiff / totalCount : 0;
    let minBlockSim = 1;
    for (let b = 0; b < blockDiffs.length; b++) {
      if (blockCounts[b] > 0) {
        const sim = 1 - blockDiffs[b] / blockCounts[b];
        if (sim < minBlockSim) minBlockSim = sim;
      }
    }

    if (globalSim > bestGlobalSim) {
      bestGlobalSim = globalSim;
      bestMinBlockSim = minBlockSim;
      bestShift = shift;
    }
  }

  return {
    isSymmetric: bestGlobalSim >= globalThreshold && bestMinBlockSim >= blockThreshold,
    globalSimilarity: Math.round(bestGlobalSim * 1000) / 1000,
    minBlockSimilarity: Math.round(bestMinBlockSim * 1000) / 1000,
    bestShift,
  };
}

/**
 * Checks BOTH horizontal (left-right) AND vertical (top-bottom) symmetry on an RGBA buffer.
 * If both are symmetric, a 180-degree orientation mismatch on the screen is visually identical
 * and is exempt from orientation score penalty.
 */
export function detectBidirectionalSymmetryFromRgba(rgba, width, height, opts = {}) {
  const h = detectHorizontalSymmetryFromRgba(rgba, width, height, opts);
  const v = detectVerticalSymmetryFromRgba(rgba, width, height, opts);
  return {
    isHorizontalSymmetric: h.isSymmetric,
    isVerticalSymmetric: v.isSymmetric,
    isBothSymmetric: Boolean(h.isSymmetric && v.isSymmetric),
    horizontal: h,
    vertical: v,
  };
}

export function detectCanvasBidirectionalSymmetry(sourceCanvas) {
  if (typeof document === "undefined" || !sourceCanvas) {
    return { isHorizontalSymmetric: false, isVerticalSymmetric: false, isBothSymmetric: false };
  }
  const sz = 64;
  const tmp = document.createElement("canvas");
  tmp.width = sz;
  tmp.height = sz;
  const tctx = tmp.getContext?.("2d");
  if (!tctx || typeof tctx.getImageData !== "function") {
    return { isHorizontalSymmetric: false, isVerticalSymmetric: false, isBothSymmetric: false };
  }
  tctx.clearRect(0, 0, sz, sz);
  tctx.drawImage(sourceCanvas, 0, 0, sz, sz);
  const { data } = tctx.getImageData(0, 0, sz, sz);
  return detectBidirectionalSymmetryFromRgba(data, sz, sz);
}

/**
 * Evaluates STEP 6-1 Screen Registration Score (Alignment + 180-degree Upside-Down Orientation).
 * On a rotary press, mounting the screen upside-down (isInverted180 === true) is correct.
 * If the design is symmetric both horizontally AND vertically (isBothSymmetric === true),
 * orientation mismatch is NOT penalized.
 */
export function evaluateScreenRegScore({
  errXmm = 0,
  errYmm = 0,
  isInverted180 = true,
  isBothSymmetric = false,
} = {}) {
  const alignScore = Math.max(40, Math.min(100, 100 - Math.round(errXmm) * 4 - Math.round(errYmm) * 2));
  const inverted = Boolean(isInverted180);
  const symmetric = Boolean(isBothSymmetric);
  const orientationOk = inverted || symmetric;
  const symmetryExempt = !inverted && symmetric;
  const orientationPenalty = orientationOk ? 0 : 35;
  const totalScore = Math.max(25, Math.min(100, alignScore - orientationPenalty));
  return {
    totalScore,
    alignScore,
    orientationOk,
    orientationPenalty,
    symmetryExempt,
  };
}

/**
 * Browser Canvas wrapper for 1ms horizontal symmetry detection (downscales to 64x64).
 */
export function detectCanvasHorizontalSymmetry(sourceCanvas) {
  if (typeof document === "undefined" || !sourceCanvas) {
    return { isSymmetric: false, globalSimilarity: 0, minBlockSimilarity: 0, bestShift: 0 };
  }
  const sz = 64;
  const tmp = document.createElement("canvas");
  tmp.width = sz;
  tmp.height = sz;
  const tctx = tmp.getContext?.("2d");
  if (!tctx || typeof tctx.getImageData !== "function") {
    return { isSymmetric: false, globalSimilarity: 0, minBlockSimilarity: 0, bestShift: 0 };
  }
  tctx.clearRect(0, 0, sz, sz);
  tctx.drawImage(sourceCanvas, 0, 0, sz, sz);
  const { data } = tctx.getImageData(0, 0, sz, sz);
  return detectHorizontalSymmetryFromRgba(data, sz, sz);
}

/**
 * Evaluates STEP 2: Minimal-hint Print Data Inspection Quiz (Orientation + Symmetry + White Underbase).
 * - initiallyFlipped = true (default): right preview starts reversed -> mirrorOn=true fixes it.
 * - initiallyFlipped = false: right preview already matches original -> mirrorOn=false keeps it right.
 * - isDesignSymmetric = true: orientation is always visually valid; checking "左右対称" awards clean pass.
 */
export function evaluateDtfRipSettings({
  mirrorOn = false,
  initiallyFlipped = true,
  flipYOn = false,
  initiallyFlippedY = false,
  whiteUnderbase = 70,
  chokeOn = true,
  symmetricChecked = false,
  isDesignSymmetric = false,
  order,
} = {}) {
  let penalty = 0;
  const issues = [];
  const recWhite = order?.dtfSpec?.recommendedWhite ?? 70;
  const symmetric = Boolean(isDesignSymmetric || order?.isSymmetric);
  const isFlippedAfterAction = Boolean(initiallyFlipped) !== Boolean(mirrorOn);
  const isFlippedYAfterAction = Boolean(initiallyFlippedY) !== Boolean(flipYOn);
  const isHorizontalCorrect = symmetric || !isFlippedAfterAction;
  const isVerticalCorrect = !isFlippedYAfterAction;
  const isOrientationCorrect = isHorizontalCorrect && isVerticalCorrect;

  if (!symmetric) {
    if (!isHorizontalCorrect) {
      penalty += 35;
      issues.push("印刷データの左右が原本と反転しています（鏡文字・逆向き事故） (-35点)");
    }
    if (symmetricChecked) {
      penalty += 10;
      issues.push("非対称デザインに「左右対称」チェックが入っています (-10点)");
    }
  } else if (!symmetricChecked) {
    penalty += 5;
    issues.push("左右対称デザインの見落とし（対称チェック未記入） (-5点)");
  }

  if (!isVerticalCorrect) {
    penalty += 35;
    issues.push("印刷データが上下逆さまのままです（上下反転ミス） (-35点)");
  }

  if (Number(whiteUnderbase) < recWhite) {
    penalty += 15;
    issues.push(`白下地不足（推奨${recWhite}%に対し${whiteUnderbase}%）：生地色に負けて発色が沈みます (-15点)`);
  }
  if (!chokeOn) {
    penalty += 10;
    issues.push("白フチ防止OFF：デザインの縁から白インクがはみ出します (-10点)");
  }

  return {
    valid: true,
    isDesignSymmetric: symmetric,
    isOrientationCorrect,
    isFlippedAfterAction: symmetric ? false : isFlippedAfterAction,
    isFlippedYAfterAction,
    penalty,
    issues,
    vectorScore: Math.max(0, Math.min(100, 100 - penalty)),
    filmBonusProfit: 0,
  };
}

/**
 * Evaluates STEP 2 Gang Sheet Nesting + RIP settings (legacy/unit compatibility).
 */
export function evaluateGangSheetLayout(
  parts,
  { rollWidth = DTF_ROLL_WIDTH_CM, mirrorOn = false, whiteUnderbase = 70, chokeOn = false, order } = {}
) {
  const overlap = checkGangSheetOverlap(parts, rollWidth);
  const totalPartArea = parts.reduce((acc, p) => acc + (Number(p.w) || 0) * (Number(p.h) || 0), 0);
  const maxY = parts.reduce((acc, p) => Math.max(acc, (Number(p.y) || 0) + (Number(p.h) || 0)), 0);
  const usedLengthCm = Math.max(10, Math.round(maxY + DTF_ROLL_MARGIN_CM));
  const effWidth = Math.max(1, rollWidth - DTF_ROLL_MARGIN_CM * 2);
  const rawYield = totalPartArea > 0 ? Math.round((totalPartArea / (effWidth * usedLengthCm)) * 100) : 0;
  const tier = evaluateYieldTier(rawYield);

  let penalty = 0;
  const issues = [];
  const recWhite = order?.dtfSpec?.recommendedWhite ?? 70;

  if (!mirrorOn) {
    penalty += 35;
    issues.push("左右反転（ミラー）OFF：鏡文字で転写 (-35点)");
  }
  if (Number(whiteUnderbase) < recWhite) {
    penalty += 15;
    issues.push(`白下地不足（推奨${recWhite}%に対し${whiteUnderbase}%）：発色沈み (-15点)`);
  }
  if (!chokeOn) {
    penalty += 10;
    issues.push("白チョークOFF：デザイン縁に白い縁取りはみ出し (-10点)");
  }

  const vectorScore = Math.max(0, Math.min(100, tier.baseScore - penalty));
  return {
    valid: overlap.valid && parts.length > 0,
    overlap,
    usedLengthCm,
    yieldPct: tier.yieldPct,
    tierLabel: tier.tierLabel,
    baseScore: tier.baseScore,
    filmBonusProfit: tier.filmBonusProfit,
    penalty,
    issues,
    vectorScore,
  };
}

/**
 * Generates a rough auto-placement (yield ~55-60%) for Normal Mode helper button.
 * Hidden in Artisan Mode per AC-12.
 */
export function buildAutoRoughLayout(rawParts, rollWidth = DTF_ROLL_WIDTH_CM) {
  const placed = [];
  let cursorX = DTF_ROLL_MARGIN_CM + 2;
  let cursorY = DTF_ROLL_MARGIN_CM + 2;
  let rowHeight = 0;
  const maxX = rollWidth - DTF_ROLL_MARGIN_CM;

  for (const p of rawParts) {
    if (cursorX + p.w > maxX) {
      cursorX = DTF_ROLL_MARGIN_CM + 2;
      cursorY += rowHeight + 4; // intentionally looser spacing than manual optimal
      rowHeight = 0;
    }
    placed.push({ ...p, x: cursorX, y: cursorY, rotated: false });
    cursorX += p.w + 4;
    rowHeight = Math.max(rowHeight, p.h);
  }
  return placed;
}

/**
 * Evaluates STEP 3-5: Printer Prep + Powder + Cure Oven (AC-07).
 */
export function evaluateDtfPrintPrep({
  whiteStirred = true,
  nozzleClogged = false,
  powderPct = 100,
  shakeCleaned = true,
  cureTemp = 130,
  cureSec = 75,
  order,
} = {}) {
  let score = 100;
  const issues = [];
  const spec = order?.dtfSpec || { cureTemp: 130, cureSec: 75 };

  if (!whiteStirred) {
    score -= 15;
    issues.push("白インク攪拌未実施：白下地ムラ (-15点)");
  }
  if (nozzleClogged) {
    score -= 20;
    issues.push("ノズル欠け放置：プリント全面に横スジ (-20点)");
  }
  if (powderPct < 100) {
    score -= 20;
    issues.push("ホットメルトパウダー塗布不足：定着不良 (-20点)");
  }
  if (!shakeCleaned) {
    score -= 15;
    issues.push("余分なパウダー落とし忘れ：余白に糊跡 (-15点)");
  }

  const tDiff = Number(cureTemp) - spec.cureTemp;
  const sDiff = Number(cureSec) - spec.cureSec;
  if (tDiff < -10 || sDiff < -15) {
    score -= 20;
    issues.push(`キュア不足（${cureTemp}℃/${cureSec}秒）：生焼け定着不良 (-20点)`);
  } else if (tDiff > 10 || sDiff > 15) {
    score -= 15;
    issues.push(`キュア過熱（${cureTemp}℃/${cureSec}秒）：フィルム波打ち・変色 (-15点)`);
  }

  return {
    plateScore: Math.max(0, Math.min(100, score)),
    issues,
  };
}

/**
 * Evaluates STEP 6: Heat Press + Cold Peel + 2nd Press (AC-08, AC-09, AC-10).
 */
export function evaluateDtfPressPeel({
  preheated = true,
  pressTemp = 155,
  pressSec = 15,
  peelTemp = 40,
  secondPressDone = false,
  secondPressTemp = null,
  order,
} = {}) {
  let score = 100;
  const issues = [];
  const spec = order?.dtfSpec || {
    pressTemp: 155,
    pressSec: 15,
    sublimationBleedTemp: null,
    secondPressRecommended: false,
  };

  let sublimationBleed = false;
  let earlyPeelTear = false;

  if (!preheated) {
    score -= 8;
    issues.push("予熱空プレス省略：生地の湿気・シワ残り (-8点)");
  }

  const bleedLimit = spec.sublimationBleedTemp;
  const mainTemp = Number(pressTemp);
  if (typeof bleedLimit === "number" && mainTemp >= bleedLimit) {
    sublimationBleed = true;
    score -= 25;
    issues.push(`ポリ生地高温プレス（${mainTemp}℃ >= ${bleedLimit}℃）：昇華ブリード発生 (-25点)`);
  } else if (Math.abs(mainTemp - spec.pressTemp) > 15 || Math.abs(Number(pressSec) - spec.pressSec) > 5) {
    score -= 15;
    issues.push(`プレス温度/時間乖離（${mainTemp}℃/${pressSec}秒）：定着ムラ (-15点)`);
  }

  const pTemp = Number(peelTemp);
  if (pTemp >= 55) {
    earlyPeelTear = true;
    score -= 25;
    issues.push(`早剥がし（${Math.round(pTemp)}℃ >= 55℃）：インク欠け発生 (-25点)`);
  } else if (pTemp > 45) {
    score -= 8;
    issues.push(`冷却不足ピール（${Math.round(pTemp)}℃）：微細フチ浮き (-8点)`);
  }

  if (spec.secondPressRecommended && !secondPressDone) {
    score -= 10;
    issues.push("仕上げ2度プレス未実施：耐久・マット感不足 (-10点)");
  } else if (secondPressDone) {
    const sTemp = Number(secondPressTemp ?? mainTemp);
    if (typeof bleedLimit === "number" && sTemp >= bleedLimit && !sublimationBleed) {
      sublimationBleed = true;
      score -= 25;
      issues.push(`2度プレス高温（${sTemp}℃ >= ${bleedLimit}℃）：昇華ブリード発生 (-25点)`);
    } else if (!spec.secondPressRecommended) {
      score = Math.min(100, score + 5);
    }
  }

  return {
    printScore: Math.max(0, Math.min(100, score)),
    sublimationBleed,
    earlyPeelTear,
    issues,
  };
}

/**
 * Evaluates STEP 7: DTF Cleanup & Maintenance.
 */
export function evaluateDtfCleanup({ packed = true, powderRecovered = true, headCapped = true } = {}) {
  let score = 100;
  const issues = [];
  if (!packed) {
    score -= 40;
    issues.push("納品梱包未完了 (-40点)");
  }
  if (!powderRecovered) {
    score -= 30;
    issues.push("余剰パウダー回収漏れ (-30点)");
  }
  if (!headCapped) {
    score -= 30;
    issues.push("ヘッドキャッピング忘れ：ノズル乾燥リスク (-30点)");
  }
  return { cleanupScore: Math.max(0, Math.min(100, score)), issues };
}

/**
 * Computes final DTF assessment using shared scoring.js (100% consistent with silkscreen).
 */
export function computeDtfFinalScore({
  quoteScore,
  vectorScore,
  plateScore,
  printScore,
  cleanupScore,
  quoteStrictness = 1,
}) {
  return computeFinalAssessment({
    quoteScore,
    vectorScore,
    plateScore,
    printScore,
    cleanupScore,
    quoteStrictness,
  });
}

/**
 * Renders full-color DTF artwork onto a 2D canvas without touching artwork.js.
 * Reflects mirror-off error, sublimation bleed tint, and early-peel tear visually.
 */
export function drawDtfFullColorArtwork(ctx, designId, size = 512, opts = {}) {
  const { mirrored = true, flippedY = false, bleed = false, tear = false, nozzleStreaks = false } = opts;
  ctx.save();
  ctx.clearRect(0, 0, size, size);

  if (!mirrored) {
    // Mirroring forgotten -> printed reversed horizontally!
    ctx.translate(size, 0);
    ctx.scale(-1, 1);
  }
  if (flippedY) {
    // Vertical flip -> printed upside-down!
    ctx.translate(0, size);
    ctx.scale(1, -1);
  }

  const pad = size * 0.12;
  const w = size - pad * 2;
  const h = size - pad * 2;

  if (designId === "dtf_photo") {
    // Sunset ocean photograph motif
    const grad = ctx.createLinearGradient(0, pad, 0, pad + h);
    grad.addColorStop(0, "#1e1b4b");
    grad.addColorStop(0.45, "#f97316");
    grad.addColorStop(0.68, "#fde047");
    grad.addColorStop(0.7, "#0369a1");
    grad.addColorStop(1, "#0f172a");
    ctx.fillStyle = grad;
    ctx.fillRect(pad, pad, w, h);

    // Sun
    ctx.beginPath();
    ctx.arc(size * 0.5, pad + h * 0.56, size * 0.11, 0, Math.PI * 2);
    ctx.fillStyle = "#fffbeb";
    ctx.fill();

    // Horizon waves
    ctx.fillStyle = "rgba(254, 240, 138, 0.55)";
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(size * 0.36 + i * 8, pad + h * 0.72 + i * 14, size * 0.28 - i * 16, 4);
    }

    ctx.fillStyle = "#ffffff";
    ctx.font = `700 ${Math.round(size * 0.055)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("TWILIGHT SEA 2026", size * 0.5, pad + h * 0.92);
  } else if (designId === "dtf_grad") {
    // Neon festival gradient motif
    const grad = ctx.createLinearGradient(pad, pad, pad + w, pad + h);
    grad.addColorStop(0, "#22d3ee");
    grad.addColorStop(0.5, "#e879f9");
    grad.addColorStop(1, "#f97316");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.45, size * 0.3, 0, Math.PI * 2);
    ctx.fill();

    // Soundwave bars
    ctx.fillStyle = "#09090b";
    for (let i = -3; i <= 3; i++) {
      const bh = (4 - Math.abs(i)) * size * 0.055;
      ctx.fillRect(size * 0.5 + i * size * 0.055 - 8, size * 0.45 - bh / 2, 16, bh);
    }
    ctx.fillStyle = "#f8fafc";
    ctx.font = `900 ${Math.round(size * 0.075)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("NEON PULSE", size * 0.5, size * 0.85);
  } else if (designId === "dtf_mandala") {
    // Strictly horizontally symmetric geometric mandala (no asymmetric text!)
    const cx = size * 0.5;
    const cy = size * 0.5;
    const rings = [
      { r: size * 0.34, color: "#0f766e" },
      { r: size * 0.27, color: "#14b8a6" },
      { r: size * 0.2, color: "#f59e0b" },
      { r: size * 0.12, color: "#f43f5e" },
      { r: size * 0.06, color: "#fef08a" },
    ];
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const px = cx + Math.cos(ang) * size * 0.23;
      const py = cy + Math.sin(ang) * size * 0.23;
      ctx.beginPath();
      ctx.arc(px, py, size * 0.11, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? "#0ea5e9" : "#a855f7";
      ctx.fill();
    }
    for (const ring of rings) {
      ctx.beginPath();
      ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
      ctx.fillStyle = ring.color;
      ctx.fill();
    }
    // Symmetric diamond
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(2, size * 0.015);
    ctx.beginPath();
    ctx.moveTo(cx, cy - size * 0.32);
    ctx.lineTo(cx + size * 0.32, cy);
    ctx.lineTo(cx, cy + size * 0.32);
    ctx.lineTo(cx - size * 0.32, cy);
    ctx.closePath();
    ctx.stroke();
  } else {
    // Futsal team emblem (dtf_poly)
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.moveTo(size * 0.5, pad);
    ctx.lineTo(pad + w * 0.88, pad + h * 0.22);
    ctx.lineTo(pad + w * 0.76, pad + h * 0.76);
    ctx.lineTo(size * 0.5, pad + h);
    ctx.lineTo(pad + w * 0.24, pad + h * 0.76);
    ctx.lineTo(pad + w * 0.12, pad + h * 0.22);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#0f172a";
    ctx.font = `900 ${Math.round(size * 0.18)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("10", size * 0.5, size * 0.55);
    ctx.font = `800 ${Math.round(size * 0.065)}px sans-serif`;
    ctx.fillText("FC ASOBE", size * 0.5, size * 0.72);
  }

  if (bleed) {
    ctx.fillStyle = "rgba(30, 41, 59, 0.52)";
    ctx.fillRect(pad, pad, w, h);
  }
  if (nozzleStreaks) {
    ctx.fillStyle = "rgba(15, 23, 42, 0.65)";
    for (let y = pad + 18; y < pad + h; y += 26) {
      ctx.fillRect(pad, y, w, 4);
    }
  }
  if (tear) {
    ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
    ctx.beginPath();
    ctx.moveTo(pad + w * 0.55, pad + h * 0.15);
    ctx.lineTo(pad + w * 0.9, pad + h * 0.45);
    ctx.lineTo(pad + w * 0.65, pad + h * 0.62);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}
