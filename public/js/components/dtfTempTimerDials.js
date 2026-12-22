/**
 * Centered Rotary Temperature Knob + Clock-Style Timer Dial UI for DTF Cure Oven & Heat Press.
 * Supports smooth pointer-drag rotation for both temperature (°C) and time (sec).
 */

import { uiIcon } from "./icons.js";

const DTF_DIAL_CX = 96;
const DTF_DIAL_CY = 96;
const DTF_DIAL_R_ARC = 68;

// Temperature knob sweeps 270 degrees: -225 deg (bottom-left) to +45 deg (bottom-right)
const DTF_TEMP_START_DEG = -225;
const DTF_TEMP_SWEEP_DEG = 270;

function dtfDegToRad(deg) {
  return (deg * Math.PI) / 180;
}

function dtfPolar(r, rad) {
  return { x: DTF_DIAL_CX + r * Math.cos(rad), y: DTF_DIAL_CY + r * Math.sin(rad) };
}

function dtfArcPath(startRad, endRad, r = DTF_DIAL_R_ARC) {
  if (endRad <= startRad + 0.001) return "";
  const sweep = endRad - startRad;
  if (sweep >= Math.PI * 2 - 0.01) {
    const p0 = dtfPolar(r, -Math.PI / 2);
    const p1 = dtfPolar(r, Math.PI / 2);
    return `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${r} ${r} 0 1 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 1 1 ${p0.x.toFixed(2)} ${p0.y.toFixed(2)}`;
  }
  const p0 = dtfPolar(r, startRad);
  const p1 = dtfPolar(r, endRad);
  const large = sweep > Math.PI ? 1 : 0;
  return `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
}

export function createDtfTempTimerDials({ onTempChange, onSecChange, onOutsideDismiss }) {
  let rootEl = null;
  let cfg = null;
  let draggingKind = null; // "temp" | "sec" | null
  let tempSvg = null;
  let secSvg = null;
  let outsideHandler = null;

  function detachOutsideListener() {
    if (outsideHandler && typeof document !== "undefined") {
      document.removeEventListener("pointerdown", outsideHandler, true);
      outsideHandler = null;
    }
  }

  function attachOutsideListener() {
    detachOutsideListener();
    if (typeof document === "undefined" || !cfg?.dismissOnOutsideClick) return;
    outsideHandler = (e) => {
      if (!rootEl || rootEl.classList.contains("hidden")) return;
      if (rootEl.contains(e.target)) return;
      // Ignore clicks on the reopen button or bottom HUD action buttons so clicks aren't swallowed by re-render
      if (e.target?.closest?.('[data-ng="press-dials-open"]') || e.target?.closest?.("#dtf-noguide-hud")) return;
      hide();
      onOutsideDismiss?.();
    };
    document.addEventListener("pointerdown", outsideHandler, true);
  }

  function ensureRoot() {
    if (typeof document === "undefined" || !document.body) return null;
    if (rootEl && document.body.contains(rootEl)) return rootEl;
    rootEl = document.getElementById("dtf-dial-overlay");
    if (!rootEl) {
      rootEl = document.createElement("div");
      rootEl.id = "dtf-dial-overlay";
      rootEl.className = "dtf-dial-overlay hidden";
      rootEl.setAttribute("aria-live", "polite");
      document.body.appendChild(rootEl);
    }
    return rootEl;
  }

  function buildMarkup() {
    const el = ensureRoot();
    if (!el || tempSvg) return;
    el.innerHTML = `
      <div class="dtf-dial-header">
        <span class="dtf-dial-stage-badge" id="dtf-dial-stage-badge">🔥 STEP 5 • キュアオーブン設定</span>
        <span class="dtf-dial-stage-sub" id="dtf-dial-stage-sub">つまみを回して温度・秒数を調整</span>
      </div>
      <div class="dtf-dial-row">
      <div class="dtf-dial-card">
        <div class="dtf-dial-title" id="dtf-dial-temp-title">🌡 温度つまみ</div>
        <svg class="dtf-dial-svg" id="dtf-dial-temp-svg" viewBox="0 0 192 192" role="slider" aria-label="温度つまみ">
          <defs>
            <radialGradient id="dtfKnobMetal" cx="38%" cy="32%" r="70%">
              <stop offset="0%" stop-color="#64748b" />
              <stop offset="55%" stop-color="#1e293b" />
              <stop offset="100%" stop-color="#0f172a" />
            </radialGradient>
          </defs>
          <circle cx="${DTF_DIAL_CX}" cy="${DTF_DIAL_CY}" r="88" fill="#0f172a" stroke="#475569" stroke-width="4" />
          <g id="dtf-temp-ticks"></g>
          <path id="dtf-temp-track" d="${dtfArcPath(dtfDegToRad(DTF_TEMP_START_DEG), dtfDegToRad(DTF_TEMP_START_DEG + DTF_TEMP_SWEEP_DEG))}" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="10" stroke-linecap="round" />
          <path id="dtf-temp-rec" d="" fill="none" stroke="rgba(74,222,128,0.55)" stroke-width="10" stroke-linecap="round" />
          <path id="dtf-temp-danger" d="" fill="none" stroke="rgba(239,68,68,0.65)" stroke-width="10" stroke-linecap="round" />
          <path id="dtf-temp-val" d="" fill="none" stroke="#f97316" stroke-width="8" stroke-linecap="round" />
          <circle cx="${DTF_DIAL_CX}" cy="${DTF_DIAL_CY}" r="42" fill="url(#dtfKnobMetal)" stroke="#94a3b8" stroke-width="2.5" />
          <circle cx="${DTF_DIAL_CX}" cy="${DTF_DIAL_CY}" r="35" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1.2" stroke-dasharray="4 4" />
          <line id="dtf-temp-pointer" x1="${DTF_DIAL_CX}" y1="${DTF_DIAL_CY}" x2="${DTF_DIAL_CX}" y2="${DTF_DIAL_CY - 32}" stroke="#fde047" stroke-width="4.5" stroke-linecap="round" />
          <circle id="dtf-temp-dot" cx="${DTF_DIAL_CX}" cy="${DTF_DIAL_CY - 68}" r="9.5" fill="#f97316" stroke="#fff7ed" stroke-width="2.5" />
          <text id="dtf-temp-readout" x="${DTF_DIAL_CX}" y="${DTF_DIAL_CY + 64}" text-anchor="middle" fill="#fed7aa" font-size="20" font-weight="900">130℃</text>
        </svg>
        <div class="dtf-dial-hint" id="dtf-dial-temp-hint">ドラッグで温度を回す</div>
      </div>

      <div class="dtf-dial-card">
        <div class="dtf-dial-title" id="dtf-dial-sec-title">${uiIcon("timer", 14)} タイマー</div>
        <svg class="dtf-dial-svg" id="dtf-dial-sec-svg" viewBox="0 0 192 192" role="slider" aria-label="タイマー">
          <circle cx="${DTF_DIAL_CX}" cy="${DTF_DIAL_CY}" r="88" fill="#0f172a" stroke="#475569" stroke-width="4" />
          <circle cx="${DTF_DIAL_CX}" cy="${DTF_DIAL_CY}" r="80" fill="#1e293b" stroke="rgba(255,255,255,0.08)" stroke-width="1.2" />
          <g id="dtf-sec-ticks"></g>
          <path id="dtf-sec-rec" d="" fill="none" stroke="rgba(74,222,128,0.55)" stroke-width="10" stroke-linecap="round" />
          <path id="dtf-sec-val" d="" fill="none" stroke="#38bdf8" stroke-width="8" stroke-linecap="round" />
          <line id="dtf-sec-hand" x1="${DTF_DIAL_CX}" y1="${DTF_DIAL_CY}" x2="${DTF_DIAL_CX}" y2="${DTF_DIAL_CY - 62}" stroke="#7dd3fc" stroke-width="4" stroke-linecap="round" />
          <circle cx="${DTF_DIAL_CX}" cy="${DTF_DIAL_CY}" r="6" fill="#f8fafc" stroke="#0f172a" stroke-width="2" />
          <circle id="dtf-sec-knob" cx="${DTF_DIAL_CX}" cy="${DTF_DIAL_CY - 68}" r="9.5" fill="#38bdf8" stroke="#f0f9ff" stroke-width="2.5" />
          <rect x="${DTF_DIAL_CX - 34}" y="${DTF_DIAL_CY + 10}" width="68" height="26" rx="8" fill="rgba(15,23,42,0.88)" stroke="rgba(148,163,184,0.35)" stroke-width="1" />
          <text id="dtf-sec-readout" x="${DTF_DIAL_CX}" y="${DTF_DIAL_CY + 29}" text-anchor="middle" fill="#bae6fd" font-size="18" font-weight="900">75秒</text>
        </svg>
        <div class="dtf-dial-hint" id="dtf-dial-sec-hint">ドラッグで秒数を設定</div>
      </div>
      </div>
    `;

    tempSvg = el.querySelector("#dtf-dial-temp-svg");
    secSvg = el.querySelector("#dtf-dial-sec-svg");

    const bindDrag = (svg, kind) => {
      const apply = (e) => {
        if (!cfg) return;
        const rect = svg.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 192;
        const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 192;
        if (kind === "temp") {
          let deg = (Math.atan2(y - DTF_DIAL_CY, x - DTF_DIAL_CX) * 180) / Math.PI;
          let rel = deg - DTF_TEMP_START_DEG;
          while (rel < 0) rel += 360;
          while (rel >= 360) rel -= 360;
          if (rel > DTF_TEMP_SWEEP_DEG) {
            rel = rel > DTF_TEMP_SWEEP_DEG + (360 - DTF_TEMP_SWEEP_DEG) / 2 ? 0 : DTF_TEMP_SWEEP_DEG;
          }
          const frac = Math.max(0, Math.min(1, rel / DTF_TEMP_SWEEP_DEG));
          const raw = cfg.tempMin + frac * (cfg.tempMax - cfg.tempMin);
          const snapped = Math.round(raw / cfg.tempStep) * cfg.tempStep;
          const next = Math.max(cfg.tempMin, Math.min(cfg.tempMax, snapped));
          if (next !== cfg.temp) {
            cfg.temp = next;
            redraw();
            onTempChange?.(next);
          }
        } else {
          let angle = Math.atan2(y - DTF_DIAL_CY, x - DTF_DIAL_CX) + Math.PI / 2;
          if (angle < 0) angle += Math.PI * 2;
          const frac = Math.max(0, Math.min(1, angle / (Math.PI * 2)));
          const raw = cfg.secMin + frac * (cfg.secMax - cfg.secMin);
          const snapped = Math.round(raw / cfg.secStep) * cfg.secStep;
          const next = Math.max(cfg.secMin, Math.min(cfg.secMax, snapped));
          if (next !== cfg.sec) {
            cfg.sec = next;
            redraw();
            onSecChange?.(next);
          }
        }
      };

      svg.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        draggingKind = kind;
        svg.setPointerCapture?.(e.pointerId);
        apply(e);
      });
      svg.addEventListener("pointermove", (e) => {
        if (draggingKind !== kind) return;
        e.preventDefault();
        e.stopPropagation();
        apply(e);
      });
      const end = (e) => {
        if (draggingKind === kind) {
          draggingKind = null;
          svg.releasePointerCapture?.(e.pointerId);
        }
      };
      svg.addEventListener("pointerup", end);
      svg.addEventListener("pointercancel", end);
    };

    bindDrag(tempSvg, "temp");
    bindDrag(secSvg, "sec");
  }

  function redraw() {
    if (!rootEl || !cfg) return;

    const isPress = cfg.mode === "press";
    rootEl.classList.toggle("is-press", isPress);
    rootEl.classList.toggle("is-cure", !isPress);
    rootEl.classList.toggle("has-right-preview", Boolean(cfg.hasRightPreview));
    const badgeEl = rootEl.querySelector("#dtf-dial-stage-badge");
    const subEl = rootEl.querySelector("#dtf-dial-stage-sub");
    const tempTitleEl = rootEl.querySelector("#dtf-dial-temp-title");
    const secTitleEl = rootEl.querySelector("#dtf-dial-sec-title");
    if (badgeEl) badgeEl.textContent = isPress ? "⬇ STEP 6 • ヒートプレス設定" : "🔥 STEP 5 • キュアオーブン設定";
    if (subEl) subEl.textContent = isPress ? "熱圧着の温度・秒数を設定" : "パウダー溶融の温度・秒数を設定";
    if (tempTitleEl) tempTitleEl.textContent = isPress ? "🌡 プレス温度" : "🌡 オーブン温度";
    if (secTitleEl) secTitleEl.innerHTML = isPress ? `${uiIcon("timer", 14)} 圧着タイマー` : `${uiIcon("timer", 14)} 加熱タイマー`;

    // --- 1. Temperature Knob ---
    const tFrac = (cfg.temp - cfg.tempMin) / Math.max(1, cfg.tempMax - cfg.tempMin);
    const tStartRad = dtfDegToRad(DTF_TEMP_START_DEG);
    const tRad = dtfDegToRad(DTF_TEMP_START_DEG + tFrac * DTF_TEMP_SWEEP_DEG);
    const tKnob = dtfPolar(DTF_DIAL_R_ARC, tRad);
    const tPtr = dtfPolar(33, tRad);

    const tTicksEl = rootEl.querySelector("#dtf-temp-ticks");
    const tTickCount = Math.round((cfg.tempMax - cfg.tempMin) / cfg.tempStep);
    const tTicks = [];
    for (let i = 0; i <= tTickCount; i++) {
      const f = i / Math.max(1, tTickCount);
      const a = dtfDegToRad(DTF_TEMP_START_DEG + f * DTF_TEMP_SWEEP_DEG);
      const isMajor = i === 0 || i === tTickCount || i % 3 === 0;
      const p0 = dtfPolar(isMajor ? 75 : 78, a);
      const p1 = dtfPolar(83, a);
      tTicks.push(
        `<line x1="${p0.x.toFixed(1)}" y1="${p0.y.toFixed(1)}" x2="${p1.x.toFixed(1)}" y2="${p1.y.toFixed(1)}" stroke="${isMajor ? "#e2e8f0" : "rgba(148,163,184,0.45)"}" stroke-width="${isMajor ? 2 : 1.1}" stroke-linecap="round" />`
      );
    }
    tTicksEl.innerHTML = tTicks.join("");

    const tRecEl = rootEl.querySelector("#dtf-temp-rec");
    if (!cfg.artisanMode && typeof cfg.recTemp === "number") {
      const r0 = Math.max(0, (cfg.recTemp - cfg.tempTol - cfg.tempMin) / (cfg.tempMax - cfg.tempMin));
      const r1 = Math.min(1, (cfg.recTemp + cfg.tempTol - cfg.tempMin) / (cfg.tempMax - cfg.tempMin));
      tRecEl.setAttribute("d", dtfArcPath(dtfDegToRad(DTF_TEMP_START_DEG + r0 * DTF_TEMP_SWEEP_DEG), dtfDegToRad(DTF_TEMP_START_DEG + r1 * DTF_TEMP_SWEEP_DEG)));
    } else {
      tRecEl.setAttribute("d", "");
    }

    const tDangerEl = rootEl.querySelector("#dtf-temp-danger");
    if (typeof cfg.dangerTemp === "number" && cfg.dangerTemp <= cfg.tempMax) {
      const d0 = Math.max(0, (cfg.dangerTemp - cfg.tempMin) / (cfg.tempMax - cfg.tempMin));
      tDangerEl.setAttribute("d", dtfArcPath(dtfDegToRad(DTF_TEMP_START_DEG + d0 * DTF_TEMP_SWEEP_DEG), dtfDegToRad(DTF_TEMP_START_DEG + DTF_TEMP_SWEEP_DEG)));
    } else {
      tDangerEl.setAttribute("d", "");
    }

    const isHotDanger = typeof cfg.dangerTemp === "number" && cfg.temp >= cfg.dangerTemp;
    const tValEl = rootEl.querySelector("#dtf-temp-val");
    tValEl.setAttribute("d", dtfArcPath(tStartRad, tRad));
    tValEl.setAttribute("stroke", isHotDanger ? "#ef4444" : "#f97316");

    const tPtrEl = rootEl.querySelector("#dtf-temp-pointer");
    tPtrEl.setAttribute("x2", tPtr.x.toFixed(1));
    tPtrEl.setAttribute("y2", tPtr.y.toFixed(1));

    const tDotEl = rootEl.querySelector("#dtf-temp-dot");
    tDotEl.setAttribute("cx", tKnob.x.toFixed(1));
    tDotEl.setAttribute("cy", tKnob.y.toFixed(1));
    tDotEl.setAttribute("fill", isHotDanger ? "#ef4444" : "#f97316");

    const tReadEl = rootEl.querySelector("#dtf-temp-readout");
    tReadEl.textContent = `${cfg.temp}℃`;
    tReadEl.setAttribute("fill", isHotDanger ? "#fca5a5" : "#fed7aa");
    rootEl.querySelector("#dtf-dial-temp-hint").textContent = cfg.artisanMode
      ? `${cfg.tempMin}〜${cfg.tempMax}℃（ドラッグ回転）`
      : isHotDanger
        ? `⚠ ${cfg.dangerTemp}℃以上で昇華ブリード！`
        : `推奨 ${cfg.recTemp}℃前後（${cfg.tempMin}〜${cfg.tempMax}℃）`;

    // --- 2. Clock Timer Dial ---
    const sFrac = (cfg.sec - cfg.secMin) / Math.max(1, cfg.secMax - cfg.secMin);
    const sStartRad = -Math.PI / 2;
    const sRad = sStartRad + sFrac * Math.PI * 2;
    const sKnob = dtfPolar(DTF_DIAL_R_ARC, sRad);
    const sHand = dtfPolar(56, sRad);

    const sTicksEl = rootEl.querySelector("#dtf-sec-ticks");
    const sTicks = [];
    for (let i = 0; i < 12; i++) {
      const a = -Math.PI / 2 + (i / 12) * Math.PI * 2;
      const isMajor = i % 3 === 0;
      const p0 = dtfPolar(isMajor ? 70 : 74, a);
      const p1 = dtfPolar(79, a);
      sTicks.push(
        `<line x1="${p0.x.toFixed(1)}" y1="${p0.y.toFixed(1)}" x2="${p1.x.toFixed(1)}" y2="${p1.y.toFixed(1)}" stroke="${isMajor ? "#e2e8f0" : "rgba(148,163,184,0.45)"}" stroke-width="${isMajor ? 2 : 1.2}" stroke-linecap="round" />`
      );
    }
    sTicksEl.innerHTML = sTicks.join("");

    const sRecEl = rootEl.querySelector("#dtf-sec-rec");
    if (!cfg.artisanMode && typeof cfg.recSec === "number") {
      const r0 = Math.max(0, (cfg.recSec - cfg.secTol - cfg.secMin) / (cfg.secMax - cfg.secMin));
      const r1 = Math.min(1, (cfg.recSec + cfg.secTol - cfg.secMin) / (cfg.secMax - cfg.secMin));
      sRecEl.setAttribute("d", dtfArcPath(sStartRad + r0 * Math.PI * 2, sStartRad + r1 * Math.PI * 2));
    } else {
      sRecEl.setAttribute("d", "");
    }

    rootEl.querySelector("#dtf-sec-val").setAttribute("d", dtfArcPath(sStartRad, sRad));
    const sHandEl = rootEl.querySelector("#dtf-sec-hand");
    sHandEl.setAttribute("x2", sHand.x.toFixed(1));
    sHandEl.setAttribute("y2", sHand.y.toFixed(1));
    const sKnobEl = rootEl.querySelector("#dtf-sec-knob");
    sKnobEl.setAttribute("cx", sKnob.x.toFixed(1));
    sKnobEl.setAttribute("cy", sKnob.y.toFixed(1));
    rootEl.querySelector("#dtf-sec-readout").textContent = `${cfg.sec}秒`;
    rootEl.querySelector("#dtf-dial-sec-hint").textContent = cfg.artisanMode
      ? `${cfg.secMin}〜${cfg.secMax}秒（ドラッグ回転）`
      : `推奨 ${cfg.recSec}秒前後（${cfg.secMin}〜${cfg.secMax}秒）`;
  }

  function show(nextCfg) {
    buildMarkup();
    if (!rootEl) return;
    cfg = { ...nextCfg };
    redraw();
    rootEl.classList.remove("hidden");
    attachOutsideListener();
  }

  function hide() {
    draggingKind = null;
    detachOutsideListener();
    if (rootEl) rootEl.classList.add("hidden");
  }

  return { show, hide };
}
