/**
 * STEP 2 / 8 — PC Photoshop-Style Vectorization & Registration Marks (トンボ).
 * Extracted from app.js to keep stage logic modular.
 */
import {
  ART_SIZE,
  drawDesignMotif,
  drawCenterRegistrationMarks,
  buildPrintableStencil,
} from "../artwork.js";

export function renderVectorStage({
  game,
  studio,
  panel,
  psModal,
  setHint,
  notifyStageReady,
  playStepClearEffect,
  goToStep,
  autoTraceEnabled = false,
  setOpenPsEditorFn,
}) {
  studio.setStation("desk");

  const blurryCanvas = document.createElement("canvas");
  blurryCanvas.width = ART_SIZE;
  blurryCanvas.height = ART_SIZE;
  const bctx = blurryCanvas.getContext("2d");
  bctx.fillStyle = "#ece9e2";
  bctx.fillRect(0, 0, ART_SIZE, ART_SIZE);
  bctx.save();
  bctx.filter = "blur(6.5px)";
  bctx.globalAlpha = 0.72;
  bctx.drawImage(game.rasterCanvas, 0, 0, ART_SIZE, ART_SIZE);
  bctx.restore();

  const sharpCanvas = document.createElement("canvas");
  sharpCanvas.width = ART_SIZE;
  sharpCanvas.height = ART_SIZE;
  const shCtx = sharpCanvas.getContext("2d", { willReadFrequently: true });
  drawDesignMotif(shCtx, game.order.designId, ART_SIZE);

  const G = 12;
  const shImg = shCtx.getImageData(0, 0, ART_SIZE, ART_SIZE).data;
  const cells = new Uint8Array(G * G);
  let totalCells = 0;
  let clearedCells = 0;
  const cellPx = ART_SIZE / G;
  for (let gy = 0; gy < G; gy++) {
    for (let gx = 0; gx < G; gx++) {
      let hasArt = false;
      for (let py = 0; py < cellPx && !hasArt; py += 4) {
        for (let px = 0; px < cellPx; px += 4) {
          const x = Math.floor(gx * cellPx + px);
          const y = Math.floor(gy * cellPx + py);
          if (shImg[(y * ART_SIZE + x) * 4 + 3] > 100) {
            hasArt = true;
            break;
          }
        }
      }
      if (hasArt) {
        cells[gy * G + gx] = 1;
        totalCells++;
      }
    }
  }

  const revealMask = document.createElement("canvas");
  revealMask.width = ART_SIZE;
  revealMask.height = ART_SIZE;
  const maskCtx = revealMask.getContext("2d");

  const tempSharp = document.createElement("canvas");
  tempSharp.width = ART_SIZE;
  tempSharp.height = ART_SIZE;
  const tsCtx = tempSharp.getContext("2d");

  studio.updateFilmCanvas(blurryCanvas, true);
  setHint("3Dデスク上のPC画面（デザイン）をクリックして、ぼやけた輪郭を鮮明にベクター化しよう！");

  let sharpnessPct = 0;
  let regMarks = false;
  let editorCommitted = false;
  let tomboDragX = ART_SIZE * 0.78;
  let tomboDragging = false;
  let tomboDragOffsetX = 0;
  let tomboDropWarn = "";
  const ripples = [];

  function buildFinalStencil() {
    const out = document.createElement("canvas");
    out.width = ART_SIZE;
    out.height = ART_SIZE;
    const octx = out.getContext("2d");
    octx.drawImage(sharpCanvas, 0, 0);
    if (regMarks) drawCenterRegistrationMarks(octx, ART_SIZE);
    game.stencilCanvas = out;
    game.printableStencil = buildPrintableStencil(out);
  }

  function drawPanel() {
    panel.innerHTML = `
      <div class="panel-eyebrow">STEP 2 / 8 • PCで画像ベクター処理</div>
      <h2>PC上で輪郭を鮮明にベクター化</h2>
      <p>3Dの<strong>PCモニター上のデザインをクリック</strong>して編集画面を開き、ぼやけた輪郭をクリックでくっきり鮮明なベクターに変換しましょう。</p>

      <div class="card-box">
        <div class="meter-label"><span>作業ステータス</span><strong style="color:${editorCommitted ? "#86efac" : "#fde68a"}">${editorCommitted ? "ベクター化＋トンボ完了" : "PCで編集待ち"}</strong></div>
        <div class="meter-label"><span>輪郭の鮮明化</span><strong>${sharpnessPct}%</strong></div>
        <div class="meter-track"><div class="meter-fill" style="width:${sharpnessPct}%"></div></div>
        <button class="btn btn-uv btn-full" id="btn-open-ps">
          ${editorCommitted ? "Photoshop風エディタで確認する" : "PCでPhotoshop風エディタを開く"}
        </button>
        ${
          autoTraceEnabled && !editorCommitted
            ? `<button class="btn btn-ok btn-full" id="btn-auto-trace" type="button" style="margin-top:6px;">✨ オートトレース実行（自動化設備）</button>`
            : ""
        }
      </div>

      <button class="btn btn-primary btn-full" id="btn-export-film" ${editorCommitted ? "" : "disabled"}>
        ${editorCommitted ? "フィルム出力して製版へ進む" : "PCで輪郭の鮮明化＆トンボ打ちを完了してください"}
      </button>
    `;

    panel.querySelector("#btn-open-ps").addEventListener("click", openPsEditor);
    panel.querySelector("#btn-auto-trace")?.addEventListener("click", () => {
      sharpnessPct = 100;
      regMarks = true;
      editorCommitted = true;
      buildFinalStencil();
      studio.updateFilmCanvas(game.stencilCanvas, true);
      game.scores.vector = 96;
      setHint("オートトレース完了！フィルム出力して製版へ進めます");
      drawPanel();
      notifyStageReady("✨ オートトレース完了！製版へ進めます", () => {
        playStepClearEffect("ベクター版下出力完了！", () => goToStep("emulsion"));
      });
    });
    panel.querySelector("#btn-export-film").addEventListener("click", () => {
      playStepClearEffect("ベクター版下出力完了！", () => goToStep("emulsion"));
    });
  }

  function openPsEditor() {
    psModal.classList.remove("hidden");
    const psCanvas = document.getElementById("ps-canvas");
    const psCtx = psCanvas.getContext("2d");
    const valVq = document.getElementById("ps-val-vq");
    const barVq = document.getElementById("ps-bar-vq");
    const badge = document.getElementById("ps-click-badge");
    const btnTombo = document.getElementById("ps-btn-tombo");
    const btnApply = document.getElementById("ps-btn-apply");
    const btnClose = document.getElementById("ps-btn-close");
    const docTitle = document.getElementById("ps-doc-title");
    const psWorkspace = document.getElementById("ps-workspace");
    const btnTogglePsGuide = document.getElementById("ps-btn-toggle-guide");
    const psCompactBar = document.getElementById("ps-compact-bar");
    const psCompactVq = document.getElementById("ps-compact-vq");
    const psCompactBarFill = document.getElementById("ps-compact-bar-fill");
    const psCompactTombo = document.getElementById("ps-compact-tombo");
    const psCompactApply = document.getElementById("ps-compact-apply");

    let psGuideHidden = false;
    function syncPsGuideVisibility() {
      if (!psWorkspace) return;
      psWorkspace.classList.toggle("guide-hidden", psGuideHidden);
      if (psCompactBar) psCompactBar.classList.toggle("hidden", !psGuideHidden);
      if (btnTogglePsGuide) {
        btnTogglePsGuide.textContent = psGuideHidden ? "ガイドを表示 (H)" : "ガイドを隠す (H)";
      }
    }
    syncPsGuideVisibility();
    if (btnTogglePsGuide) {
      btnTogglePsGuide.onclick = () => {
        psGuideHidden = !psGuideHidden;
        syncPsGuideVisibility();
      };
    }
    if (psCompactTombo) psCompactTombo.onclick = () => btnTombo.click();
    if (psCompactApply) psCompactApply.onclick = () => btnApply.click();

    docTitle.textContent = `${game.order.designId}_artwork.psd @ 100%`;

    function sharpenAt(x, y) {
      maskCtx.fillStyle = "#ffffff";
      maskCtx.beginPath();
      maskCtx.arc(x, y, 92, 0, Math.PI * 2);
      maskCtx.fill();

      const rCells = 2.35;
      const gxC = (x / ART_SIZE) * G;
      const gyC = (y / ART_SIZE) * G;
      for (let gy = 0; gy < G; gy++) {
        for (let gx = 0; gx < G; gx++) {
          const idx = gy * G + gx;
          if (cells[idx] === 1 && Math.hypot(gx + 0.5 - gxC, gy + 0.5 - gyC) <= rCells) {
            cells[idx] = 2;
            clearedCells++;
          }
        }
      }

      const rawPct = totalCells > 0 ? Math.round((clearedCells / totalCells) * 100) : 100;
      if (rawPct >= 90) {
        sharpnessPct = 100;
        maskCtx.fillStyle = "#ffffff";
        maskCtx.fillRect(0, 0, ART_SIZE, ART_SIZE);
        buildFinalStencil();
        studio.updateFilmCanvas(game.stencilCanvas, true);
      } else {
        sharpnessPct = rawPct;
      }

      ripples.push({ x, y, born: performance.now() });
      game.scores.vector = Math.min(100, Math.round(sharpnessPct * 0.85 + (regMarks ? 15 : 0)));
      renderPsCanvas();
    }

    function renderPsCanvas() {
      psCtx.clearRect(0, 0, ART_SIZE, ART_SIZE);
      psCtx.drawImage(blurryCanvas, 0, 0, ART_SIZE, ART_SIZE);

      tsCtx.clearRect(0, 0, ART_SIZE, ART_SIZE);
      tsCtx.fillStyle = "#ffffff";
      tsCtx.fillRect(0, 0, ART_SIZE, ART_SIZE);
      tsCtx.drawImage(sharpCanvas, 0, 0, ART_SIZE, ART_SIZE);
      tsCtx.globalCompositeOperation = "destination-in";
      tsCtx.drawImage(revealMask, 0, 0, ART_SIZE, ART_SIZE);
      tsCtx.globalCompositeOperation = "source-over";
      psCtx.drawImage(tempSharp, 0, 0, ART_SIZE, ART_SIZE);

      if (sharpnessPct < 100) {
        psCtx.save();
        let shown = 0;
        for (let gy = 0; gy < G && shown < 6; gy += 2) {
          for (let gx = 0; gx < G && shown < 6; gx += 2) {
            if (cells[gy * G + gx] === 1) {
              const cx = (gx + 0.5) * cellPx;
              const cy = (gy + 0.5) * cellPx;
              psCtx.beginPath();
              psCtx.arc(cx, cy, 17, 0, Math.PI * 2);
              psCtx.strokeStyle = "rgba(255, 255, 255, 0.95)";
              psCtx.lineWidth = 6;
              psCtx.stroke();
              psCtx.beginPath();
              psCtx.arc(cx, cy, 17, 0, Math.PI * 2);
              psCtx.fillStyle = "rgba(2, 132, 199, 0.34)";
              psCtx.fill();
              psCtx.strokeStyle = "#0284c7";
              psCtx.lineWidth = 3.5;
              psCtx.stroke();
              psCtx.beginPath();
              psCtx.arc(cx, cy, 4.5, 0, Math.PI * 2);
              psCtx.fillStyle = "#0369a1";
              psCtx.fill();
              shown++;
            }
          }
        }
        psCtx.restore();
      }

      const now = performance.now();
      let hasActiveRipples = false;
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        const age = (now - rp.born) / 420;
        if (age >= 1) {
          ripples.splice(i, 1);
          continue;
        }
        hasActiveRipples = true;
        const r = 24 + age * 72;
        psCtx.save();
        psCtx.strokeStyle = `rgba(49, 168, 255, ${(1 - age).toFixed(2)})`;
        psCtx.lineWidth = 3;
        psCtx.beginPath();
        psCtx.arc(rp.x, rp.y, r, 0, Math.PI * 2);
        psCtx.stroke();

        psCtx.fillStyle = `rgba(255, 255, 255, ${(1 - age).toFixed(2)})`;
        for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
          psCtx.fillRect(rp.x + dx - 4, rp.y + dy - 4, 8, 8);
          psCtx.strokeRect(rp.x + dx - 4, rp.y + dy - 4, 8, 8);
        }
        psCtx.restore();
      }

      // 5) Center alignment guide line & draggable Tombo strip after vectorization is 100%
      if (sharpnessPct >= 100 && !regMarks) {
        const cx = ART_SIZE / 2;
        const aligned = Math.abs(tomboDragX - cx) <= 26;

        // Subtle vertical center reference line through the middle of the design
        psCtx.save();
        psCtx.strokeStyle = aligned ? "rgba(34, 197, 94, 0.75)" : "rgba(14, 165, 233, 0.42)";
        psCtx.lineWidth = aligned ? 2.5 : 1.8;
        psCtx.setLineDash([8, 6]);
        psCtx.beginPath();
        psCtx.moveTo(cx, 6);
        psCtx.lineTo(cx, ART_SIZE - 6);
        psCtx.stroke();
        psCtx.setLineDash([]);

        // Target drop circles at top & bottom center
        for (const ty of [28, ART_SIZE - 28]) {
          psCtx.beginPath();
          psCtx.arc(cx, ty, 18, 0, Math.PI * 2);
          psCtx.strokeStyle = aligned ? "rgba(34, 197, 94, 0.85)" : "rgba(14, 165, 233, 0.48)";
          psCtx.lineWidth = 2;
          psCtx.setLineDash([4, 4]);
          psCtx.stroke();
          psCtx.setLineDash([]);
        }

        // Draggable Tombo design overlay strip (contains top & bottom registration marks!)
        const drawX = aligned && tomboDragging ? cx : tomboDragX;
        const stripW = 54;
        psCtx.fillStyle = aligned ? "rgba(34, 197, 94, 0.16)" : "rgba(14, 165, 233, 0.14)";
        psCtx.strokeStyle = aligned ? "#16a34a" : "#0284c7";
        psCtx.lineWidth = 2.5;
        psCtx.fillRect(drawX - stripW / 2, 6, stripW, ART_SIZE - 12);
        psCtx.strokeRect(drawX - stripW / 2, 6, stripW, ART_SIZE - 12);

        // Draw crisp top & bottom Tombo crosshairs inside the draggable strip
        psCtx.strokeStyle = "#111827";
        psCtx.lineWidth = 2.4;
        for (const ty of [28, ART_SIZE - 28]) {
          psCtx.beginPath();
          psCtx.moveTo(drawX - 18, ty);
          psCtx.lineTo(drawX + 18, ty);
          psCtx.moveTo(drawX, ty - 16);
          psCtx.lineTo(drawX, ty + 16);
          psCtx.stroke();
          psCtx.beginPath();
          psCtx.arc(drawX, ty, 7, 0, Math.PI * 2);
          psCtx.stroke();
        }

        // Drag handle pill in the middle of the Tombo strip
        psCtx.fillStyle = aligned ? "#15803d" : "#0369a1";
        psCtx.fillRect(drawX - 24, ART_SIZE / 2 - 14, 48, 28);
        psCtx.fillStyle = "#ffffff";
        psCtx.font = "bold 12px sans-serif";
        psCtx.textAlign = "center";
        psCtx.textBaseline = "middle";
        psCtx.fillText(aligned ? "離す!" : "⇄トンボ", drawX, ART_SIZE / 2);
        psCtx.restore();
      } else if (regMarks) {
        drawCenterRegistrationMarks(psCtx, ART_SIZE);
      }

      valVq.textContent = `${sharpnessPct}%`;
      barVq.style.width = `${sharpnessPct}%`;

      if (sharpnessPct < 100) {
        badge.classList.remove("hidden");
        badge.innerHTML =
          'ぼやけた部分を<span class="ps-em-res">クリックすると解像度UP！</span> <span class="ps-em-free">青い丸以外をクリックしてもOK</span>';
      } else if (!regMarks) {
        badge.classList.remove("hidden");
        badge.textContent =
          tomboDropWarn ||
          "中央に薄い基準線が出ました！トンボ枠を中央の線へドラッグ＆ドロップしよう";
      } else {
        badge.classList.remove("hidden");
        badge.textContent = "✨ ベクター化＆トンボ完了！Enterキー（または確定ボタン）で次の工程へ進めます";
      }

      btnTombo.className = regMarks ? "btn btn-ok btn-full" : "btn btn-ghost btn-full";
      btnTombo.textContent = regMarks
        ? "✓ 上下中央トンボ配置済み"
        : sharpnessPct < 100
          ? "✚ 鮮明化100%のあとトンボを中央へドラッグ"
          : "✚ トンボを中央の基準線へドラッグ＆ドロップ";

      const ready = sharpnessPct >= 100 && regMarks;
      btnApply.disabled = !ready;
      btnApply.textContent = ready
        ? "ベクター版下を確定して次へ (Enter)"
        : sharpnessPct < 100
          ? `輪郭をすべて鮮明にしよう (${sharpnessPct}%)`
          : "トンボを中央の基準線へドラッグ＆ドロップ";

      if (psCompactVq) psCompactVq.textContent = `${sharpnessPct}%`;
      if (psCompactBarFill) psCompactBarFill.style.width = `${sharpnessPct}%`;
      if (psCompactTombo) {
        psCompactTombo.className = regMarks ? "btn btn-ok btn-sm" : "btn btn-primary btn-sm";
        psCompactTombo.textContent = regMarks ? "✓ トンボ配置済み" : "✚ 中央基準線へドラッグ";
      }
      if (psCompactApply) {
        psCompactApply.disabled = !ready;
        psCompactApply.textContent = ready ? "確定して次へ (Enter)" : "確定";
      }
      if (psCanvas?.style) {
        psCanvas.style.cursor =
          sharpnessPct < 100 ? "crosshair" : regMarks ? "default" : tomboDragging ? "grabbing" : "grab";
      }

      if (hasActiveRipples && !psModal.classList.contains("hidden")) {
        requestAnimationFrame(renderPsCanvas);
      }
    }

    function placeTomboAtCenter() {
      regMarks = true;
      tomboDragging = false;
      tomboDropWarn = "";
      tomboDragX = ART_SIZE / 2;
      game.scores.vector = Math.min(100, Math.round(sharpnessPct * 0.85 + 15));
      buildFinalStencil();
      studio.updateFilmCanvas(game.stencilCanvas, true);
      renderPsCanvas();
    }

    function canvasCoords(e) {
      const rect = psCanvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * ART_SIZE,
        y: ((e.clientY - rect.top) / rect.height) * ART_SIZE,
      };
    }

    const vectorCallout = document.getElementById("ps-vector-callout");
    const vectorCalloutClose = document.getElementById("ps-callout-close");
    const dismissVectorCallout = () => {
      if (vectorCallout) vectorCallout.classList.add("hidden");
    };
    if (vectorCallout) {
      vectorCallout.classList.toggle(
        "hidden",
        sharpnessPct >= 100 || Boolean(game.artisanMode) || Boolean(game.guideHidden)
      );
      vectorCallout.onclick = (e) => {
        e.stopPropagation();
        dismissVectorCallout();
      };
    }
    if (vectorCalloutClose) {
      vectorCalloutClose.onclick = (e) => {
        e.stopPropagation();
        dismissVectorCallout();
      };
    }

    psCanvas.onpointerdown = (e) => {
      dismissVectorCallout();
      const { x, y } = canvasCoords(e);
      if (sharpnessPct < 100) {
        // Click-only vectorization (long-press / drag painting disabled!)
        sharpenAt(x, y);
        return;
      }
      if (!regMarks) {
        // Start dragging the Tombo design strip onto the center reference line
        if (Math.abs(x - tomboDragX) <= 44) {
          tomboDragging = true;
          tomboDragOffsetX = x - tomboDragX;
          tomboDropWarn = "";
          if (psCanvas.setPointerCapture) {
            try {
              psCanvas.setPointerCapture(e.pointerId);
            } catch {
              // ignore synthetic pointer events
            }
          }
          renderPsCanvas();
        }
      }
    };
    psCanvas.onpointermove = (e) => {
      if (!tomboDragging || regMarks || sharpnessPct < 100) return;
      const { x } = canvasCoords(e);
      tomboDragX = Math.max(36, Math.min(ART_SIZE - 36, x - tomboDragOffsetX));
      renderPsCanvas();
    };
    const finishTomboDrop = () => {
      if (!tomboDragging) return;
      tomboDragging = false;
      const cx = ART_SIZE / 2;
      if (Math.abs(tomboDragX - cx) <= 26) {
        placeTomboAtCenter();
      } else {
        tomboDropWarn = "もう少し中央の薄い基準線に合わせてドロップしよう！";
        renderPsCanvas();
      }
    };
    psCanvas.onpointerup = finishTomboDrop;
    psCanvas.onpointercancel = finishTomboDrop;

    // Also allow HTML5 drag-and-drop from the Tombo button onto the canvas center line
    btnTombo.ondragstart = (e) => {
      if (sharpnessPct < 100 || regMarks) {
        e.preventDefault();
        return;
      }
      e.dataTransfer?.setData("text/plain", "tombo");
    };
    psCanvas.ondragover = (e) => {
      if (sharpnessPct >= 100 && !regMarks) {
        e.preventDefault();
        const { x } = canvasCoords(e);
        tomboDragX = Math.max(36, Math.min(ART_SIZE - 36, x));
        tomboDragging = true;
        renderPsCanvas();
      }
    };
    psCanvas.ondrop = (e) => {
      if (sharpnessPct >= 100 && !regMarks) {
        e.preventDefault();
        const { x } = canvasCoords(e);
        tomboDragX = Math.max(36, Math.min(ART_SIZE - 36, x));
        tomboDragging = true;
        finishTomboDrop();
      }
    };

    btnTombo.onclick = () => {
      if (sharpnessPct < 100) return;
      tomboDropWarn = "キャンバス右側のトンボ枠を中央の薄い基準線へドラッグ＆ドロップしてください";
      renderPsCanvas();
    };

    psModal.querySelectorAll(".ps-tool").forEach((toolBtn) => {
      toolBtn.onclick = () => {
        psModal.querySelectorAll(".ps-tool").forEach((b) => b.classList.remove("active"));
        toolBtn.classList.add("active");
        if (toolBtn.dataset.tool === "tombo" && sharpnessPct >= 100 && !regMarks) {
          tomboDropWarn = "キャンバス上のトンボ枠を中央の薄い基準線へドラッグ＆ドロップしてください";
          renderPsCanvas();
        }
      };
    });

    btnApply.onclick = () => {
      editorCommitted = true;
      buildFinalStencil();
      studio.updateFilmCanvas(game.stencilCanvas, true);
      psModal.classList.add("hidden");
      drawPanel();
      notifyStageReady(
        "ベクター版下＋トンボ完了！",
        () => playStepClearEffect("ベクター版下出力完了！", () => goToStep("emulsion")),
        "フィルム出力へ (Enter)"
      );
    };

    btnClose.onclick = () => {
      if (sharpnessPct >= 100) {
        buildFinalStencil();
        studio.updateFilmCanvas(game.stencilCanvas, true);
        if (regMarks) editorCommitted = true;
      } else {
        studio.updateFilmCanvas(psCanvas, true);
      }
      psModal.classList.add("hidden");
      drawPanel();
      if (editorCommitted) {
        notifyStageReady(
          "ベクター版下＋トンボ完了！",
          () => playStepClearEffect("ベクター版下出力完了！", () => goToStep("emulsion")),
          "フィルム出力へ (Enter)"
        );
      }
    };

    renderPsCanvas();
  }

  setOpenPsEditorFn(openPsEditor);
  drawPanel();
}
