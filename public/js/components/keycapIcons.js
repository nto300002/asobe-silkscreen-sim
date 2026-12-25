/**
 * 3D Mechanical Keyboard Keycap Icon Component & Automatic Shortcut Enhancer.
 * Renders crisp, sculpted 3D trapezoidal keycap SVG badges for every UI button
 * and HUD hint that has a keyboard shortcut assigned (H, T, Enter, Space, 1-5, F, O, Esc, arrows, WASD).
 */

const KEY_SPECS = {
  H: { label: "H", w: 26, canonical: "h" },
  T: { label: "T", w: 26, canonical: "t" },
  F: { label: "F", w: 26, canonical: "f" },
  O: { label: "O", w: 26, canonical: "o" },
  R: { label: "R", w: 26, canonical: "r" },
  A: { label: "A", w: 24, canonical: "a" },
  D: { label: "D", w: 24, canonical: "d" },
  W: { label: "W", w: 24, canonical: "w" },
  S: { label: "S", w: 24, canonical: "s" },
  "1": { label: "1", w: 24, canonical: "1" },
  "2": { label: "2", w: 24, canonical: "2" },
  "3": { label: "3", w: 24, canonical: "3" },
  "4": { label: "4", w: 24, canonical: "4" },
  "5": { label: "5", w: 24, canonical: "5" },
  "←": { label: "←", w: 24, canonical: "arrowleft" },
  "→": { label: "→", w: 24, canonical: "arrowright" },
  "↑": { label: "↑", w: 24, canonical: "arrowup" },
  "↓": { label: "↓", w: 24, canonical: "arrowdown" },
  "?": { label: "?", w: 24, canonical: "?" },
  Esc: { label: "Esc", w: 34, canonical: "escape", fontSize: 10 },
  Enter: { label: "Enter ↵", w: 56, canonical: "enter", fontSize: 10 },
  Space: { label: "Space", w: 48, canonical: " ", fontSize: 10 },
};

let keycapSvgUid = 0;

/**
 * Generates an inline 3D-sculpted mechanical keycap SVG string.
 * Features angled 3D side skirts, recessed top dish, specular top highlight, and crisp legend.
 */
export function renderKeycapSvg(keyName, { size = "md", accent = false } = {}) {
  const spec = KEY_SPECS[keyName] || {
    label: String(keyName),
    w: Math.max(24, String(keyName).length * 9 + 12),
    canonical: String(keyName).toLowerCase(),
    fontSize: String(keyName).length > 2 ? 10 : 12,
  };
  const uid = `kc${++keycapSvgUid}`;
  const W = spec.w;
  const H = 26;
  const scale = size === "lg" ? 1.12 : size === "sm" ? 0.86 : 0.94;
  const pxW = Math.round(W * scale);
  const pxH = Math.round(H * scale);
  const fontSize = spec.fontSize || 12.5;

  const topStart = accent ? "#fffbeb" : "#ffffff";
  const topMid = accent ? "#fef3c7" : "#f1f5f9";
  const topEnd = accent ? "#fde68a" : "#cbd5e1";
  const skirtDark = accent ? "#78350f" : "#1e293b";
  const skirtMid = accent ? "#b45309" : "#475569";
  const strokeCol = accent ? "#92400e" : "#0f172a";
  const textCol = accent ? "#451a03" : "#0f172a";

  // 3D sculpted keycap geometry:
  // Outer base = (1, 1, W-2, H-2) with deeper bottom skirt (5px)
  // Raised concave top face = (3.5, 2.2, W-7, H-8.5)
  const topW = W - 7;
  const topH = H - 8.5;

  return (
    `<svg class="kbd-3d-svg" viewBox="0 0 ${W} ${H}" width="${pxW}" height="${pxH}" aria-hidden="true">` +
    `<defs>` +
    `<linearGradient id="${uid}b" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0%" stop-color="${skirtMid}"/>` +
    `<stop offset="100%" stop-color="${skirtDark}"/>` +
    `</linearGradient>` +
    `<linearGradient id="${uid}t" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0%" stop-color="${topStart}"/>` +
    `<stop offset="58%" stop-color="${topMid}"/>` +
    `<stop offset="100%" stop-color="${topEnd}"/>` +
    `</linearGradient>` +
    `</defs>` +
    // Base 3D keycap chassis & front skirt
    `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="5" fill="url(#${uid}b)" stroke="${strokeCol}" stroke-width="1.2"/>` +
    // Subtle angled 3D side bevel facets connecting top face corners to base corners
    `<path d="M 2 22 L 4 19 M ${W - 2} 22 L ${W - 4} 19" stroke="rgba(255,255,255,0.22)" stroke-width="0.9"/>` +
    // Elevated sculpted top dish
    `<rect x="3.5" y="2.2" width="${topW}" height="${topH}" rx="3.4" fill="url(#${uid}t)" stroke="rgba(255,255,255,0.85)" stroke-width="0.8"/>` +
    // Subtle top specular glint
    `<line x1="6" y1="3.4" x2="${W - 6}" y2="3.4" stroke="rgba(255,255,255,0.92)" stroke-width="0.9" stroke-linecap="round"/>` +
    // Crisp centered key legend
    `<text x="${W / 2}" y="${2.2 + topH / 2 + fontSize * 0.35}" text-anchor="middle" fill="${textCol}" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="${fontSize}" font-weight="900" letter-spacing="-0.2">${spec.label}</text>` +
    `</svg>`
  );
}

/**
 * Creates a `<kbd class="kbd-3d">` element wrapping the 3D keycap SVG.
 */
export function createKeycapElement(keyName, opts = {}) {
  const spec = KEY_SPECS[keyName];
  const canonical = spec ? spec.canonical : String(keyName).toLowerCase();
  const kbd = document.createElement("kbd");
  kbd.className = `kbd-3d${opts.size ? ` kbd-3d--${opts.size}` : ""}${opts.accent ? " kbd-3d--accent" : ""}`;
  kbd.dataset.kbdKey = canonical;
  kbd.setAttribute("aria-label", `${keyName}キー`);
  kbd.innerHTML = renderKeycapSvg(keyName, opts);
  return kbd;
}

// Shortcut token regexes matched inside interactive UI controls.
// IMPORTANT: Numeric tokens (1)-(5) are ONLY enhanced inside actual shortcut-bound
// gameplay controls (tool-switch-bar, stage-panel-body, HUDs, or [data-kbd-shortcut])
// so numeric counts like "トート (2)" or "エプロン (1)" are NEVER mistaken for hotkeys.
const NAMED_SHORTCUT_TOKEN_RE =
  /([(\[]\s*(?:H|T|F|O|R|Esc|Enter|Space)\s*[)\]]|\(\s*←\/→・A\/D\s*\)|\(\s*↑\/↓・W\/S\s*\)|\(\s*T\s*で開閉\s*\)|•\s*F(?=[）)])|Space切替|Enter確定|\bEnter:\s*|\bH:\s*(?=詳細ガイド)|\bO:\s*(?=白枠))/g;

const FULL_SHORTCUT_TOKEN_RE =
  /([(\[]\s*(?:H|T|F|O|R|Esc|Enter|Space|[1-5])\s*[)\]]|\(\s*←\/→・A\/D\s*\)|\(\s*↑\/↓・W\/S\s*\)|\(\s*T\s*で開閉\s*\)|•\s*F(?=[）)])|Space切替|Enter確定|\bEnter:\s*|\bH:\s*(?=詳細ガイド)|\bO:\s*(?=白枠))/g;

// Containers where 1-5 number keys are genuinely bound in app.js keydown handlers.
// Note: #stage-panel-body is intentionally EXCLUDED so numeric counts/labels inside
// panels never get misconverted; individual shortcut buttons use [data-kbd-shortcut].
const NUMERIC_SHORTCUT_SCOPE_SELECTOR = [
  "[data-kbd-shortcut]",
  "#tool-switch-bar",
  ".tool-switch-bar",
  ".ready-banner",
  ".mini-status",
  ".dtf-noguide-hud",
  ".sq-hud",
].join(",");

// Elements/subtrees that must never receive automatic keycap icon conversion
const SKIP_KEYCAP_SELECTOR = "[data-no-keycap], .order-filter-bar, .order-filter-chip";

function shouldSkipKeycap(el) {
  return Boolean(el && typeof el.closest === "function" && el.closest(SKIP_KEYCAP_SELECTOR));
}

function getShortcutRegexForElement(el) {
  if (el && typeof el.closest === "function" && el.closest(NUMERIC_SHORTCUT_SCOPE_SELECTOR)) {
    return FULL_SHORTCUT_TOKEN_RE;
  }
  return NAMED_SHORTCUT_TOKEN_RE;
}

// Buttons that have keyboard shortcuts bound in app.js even when no key token appears in their label
const EXPLICIT_ID_SHORTCUTS = {
  "btn-exp-toggle": ["Space"],
  "btn-exp2-toggle": ["Space"],
  "btn-uv-live-stop": ["Space", "Enter"],
};

const ENHANCE_TARGET_SELECTOR = [
  "button",
  ".mini-status",
  ".tool-switch-bar",
  ".ready-banner",
  ".dtf-noguide-hud",
  ".tut-badge",
  ".ps-click-badge",
  ".sq-hud",
].join(",");

function buildFragmentForToken(token, { size = "md", accent = false } = {}) {
  const frag = document.createDocumentFragment();
  const addKey = (k, extra = {}) => frag.appendChild(createKeycapElement(k, { size, accent, ...extra }));
  const addTxt = (t) => frag.appendChild(document.createTextNode(t));

  // Single key in parens or brackets: (H), (R), [Space], (Enter), (1)-(5), etc.
  const single = token.match(/^[(\[]\s*(H|T|F|O|R|Esc|Enter|Space|[1-5])\s*[)\]]$/);
  if (single) {
    addKey(single[1]);
    return frag;
  }
  if (/^•\s*F$/.test(token)) {
    addTxt(" • ");
    addKey("F", { size: "sm" });
    return frag;
  }
  if (/^\(\s*←\/→・A\/D\s*\)$/.test(token)) {
    addKey("←", { size: "sm" });
    addKey("→", { size: "sm" });
    addTxt(" ");
    addKey("A", { size: "sm" });
    addKey("D", { size: "sm" });
    return frag;
  }
  if (/^\(\s*↑\/↓・W\/S\s*\)$/.test(token)) {
    addKey("↑", { size: "sm" });
    addKey("↓", { size: "sm" });
    addTxt(" ");
    addKey("W", { size: "sm" });
    addKey("S", { size: "sm" });
    return frag;
  }
  if (/^\(\s*T\s*で開閉\s*\)$/.test(token)) {
    addKey("T", { size: "sm" });
    addTxt(" で開閉");
    return frag;
  }
  if (token === "Space切替") {
    addKey("Space", { size: "sm" });
    addTxt(" 切替");
    return frag;
  }
  if (token === "Enter確定") {
    addKey("Enter", { size: "sm" });
    addTxt(" 確定");
    return frag;
  }
  if (/^Enter:\s*$/.test(token)) {
    addKey("Enter", { size: "sm" });
    addTxt(" ");
    return frag;
  }
  if (/^H:\s*$/.test(token)) {
    addKey("H", { size: "sm" });
    addTxt(" ");
    return frag;
  }
  if (/^O:\s*$/.test(token)) {
    addKey("O", { size: "sm" });
    addTxt(" ");
    return frag;
  }
  addTxt(token);
  return frag;
}

function enhanceElementTextNodes(el, rootHost = el) {
  if (!el || !el.childNodes || typeof document.createDocumentFragment !== "function") return;
  if (shouldSkipKeycap(el) || shouldSkipKeycap(rootHost)) return;
  const tokenRe = getShortcutRegexForElement(rootHost);
  const isShowGuideBtn = rootHost.id === "btn-show-guide" || rootHost.id === "btn-artisan-show-menu";
  const opts = isShowGuideBtn
    ? { size: "lg", accent: false }
    : rootHost.classList?.contains("mini-status") || rootHost.classList?.contains("dtf-noguide-hud")
      ? { size: "sm", accent: false }
      : { size: "md", accent: false };

  // Snapshot childNodes because we replace text nodes in place
  const children = Array.from(el.childNodes);
  for (const node of children) {
    if (node.nodeType === 3) {
      const text = node.nodeValue || "";
      tokenRe.lastIndex = 0;
      if (!tokenRe.test(text)) continue;
      tokenRe.lastIndex = 0;

      const frag = document.createDocumentFragment();
      let lastIdx = 0;
      let match;
      while ((match = tokenRe.exec(text)) !== null) {
        if (match.index > lastIdx) {
          frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
        }
        frag.appendChild(buildFragmentForToken(match[0], opts));
        lastIdx = match.index + match[0].length;
      }
      if (lastIdx < text.length) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx)));
      }
      node.parentNode?.replaceChild(frag, node);
    } else if (
      node.nodeType === 1 &&
      node.tagName !== "KBD" &&
      node.tagName !== "SVG" &&
      node.tagName !== "CANVAS" &&
      node.tagName !== "SCRIPT" &&
      node.tagName !== "STYLE" &&
      node.tagName !== "INPUT" &&
      node.tagName !== "TEXTAREA" &&
      node.tagName !== "SELECT"
    ) {
      // Recurse into inline child spans inside buttons/HUDs
      enhanceElementTextNodes(node, rootHost);
    }
  }
}

export function hydrateKeycaps(root = typeof document !== "undefined" ? document.body : null) {
  if (!root || typeof root.querySelectorAll !== "function") return;
  if (shouldSkipKeycap(root)) return;
  if (typeof root.matches === "function" && root.matches(ENHANCE_TARGET_SELECTOR)) {
    enhanceElementTextNodes(root, root);
    appendExplicitKeycaps(root);
  }
  const targets = root.querySelectorAll(ENHANCE_TARGET_SELECTOR);
  for (const el of targets) {
    if (shouldSkipKeycap(el)) continue;
    enhanceElementTextNodes(el, el);
    appendExplicitKeycaps(el);
  }
}

function appendExplicitKeycaps(el) {
  if (!el || !el.id || !EXPLICIT_ID_SHORTCUTS[el.id]) return;
  if (typeof el.querySelector === "function" && el.querySelector(".kbd-3d")) return;
  for (const k of EXPLICIT_ID_SHORTCUTS[el.id]) {
    el.appendChild(createKeycapElement(k, { size: "md" }));
  }
}

let enhancerInitialized = false;

/**
 * Boots the global 3D keycap enhancer:
 * 1) Hydrates all existing shortcut buttons/HUDs immediately.
 * 2) Observes dynamic DOM updates (RAF-coalesced) so stage buttons always render 3D keycaps.
 * 3) Animates physical keycap depression (.is-pressed) when the user presses matching keys.
 */
export function initKeycapEnhancer() {
  if (enhancerInitialized || typeof document === "undefined" || !document.body) return;
  enhancerInitialized = true;

  hydrateKeycaps(document.body);

  if (typeof MutationObserver === "function") {
    let scheduled = false;
    let pendingNodes = new Set();
    const flush = () => {
      scheduled = false;
      const batch = Array.from(pendingNodes);
      pendingNodes = new Set();
      for (const n of batch) {
        if (n.isConnected) hydrateKeycaps(n);
      }
    };
    const obs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "characterData" && m.target?.parentElement) {
          const host = m.target.parentElement.closest?.(ENHANCE_TARGET_SELECTOR);
          if (!host || shouldSkipKeycap(host)) continue;
          const val = m.target.nodeValue || "";
          const re = getShortcutRegexForElement(host);
          re.lastIndex = 0;
          if (!re.test(val)) continue;
          pendingNodes.add(host);
        } else if (m.type === "childList") {
          for (const added of m.addedNodes) {
            if (added.nodeType === 1 && added.tagName !== "KBD" && added.tagName !== "SVG") {
              pendingNodes.add(added);
            } else if (added.nodeType === 3 && m.target?.nodeType === 1) {
              const host = m.target.closest?.(ENHANCE_TARGET_SELECTOR);
              if (host) pendingNodes.add(host);
            }
          }
        }
      }
      if (pendingNodes.size > 0 && !scheduled) {
        scheduled = true;
        if (typeof requestAnimationFrame === "function") {
          requestAnimationFrame(flush);
        } else {
          setTimeout(flush, 0);
        }
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    const toggleKeyState = (rawKey, pressed) => {
      const k = rawKey === " " ? " " : String(rawKey || "").toLowerCase();
      if (!k) return;
      const els = document.querySelectorAll(`.kbd-3d[data-kbd-key="${CSS.escape ? CSS.escape(k) : k}"]`);
      for (const el of els) {
        el.classList.toggle("is-pressed", pressed);
      }
    };
    window.addEventListener("keydown", (e) => {
      if (e.repeat) return;
      toggleKeyState(e.key, true);
    });
    window.addEventListener("keyup", (e) => {
      toggleKeyState(e.key, false);
    });
  }
}
