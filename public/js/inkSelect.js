/**
 * Unified Ink Color Selection & Pigment Mixing module.
 * Shared by both the Guide-Hidden Hand Palette and the Guide-Visible Stage Panel
 * to eliminate duplicated preset/mix/thickness/confirm logic.
 */
import {
  INK_PALETTE,
  OIL_THICKNESS_OPTIONS,
  getRecommendedOilThickness,
  orderRequiresInkMix,
} from "./orders.js";

export const BASE_PIGMENTS = [
  { key: "blue", name: "青", hex: "#1d4ed8", rgb: [29, 78, 216] },
  { key: "red", name: "赤", hex: "#dc2626", rgb: [220, 38, 38] },
  { key: "yellow", name: "黄", hex: "#eab308", rgb: [234, 179, 8] },
  { key: "black", name: "黒", hex: "#111827", rgb: [17, 24, 39] },
  { key: "white", name: "白", hex: "#f8fafc", rgb: [248, 250, 252] },
];

export function hexToRgb(hex) {
  const n = parseInt(String(hex || "#1d3557").replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r, g, b) {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
  );
}

export function computeMixedHex(counts) {
  let total = 0;
  let r = 0;
  let g = 0;
  let b = 0;
  for (const p of BASE_PIGMENTS) {
    const c = counts[p.key] || 0;
    total += c;
    r += p.rgb[0] * c;
    g += p.rgb[1] * c;
    b += p.rgb[2] * c;
  }
  if (total <= 0) return "#1d3557";
  return rgbToHex(r / total, g / total, b / total);
}

export function computeColorMatchPct(hexA, hexB) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const dist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  return Math.max(0, Math.min(100, Math.round(100 - (dist / 441.67) * 145)));
}

export const CUSTOM_INK_BUY_COST = 1500;

function createInkActions({ game, studio, onRefresh, onPurchaseCustomInk }) {
  const o = game.order;
  return {
    selectPreset(ink) {
      game.selectedInkId = ink.id;
      game.activeInkHex = ink.hex;
      studio.setActiveInkColor(ink.hex);
      onRefresh();
    },
    addPigment(key) {
      game.mixCounts[key] = (game.mixCounts[key] || 0) + 1;
      game.activeInkHex = computeMixedHex(game.mixCounts);
      studio.setActiveInkColor(game.activeInkHex);
      onRefresh();
    },
    resetMix() {
      game.mixCounts = { blue: 0, red: 0, yellow: 0, black: 0, white: 0 };
      game.activeInkHex = "#f8fafc";
      studio.setActiveInkColor(game.activeInkHex);
      onRefresh();
    },
    switchMode(mode) {
      game.inkMode = mode;
      if (mode === "preset") {
        const cur = INK_PALETTE.find((i) => i.id === game.selectedInkId) || INK_PALETTE[0];
        game.activeInkHex = cur.hex;
      } else {
        game.activeInkHex = computeMixedHex(game.mixCounts);
      }
      studio.setActiveInkColor(game.activeInkHex);
      onRefresh();
    },
    buyExactCustomInk() {
      const ok = typeof onPurchaseCustomInk === "function" ? onPurchaseCustomInk(CUSTOM_INK_BUY_COST) : true;
      if (ok === false) return;
      game.activeInkHex = o.inkColor;
      game.activeInkName = o.inkName || "特注インク";
      game.customInkPurchased = true;
      studio.setActiveInkColor(o.inkColor);
      onRefresh();
    },
    setThickness(thickId) {
      game.oilInkThickness = thickId;
      onRefresh();
    },
    confirmColor() {
      game.inkMatchBonus = Math.round((computeColorMatchPct(game.activeInkHex, o.inkColor) / 100) * 10);
      game.inkPhase = "stir";
      game.inkStirPct = 0;
      studio.setSpatulaStir(0);
      onRefresh();
    },
  };
}

function normalizeInkSelectionContext(game) {
  const o = game.order;
  const allowMix = orderRequiresInkMix(o);
  if (!allowMix && game.inkMode === "mix") {
    game.inkMode = "preset";
  }
  const matchPct = computeColorMatchPct(game.activeInkHex, o.inkColor);
  const currentThickId = game.oilInkThickness || getRecommendedOilThickness(o).id;
  return { o, allowMix, matchPct, currentThickId };
}

export function renderHandInkPaletteUI({
  handInkPalette,
  titleOverlay,
  game,
  studio,
  onRefresh,
  onPurchaseCustomInk,
}) {
  if (!handInkPalette) return;
  const inGame = titleOverlay.classList.contains("hidden");
  const show =
    inGame &&
    game.guideHidden &&
    game.step === "print" &&
    game.printSubstep === "ink" &&
    game.inkPhase === "select" &&
    game.order;

  if (!show) {
    handInkPalette.classList.add("hidden");
    return;
  }

  const { o, allowMix, matchPct, currentThickId } = normalizeInkSelectionContext(game);
  const actions = createInkActions({ game, studio, onRefresh, onPurchaseCustomInk });

  handInkPalette.classList.remove("hidden");
  handInkPalette.innerHTML = `
    ${
      allowMix
        ? `
      <div class="hip-head">
        <div class="hip-thumb-hole" title="パレット指穴"></div>
        <div class="hip-tabs">
          <button class="hip-tab ${game.inkMode === "preset" ? "active" : ""}" id="hip-preset" type="button">🎨 既製色を取る</button>
          <button class="hip-tab ${game.inkMode === "mix" ? "active" : ""}" id="hip-mix" type="button">🧪 複数色を混ぜる</button>
        </div>
      </div>
    `
        : ""
    }
    <div class="hip-wells" id="hip-wells"></div>
    ${
      o.inkType === "oil"
        ? `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 11px;border-radius:12px;background:rgba(24,24,32,0.88);border:1px solid rgba(255,255,255,0.14);font-size:11.5px;">
        <span style="color:#f8fafc;font-weight:700;white-space:nowrap;">厚塗り度 <span style="color:#cbd5e1;font-weight:600;">(${o.thicknessLabel})</span></span>
        <div style="display:flex;gap:5px;">
          ${OIL_THICKNESS_OPTIONS.map((opt) => {
            const active = currentThickId === opt.id;
            return `<button class="btn ${active ? "btn-primary" : ""} btn-sm hip-thick-btn" data-thick="${opt.id}" type="button" style="padding:4px 9px;font-size:11px;font-weight:700;${
              active ? "" : "background:#334155;color:#f1f5f9;border:1px solid rgba(148,163,184,0.5);"
            }">${opt.label.split("（")[0]}</button>`;
          }).join("")}
        </div>
      </div>
    `
        : ""
    }
    <div class="hip-footer">
      <div style="display:flex;align-items:center;gap:8px;font-size:11px;">
        <span style="display:flex;align-items:center;gap:4px;">目標<i style="display:inline-block;width:14px;height:14px;border-radius:4px;background:${o.inkColor};border:1px solid #fff;"></i></span>
        <span class="hip-preview-blob" style="background:${game.activeInkHex};" title="現在の色"></span>
        <strong style="color:${matchPct >= 82 ? "#86efac" : "#fde047"};${game.artisanMode ? "display:none;" : ""}">一致 ${matchPct}%</strong>
      </div>
      <div style="display:flex;align-items:center;gap:6px;">
        ${
          allowMix && matchPct < 98
            ? `<button class="btn btn-uv btn-sm" id="hip-buy-exact-ink" type="button" title="¥${CUSTOM_INK_BUY_COST.toLocaleString()}を消費して目標と完全一致する特注インクを購入">💰 特注色を購入 (¥${CUSTOM_INK_BUY_COST.toLocaleString()})</button>`
            : ""
        }
        <button class="btn btn-primary btn-sm" id="hip-confirm" type="button">✓ この色を選択</button>
      </div>
    </div>
  `;

  handInkPalette.querySelectorAll(".hip-thick-btn").forEach((b) => {
    b.addEventListener("click", () => actions.setThickness(b.dataset.thick));
  });

  const wells = handInkPalette.querySelector("#hip-wells");
  if (game.inkMode === "preset") {
    for (const ink of INK_PALETTE) {
      const sw = document.createElement("button");
      sw.type = "button";
      sw.className = "hip-well" + (game.selectedInkId === ink.id ? " selected" : "");
      sw.style.background = ink.hex;
      sw.title = ink.name;
      sw.addEventListener("click", () => actions.selectPreset(ink));
      wells.appendChild(sw);
    }
  } else {
    for (const p of BASE_PIGMENTS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "hip-pigment-btn";
      b.innerHTML = `<span style="width:12px;height:12px;border-radius:50%;background:${p.hex};border:1px solid #475569;display:inline-block;"></span>${p.name} +1 (${game.mixCounts[p.key] || 0})`;
      b.addEventListener("click", () => actions.addPigment(p.key));
      wells.appendChild(b);
    }
    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "hip-pigment-btn";
    resetBtn.style.background = "#fee2e2";
    resetBtn.style.color = "#991b1b";
    resetBtn.textContent = "↺ リセット";
    resetBtn.addEventListener("click", () => actions.resetMix());
    wells.appendChild(resetBtn);
  }

  handInkPalette.querySelector("#hip-preset")?.addEventListener("click", () => actions.switchMode("preset"));
  handInkPalette.querySelector("#hip-mix")?.addEventListener("click", () => actions.switchMode("mix"));
  handInkPalette.querySelector("#hip-buy-exact-ink")?.addEventListener("click", () => actions.buyExactCustomInk());
  handInkPalette.querySelector("#hip-confirm")?.addEventListener("click", () => actions.confirmColor());
}

export function renderPanelInkSelectUI({
  panel,
  game,
  studio,
  coatTag,
  totalCoatPasses,
  setHint,
  onRefresh,
  onPurchaseCustomInk,
}) {
  const { o, allowMix, matchPct, currentThickId } = normalizeInkSelectionContext(game);
  const actions = createInkActions({ game, studio, onRefresh, onPurchaseCustomInk });

  setHint(`${coatTag ? coatTag + " " : ""}アームを下ろした状態でインク準備！既製色または混色で「${o.inkName}」を作ろう`);

  panel.innerHTML = `
    <div class="panel-eyebrow">STEP 6 / 8 • 印刷④-1 インクの色選び${allowMix ? "・調合" : ""} ${coatTag}</div>
    <h2>${allowMix ? "特色インクを混ぜて作ろう" : "指定色のインクを選ぼう"} ${coatTag}</h2>
    <p>${coatTag ? `<strong>${coatTag}</strong> 黒ボディに白インクをしっかり発色させるため、インク〜乾燥を${totalCoatPasses}回行います。<br />` : ""}アームを下ろして版を密着させました。${
      allowMix
        ? `指定色 <strong>${o.inkTypeLabel}・${o.inkName}</strong> は既製カラーパレットにない特色のため、<strong>「複数色を混ぜる」</strong>で調合しましょう！`
        : `指定色 <strong>${o.inkTypeLabel}・${o.inkName}</strong> を手元の既製カラーパレットから選びましょう。`
    }</p>

    <div class="card-box">
      ${
        allowMix
          ? `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <button class="btn ${game.inkMode === "preset" ? "btn-primary" : "btn-ghost"}" id="btn-ink-preset" type="button">既製色を取る</button>
          <button class="btn ${game.inkMode === "mix" ? "btn-primary" : "btn-ghost"}" id="btn-ink-mix" type="button">複数色を混ぜる</button>
        </div>
      `
          : ""
      }
      <div id="ink-picker-area"></div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.1);font-size:12px;">
        <span style="display:flex;align-items:center;gap:6px;">目標 <i style="display:inline-block;width:16px;height:16px;border-radius:4px;background:${o.inkColor};border:1px solid #fff;"></i></span>
        <span style="display:flex;align-items:center;gap:6px;">現在 <i id="cur-ink-dot" style="display:inline-block;width:16px;height:16px;border-radius:4px;background:${game.activeInkHex};border:1px solid #fff;"></i></span>
        <strong id="ink-match-pct" style="color:${matchPct >= 82 ? "#86efac" : "#fde68a"}">一致度 ${matchPct}%</strong>
      </div>
      ${
        allowMix && matchPct < 98
          ? `
        <button class="btn btn-uv btn-full" id="btn-buy-exact-ink" type="button" style="margin-top:8px;">
          💰 同じ色の特注インクを購入する（¥${CUSTOM_INK_BUY_COST.toLocaleString()}・一致度100%）
        </button>
      `
          : allowMix && game.customInkPurchased
            ? `<div style="margin-top:6px;font-size:11.5px;color:#86efac;font-weight:700;">✓ 特注インク購入済み（一致度100%）</div>`
            : ""
      }
    </div>

    ${
      o.inkType === "oil"
        ? `
      <div class="card-box">
        <div style="font-size:12px;font-weight:700;color:#fde68a;margin-bottom:6px;">
          油性インクの厚塗り度設定（生地：${o.thicknessLabel}）
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;" id="oil-thick-btns">
          ${OIL_THICKNESS_OPTIONS.map(
            (opt) => `
            <button class="btn ${currentThickId === opt.id ? "btn-primary" : "btn-ghost"} btn-sm" data-oil-thick="${opt.id}" type="button" style="line-height:1.3;padding:6px 4px;">
              <strong>${opt.label.split("（")[0]}</strong><br /><span style="font-size:10px;opacity:0.85;">${opt.fabricHint}</span>
            </button>
          `
          ).join("")}
        </div>
      </div>
    `
        : ""
    }

    <button class="btn btn-primary btn-full" id="btn-ink-to-stir">この色でヘラ練り（混ぜる）へ進む</button>
  `;

  panel.querySelectorAll("[data-oil-thick]").forEach((b) => {
    b.addEventListener("click", () => actions.setThickness(b.dataset.oilThick));
  });

  const area = panel.querySelector("#ink-picker-area");
  if (game.inkMode === "preset") {
    area.innerHTML = `<div class="swatch-row" id="swatch-row"></div><div id="ink-chosen-label" style="font-size:12px;color:#e5e7eb;margin-top:6px;"></div>`;
    const row = area.querySelector("#swatch-row");
    const lbl = area.querySelector("#ink-chosen-label");
    for (const ink of INK_PALETTE) {
      const sw = document.createElement("button");
      sw.type = "button";
      sw.className = "swatch" + (game.selectedInkId === ink.id ? " selected" : "");
      sw.style.background = ink.hex;
      sw.title = ink.name;
      sw.addEventListener("click", () => actions.selectPreset(ink));
      row.appendChild(sw);
    }
    const cur = INK_PALETTE.find((i) => i.id === game.selectedInkId) || INK_PALETTE[0];
    lbl.textContent = `選択中: ${o.inkTypeLabel}・${cur.name}`;
  } else {
    area.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:6px;" id="mix-btns"></div>
      <button class="btn btn-ghost btn-sm" id="btn-mix-reset" type="button" style="margin-top:6px;">調合をリセット</button>
    `;
    const wrap = area.querySelector("#mix-btns");
    for (const p of BASE_PIGMENTS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn-ghost btn-sm";
      b.innerHTML = `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${p.hex};margin-right:4px;border:1px solid rgba(255,255,255,0.5);"></span>${p.name} +1 (${game.mixCounts[p.key] || 0})`;
      b.addEventListener("click", () => actions.addPigment(p.key));
      wrap.appendChild(b);
    }
    area.querySelector("#btn-mix-reset")?.addEventListener("click", () => actions.resetMix());
  }

  panel.querySelector("#btn-ink-preset")?.addEventListener("click", () => actions.switchMode("preset"));
  panel.querySelector("#btn-ink-mix")?.addEventListener("click", () => actions.switchMode("mix"));
  panel.querySelector("#btn-buy-exact-ink")?.addEventListener("click", () => actions.buyExactCustomInk());
  panel.querySelector("#btn-ink-to-stir")?.addEventListener("click", () => actions.confirmColor());
}
