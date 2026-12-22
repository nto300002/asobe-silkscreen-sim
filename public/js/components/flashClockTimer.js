/**
 * Interactive Analog Clock-Style Rotary Timer UI for the Stand Flash Dryer.
 * Supports pointer-drag rotation around the 30-second dial and live countdown rendering.
 */

import { uiIcon } from "./icons.js";

const CX = 110;
const CY = 110;
const R_ARC = 76;
const R_KNOB = 76;
const MAX_SEC = 30;
const MIN_SEC = 5;

function secToAngleRad(sec) {
  const clamped = Math.max(0, Math.min(MAX_SEC, sec));
  return (clamped / MAX_SEC) * Math.PI * 2 - Math.PI / 2;
}

function polarToXY(r, angleRad) {
  return {
    x: CX + r * Math.cos(angleRad),
    y: CY + r * Math.sin(angleRad),
  };
}

function buildArcPath(startSec, endSec, r = R_ARC) {
  const s = Math.max(0, Math.min(MAX_SEC, startSec));
  const e = Math.max(0, Math.min(MAX_SEC, endSec));
  if (e <= s) return "";
  if (e - s >= MAX_SEC - 0.01) {
    // Full circle as two semicircles
    const top = polarToXY(r, -Math.PI / 2);
    const bot = polarToXY(r, Math.PI / 2);
    return `M ${top.x.toFixed(2)} ${top.y.toFixed(2)} A ${r} ${r} 0 1 1 ${bot.x.toFixed(2)} ${bot.y.toFixed(2)} A ${r} ${r} 0 1 1 ${top.x.toFixed(2)} ${top.y.toFixed(2)}`;
  }
  const a0 = secToAngleRad(s);
  const a1 = secToAngleRad(e);
  const p0 = polarToXY(r, a0);
  const p1 = polarToXY(r, a1);
  const largeArc = e - s > MAX_SEC / 2 ? 1 : 0;
  return `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
}

export function createFlashClockTimer(containerEl, { onSetSec }) {
  if (!containerEl) {
    return { update() {}, hide() {} };
  }

  // Build static SVG shell once
  const ticks = [];
  for (let i = 0; i < MAX_SEC; i++) {
    const a = secToAngleRad(i);
    const isMajor = i % 5 === 0;
    const pOut = polarToXY(92, a);
    const pIn = polarToXY(isMajor ? 81 : 86, a);
    ticks.push(
      `<line x1="${pIn.x.toFixed(1)}" y1="${pIn.y.toFixed(1)}" x2="${pOut.x.toFixed(1)}" y2="${pOut.y.toFixed(1)}" stroke="${isMajor ? "#e2e8f0" : "rgba(148,163,184,0.45)"}" stroke-width="${isMajor ? 2.4 : 1.3}" stroke-linecap="round" />`
    );
    if (isMajor) {
      const pLbl = polarToXY(64, a);
      const numLabel = i === 0 ? "30" : String(i);
      ticks.push(
        `<text x="${pLbl.x.toFixed(1)}" y="${pLbl.y.toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="#cbd5e1" font-size="11" font-weight="800">${numLabel}</text>`
      );
    }
  }

  containerEl.innerHTML = `
    <div class="fct-title">${uiIcon("timer", 14)} フラッシュタイマー</div>
    <svg class="fct-svg" viewBox="0 0 220 220" role="slider" aria-label="フラッシュ乾燥タイマー" aria-valuemin="5" aria-valuemax="30" aria-valuenow="15">
      <circle cx="${CX}" cy="${CY}" r="102" fill="#0f172a" stroke="#475569" stroke-width="5" />
      <circle cx="${CX}" cy="${CY}" r="94" fill="#1e293b" stroke="rgba(255,255,255,0.08)" stroke-width="1.5" />
      ${ticks.join("")}
      <path class="fct-rec-arc" d="" fill="none" stroke="rgba(74,222,128,0.55)" stroke-width="11" stroke-linecap="round" />
      <path class="fct-val-arc" d="" fill="none" stroke="#f59e0b" stroke-width="9" stroke-linecap="round" />
      <line class="fct-hand" x1="${CX}" y1="${CY}" x2="${CX}" y2="34" stroke="#fde047" stroke-width="4" stroke-linecap="round" />
      <circle cx="${CX}" cy="${CY}" r="7" fill="#f8fafc" stroke="#0f172a" stroke-width="2" />
      <circle class="fct-knob" cx="${CX}" cy="34" r="12" fill="#f59e0b" stroke="#fffbeb" stroke-width="3" />
      <text class="fct-readout" x="${CX}" y="${CY + 30}" text-anchor="middle" fill="#fef08a" font-size="22" font-weight="900">15秒</text>
    </svg>
    <div class="fct-hint">つまみをドラッグして秒数を設定（5〜30秒）</div>
  `;

  const svg = containerEl.querySelector(".fct-svg");
  const recArc = containerEl.querySelector(".fct-rec-arc");
  const valArc = containerEl.querySelector(".fct-val-arc");
  const hand = containerEl.querySelector(".fct-hand");
  const knob = containerEl.querySelector(".fct-knob");
  const readout = containerEl.querySelector(".fct-readout");
  const hint = containerEl.querySelector(".fct-hint");

  let dragging = false;
  let interactive = true;
  let lastSec = 15;

  function pointerToSec(clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * 220;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * 220;
    let angle = Math.atan2(y - CY, x - CX) + Math.PI / 2;
    if (angle < 0) angle += Math.PI * 2;
    const raw = Math.round((angle / (Math.PI * 2)) * MAX_SEC);
    // 0 (12 o'clock) maps smoothly to 30s when approaching from right/left top, else clamp to [5, 30]
    if (raw === 0) return MAX_SEC;
    if (raw < MIN_SEC) return raw <= 2 && lastSec >= 24 ? MAX_SEC : MIN_SEC;
    return Math.max(MIN_SEC, Math.min(MAX_SEC, raw));
  }

  function applyPointer(e) {
    if (!interactive) return;
    const sec = pointerToSec(e.clientX, e.clientY);
    if (sec !== lastSec) {
      lastSec = sec;
      onSetSec(sec);
    }
  }

  svg.addEventListener("pointerdown", (e) => {
    if (!interactive) return;
    e.preventDefault();
    dragging = true;
    try {
      svg.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore synthetic events
    }
    applyPointer(e);
  });
  svg.addEventListener("pointermove", (e) => {
    if (!dragging || !interactive) return;
    e.preventDefault();
    applyPointer(e);
  });
  const endDrag = () => {
    dragging = false;
  };
  svg.addEventListener("pointerup", endDrag);
  svg.addEventListener("pointercancel", endDrag);

  function update({ visible, sec, remSec, running, recSec, showRec, guideVisible }) {
    if (!visible) {
      containerEl.classList.add("hidden");
      dragging = false;
      return;
    }
    containerEl.classList.remove("hidden");
    containerEl.classList.toggle("guide-open", Boolean(guideVisible));
    interactive = !running;
    const displaySec = running ? Math.max(0, Number(remSec) || 0) : Math.max(MIN_SEC, Math.min(MAX_SEC, Number(sec) || 15));
    lastSec = running ? displaySec : Math.round(displaySec);

    const a = secToAngleRad(displaySec);
    const tip = polarToXY(R_KNOB, a);
    if (hand) {
      hand.setAttribute("x2", tip.x.toFixed(1));
      hand.setAttribute("y2", tip.y.toFixed(1));
      hand.setAttribute("stroke", running ? "#fb923c" : "#fde047");
    }
    if (knob) {
      knob.setAttribute("cx", tip.x.toFixed(1));
      knob.setAttribute("cy", tip.y.toFixed(1));
      knob.setAttribute("fill", running ? "#ef4444" : "#f59e0b");
      knob.style.cursor = running ? "default" : "grab";
    }
    if (valArc) {
      valArc.setAttribute("d", buildArcPath(0, displaySec));
      valArc.setAttribute("stroke", running ? "#fb923c" : "#f59e0b");
    }
    if (recArc) {
      if (showRec && !running && Number.isFinite(recSec)) {
        recArc.setAttribute("d", buildArcPath(Math.max(MIN_SEC, recSec - 2), Math.min(MAX_SEC, recSec + 2), 84));
      } else {
        recArc.setAttribute("d", "");
      }
    }
    if (readout) {
      readout.textContent = running ? `${Math.ceil(displaySec)}秒` : `${Math.round(displaySec)}秒`;
      readout.setAttribute("fill", running ? "#fdba74" : "#fef08a");
    }
    if (hint) {
      hint.innerHTML = running
        ? `${uiIcon("sun", 13)} フラッシュ乾燥中… カウントダウン中`
        : showRec && Number.isFinite(recSec)
          ? `ドラッグで回す（緑ゾーン目安：${recSec}秒）`
          : "つまみをドラッグして秒数を設定（5〜30秒）";
    }
    svg.setAttribute("aria-valuenow", String(Math.round(displaySec)));
    svg.style.cursor = running ? "default" : dragging ? "grabbing" : "grab";
  }

  function hide() {
    dragging = false;
    containerEl.classList.add("hidden");
  }

  return { update, hide };
}
