/**
 * Concise Visual Guide & Glossary Modal for DTF Print and Silkscreen Print.
 * - Title Screen mode (currentStep = null): clean overview with SVG flow diagram, step summaries, and glossary (no current-step comparison).
 * - In-Game mode (currentStep = "quote" | "dtf_rip" | ...): highlights current step & position within the full workflow.
 */

import { uiIcon } from "./icons.js";

export const CRAFT_GUIDES = {
  dtf: {
    id: "dtf",
    title: "DTFプリント ガイド＆HELP",
    badge: "🖨 DTF（Direct to Film）",
    accent: "#a855f7",
    accentSoft: "rgba(168, 85, 247, 0.2)",
    summary: "専用PETフィルムにフルカラー＋白インクを印刷し、熱溶融パウダーで衣類へ圧着する製版不要のプリント工法です。",
    steps: [
      {
        key: "dtf_quote",
        num: 1,
        short: "見積",
        title: "見積もり・受注",
        desc: "版代¥0。枚数と単価から見積を決定",
        tip: "単価を上げすぎると受注拒否・厳格査定になります。最初は初期単価（標準査定 1倍）のままでOKです。",
      },
      {
        key: "dtf_rip",
        num: 2,
        short: "データ検品",
        title: "印刷データ検品（向き・対称・白下地）",
        desc: "原本と印刷データの向きを見比べ、必要なら反転・対称チェック",
        tip: "原本と向きが逆なら「左右反転」をON、合っていればそのまま進みます。左右対称のデザインなら「左右対称デザイン」にチェック！反転ミスは -35点になります。",
      },
      {
        key: "dtf_print",
        num: 3,
        short: "出力",
        title: "DTF出力",
        desc: "白インク攪拌・ノズル確認後、フィルムへ2層印刷",
        tip: "①白インクボトルを100%まで振る → ②ノズルチェック（欠けが出たらクリーニング）→ ③フィルム出力、の順に進めると減点ゼロです。",
      },
      {
        key: "dtf_powder",
        num: 4,
        short: "パウダー",
        title: "パウダー＆シェイク",
        desc: "糊パウダーを均一散布し、余白の粉を落とす",
        tip: "パウダー塗布を100%にしてから「シェイクして余白の粉を落とす」を押して次へ進みます。",
      },
      {
        key: "dtf_cure",
        num: 5,
        short: "キュア",
        title: "キュア乾燥",
        desc: "125〜135℃でパウダーを溶融定着（オレンジピール）",
        tip: "スライダーを推奨温度・推奨秒数に合わせて「キュア加熱開始」を押すと、最適なオレンジピール状態になります。",
      },
      {
        key: "dtf_press",
        num: 6,
        short: "プレス",
        title: "熱圧着＆剥がし",
        desc: "予熱→本プレス→45℃以下まで冷やして剥がす",
        tip: "ポリ生地は150℃以上で昇華ブリード減点！本プレス後は「冷却ファンON」で45℃以下になるまで待ってから剥がしましょう。",
      },
      {
        key: "dtf_pack",
        num: 7,
        short: "梱包",
        title: "納品梱包・ハンガー仕上げ",
        desc: "ボディに合わせてOPP袋詰め・段ボール梱包またはハンガー掛け",
        tip: "Tシャツ・トートは①袋開封→②畳む→③袋詰め→④段ボール→⑤封かん、パーカーはハンガー掛けで仕上げます。",
      },
      {
        key: "dtf_maint",
        num: 8,
        short: "メンテ",
        title: "パウダー回収＆ヘッド保護",
        desc: "余剰TPUパウダーを回収し、プリントヘッドをキャッピング保護",
        tip: "①シェイカー下の余剰パウダーを100%回収 → ②プリンターヘッドをキャッピングステーションへ格納保護して次回の目詰まりを防ぎます。",
      },
      {
        key: "dtf_result",
        num: 9,
        short: "納品",
        title: "納品・最終査定",
        desc: "仕上がり・利益・査定スコアを確認して納品完了",
        tip: "各工程のスコアと粗利を確認し、パーフェクト納品を目指しましょう！",
      },
    ],
    shortcuts: [
      { key: "H", label: "メニュー＆ガイド表示切替" },
      { key: "O", label: "対象オブジェクト白枠の表示切替" },
      { key: "T", label: "操作チュートリアル開閉" },
      { key: "Esc", label: "このHELPを閉じる" },
    ],
    machines: [
      {
        img: "/assets/guide/dtf-printer-rip.jpg",
        title: "60cm DTFプリンター（反転＋白下地出力）",
        stepRange: "STEP 2〜3",
        stepKeys: ["dtf_rip", "dtf_print"],
        desc: "左右反転と白下地を確認し、白インクを振ってPETフィルムへフルカラー＋白を2層印刷。",
      },
      {
        img: "/assets/guide/dtf-powder-cure.jpg",
        title: "パウダーシェイカー＆IRキュアオーブン",
        stepRange: "STEP 4〜5",
        stepKeys: ["dtf_powder", "dtf_cure"],
        desc: "TPU粉を均一散布→振動で余白の粉を落とし、IR管で半光沢に溶融定着。",
      },
      {
        img: "/assets/guide/dtf-press-peel.jpg",
        title: "ヒートプレス機＆コールドピール",
        stepRange: "STEP 6",
        stepKeys: ["dtf_press"],
        desc: "生地に適した温度で熱圧着後、45℃以下まで冷却してからフィルムを剥がす。",
      },
    ],
    glossary: [
      { term: "左右反転（ミラー印刷）", img: "/assets/guide/dtf-printer-rip.jpg", def: "フィルムを裏返して服に熱圧着するため、あらかじめ絵と文字を左右反転して印刷する必須設定。" },
      { term: "白インク下地", img: "/assets/guide/dtf-printer-rip.jpg", def: "カラーインクの後ろに敷く白い下塗り。黒や濃紺の服でも写真や文字が鮮やかに発色する。" },
      { term: "ホットメルトパウダー", img: "/assets/guide/dtf-powder-cure.jpg", def: "濡れた白インクに付着させ、熱で溶かして生地と接着させるTPU樹脂パウダー。" },
      { term: "キュア（オレンジピール）", img: "/assets/guide/dtf-powder-cure.jpg", def: "オーブン加熱でパウダーが溶け、みかんの皮のような半光沢の膜になった最適定着状態。" },
      { term: "コールドピール", img: "/assets/guide/dtf-press-peel.jpg", def: "プレス後に45℃以下までしっかり冷やしてからPETフィルムを剥がす工程（早剥がしは欠けの原因）。" },
      { term: "昇華ブリード", img: "/assets/guide/dtf-press-peel.jpg", def: "ポリエステル生地を150℃以上で熱すると生地染料が気化し、白インクが濁る現象。" },
    ],
  },
  silkscreen: {
    id: "silkscreen",
    title: "シルクスクリーン ガイド＆HELP",
    badge: "🖼 シルクスクリーン印刷",
    accent: "#38bdf8",
    accentSoft: "rgba(56, 189, 248, 0.2)",
    summary: "メッシュの版に孔（あな）を作り、スキージでインクを刷り込む王道工法。中〜大ロットや厚盛り・特色発色に最適です。",
    steps: [
      {
        key: "quote",
        num: 1,
        short: "見積",
        title: "見積もり・受注",
        desc: "製版代＋印刷単価を決めて受注",
        tip: "Easy / Normal / Hard プリセットまたは手入力で見積を決定。高めに見積もるほど粗利は増えますが納品査定が厳しくなります。",
      },
      {
        key: "vector",
        num: 2,
        short: "ベクター",
        title: "版下＆トンボ",
        desc: "輪郭を鮮明化し、中央基準線へトンボを配置",
        tip: "青いパス点を1つずつクリック（長押し不可）して100%にしたら、下のトンボ付きデザインを中央の薄い基準線へドラッグ＆ドロップします。",
      },
      {
        key: "emulsion",
        num: 3,
        short: "フィルム",
        title: "印つけ＆フィルム貼",
        desc: "枠中央22.5cmに印をつけ、フィルムを位置合わせ",
        tip: "アルミ枠の上下にある赤い「22.5cm」目盛りを直接クリック！上の枠が隠れる場合は Hキーでメニューを隠すと押しやすくなります。",
      },
      {
        key: "exposure",
        num: 4,
        short: "UV露光",
        title: "UV露光",
        desc: "おもりで密着させ、適正秒数UV光を照射",
        tip: "スポンジ→おもりの順に版の上へ載せ、適正秒数（例: 88秒）にセットしてUV露光スイッチを押します。",
      },
      {
        key: "washout",
        num: 5,
        short: "現像",
        title: "現像＆マスキング",
        desc: "濡れ雑巾で柄を抜き、乾燥・縁の目止めを行う",
        tip: "雑巾で柄の上をなぞって完全に抜き、ドライヤーで乾燥後、版の四隅やトンボ穴をマスキングテープで塞ぎます。",
      },
      {
        key: "print",
        num: 6,
        short: "印刷乾燥",
        title: "手刷り＆乾燥・梱包",
        desc: "位置合わせ→インク→スキージ→最適乾燥→梱包",
        tip: "曲尺と生地は Spaceキーで切替。インク壺をぐるぐる練り→版の上へ横ドラッグ→スキージ印刷→おすすめ乾燥機で仕上げます。",
      },
      {
        key: "cleanup",
        num: 7,
        short: "片付け",
        title: "インク回収＆収納",
        desc: "余剰インクを回収し、版を洗って棚へ戻す",
        tip: "インク回収→水洗い→版を棚にしまう、の順に完了すると片付け満点です。",
      },
      {
        key: "result",
        num: 8,
        short: "納品",
        title: "納品・評価",
        desc: "仕上がり・利益・評判を確認して納品完了",
        tip: "仕上がりスコアが顧客期待ラインを上回ると工房の評判がUPします（チュートリアル時は変動なし）。",
      },
    ],
    shortcuts: [
      { key: "H", label: "メニュー＆ガイド表示切替" },
      { key: "Enter", label: "確定して次の工程へ" },
      { key: "Space", label: "曲尺 ⇄ 生地 切替（STEP 6）" },
      { key: "←→↑↓", label: "位置の微調整・曲尺反転" },
      { key: "Esc", label: "このHELPを閉じる" },
    ],
    machines: [
      {
        img: "/assets/guide/silk-plate-exposure.jpg",
        title: "アルミ版・UV露光機＆現像",
        stepRange: "STEP 2〜5",
        stepKeys: ["vector", "emulsion", "exposure", "washout"],
        desc: "22.5cm印にトンボを合わせてUV照射し、濡れ雑巾で柄の部分だけを洗い抜く。",
      },
      {
        img: "/assets/guide/silk-press-squeegee.jpg",
        title: "4色回転台・マスキング＆スキージ",
        stepRange: "STEP 6（印刷）",
        stepKeys: ["print"],
        desc: "曲尺で生地位置を合わせ、縁をマスキングした版の上からスキージで均一に刷る。",
      },
      {
        img: "/assets/guide/silk-dryers.jpg",
        title: "フラッシュ・コンベア・ヒートプレス",
        stepRange: "STEP 6（乾燥）",
        stepKeys: ["print"],
        desc: "インク種別と厚塗り度に合わせて仮乾燥・本乾燥機を使い分けて完全定着。",
      },
    ],
    glossary: [
      { term: "版（アルミ枠・メッシュ）", img: "/assets/guide/silk-plate-exposure.jpg", def: "細かい網を張った印刷用の枠。柄の部分だけインクが通る孔（ステンシル）を作る。" },
      { term: "トンボ", img: "/assets/guide/silk-tombo.jpg", def: "フィルムと版・プラテンの中央を正確に合わせるための十字の位置合わせ基準印。" },
      { term: "UV露光・現像", img: "/assets/guide/silk-exposure-unit.jpg", def: "紫外線で感光乳剤を硬化させ、フィルムで遮光した柄の部分だけ水拭きで洗い抜く製版工程。" },
      { term: "マスキング", img: "/assets/guide/silk-masking.jpg", def: "版の四隅やトンボ穴をテープで塞ぎ、不要な箇所からインクが漏れるのを防ぐ処理。" },
      { term: "スキージ", img: "/assets/guide/silk-squeegee.jpg", def: "ゴムブレード付きのヘラ。一定角度と圧力で引き、メッシュ越しにインクを生地へ転写する。" },
      { term: "フラッシュ／本乾燥", img: "/assets/guide/silk-dryers.jpg", def: "2度刷り間の表面仮乾燥（フラッシュ）と、コンベア／ヒートプレス等での完全定着（本乾燥）。" },
    ],
  },
};

function buildFlowDiagramSvg(guide, currentStepKey) {
  const steps = guide.steps;
  const n = steps.length;
  const curIdx = currentStepKey ? steps.findIndex((s) => s.key === currentStepKey) : -1;
  const svgW = 680;
  const svgH = curIdx >= 0 ? 94 : 74;
  const padX = 44;
  const span = svgW - padX * 2;
  const cy = curIdx >= 0 ? 48 : 34;

  const nodes = [];
  const edges = [];
  for (let i = 0; i < n; i++) {
    const cx = padX + (n > 1 ? (i / (n - 1)) * span : span / 2);
    const st = steps[i];
    const isCur = i === curIdx;
    const isDone = curIdx >= 0 && i < curIdx;

    if (i < n - 1) {
      const nx = padX + ((i + 1) / (n - 1)) * span;
      const lineCol = isDone ? "#4ade80" : "rgba(148,163,184,0.35)";
      edges.push(
        `<line x1="${(cx + 18).toFixed(1)}" y1="${cy}" x2="${(nx - 22).toFixed(1)}" y2="${cy}" stroke="${lineCol}" stroke-width="2.5" stroke-linecap="round" />` +
          `<polygon points="${(nx - 22).toFixed(1)},${cy - 4} ${(nx - 15).toFixed(1)},${cy} ${(nx - 22).toFixed(1)},${cy + 4}" fill="${lineCol}" />`
      );
    }

    const fill = isCur ? guide.accent : isDone ? "#16a34a" : "#1e293b";
    const stroke = isCur ? "#ffffff" : isDone ? "#86efac" : "rgba(148,163,184,0.55)";
    const textCol = isCur || isDone ? "#ffffff" : "#cbd5e1";

    nodes.push(`
      ${isCur ? `<circle cx="${cx.toFixed(1)}" cy="${cy}" r="21" fill="${guide.accentSoft}" />` : ""}
      ${isCur ? `<text x="${cx.toFixed(1)}" y="16" text-anchor="middle" fill="#fde047" font-size="10.5" font-weight="900">▼ 現在ここ</text>` : ""}
      <circle cx="${cx.toFixed(1)}" cy="${cy}" r="15" fill="${fill}" stroke="${stroke}" stroke-width="${isCur ? 2.5 : 1.6}" />
      <text x="${cx.toFixed(1)}" y="${cy + 4}" text-anchor="middle" fill="${textCol}" font-size="11.5" font-weight="800">${isDone ? "✓" : st.num}</text>
      <text x="${cx.toFixed(1)}" y="${cy + 30}" text-anchor="middle" fill="${isCur ? "#ffffff" : "#cbd5e1"}" font-size="10.5" font-weight="${isCur ? "800" : "600"}">${st.short}</text>
    `);
  }

  return `
    <svg class="cg-diagram-svg" viewBox="0 0 ${svgW} ${svgH}" role="img" aria-label="${guide.title}の全体工程図">
      ${edges.join("")}
      ${nodes.join("")}
    </svg>
  `;
}

export function createCraftGuideModal() {
  let modalEl = null;
  let lightboxEl = null;
  let keyHandler = null;

  function closeLightbox() {
    if (lightboxEl) {
      lightboxEl.remove();
      lightboxEl = null;
    }
  }

  function openLightbox(src, caption = "") {
    if (!src || typeof document === "undefined" || !document.body) return;
    closeLightbox();
    lightboxEl = document.createElement("div");
    lightboxEl.className = "cg-lightbox-backdrop";
    lightboxEl.setAttribute("role", "dialog");
    lightboxEl.setAttribute("aria-modal", "true");
    lightboxEl.setAttribute("aria-label", caption || "拡大画像");
    lightboxEl.innerHTML = `
      <div class="cg-lightbox-shell">
        <button class="btn btn-ghost btn-sm cg-lightbox-close" id="cg-lb-close" type="button">✕ 閉じる</button>
        <img class="cg-lightbox-img" src="${src}" alt="${caption}" />
        ${caption ? `<div class="cg-lightbox-caption">${caption}</div>` : ""}
      </div>
    `;
    document.body.appendChild(lightboxEl);
    lightboxEl.querySelector("#cg-lb-close")?.addEventListener("click", closeLightbox);
    lightboxEl.addEventListener("click", (e) => {
      if (e.target === lightboxEl) closeLightbox();
    });
  }

  function close() {
    closeLightbox();
    if (keyHandler) {
      window.removeEventListener("keydown", keyHandler);
      keyHandler = null;
    }
    if (modalEl) {
      modalEl.remove();
      modalEl = null;
    }
  }

  function open({ mode = "silkscreen", currentStep = null } = {}) {
    if (typeof document === "undefined" || !document.body) return;
    close();
    const guide = CRAFT_GUIDES[mode === "dtf" ? "dtf" : "silkscreen"];
    const curStepObj = currentStep ? guide.steps.find((s) => s.key === currentStep) || null : null;
    const curIdx = curStepObj ? guide.steps.indexOf(curStepObj) : -1;

    modalEl = document.createElement("div");
    modalEl.className = "cg-modal-backdrop";
    modalEl.id = "craft-guide-modal";
    modalEl.setAttribute("role", "dialog");
    modalEl.setAttribute("aria-modal", "true");
    modalEl.setAttribute("aria-label", guide.title);

    const escapeAttr = (str) =>
      String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    modalEl.innerHTML = `
      <div class="cg-modal-shell">
        <div class="cg-modal-head">
          <div class="cg-head-left">
            <span class="cg-pill" style="background:${guide.accentSoft};border-color:${guide.accent};color:#f8fafc;">${guide.badge}</span>
            <h3>${guide.title}</h3>
          </div>
          <button class="btn btn-ghost btn-sm" id="cg-close-btn" type="button">✕ 閉じる</button>
        </div>

        <div class="cg-modal-body">
          <p class="cg-summary">${guide.summary}</p>

          <div class="cg-section">
            <div class="cg-section-title">
              <span>🗺 全体の流れ${curStepObj ? `（全${guide.steps.length}工程中 ${curStepObj.num}番目）` : `（全${guide.steps.length}工程）`}</span>
            </div>
            <div class="cg-diagram-box">
              ${buildFlowDiagramSvg(guide, curStepObj ? curStepObj.key : null)}
            </div>
            ${
              curStepObj
                ? `<div class="cg-now-banner" style="border-color:${guide.accent};background:${guide.accentSoft};">
                    <strong>現在：STEP ${curStepObj.num}「${curStepObj.title}」</strong> — ${curStepObj.desc}
                  </div>
                  ${
                    curStepObj.tip
                      ? `<div class="cg-now-tip">
                          <span class="cg-now-tip-badge">💡 いまの工程のコツ</span>
                          <span>${curStepObj.tip}</span>
                        </div>`
                      : ""
                  }`
                : ""
            }
          </div>

          ${
            guide.shortcuts?.length
              ? `<div class="cg-shortcut-bar">
                  <span class="cg-shortcut-label">${uiIcon("keyboard", 14)} ショートカット：</span>
                  ${guide.shortcuts
                    .map((s) => `<span class="cg-shortcut-chip"><kbd class="cg-kbd">${s.key}</kbd>${s.label}</span>`)
                    .join("")}
                </div>`
              : ""
          }

          <div class="cg-section">
            <div class="cg-section-title">${uiIcon("settings", 15)} 登場する機材と操作イメージ <span class="cg-hover-hint">（ホバーで説明を表示）</span></div>
            <div class="cg-machine-grid">
              ${(guide.machines || [])
                .map((m) => {
                  const isActive = Boolean(curStepObj && m.stepKeys?.includes(curStepObj.key));
                  return `
                    <div class="cg-machine-card cg-has-tip ${isActive ? "is-active" : ""}" tabindex="0" data-cg-tip-title="${escapeAttr(m.title)}" data-cg-tip="${escapeAttr(m.desc)}">
                      <div class="cg-machine-img-wrap">
                        <img class="cg-zoomable-img" src="${m.img}" alt="${m.title}" data-caption="${m.title}（${m.stepRange}）" loading="lazy" title="クリックで拡大" />
                        <span class="cg-machine-step-pill">${m.stepRange}</span>
                      </div>
                      <div class="cg-machine-meta">
                        <strong>${m.title}</strong>
                      </div>
                    </div>
                  `;
                })
                .join("")}
            </div>
          </div>

          <div class="cg-two-col">
            <div class="cg-section">
              <div class="cg-section-title">📋 各工程で行うこと <span class="cg-hover-hint">（ホバーで説明）</span></div>
              <div class="cg-step-list">
                ${guide.steps
                  .map((st, idx) => {
                    const isCur = idx === curIdx;
                    const isDone = curIdx >= 0 && idx < curIdx;
                    return `
                      <div class="cg-step-item cg-has-tip ${isCur ? "is-current" : ""} ${isDone ? "is-done" : ""}" tabindex="0" data-cg-tip-title="${escapeAttr(`STEP ${st.num}：${st.title}`)}" data-cg-tip="${escapeAttr(st.desc)}">
                        <span class="cg-step-num">${isDone ? "✓" : st.num}</span>
                        <div>
                          <strong>${st.title}</strong>
                        </div>
                      </div>
                    `;
                  })
                  .join("")}
              </div>
            </div>

            <div class="cg-section">
              <div class="cg-section-title">📖 よく出る用語集 <span class="cg-hover-hint">（ホバーで説明）</span></div>
              <div class="cg-glossary-list">
                ${guide.glossary
                  .map(
                    (g) => `
                    <div class="cg-gloss-item cg-gloss-with-img cg-has-tip" tabindex="0" data-cg-tip-title="${escapeAttr(g.term)}" data-cg-tip="${escapeAttr(g.def)}">
                      ${g.img ? `<img class="cg-gloss-thumb cg-zoomable-img" src="${g.img}" alt="${g.term}" data-caption="${g.term}" loading="lazy" title="クリックで拡大" />` : ""}
                      <div>
                        <strong>${g.term}</strong>
                      </div>
                    </div>
                  `
                  )
                  .join("")}
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="cg-hover-bubble hidden" id="cg-hover-bubble" role="tooltip">
        <strong class="cg-hover-bubble-title"></strong>
        <p class="cg-hover-bubble-body"></p>
      </div>
    `;

    document.body.appendChild(modalEl);

    const bubbleEl = modalEl.querySelector("#cg-hover-bubble");
    const bubbleTitleEl = bubbleEl?.querySelector(".cg-hover-bubble-title");
    const bubbleBodyEl = bubbleEl?.querySelector(".cg-hover-bubble-body");
    let activeTipHost = null;

    const hideHoverBubble = () => {
      activeTipHost = null;
      if (bubbleEl) bubbleEl.classList.add("hidden");
    };

    const showHoverBubble = (host) => {
      if (!bubbleEl || !host) return;
      const tipText = host.getAttribute("data-cg-tip");
      if (!tipText) return;
      const tipTitle = host.getAttribute("data-cg-tip-title") || "";
      activeTipHost = host;
      if (bubbleTitleEl) bubbleTitleEl.textContent = tipTitle;
      if (bubbleBodyEl) bubbleBodyEl.textContent = tipText;
      bubbleEl.classList.remove("hidden", "is-above", "is-below");
      bubbleEl.style.left = "-9999px";
      bubbleEl.style.top = "-9999px";

      const rect = host.getBoundingClientRect();
      const bRect = bubbleEl.getBoundingClientRect();
      const margin = 12;
      const gap = 10;
      const centerX = rect.left + rect.width / 2;
      const clampedLeft = Math.max(margin, Math.min(window.innerWidth - bRect.width - margin, centerX - bRect.width / 2));
      const preferAbove = rect.top - bRect.height - gap >= margin;
      const top = preferAbove ? rect.top - bRect.height - gap : Math.min(window.innerHeight - bRect.height - margin, rect.bottom + gap);
      const arrowOffset = Math.max(16, Math.min(bRect.width - 16, centerX - clampedLeft));

      bubbleEl.style.left = `${Math.round(clampedLeft)}px`;
      bubbleEl.style.top = `${Math.round(top)}px`;
      bubbleEl.style.setProperty("--cg-arrow-x", `${Math.round(arrowOffset)}px`);
      bubbleEl.classList.add(preferAbove ? "is-above" : "is-below");
    };

    modalEl.addEventListener("mouseover", (e) => {
      const host = e.target?.closest?.("[data-cg-tip]");
      if (host) {
        if (host !== activeTipHost) showHoverBubble(host);
      } else if (activeTipHost) {
        hideHoverBubble();
      }
    });
    modalEl.addEventListener("mouseleave", hideHoverBubble);
    modalEl.addEventListener("focusin", (e) => {
      const host = e.target?.closest?.("[data-cg-tip]");
      if (host) showHoverBubble(host);
    });
    modalEl.addEventListener("focusout", (e) => {
      const next = e.relatedTarget?.closest?.("[data-cg-tip]");
      if (!next) hideHoverBubble();
    });
    modalEl.querySelector(".cg-modal-body")?.addEventListener("scroll", hideHoverBubble, { passive: true });
    modalEl.querySelector("#cg-close-btn")?.addEventListener("click", close);
    modalEl.addEventListener("click", (e) => {
      if (e.target === modalEl) {
        close();
        return;
      }
      const zoomImg = e.target?.closest?.(".cg-zoomable-img");
      if (zoomImg) {
        openLightbox(zoomImg.getAttribute("src"), zoomImg.dataset?.caption || zoomImg.getAttribute("alt") || "");
      }
    });
    keyHandler = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (lightboxEl) closeLightbox();
        else close();
      }
    };
    window.addEventListener("keydown", keyHandler);
  }

  return { open, close };
}
