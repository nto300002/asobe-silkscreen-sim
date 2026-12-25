/**
 * Reusable Bottom Progress Gauge Component
 *
 * Mounts into any container element (e.g. #scrape-ink-hud) and provides a
 * declarative show / update / hide API for any stage progress or remaining meter.
 *
 * Usage:
 *   const gauge = createBottomProgressGauge(document.getElementById("scrape-ink-hud"));
 *   gauge.show({
 *     label: "🧽 版の拭き洗い（濡れ雑巾でドラッグ）",
 *     value: 45,
 *     max: 100,
 *     target: 90,
 *     valueText: "進捗 45%",
 *   });
 *   gauge.hide();
 */
export function createBottomProgressGauge(rootEl) {
  let labelEl = null;
  let valueEl = null;
  let barEl = null;
  let targetEl = null;
  let subEl = null;
  let mounted = false;
  let idleTimer = null;
  let lastValue = null;
  let lastLabel = null;

  function clearIdleTimer() {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  }

  function ensureMounted() {
    if (mounted || !rootEl) return;
    rootEl.innerHTML = `
      <div class="meter-label" style="margin-bottom:5px;gap:10px;">
        <span data-bpg="label"></span>
        <strong data-bpg="value" style="color:#fde047;white-space:nowrap;"></strong>
      </div>
      <div class="meter-track" style="position:relative;height:12px;background:rgba(15,23,42,0.85);border:1px solid rgba(255,255,255,0.18);overflow:visible;">
        <div class="meter-fill" data-bpg="bar" style="width:0%;height:100%;border-radius:inherit;transition:width 0.12s ease;"></div>
        <div data-bpg="target" style="display:none;position:absolute;top:-3px;bottom:-3px;width:2px;background:#4ade80;box-shadow:0 0 8px rgba(74,222,128,0.85);pointer-events:none;"></div>
      </div>
      <div data-bpg="sub" style="display:none;margin-top:4px;font-size:11px;color:#cbd5e1;text-align:right;"></div>
    `;
    labelEl = rootEl.querySelector('[data-bpg="label"]');
    valueEl = rootEl.querySelector('[data-bpg="value"]');
    barEl = rootEl.querySelector('[data-bpg="bar"]');
    targetEl = rootEl.querySelector('[data-bpg="target"]');
    subEl = rootEl.querySelector('[data-bpg="sub"]');
    mounted = true;
  }

  function show({
    label = "",
    value = 0,
    max = 100,
    target = null,
    valueText = null,
    subtext = "",
    gradient = "linear-gradient(90deg, #38bdf8, #4ade80)",
    valueColor = null,
    idleFadeMs = 0,
  } = {}) {
    if (!rootEl) return;
    ensureMounted();
    const safeMax = max > 0 ? max : 100;
    const pct = Math.max(0, Math.min(100, (value / safeMax) * 100));
    const reached = target !== null ? value >= target : pct >= 100;
    const wasHidden = rootEl.classList.contains("hidden");
    const changed = wasHidden || value !== lastValue || label !== lastLabel;

    if (labelEl) labelEl.textContent = label;
    if (valueEl) {
      valueEl.textContent = valueText ?? `${Math.round(pct)}%`;
      valueEl.style.color = valueColor ?? (reached ? "#4ade80" : "#fde047");
    }
    if (barEl) {
      barEl.style.width = `${pct}%`;
      barEl.style.background = reached ? "linear-gradient(90deg, #22c55e, #4ade80)" : gradient;
    }
    if (targetEl) {
      if (target !== null && target > 0 && target < safeMax) {
        targetEl.style.display = "block";
        targetEl.style.left = `${(target / safeMax) * 100}%`;
      } else {
        targetEl.style.display = "none";
      }
    }
    if (subEl) {
      if (subtext) {
        subEl.style.display = "block";
        subEl.textContent = subtext;
      } else {
        subEl.style.display = "none";
      }
    }
    rootEl.classList.remove("hidden");

    if (idleFadeMs > 0) {
      if (changed) {
        lastValue = value;
        lastLabel = label;
        rootEl.classList.remove("is-idle-faded");
        clearIdleTimer();
        idleTimer = setTimeout(() => {
          idleTimer = null;
          rootEl?.classList.add("is-idle-faded");
        }, idleFadeMs);
      }
    } else {
      clearIdleTimer();
      rootEl.classList.remove("is-idle-faded");
      lastValue = value;
      lastLabel = label;
    }
  }

  function hide() {
    if (!rootEl) return;
    clearIdleTimer();
    lastValue = null;
    lastLabel = null;
    rootEl.classList.remove("is-idle-faded");
    rootEl.classList.add("hidden");
  }

  return { show, hide };
}
