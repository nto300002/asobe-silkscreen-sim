/**
 * Shared scoring & strict-assessment rules used by BOTH client (app.js / api.js)
 * and Cloudflare Worker (src/worker.js) so displayed scores and D1 rankings NEVER diverge.
 */

export const SCORE_WEIGHTS = Object.freeze({
  quote: 0.2,
  vector: 0.15,
  plate: 0.25,
  print: 0.25,
  cleanup: 0.15,
});

export function clampStrictness(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(1, Math.min(1.85, n)) : 1;
}

export function computeRawTotalScore({ quoteScore, vectorScore, plateScore, printScore, cleanupScore }) {
  return Math.round(
    (Number(quoteScore) || 0) * SCORE_WEIGHTS.quote +
      (Number(vectorScore) || 0) * SCORE_WEIGHTS.vector +
      (Number(plateScore) || 0) * SCORE_WEIGHTS.plate +
      (Number(printScore) || 0) * SCORE_WEIGHTS.print +
      (Number(cleanupScore) || 0) * SCORE_WEIGHTS.cleanup
  );
}

export function applyStrictnessScore(rawTotalScore, strictness = 1) {
  const s = clampStrictness(strictness);
  return Math.max(0, Math.min(100, Math.round(100 - (100 - rawTotalScore) * s)));
}

export function computeStars(totalScore) {
  if (totalScore >= 90) return 5;
  if (totalScore >= 78) return 4;
  if (totalScore >= 64) return 3;
  if (totalScore >= 48) return 2;
  return 1;
}

export function computeFinalAssessment({
  quoteScore,
  vectorScore,
  plateScore,
  printScore,
  cleanupScore,
  quoteStrictness = 1,
}) {
  const rawTotalScore = computeRawTotalScore({
    quoteScore,
    vectorScore,
    plateScore,
    printScore,
    cleanupScore,
  });
  const strictness = clampStrictness(quoteStrictness);
  const totalScore = applyStrictnessScore(rawTotalScore, strictness);
  const stars = computeStars(totalScore);
  return { rawTotalScore, strictness, totalScore, stars };
}
