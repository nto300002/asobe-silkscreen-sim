/**
 * Procedural Silkscreen Artwork & Vectorization Engine
 * Generates client raster source images and crisp monochrome stencil masks
 * with vertical center registration marks (トンボ) for aligning with the platen's black center line.
 */

export const ART_SIZE = 512;

let customDesignCanvas = null;

export function setCustomDesignCanvas(canvas) {
  customDesignCanvas = canvas || null;
}

export function drawDesignMotif(ctx, designId, size = ART_SIZE) {
  ctx.save();
  ctx.clearRect(0, 0, size, size);
  if (designId === "custom" && customDesignCanvas) {
    ctx.drawImage(customDesignCanvas, 0, 0, size, size);
    ctx.restore();
    return;
  }
  ctx.fillStyle = "#111111";
  ctx.strokeStyle = "#111111";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const cx = size / 2;
  const cy = size / 2;

  if (designId === "coffee") {
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, 165, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 148, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - 66, cy - 8);
    ctx.lineTo(cx + 66, cy - 8);
    ctx.lineTo(cx + 52, cy + 74);
    ctx.quadraticCurveTo(cx, cy + 94, cx - 52, cy + 74);
    ctx.closePath();
    ctx.fill();

    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.arc(cx + 68, cy + 30, 24, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(cx - 84, cy + 84, 168, 15, 7);
    ctx.fill();

    ctx.lineWidth = 9;
    for (const dx of [-30, 0, 30]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx, cy - 26);
      ctx.bezierCurveTo(cx + dx - 12, cy - 52, cx + dx + 12, cy - 70, cx + dx, cy - 96);
      ctx.stroke();
    }

    ctx.font = "900 30px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("KISSA ROAST", cx, cy + 132);
  } else if (designId === "band") {
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.arc(cx, cy - 10, 134, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 6;
    for (const r of [106, 82, 58]) {
      ctx.beginPath();
      ctx.arc(cx, cy - 10, r, 0.2, Math.PI * 1.65);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(cx + 22, cy - 175);
    ctx.lineTo(cx - 64, cy + 4);
    ctx.lineTo(cx - 4, cy + 4);
    ctx.lineTo(cx - 34, cy + 148);
    ctx.lineTo(cx + 72, cy - 28);
    ctx.lineTo(cx + 12, cy - 28);
    ctx.closePath();
    ctx.fill();

    ctx.fillRect(cx - 160, cy + 132, 320, 42);
    ctx.globalCompositeOperation = "destination-out";
    ctx.font = "900 28px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("NEON ECHO 2026", cx, cy + 163);
    ctx.globalCompositeOperation = "source-over";
  } else if (designId === "bakery") {
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.roundRect(cx - 154, cy - 154, 308, 308, 38);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy + 8, 98, Math.PI, 0);
    ctx.lineTo(cx + 98, cy + 62);
    ctx.quadraticCurveTo(cx, cy + 76, cx - 98, cy + 62);
    ctx.closePath();
    ctx.fill();

    ctx.globalCompositeOperation = "destination-out";
    ctx.lineWidth = 11;
    for (const dx of [-42, 0, 42]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx - 16, cy - 52);
      ctx.lineTo(cx + dx + 16, cy + 10);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";

    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx - 82, cy - 102);
    ctx.quadraticCurveTo(cx, cy - 130, cx + 82, cy - 102);
    ctx.stroke();

    ctx.font = "900 30px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("MUGI BAKERY", cx, cy + 120);
  } else if (designId === "street") {
    // Bold geometric crescent moon + minimalist owl emblem for high-contrast white-on-black tee
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy - 12, 162, 0, Math.PI * 2);
    ctx.stroke();

    // Crescent moon
    ctx.beginPath();
    ctx.arc(cx, cy - 36, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(cx + 36, cy - 58, 76, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";

    // Stylized geometric wings / diamond badge
    ctx.beginPath();
    ctx.moveTo(cx, cy - 10);
    ctx.lineTo(cx + 84, cy + 44);
    ctx.lineTo(cx, cy + 92);
    ctx.lineTo(cx - 84, cy + 44);
    ctx.closePath();
    ctx.fill();

    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(cx - 24, cy + 40, 14, 0, Math.PI * 2);
    ctx.arc(cx + 24, cy + 40, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";

    ctx.beginPath();
    ctx.arc(cx - 24, cy + 40, 6, 0, Math.PI * 2);
    ctx.arc(cx + 24, cy + 40, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = "900 30px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("NIGHT OWL", cx, cy + 138);
  } else if (designId === "dryfit") {
    // Sleek dynamic winged speed emblem for polyester running tee
    ctx.lineWidth = 12;
    for (let i = 0; i < 3; i++) {
      const y = cy - 72 + i * 44;
      ctx.beginPath();
      ctx.moveTo(cx - 155 + i * 18, y);
      ctx.lineTo(cx + 125 - i * 10, y - 24);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx + 155, cy - 68);
    ctx.lineTo(cx + 95, cy + 44);
    ctx.lineTo(cx + 138, cy + 44);
    ctx.lineTo(cx + 178, cy - 68);
    ctx.closePath();
    ctx.fill();
    ctx.font = "900 32px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("RUN FAST 42K", cx, cy + 126);
  } else if (designId === "hoodie") {
    // Bold wave + skateboard deck crest for heavy fleece hoodie
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.roundRect(cx - 148, cy - 148, 296, 296, 28);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(cx - 110, cy - 36, 220, 48, 24);
    ctx.fill();
    for (const wx of [-68, 68]) {
      ctx.beginPath();
      ctx.arc(cx + wx, cy + 32, 20, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = "900 28px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("CONCRETE WAVE", cx, cy - 78);
    ctx.fillText("EST. 2026", cx, cy + 112);
  } else if (designId === "workwear") {
    // Industrial wrench + gear emblem for high-durability auto workwear
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.arc(cx, cy - 16, 128, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 140, cy - 16 + Math.sin(a) * 140);
      ctx.rotate(a);
      ctx.fillRect(-14, -14, 28, 28);
      ctx.restore();
    }
    ctx.fillRect(cx - 78, cy - 34, 156, 36);
    ctx.beginPath();
    ctx.arc(cx - 78, cy - 16, 34, 0, Math.PI * 2);
    ctx.arc(cx + 78, cy - 16, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillRect(cx - 116, cy - 28, 36, 24);
    ctx.fillRect(cx + 80, cy - 28, 36, 24);
    ctx.globalCompositeOperation = "source-over";
    ctx.font = "900 26px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("AUTO WORKS", cx, cy + 162);
  } else if (designId === "puff") {
    // Chunky rounded bubble-cloud badge ideal for puff/3D high-density ink
    for (const [bx, by, br] of [
      [-80, -10, 58],
      [-26, -54, 64],
      [42, -46, 62],
      [92, -4, 52],
      [10, 12, 66],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + bx, cy + by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "destination-out";
    ctx.font = "900 48px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("PUFF!", cx, cy + 4);
    ctx.globalCompositeOperation = "source-over";
    ctx.font = "900 28px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("3D PRINT LAB", cx, cy + 132);
  } else if (designId === "sakura") {
    // 5-petal cherry blossom botanical crest
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      ctx.save();
      ctx.translate(cx, cy - 26);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.bezierCurveTo(-44, -44, -46, -118, -10, -124);
      ctx.lineTo(0, -104);
      ctx.lineTo(10, -124);
      ctx.bezierCurveTo(46, -118, 44, -44, 0, -14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(cx, cy - 26, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.beginPath();
    ctx.arc(cx, cy - 26, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "900 26px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SAKURA CAFE", cx, cy + 146);
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy - 38, 94, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = "destination-out";
    for (let y = cy - 10; y <= cy + 44; y += 20) {
      ctx.fillRect(cx - 110, y, 220, 8);
    }
    ctx.globalCompositeOperation = "source-over";

    ctx.beginPath();
    ctx.moveTo(cx - 160, cy + 86);
    ctx.lineTo(cx - 68, cy - 12);
    ctx.lineTo(cx + 10, cy + 58);
    ctx.lineTo(cx + 86, cy - 4);
    ctx.lineTo(cx + 160, cy + 86);
    ctx.closePath();
    ctx.fill();

    ctx.lineWidth = 12;
    ctx.strokeRect(cx - 170, cy - 170, 340, 340);

    ctx.font = "900 30px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SUMMER PRINT", cx, cy + 142);
  }

  ctx.restore();
}

export function createClientRasterCanvas(designId) {
  const canvas = document.createElement("canvas");
  canvas.width = ART_SIZE;
  canvas.height = ART_SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  ctx.fillStyle = "#ece9e2";
  ctx.fillRect(0, 0, ART_SIZE, ART_SIZE);

  const temp = document.createElement("canvas");
  temp.width = ART_SIZE;
  temp.height = ART_SIZE;
  const tctx = temp.getContext("2d");
  drawDesignMotif(tctx, designId, ART_SIZE);

  ctx.save();
  ctx.filter = "blur(2.4px)";
  ctx.globalAlpha = 0.86;
  ctx.drawImage(temp, 0, 0);
  ctx.restore();

  const img = ctx.getImageData(0, 0, ART_SIZE, ART_SIZE);
  const data = img.data;
  let seed = 1337 + designId.length * 97;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < data.length; i += 4) {
    const grain = (rand() - 0.5) * 44;
    data[i] = Math.max(0, Math.min(255, data[i] + grain));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + grain));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + grain));
  }
  ctx.putImageData(img, 0, 0);

  ctx.fillStyle = "rgba(90, 90, 95, 0.45)";
  for (let i = 0; i < 45; i++) {
    const x = rand() * ART_SIZE;
    const y = rand() * ART_SIZE;
    const r = 1.5 + rand() * 3.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

/**
 * Draw center-axis registration marks (トンボ) at top and bottom center
 * so the printer can align them directly with the black vertical line on the rotary press platen.
 */
export function drawCenterRegistrationMarks(ctx, size = ART_SIZE) {
  const cx = size / 2;
  ctx.save();
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 4;

  // Top & Bottom Center Tombo (Crosshair + Circle + Center Tick)
  for (const my of [26, size - 26]) {
    ctx.beginPath();
    ctx.moveTo(cx - 22, my);
    ctx.lineTo(cx + 22, my);
    ctx.moveTo(cx, my - 18);
    ctx.lineTo(cx, my + 18);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, my, 9, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Applies threshold & smoothing/denoise to produce a crisp monochrome stencil canvas.
 * Includes optional top/bottom center registration marks (トンボ).
 */
export function buildVectorizedStencil(rasterCanvas, { threshold = 130, smooth = 2, regMarks = true }) {
  const out = document.createElement("canvas");
  out.width = ART_SIZE;
  out.height = ART_SIZE;
  const ctx = out.getContext("2d", { willReadFrequently: true });

  const pre = document.createElement("canvas");
  pre.width = ART_SIZE;
  pre.height = ART_SIZE;
  const pctx = pre.getContext("2d", { willReadFrequently: true });
  if (smooth > 0) {
    pctx.filter = `blur(${(smooth * 0.85).toFixed(2)}px)`;
  }
  pctx.drawImage(rasterCanvas, 0, 0);

  const src = pctx.getImageData(0, 0, ART_SIZE, ART_SIZE);
  const dst = ctx.createImageData(ART_SIZE, ART_SIZE);
  const s = src.data;
  const d = dst.data;

  for (let i = 0; i < s.length; i += 4) {
    const luma = 0.299 * s[i] + 0.587 * s[i + 1] + 0.114 * s[i + 2];
    if (luma < threshold) {
      d[i] = 15;
      d[i + 1] = 17;
      d[i + 2] = 22;
      d[i + 3] = 255;
    } else {
      d[i + 3] = 0;
    }
  }
  ctx.putImageData(dst, 0, 0);

  if (regMarks) {
    drawCenterRegistrationMarks(ctx, ART_SIZE);
  }

  return out;
}

/**
 * Return a copy of the stencil WITHOUT the top/bottom registration marks
 * (since in real printing we tape over the tombo before pulling ink!).
 */
export function buildPrintableStencil(stencilCanvas) {
  const out = document.createElement("canvas");
  out.width = ART_SIZE;
  out.height = ART_SIZE;
  const ctx = out.getContext("2d");
  ctx.drawImage(stencilCanvas, 0, 0);
  // Mask out top & bottom tombo zones (as if taped off before printing)
  ctx.clearRect(ART_SIZE / 2 - 36, 0, 72, 54);
  ctx.clearRect(ART_SIZE / 2 - 36, ART_SIZE - 54, 72, 54);
  return out;
}
