/**
 * Collection Gallery (3D Model Viewer) & Custom Design Image Import Modal.
 * Extracted from app.js to keep core orchestration lean.
 */
import { ART_SIZE, setCustomDesignCanvas } from "./artwork.js";
import { INK_PALETTE, getRecommendedDryerId } from "./orders.js";
import { CollectionModelViewer } from "./collectionViewer.js";

const COLLECTION_STORAGE_KEY = "silkscreen_collection_v1";

const IMPORT_BODY_SPECS = {
  tshirt: {
    garmentType: "tshirt",
    garmentLabel: "標準Tシャツ（5.6oz）",
    packingMethod: "hanger",
    packingLabel: "ハンガー掛け（ラック収納）",
    thickness: "standard",
    thicknessLabel: "標準（5.6oz綿T）",
  },
  tote: {
    garmentType: "tote",
    garmentLabel: "厚手キャンバストート（12oz）",
    packingMethod: "pack",
    packingLabel: "OPP袋詰め → 納品用段ボール梱包",
    thickness: "thick",
    thicknessLabel: "厚手（12ozキャンバス）",
  },
  apron: {
    garmentType: "apron",
    garmentLabel: "薄手コットンエプロン",
    packingMethod: "pack",
    packingLabel: "OPP袋詰め → 納品用段ボール梱包",
    thickness: "thin",
    thicknessLabel: "薄手（コットンエプロン）",
  },
};

const IMPORT_BODY_PALETTE = [
  { name: "生成り", hex: "#f3ece0" },
  { name: "ホワイト", hex: "#ffffff" },
  { name: "ライトグレー", hex: "#e5e7eb" },
  { name: "ブラック", hex: "#1f2937" },
  { name: "ネイビー", hex: "#1e3a5f" },
];

export function createCollectionController({
  game,
  studio,
  escapeHtml,
  setArtisanMode,
  startOrder,
  goToStep,
}) {
  const collectionModal = document.getElementById("collection-modal");
  const colGrid = document.getElementById("col-grid");
  const colCountSub = document.getElementById("col-count-sub");
  const importModal = document.getElementById("import-modal");
  const impFileInput = document.getElementById("imp-file-input");
  const impPreviewCanvas = document.getElementById("imp-preview-canvas");
  const impThreshSlider = document.getElementById("imp-thresh-slider");
  const impThreshVal = document.getElementById("imp-thresh-val");
  const impInvertCheck = document.getElementById("imp-invert-check");
  const impDesignTitle = document.getElementById("imp-design-title");
  const impBodyGrid = document.getElementById("imp-body-grid");
  const impBodyColors = document.getElementById("imp-body-colors");
  const impInkOilBtn = document.getElementById("imp-ink-oil");
  const impInkWaterBtn = document.getElementById("imp-ink-water");
  const impInkColors = document.getElementById("imp-ink-colors");
  const impInkPicker = document.getElementById("imp-ink-picker");
  const impInkHexInput = document.getElementById("imp-ink-hex-input");
  const impInkNameInput = document.getElementById("imp-ink-name-input");
  const btnImpSaveColor = document.getElementById("btn-imp-save-color");
  const impSavedColorsWrap = document.getElementById("imp-saved-colors-wrap");
  const impSavedColors = document.getElementById("imp-saved-colors");
  const btnStartCustomCraft = document.getElementById("btn-start-custom-craft");

  const CUSTOM_INK_STORAGE_KEY = "silkscreen_custom_ink_colors_v1";

  function normalizeHex(raw) {
    const s = String(raw || "").trim();
    const withHash = s.startsWith("#") ? s : `#${s}`;
    return /^#[0-9a-fA-F]{6}$/.test(withHash) ? withHash.toLowerCase() : null;
  }

  function loadSavedCustomColors() {
    try {
      const raw = localStorage.getItem(CUSTOM_INK_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((c) => {
          const hex = normalizeHex(c?.hex);
          if (!hex) return null;
          return {
            id: String(c?.id || `c_${hex.slice(1)}`),
            name: String(c?.name || hex.toUpperCase()).slice(0, 14),
            hex,
          };
        })
        .filter(Boolean)
        .slice(0, 16);
    } catch {
      return [];
    }
  }

  function saveCustomColors(list) {
    try {
      localStorage.setItem(CUSTOM_INK_STORAGE_KEY, JSON.stringify(list.slice(0, 16)));
    } catch {
      // ignore quota errors
    }
  }

  const colStageWrap = document.getElementById("col-stage-wrap");
  const col3dCanvas = document.getElementById("col-3d-canvas");
  const colStageTitle = document.getElementById("col-stage-title");
  const colStageSub = document.getElementById("col-stage-sub");
  const btnColSpinToggle = document.getElementById("btn-col-spin-toggle");

  let colModelViewer = null;
  let colSelectedId = null;
  let colSpinning = true;

  const impState = {
    img: null,
    threshold: 145,
    invert: false,
    bodyType: "tshirt",
    bodyColor: "#f3ece0",
    inkType: "oil",
    inkId: INK_PALETTE[0].id,
    inkHex: INK_PALETTE[0].hex,
    inkName: INK_PALETTE[0].name,
  };

  function syncInkPickerInputs() {
    const hex = normalizeHex(impState.inkHex) || INK_PALETTE[0].hex;
    if (impInkPicker && impInkPicker.value.toLowerCase() !== hex) {
      impInkPicker.value = hex;
    }
    if (impInkHexInput && document.activeElement !== impInkHexInput) {
      impInkHexInput.value = hex.toUpperCase();
    }
  }

  function saveCollection(list) {
    try {
      localStorage.setItem(COLLECTION_STORAGE_KEY, JSON.stringify(list.slice(0, 24)));
    } catch {
      try {
        localStorage.setItem(COLLECTION_STORAGE_KEY, JSON.stringify(list.slice(0, 12)));
      } catch {
        /* ignore quota errors */
      }
    }
  }

  function loadCollection() {
    try {
      const raw = localStorage.getItem(COLLECTION_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const seenDefaultKeys = new Set();
      const cleaned = [];
      for (const item of parsed) {
        if (!item.isCustom) {
          const key = item.orderId || item.designId || item.title;
          if (seenDefaultKeys.has(key)) continue;
          seenDefaultKeys.add(key);
        }
        cleaned.push(item);
      }
      if (cleaned.length !== parsed.length) {
        saveCollection(cleaned);
      }
      return cleaned;
    } catch {
      return [];
    }
  }

  function captureGarmentThumbnail() {
    const thumb = document.createElement("canvas");
    thumb.width = 256;
    thumb.height = 256;
    const ctx = thumb.getContext("2d");
    ctx.fillStyle = game.order?.garmentColor || "#f3ece0";
    ctx.fillRect(0, 0, 256, 256);
    if (studio?.garmentCanvas) {
      ctx.drawImage(studio.garmentCanvas, 0, 0, 256, 256);
    }
    return thumb.toDataURL("image/jpeg", 0.84);
  }

  function saveCurrentDesignToCollection(totalScore) {
    if (!game.order) return;
    const list = loadCollection();
    const isCustom = game.order.designId === "custom";
    const entry = {
      id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      orderId: game.order.id || "",
      designId: game.order.designId || "",
      title: game.order.title || "無題の作品",
      bodyLabel: game.order.garmentLabel || "Tシャツ",
      bodyType: game.order.garmentType || "tshirt",
      bodyColor: game.order.garmentColor || "#f3ece0",
      inkName: game.activeInkName || game.order.inkName || "カスタムインク",
      inkHex: game.activeInkHex || game.order.inkColor || "#1d3557",
      inkTypeLabel: game.order.inkTypeLabel || "油性インク",
      isCustom,
      score: Number.isFinite(totalScore) ? totalScore : 0,
      profit: game.profit || 0,
      thumb: captureGarmentThumbnail(),
      createdAt: new Date().toLocaleString("ja-JP", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    if (!isCustom) {
      const existingIdx = list.findIndex(
        (x) =>
          !x.isCustom &&
          ((x.orderId && x.orderId === entry.orderId) ||
            (x.designId && x.designId === entry.designId) ||
            x.title === entry.title)
      );
      if (existingIdx >= 0) {
        entry.score = Math.max(entry.score, Number(list[existingIdx].score) || 0);
        list.splice(existingIdx, 1);
      }
    }

    list.unshift(entry);
    saveCollection(list);
  }

  function getCollectionViewer() {
    if (!colModelViewer && col3dCanvas) {
      try {
        colModelViewer = new CollectionModelViewer(col3dCanvas);
      } catch {
        colModelViewer = null;
      }
    }
    return colModelViewer;
  }

  function selectCollectionItem(item) {
    if (!item) return;
    colSelectedId = item.id;
    if (colStageWrap) colStageWrap.classList.remove("hidden");
    if (colStageTitle) colStageTitle.textContent = item.title || "無題の作品";
    if (colStageSub) {
      const poseNote =
        item.bodyType === "tote"
          ? "👜 モデルが手持ちで展示中（ドラッグで自由回転）"
          : "🧍 モデルが着用して回転展示中（ドラッグで自由回転）";
      colStageSub.textContent = `${item.bodyLabel} • ${poseNote}`;
    }
    const viewer = getCollectionViewer();
    if (viewer) {
      viewer.showItem(item);
      viewer.setAutoSpin(colSpinning);
      viewer.setActive(true);
    }
    if (colGrid) {
      colGrid.querySelectorAll(".col-card").forEach((c) => {
        c.classList.toggle("selected", c.dataset.colId === item.id);
      });
    }
  }

  function renderCollectionGrid() {
    if (!colGrid) return;
    const list = loadCollection();
    if (colCountSub) colCountSub.textContent = `保存済み ${list.length}作品`;
    if (list.length === 0) {
      if (colStageWrap) colStageWrap.classList.add("hidden");
      colModelViewer?.setActive(false);
      colGrid.innerHTML = `
        <div style="grid-column:1/-1;text-align:center;padding:36px 16px;color:#94a3b8;">
          <div style="font-size:36px;margin-bottom:8px;">🖼</div>
          <div style="font-weight:700;color:#e2e8f0;margin-bottom:6px;">まだ保存された作品がありません</div>
          <div style="font-size:12px;">案件を納品（STEP 8）またはオリジナルデザインを制作完了すると、自動でここにコレクションされます。</div>
        </div>
      `;
      return;
    }

    const activeItem = list.find((x) => x.id === colSelectedId) || list[0];
    colSelectedId = activeItem.id;

    colGrid.innerHTML = list
      .map(
        (item) => `
      <article class="col-card ${item.id === colSelectedId ? "selected" : ""}" data-col-id="${escapeHtml(item.id)}">
        <div class="col-thumb-wrap" style="background:${escapeHtml(item.bodyColor)};">
          <img src="${item.thumb}" alt="${escapeHtml(item.title)}" loading="lazy" />
          ${item.isCustom ? '<span class="col-custom-badge">ORIGINAL</span>' : ""}
        </div>
        <div class="col-meta">
          <div class="col-title">${escapeHtml(item.title)}</div>
          <div class="col-tags">
            <span>${escapeHtml(item.bodyLabel)}</span>
            <span>
              <i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${escapeHtml(item.inkHex)};vertical-align:-1px;margin-right:3px;border:1px solid rgba(255,255,255,0.4);"></i>
              ${escapeHtml(item.inkName)}（${escapeHtml(item.inkTypeLabel)}）
            </span>
          </div>
          <div class="col-foot">
            <span>⭐ ${item.score}点 • ${escapeHtml(item.createdAt)}</span>
            <button class="btn btn-ghost btn-sm col-del-btn" type="button" data-del-id="${escapeHtml(item.id)}" style="padding:2px 8px;font-size:11px;">削除</button>
          </div>
        </div>
      </article>
    `
      )
      .join("");

    colGrid.querySelectorAll(".col-card").forEach((card) => {
      card.addEventListener("click", () => {
        const found = list.find((x) => x.id === card.dataset.colId);
        if (found) selectCollectionItem(found);
      });
    });

    colGrid.querySelectorAll(".col-del-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const targetId = btn.dataset.delId;
        const next = loadCollection().filter((x) => x.id !== targetId);
        saveCollection(next);
        renderCollectionGrid();
      });
    });

    selectCollectionItem(activeItem);
  }

  function closeCollectionModal() {
    collectionModal?.classList.add("hidden");
    colModelViewer?.setActive(false);
  }

  function openCollectionModal() {
    if (collectionModal) collectionModal.classList.remove("hidden");
    renderCollectionGrid();
  }

  function buildBinarizedStencilFromImage(img, threshold, invert) {
    const out = document.createElement("canvas");
    out.width = ART_SIZE;
    out.height = ART_SIZE;
    const ctx = out.getContext("2d");

    const tmp = document.createElement("canvas");
    tmp.width = ART_SIZE;
    tmp.height = ART_SIZE;
    const tctx = tmp.getContext("2d");
    tctx.fillStyle = "#ffffff";
    tctx.fillRect(0, 0, ART_SIZE, ART_SIZE);

    const margin = 56;
    const maxDim = ART_SIZE - margin * 2;
    const scale = Math.min(maxDim / Math.max(1, img.width), maxDim / Math.max(1, img.height));
    const dw = img.width * scale;
    const dh = img.height * scale;
    const dx = (ART_SIZE - dw) / 2;
    const dy = (ART_SIZE - dh) / 2;
    tctx.drawImage(img, dx, dy, dw, dh);

    const srcData = tctx.getImageData(0, 0, ART_SIZE, ART_SIZE);
    const dstData = ctx.createImageData(ART_SIZE, ART_SIZE);
    const s = srcData.data;
    const d = dstData.data;

    for (let i = 0; i < s.length; i += 4) {
      const lum = 0.299 * s[i] + 0.587 * s[i + 1] + 0.114 * s[i + 2];
      const isInk = invert ? lum > threshold : lum < threshold;
      if (isInk) {
        d[i] = 17;
        d[i + 1] = 17;
        d[i + 2] = 17;
        d[i + 3] = 255;
      } else {
        d[i] = 0;
        d[i + 1] = 0;
        d[i + 2] = 0;
        d[i + 3] = 0;
      }
    }
    ctx.putImageData(dstData, 0, 0);
    return out;
  }

  function renderImportPreview() {
    if (!impPreviewCanvas) return;
    const ctx = impPreviewCanvas.getContext("2d");
    const W = impPreviewCanvas.width;
    const H = impPreviewCanvas.height;
    ctx.fillStyle = impState.bodyColor || "#f3ece0";
    ctx.fillRect(0, 0, W, H);

    if (!impState.img) {
      ctx.fillStyle = "rgba(15,23,42,0.45)";
      ctx.font = "700 20px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("画像を選択するとここに版下プレビューが表示されます", W / 2, H / 2);
      return;
    }

    const stencil = buildBinarizedStencilFromImage(impState.img, impState.threshold, impState.invert);
    const activeHex = normalizeHex(impState.inkHex) || (INK_PALETTE.find((x) => x.id === impState.inkId) || INK_PALETTE[0]).hex;
    const tinted = document.createElement("canvas");
    tinted.width = ART_SIZE;
    tinted.height = ART_SIZE;
    const tctx = tinted.getContext("2d");
    tctx.drawImage(stencil, 0, 0);
    tctx.globalCompositeOperation = "source-in";
    tctx.fillStyle = activeHex;
    tctx.fillRect(0, 0, ART_SIZE, ART_SIZE);

    ctx.drawImage(tinted, 0, 0, W, H);
  }

  function renderImportSwatches() {
    if (impBodyColors) {
      impBodyColors.innerHTML = IMPORT_BODY_PALETTE.map(
        (c) => `
        <button type="button" class="swatch ${impState.bodyColor === c.hex ? "active" : ""}" data-body-hex="${c.hex}" title="${c.name}" style="background:${c.hex};"></button>
      `
      ).join("");
      impBodyColors.querySelectorAll(".swatch").forEach((b) => {
        b.addEventListener("click", () => {
          impState.bodyColor = b.dataset.bodyHex;
          renderImportSwatches();
          renderImportPreview();
        });
      });
    }
    if (impInkColors) {
      impInkColors.innerHTML = INK_PALETTE.map(
        (c) => `
        <button type="button" class="swatch ${impState.inkId === c.id ? "active" : ""}" data-ink-id="${c.id}" title="${c.name}" style="background:${c.hex};"></button>
      `
      ).join("");
      impInkColors.querySelectorAll(".swatch").forEach((b) => {
        b.addEventListener("click", () => {
          const picked = INK_PALETTE.find((x) => x.id === b.dataset.inkId) || INK_PALETTE[0];
          impState.inkId = picked.id;
          impState.inkHex = picked.hex;
          impState.inkName = picked.name;
          syncInkPickerInputs();
          renderImportSwatches();
          renderImportPreview();
        });
      });
    }
    const savedList = loadSavedCustomColors();
    if (impSavedColorsWrap && impSavedColors) {
      impSavedColorsWrap.classList.toggle("hidden", savedList.length === 0);
      impSavedColors.innerHTML = savedList
        .map((c) => {
          const isSel = impState.inkId === "custom" && normalizeHex(impState.inkHex) === c.hex;
          const safeName = escapeHtml ? escapeHtml(c.name) : c.name;
          return `
            <span class="imp-saved-swatch-wrap">
              <button
                type="button"
                class="swatch ${isSel ? "active" : ""}"
                data-saved-hex="${c.hex}"
                data-saved-name="${safeName}"
                title="${safeName} (${c.hex.toUpperCase()})"
                style="background:${c.hex};"
              ></button>
              <button type="button" class="imp-saved-del" data-del-hex="${c.hex}" title="この色を削除" aria-label="${safeName}を削除">×</button>
            </span>
          `;
        })
        .join("");
      impSavedColors.querySelectorAll("[data-saved-hex]").forEach((b) => {
        b.addEventListener("click", () => {
          impState.inkId = "custom";
          impState.inkHex = b.dataset.savedHex;
          impState.inkName = b.dataset.savedName || b.dataset.savedHex.toUpperCase();
          syncInkPickerInputs();
          renderImportSwatches();
          renderImportPreview();
        });
      });
      impSavedColors.querySelectorAll("[data-del-hex]").forEach((b) => {
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          const targetHex = b.dataset.delHex;
          const next = loadSavedCustomColors().filter((x) => x.hex !== targetHex);
          saveCustomColors(next);
          renderImportSwatches();
        });
      });
    }
    syncInkPickerInputs();
  }

  function openImportModal() {
    renderImportSwatches();
    renderImportPreview();
    if (importModal) importModal.classList.remove("hidden");
  }

  // Bind UI events
  btnColSpinToggle?.addEventListener("click", () => {
    colSpinning = !colSpinning;
    colModelViewer?.setAutoSpin(colSpinning);
    btnColSpinToggle.textContent = colSpinning ? "⏸ 回転停止" : "▶ 回転再開";
  });

  document.getElementById("btn-col-zoom-in")?.addEventListener("click", () => colModelViewer?.adjustZoom(-0.42));
  document.getElementById("btn-col-zoom-out")?.addEventListener("click", () => colModelViewer?.adjustZoom(0.42));
  document.getElementById("btn-col-zoom-full")?.addEventListener("click", () => colModelViewer?.setZoom(3.45));

  document.getElementById("btn-open-collection")?.addEventListener("click", openCollectionModal);
  document.getElementById("btn-close-col")?.addEventListener("click", closeCollectionModal);
  document.getElementById("btn-col-to-import")?.addEventListener("click", () => {
    closeCollectionModal();
    openImportModal();
  });
  document.getElementById("btn-open-import")?.addEventListener("click", openImportModal);
  document.getElementById("btn-close-imp")?.addEventListener("click", () => importModal?.classList.add("hidden"));

  impFileInput?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        impState.img = img;
        const baseName = file.name.replace(/\.[^.]+$/, "").slice(0, 24);
        if (impDesignTitle && baseName) impDesignTitle.value = baseName;
        if (btnStartCustomCraft) {
          btnStartCustomCraft.disabled = false;
          btnStartCustomCraft.textContent = "🎨 このデザインでシルクスクリーン制作を始める";
        }
        renderImportPreview();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  impThreshSlider?.addEventListener("input", () => {
    impState.threshold = Number(impThreshSlider.value);
    if (impThreshVal) impThreshVal.textContent = String(impState.threshold);
    renderImportPreview();
  });

  impInvertCheck?.addEventListener("change", () => {
    impState.invert = Boolean(impInvertCheck.checked);
    renderImportPreview();
  });

  impBodyGrid?.querySelectorAll("[data-body]").forEach((btn) => {
    btn.addEventListener("click", () => {
      impState.bodyType = btn.dataset.body;
      impBodyGrid.querySelectorAll("[data-body]").forEach((x) => x.classList.toggle("selected", x === btn));
    });
  });

  impInkOilBtn?.addEventListener("click", () => {
    impState.inkType = "oil";
    impInkOilBtn.className = "btn btn-primary btn-sm";
    if (impInkWaterBtn) impInkWaterBtn.className = "btn btn-ghost btn-sm";
  });

  impInkWaterBtn?.addEventListener("click", () => {
    impState.inkType = "water";
    impInkWaterBtn.className = "btn btn-primary btn-sm";
    if (impInkOilBtn) impInkOilBtn.className = "btn btn-ghost btn-sm";
  });

  impInkPicker?.addEventListener("input", () => {
    const hex = normalizeHex(impInkPicker.value);
    if (!hex) return;
    impState.inkId = "custom";
    impState.inkHex = hex;
    impState.inkName = (impInkNameInput?.value || "").trim() || `オリジナル (${hex.toUpperCase()})`;
    if (impInkHexInput) impInkHexInput.value = hex.toUpperCase();
    renderImportSwatches();
    renderImportPreview();
  });

  impInkHexInput?.addEventListener("input", () => {
    const hex = normalizeHex(impInkHexInput.value);
    if (!hex) return;
    impState.inkId = "custom";
    impState.inkHex = hex;
    impState.inkName = (impInkNameInput?.value || "").trim() || `オリジナル (${hex.toUpperCase()})`;
    if (impInkPicker) impInkPicker.value = hex;
    renderImportSwatches();
    renderImportPreview();
  });

  btnImpSaveColor?.addEventListener("click", () => {
    const hex = normalizeHex(impState.inkHex || impInkPicker?.value);
    if (!hex) return;
    const rawName = (impInkNameInput?.value || "").trim();
    const label = rawName || `カスタム ${hex.toUpperCase()}`;
    const list = loadSavedCustomColors().filter((x) => x.hex !== hex);
    list.unshift({ id: `c_${hex.slice(1)}`, name: label.slice(0, 14), hex });
    saveCustomColors(list);
    impState.inkId = "custom";
    impState.inkHex = hex;
    impState.inkName = label.slice(0, 14);
    if (impInkNameInput) impInkNameInput.value = "";
    renderImportSwatches();
    renderImportPreview();
  });

  btnStartCustomCraft?.addEventListener("click", () => {
    if (!impState.img) return;
    const stencilCanvas = buildBinarizedStencilFromImage(impState.img, impState.threshold, impState.invert);
    setCustomDesignCanvas(stencilCanvas);

    const bodySpec = IMPORT_BODY_SPECS[impState.bodyType] || IMPORT_BODY_SPECS.tshirt;
    const presetInk = INK_PALETTE.find((x) => x.id === impState.inkId);
    const chosenHex = normalizeHex(impState.inkHex) || presetInk?.hex || INK_PALETTE[0].hex;
    const chosenName = impState.inkName || presetInk?.name || `オリジナル (${chosenHex.toUpperCase()})`;
    const chosenInkId = presetInk ? presetInk.id : "custom";
    const recommendedDryer = getRecommendedDryerId({
      inkType: impState.inkType,
      thickness: bodySpec.thickness,
    });

    const customTitle = (impDesignTitle?.value || "").trim() || "オリジナルプリント作品";
    const customOrder = {
      id: `custom-${Date.now()}`,
      title: customTitle,
      clientName: "オリジナル制作",
      clientAvatar: "🎨",
      designId: "custom",
      garmentType: bodySpec.garmentType,
      garmentLabel: bodySpec.garmentLabel,
      packingMethod: bodySpec.packingMethod,
      packingLabel: bodySpec.packingLabel,
      thickness: bodySpec.thickness,
      thicknessLabel: bodySpec.thicknessLabel,
      inkType: impState.inkType,
      inkTypeLabel: impState.inkType === "oil" ? "油性インク" : "水性インク",
      recommendedDryer,
      garmentColor: impState.bodyColor,
      inkId: chosenInkId,
      inkColor: chosenHex,
      inkName: chosenName,
      requiredCoatPasses:
        (impState.bodyColor === "#1f2937" || impState.bodyColor === "#14161a") && chosenInkId === "white" ? 2 : 1,
      quantity: 20,
      interactiveBatch: 2,
      budget: 36000,
      materialCost: 13000,
      idealQuote: 32000,
      vectorTarget: { threshold: 132, smooth: 2 },
      exposureTargetSec: 6.0,
      greeting: "インポートしたオリジナルデザインでシルクスクリーン制作を開始します！",
      dialogueChoices: [
        {
          text: "オリジナルデザインで制作を進めます！",
          clientReply: "バッチリ仕上げましょう！",
          bonus: 20,
        },
      ],
    };

    importModal?.classList.add("hidden");
    setArtisanMode(false);
    startOrder(customOrder, false);
    game.scores.quote = 100;
    game.profit = 19000;
    game.totalQuote = 32000;
    goToStep("vector");
  });

  function hideAllModals() {
    closeCollectionModal();
    importModal?.classList.add("hidden");
  }

  return {
    saveCurrentDesignToCollection,
    openCollectionModal,
    closeCollectionModal,
    openImportModal,
    hideAllModals,
  };
}
