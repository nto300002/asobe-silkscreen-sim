/**
 * High-Detail Commercial 60cm Roll-to-Roll DTF Printer + Tandem Powder Shaker & IR Curing Oven.
 * Modeled after real industrial dual-i3200 60cm DTF production lines:
 * - Printer: Heavy H-frame stand with locking casters, rear 60cm PET roll feeder,
 *   perforated stainless vacuum platen, 8 spring-loaded pinch rollers, dual-head carriage
 *   with black cable drag-chain, right-side capping station, CMYK+W bulk ink tanks with
 *   silicone supply tubes & white-ink paddle stirrer, and interactive 3D White Ink Bottle
 *   (translucent HDPE bottle with settled TiO2 pigment layer that visibly shakes & mixes!).
 * - Powder Shaker & Curing Oven: Stainless V-hopper with visible TPU powder bed, dusting roller,
 *   falling powder particles, vibrating shaker beater bar, continuous printed PET film passing
 *   onto Teflon mesh belt, 3 quartz IR heating tubes with parabolic reflectors under smoked glass,
 *   live dynamic HMI touch screen CanvasTexture, E-stop button, corrugated fume exhaust duct,
 *   3 spinning rear cooling fans, and motorized auto take-up roll.
 */
import * as THREE from "three";

function createHmiCanvas() {
  const can = document.createElement("canvas");
  can.width = 256;
  can.height = 192;
  return can;
}

export function redrawDtfHmiCanvas(can, { cureTemp = 130, cureSec = 75, curing = false, shaking = false } = {}) {
  if (!can) return;
  const ctx = can.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#0b1220";
  ctx.fillRect(0, 0, 256, 192);
  ctx.fillStyle = "#0284c7";
  ctx.fillRect(0, 0, 256, 28);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.fillText("DTF-600 PRO • HMI PANEL", 10, 19);

  // Oven temp readout box
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(10, 38, 114, 64);
  ctx.strokeStyle = curing ? "#f97316" : "#334155";
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 38, 114, 64);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "bold 11px system-ui, sans-serif";
  ctx.fillText("IR OVEN TEMP", 18, 55);
  ctx.fillStyle = curing ? "#fb923c" : "#38bdf8";
  ctx.font = "bold 26px system-ui, sans-serif";
  ctx.fillText(`${cureTemp}°C`, 18, 88);

  // Cure time / belt box
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(132, 38, 114, 64);
  ctx.strokeStyle = "#334155";
  ctx.strokeRect(132, 38, 114, 64);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "bold 11px system-ui, sans-serif";
  ctx.fillText("CURE TIME", 140, 55);
  ctx.fillStyle = "#fde047";
  ctx.font = "bold 26px system-ui, sans-serif";
  ctx.fillText(`${cureSec}s`, 140, 88);

  // Status pills
  const pills = [
    { label: curing ? "IR HEAT: ON" : "IR HEAT: STBY", bg: curing ? "#ea580c" : "#334155", x: 10 },
    { label: shaking ? "SHAKER: RUN" : "SHAKER: IDLE", bg: shaking ? "#0284c7" : "#334155", x: 132 },
  ];
  for (const p of pills) {
    ctx.fillStyle = p.bg;
    ctx.fillRect(p.x, 114, 114, 28);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.fillText(p.label, p.x + 10, 132);
  }

  // Zone bars
  ctx.fillStyle = "#64748b";
  ctx.font = "bold 10px system-ui, sans-serif";
  ctx.fillText("Z1  Z2  Z3  VACUUM  FAN", 12, 162);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = curing ? "#4ade80" : i === 3 ? "#38bdf8" : "#475569";
    ctx.fillRect(12 + i * 46, 168, 36, 12);
  }
}

/**
 * Draws a realistic 6-channel (C, M, Y, K, W1, W2) Epson i3200 DTF Nozzle Check pattern
 * onto a canvas so it renders crisply on the 3D PET film exiting the printer!
 */
export function drawDtfNozzleCheckCanvas(can, { clogged = false } = {}) {
  if (!can) return;
  const ctx = can.getContext("2d");
  if (!ctx) return;
  const w = can.width;
  const h = can.height;
  ctx.fillStyle = "#dce6f2";
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 12px monospace";
  ctx.fillText("NOZZLE CHECK PATTERN  i3200-A1 x2", 14, 22);

  const channels = [
    { name: "C", color: "#06b6d4", y: 44 },
    { name: "M", color: "#ec4899", y: 76 },
    { name: "Y", color: "#eab308", y: 108 },
    { name: "K", color: "#0f172a", y: 140 },
    { name: "W1", color: "#ffffff", y: 172, darkBg: true },
    { name: "W2", color: "#f8fafc", y: 204, darkBg: true },
  ];

  for (const ch of channels) {
    if (ch.darkBg) {
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(34, ch.y - 12, w - 48, 24);
    }
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 11px monospace";
    ctx.fillText(ch.name, 12, ch.y + 4);

    ctx.strokeStyle = ch.color;
    ctx.lineWidth = 2;
    for (let step = 0; step < 18; step++) {
      // Simulate real clogged nozzle gaps in W1/W2 & C when clogged
      if (clogged && ((ch.name === "W1" && step % 3 === 1) || (ch.name === "W2" && step % 4 === 2) || (ch.name === "C" && step === 7))) {
        continue;
      }
      const x0 = 40 + step * 11;
      const sy = ch.y - 6 + (step % 4) * 4;
      ctx.beginPath();
      ctx.moveTo(x0, sy);
      ctx.lineTo(x0 + 9, sy);
      ctx.stroke();
    }
  }
}

export function createDtfLineStation(dtfFilmTexture) {
  const group = new THREE.Group();
  // Dedicated open far-left workshop bay (completely clear of PC desk, packing station, showcase, and presses)
  group.position.set(-7.6, 0, 1.8);

  const chassisDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.44, metalness: 0.3 });
  const panelWhite = new THREE.MeshStandardMaterial({
    color: 0xf4f7fb,
    emissive: 0xdbe3ec,
    emissiveIntensity: 0.08,
    roughness: 0.3,
    metalness: 0.14,
  });
  const accentBlue = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.34, metalness: 0.22 });
  const silverSteel = new THREE.MeshStandardMaterial({
    color: 0xe6edf5,
    emissive: 0xd0dae6,
    emissiveIntensity: 0.12,
    roughness: 0.22,
    metalness: 0.28,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.24,
    clearcoat: 0.9,
  });
  const rubberBlack = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.72 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.86 });

  const addCaster = (parent, x, z) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 14), rubberBlack);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, 0.055, z);
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.08, 0.07), silverSteel);
    fork.position.set(x, 0.11, z);
    parent.add(wheel, fork);
  };

  /* ==================== 1) 60cm DTF PRINTER (UPSTREAM, X = -1.05) ==================== */
  const printer = new THREE.Group();
  printer.position.set(-1.05, 0, 0);

  // Heavy-duty H-frame steel stand with 4 locking casters
  for (const sx of [-0.62, 0.62]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.86, 0.12), chassisDark);
    leg.position.set(sx, 0.54, 0);
    leg.castShadow = true;
    printer.add(leg);
    const footBar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.74), chassisDark);
    footBar.position.set(sx, 0.15, 0);
    printer.add(footBar);
    addCaster(printer, sx, -0.3);
    addCaster(printer, sx, 0.3);
  }
  const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 0.08), chassisDark);
  crossBeam.position.set(0, 0.34, 0);
  printer.add(crossBeam);

  // Waste ink bottle clipped under right leg (real commercial DTF detail!)
  const wasteBottle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.22, 14),
    new THREE.MeshPhysicalMaterial({ color: 0x334155, roughness: 0.25, transparent: true, opacity: 0.82 })
  );
  wasteBottle.position.set(0.62, 0.36, 0.16);
  printer.add(wasteBottle);

  // Printer main body housing (1.56m wide for 60cm roll + carriage parks + capping station)
  const printerBase = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.24, 0.64), chassisDark);
  printerBase.position.set(0, 1.04, 0);
  printerBase.castShadow = true;
  printer.add(printerBase);

  // Brushed aluminum lower chassis trim strip & front brand plate
  const lowerTrim = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.024, 0.655), silverSteel);
  lowerTrim.position.set(0, 0.93, 0);
  printer.add(lowerTrim);

  const printerHoodL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.36, 0.64), panelWhite);
  printerHoodL.position.set(-0.65, 1.34, 0);
  const printerHoodR = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.64), panelWhite);
  printerHoodR.position.set(0.61, 1.34, 0);
  const printerTopBeam = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.09, 0.26), accentBlue);
  printerTopBeam.position.set(0, 1.49, -0.19);
  const topTrimRail = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.02, 0.03), silverSteel);
  topTrimRail.position.set(0, 1.535, -0.065);
  printer.add(printerHoodL, printerHoodR, printerTopBeam, topTrimRail);

  // Side cooling ventilation louver slits on left hood
  for (let i = 0; i < 4; i++) {
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.014, 0.24), chassisDark);
    slit.position.set(-0.782, 1.24 + i * 0.042, 0.04);
    printer.add(slit);
  }

  // Front-left industrial brand nameplate ("DTF-600 PRO • DUAL i3200")
  const brandCan = document.createElement("canvas");
  brandCan.width = 256;
  brandCan.height = 64;
  const brCtx = brandCan.getContext?.("2d");
  if (brCtx) {
    brCtx.fillStyle = "#0f172a";
    brCtx.fillRect(0, 0, 256, 64);
    brCtx.fillStyle = "#38bdf8";
    brCtx.fillRect(0, 0, 8, 64);
    brCtx.fillStyle = "#f8fafc";
    brCtx.font = "900 22px system-ui, sans-serif";
    brCtx.fillText("DTF-600 PRO", 20, 30);
    brCtx.fillStyle = "#94a3b8";
    brCtx.font = "700 13px system-ui, sans-serif";
    brCtx.fillText("DUAL i3200 • 60cm ROLL", 20, 50);
  }
  const brandTex = new THREE.CanvasTexture(brandCan);
  brandTex.colorSpace = THREE.SRGBColorSpace;
  const brandPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.21, 0.052),
    new THREE.MeshBasicMaterial({ map: brandTex })
  );
  brandPlate.position.set(-0.65, 1.42, 0.322);
  printer.add(brandPlate);

  // Right-hood detailed OLED control screen + tactile keypad + E-Stop button
  const oledCan = document.createElement("canvas");
  oledCan.width = 256;
  oledCan.height = 128;
  const oCtx = oledCan.getContext?.("2d");
  if (oCtx) {
    oCtx.fillStyle = "#09111f";
    oCtx.fillRect(0, 0, 256, 128);
    oCtx.fillStyle = "#0284c7";
    oCtx.fillRect(0, 0, 256, 26);
    oCtx.fillStyle = "#ffffff";
    oCtx.font = "bold 14px monospace";
    oCtx.fillText("i3200 SYSTEM READY", 10, 18);
    oCtx.fillStyle = "#38bdf8";
    oCtx.font = "bold 18px monospace";
    oCtx.fillText("HEAD 38.5C  VAC ON", 10, 58);
    oCtx.fillStyle = "#86efac";
    oCtx.font = "bold 14px monospace";
    oCtx.fillText("CMYK + W1/W2  1440dpi", 10, 88);
    oCtx.fillStyle = "#facc15";
    oCtx.fillRect(10, 102, 236, 12);
  }
  const oledTex = new THREE.CanvasTexture(oledCan);
  oledTex.colorSpace = THREE.SRGBColorSpace;
  const ctrlBezel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.018), chassisDark);
  ctrlBezel.position.set(0.61, 1.34, 0.322);
  const ctrlScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.09),
    new THREE.MeshBasicMaterial({ map: oledTex })
  );
  ctrlScreen.position.set(0.61, 1.395, 0.333);
  printer.add(ctrlBezel, ctrlScreen);

  // Tactile buttons below OLED screen (navigation + print/clean + status LEDs)
  for (let i = 0; i < 4; i++) {
    const keyBtn = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.012), i === 0 ? accentBlue : silverSteel);
    keyBtn.position.set(0.545 + i * 0.043, 1.305, 0.334);
    printer.add(keyBtn);
  }
  const printerEStopBase = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.014, 14), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }));
  printerEStopBase.rotation.x = Math.PI / 2;
  printerEStopBase.position.set(0.68, 1.25, 0.332);
  const printerEStopBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.018, 14), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32 }));
  printerEStopBtn.rotation.x = Math.PI / 2;
  printerEStopBtn.position.set(0.68, 1.25, 0.344);
  printer.add(printerEStopBase, printerEStopBtn);

  // Perforated stainless vacuum print bed with suction grooves + 8 spring-loaded rubber pinch rollers
  const vacuumBed = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.025, 0.36), silverSteel);
  vacuumBed.position.set(-0.04, 1.17, 0.04);
  printer.add(vacuumBed);
  for (let i = 0; i < 9; i++) {
    const groove = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.004, 0.3), chassisDark);
    groove.position.set(-0.44 + i * 0.1, 1.184, 0.04);
    printer.add(groove);
  }

  const pinchShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 12), silverSteel);
  pinchShaft.rotation.z = Math.PI / 2;
  pinchShaft.position.set(-0.04, 1.225, -0.07);
  printer.add(pinchShaft);
  for (let i = 0; i < 8; i++) {
    const px = -0.44 + (i / 7) * 0.8;
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.032, 12), rubberBlack);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(px, 1.21, -0.05);
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.045, 0.04), silverSteel);
    clip.position.set(px, 1.235, -0.07);
    printer.add(roller, clip);
  }

  // Right-side Capping Station (where dual i3200 heads park for cleaning & capping)
  const capStation = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.16), chassisDark);
  capStation.position.set(0.4, 1.18, 0.0);
  const capPad1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.015, 0.09), rubberBlack);
  capPad1.position.set(0.37, 1.21, 0.0);
  const capPad2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.015, 0.09), rubberBlack);
  capPad2.position.set(0.43, 1.21, 0.0);
  printer.add(capStation, capPad1, capPad2);

  // Recessed sloped polycarbonate top inspection hood (elevated cleanly ABOVE the film path — zero clipping!)
  const viewingLid = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.014, 0.24), glassMat);
  viewingLid.position.set(-0.04, 1.485, 0.05);
  viewingLid.rotation.x = 0.22;
  const lidFrameFront = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.016, 0.018), chassisDark);
  lidFrameFront.position.set(-0.04, 1.458, 0.17);
  printer.add(viewingLid, lidFrameFront);

  // Internal polished linear guide rail + dual-head Print Carriage + cable drag-chain
  const guideRail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.16, 14), silverSteel);
  guideRail.rotation.z = Math.PI / 2;
  guideRail.position.set(-0.04, 1.35, -0.02);
  printer.add(guideRail);

  const dtfCarriage = new THREE.Group();
  dtfCarriage.position.set(-0.28, 1.3, 0.0);
  const carBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.17), chassisDark);
  const carCap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.15), accentBlue);
  carCap.position.y = 0.088;
  // Twin silver i3200 damper manifolds visible on underside + 5 mini CMYK+W dampers on top
  for (const dx of [-0.048, 0.048]) {
    const headBlock = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.04, 0.11), silverSteel);
    headBlock.position.set(dx, -0.075, 0);
    dtfCarriage.add(headBlock);
  }
  const damperHexes = [0x06b6d4, 0xec4899, 0xfacc15, 0x18181b, 0xf8fafc];
  damperHexes.forEach((hex, idx) => {
    const dm = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.032, 0.034),
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.25 })
    );
    dm.position.set(-0.064 + idx * 0.032, 0.116, -0.01);
    dtfCarriage.add(dm);
  });
  const carLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.013, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  carLed.position.set(0, 0.045, 0.09);
  dtfCarriage.add(carBody, carCap, carLed);
  printer.add(dtfCarriage);

  // Segmented cable drag-chain (ケーブルベア) bar spanning behind the carriage
  const dragChain = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.034, 0.048), rubberBlack);
  dragChain.position.set(0.04, 1.4, -0.075);
  printer.add(dragChain);

  // Rear 60cm PET film supply roll with locking flange collars
  const supplySpindle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.06, 12), silverSteel);
  supplySpindle.rotation.z = Math.PI / 2;
  supplySpindle.position.set(-0.04, 0.88, -0.44);
  const supplyRoll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.108, 0.108, 0.88, 22),
    new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.24, metalness: 0.06 })
  );
  supplyRoll.rotation.z = Math.PI / 2;
  supplyRoll.position.set(-0.04, 0.88, -0.44);
  for (const fx of [-0.49, 0.41]) {
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.018, 20), chassisDark);
    flange.rotation.z = Math.PI / 2;
    flange.position.set(fx, 0.88, -0.44);
    printer.add(flange);
  }
  printer.add(supplySpindle, supplyRoll);

  // Front lower media tension / auto take-up bar (authentic commercial 60cm DTF frame detail)
  const tensionBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.08, 14), silverSteel);
  tensionBar.rotation.z = Math.PI / 2;
  tensionBar.position.set(-0.04, 0.56, 0.36);
  for (const ax of [-0.56, 0.48]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.38), chassisDark);
    arm.position.set(ax, 0.56, 0.18);
    printer.add(arm);
  }
  printer.add(tensionBar);

  // External 5-Tank Bulk Ink System (C, M, Y, K + tall White tank with visible circulation paddle & LED)
  const inkRack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.045, 0.6), chassisDark);
  inkRack.position.set(0.91, 1.06, 0);
  printer.add(inkRack);

  const tankSpecs = [
    { z: -0.22, hex: 0x06b6d4, h: 0.22 },
    { z: -0.11, hex: 0xec4899, h: 0.22 },
    { z: 0.0, hex: 0xfacc15, h: 0.22 },
    { z: 0.11, hex: 0x18181b, h: 0.22 },
    { z: 0.23, hex: 0xf8fafc, h: 0.29, isWhite: true },
  ];
  let dtfWhiteStirLed = null;
  for (const ts of tankSpecs) {
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.038, ts.h, 16),
      new THREE.MeshPhysicalMaterial({ color: ts.hex, roughness: 0.18, clearcoat: 0.85 })
    );
    tank.position.set(0.91, 1.08 + ts.h / 2, ts.z);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.025, 16), chassisDark);
    cap.position.set(0.91, 1.09 + ts.h, ts.z);
    // Silicone feed tube rising into the printer hood
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.24, 8), panelWhite);
    tube.position.set(0.84, 1.28 + ts.h * 0.3, ts.z);
    tube.rotation.z = 0.72;
    printer.add(tank, cap, tube);
    if (ts.isWhite) {
      const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.075, 14), silverSteel);
      motor.position.set(0.91, 1.135 + ts.h, ts.z);
      dtfWhiteStirLed = new THREE.Mesh(
        new THREE.SphereGeometry(0.013, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      dtfWhiteStirLed.position.set(0.948, 1.14 + ts.h, ts.z);
      printer.add(motor, dtfWhiteStirLed);
    }
  }

  // Interactive 3D 1L DTF White Ink Bottle (physically shakes & mixes TiO2 pigment during STEP 3-①!)
  const dtfWhiteBottle = new THREE.Group();
  dtfWhiteBottle.position.set(0.48, 1.56, 0.42);
  const bottleShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.058, 0.22, 20),
    new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      roughness: 0.15,
      transparent: true,
      opacity: 0.42,
      clearcoat: 0.9,
    })
  );
  const bottleFluidUpper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.051, 0.052, 0.13, 18),
    new THREE.MeshPhysicalMaterial({ color: 0xcbd5e1, roughness: 0.12, clearcoat: 0.85 })
  );
  bottleFluidUpper.position.y = 0.02;
  const bottleSettledBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.053, 0.065, 18),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 })
  );
  bottleSettledBase.position.y = -0.072;
  const bottleShoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.056, 0.045, 18), panelWhite);
  bottleShoulder.position.y = 0.132;
  const bottleCap = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.036, 16), accentBlue);
  bottleCap.position.y = 0.17;
  const bottleLabelCan = document.createElement("canvas");
  bottleLabelCan.width = 256;
  bottleLabelCan.height = 96;
  const blctx = bottleLabelCan.getContext?.("2d");
  if (blctx) {
    blctx.fillStyle = "#000000";
    blctx.fillRect(0, 0, 256, 96);
    blctx.fillStyle = "#e2e8f0";
    blctx.font = "800 13px sans-serif";
    blctx.fillText("DTF PIGMENT • SHAKE WELL", 14, 20);
    blctx.fillStyle = "#ffffff";
    blctx.font = "900 26px sans-serif";
    blctx.fillText("WHITE INK", 14, 56);
    blctx.fillStyle = "#cbd5e1";
    blctx.font = "700 13px sans-serif";
    blctx.fillText("1000mL • TiO2 HIGH OPACITY", 14, 80);
  }
  const bottleLabelTex = new THREE.CanvasTexture(bottleLabelCan);
  bottleLabelTex.colorSpace = THREE.SRGBColorSpace;
  const bottleLabelBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0588, 0.0592, 0.085, 22, 1, true),
    new THREE.MeshBasicMaterial({ map: bottleLabelTex })
  );
  bottleLabelBand.userData.skipTutorialEmissive = true;
  bottleLabelBand.position.y = 0.01;
  bottleLabelBand.rotation.y = -Math.PI / 2;
  dtfWhiteBottle.add(bottleFluidUpper, bottleSettledBase, bottleShell, bottleShoulder, bottleCap, bottleLabelBand);
  dtfWhiteBottle.visible = false;
  printer.add(dtfWhiteBottle);

  // Front Post-Print Heating Apron (matte charcoal anodized heater bed) & live printed 60cm PET film
  const frontPlaten = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.045, 0.38), chassisDark);
  frontPlaten.position.set(-0.04, 1.11, 0.44);
  frontPlaten.rotation.x = 0.28;
  const frontHeaterGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.008, 0.024),
    new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.55 })
  );
  frontHeaterGlow.position.set(-0.04, 1.075, 0.625);
  printer.add(frontPlaten, frontHeaterGlow);

  const dtfFilmSheet = new THREE.Mesh(
    new THREE.PlaneGeometry(0.84, 0.64),
    new THREE.MeshStandardMaterial({
      map: dtfFilmTexture || null,
      color: 0xffffff,
      roughness: 0.2,
      metalness: 0.06,
      side: THREE.DoubleSide,
    })
  );
  dtfFilmSheet.position.set(-0.04, 1.158, 0.45);
  dtfFilmSheet.rotation.x = -Math.PI / 2 + 0.28;
  printer.add(dtfFilmSheet);

  group.add(printer);

  /* ==================== 2) POWDER SHAKER & IR CURING OVEN (DOWNSTREAM, X = +0.72) ==================== */
  const shaker = new THREE.Group();
  shaker.position.set(0.72, 0, 0.22);

  // Heavy powder-coated metal cabinet on 4 casters
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.88, 1.48), chassisDark);
  cabinet.position.set(0, 0.56, 0);
  cabinet.castShadow = true;
  shaker.add(cabinet);
  for (const sx of [-0.56, 0.56]) {
    for (const sz of [-0.6, 0.6]) {
      addCaster(shaker, sx, sz);
    }
  }

  // Lower powder collection & filtration drawer front
  const drawerFace = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.28, 0.04), panelWhite);
  drawerFace.position.set(0, 0.36, 0.745);
  const drawerHandle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.04), silverSteel);
  drawerHandle.position.set(0, 0.42, 0.77);
  shaker.add(drawerFace, drawerHandle);

  // A) Overhead V-Shaped Stainless Powder Dusting Hopper + Inspection Glass (front section, z = -0.38)
  const hopperBody = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.28, 0.44), silverSteel);
  hopperBody.position.set(0, 1.32, -0.38);
  hopperBody.castShadow = true;
  const hopperTrimTop = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.03, 0.48), chassisDark);
  hopperTrimTop.position.set(0, 1.47, -0.38);
  const hopperChute = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.09, 0.22, 4), silverSteel);
  hopperChute.rotation.y = Math.PI / 4;
  hopperChute.scale.set(3.25, 1, 1.18);
  hopperChute.position.set(0, 1.1, -0.38);
  const powderBed = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.06, 0.36),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94 })
  );
  powderBed.position.set(0, 1.46, -0.38);
  // Side brushed steel support stanchions + clear acrylic splash guard
  for (const sx of [-0.52, 0.52]) {
    const stanchion = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.42), chassisDark);
    stanchion.position.set(sx, 1.24, -0.38);
    shaker.add(stanchion);
  }
  const splashGuard = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.22, 0.018), glassMat);
  splashGuard.position.set(0, 1.12, -0.61);
  shaker.add(hopperBody, hopperTrimTop, hopperChute, powderBed, splashGuard);

  // Printed PET film continuing onto the shaker's mesh belt (visible during STEP 4 powder & shake!)
  const dtfShakerFilm = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 0.56),
    new THREE.MeshStandardMaterial({
      map: dtfFilmTexture || null,
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
  );
  dtfShakerFilm.rotation.x = -Math.PI / 2;
  dtfShakerFilm.position.set(0, 1.032, -0.34);
  shaker.add(dtfShakerFilm);

  // Dynamic white TPU powder coating frost layer on the shaker film
  const dtfPowderCoatMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.78, 0.54),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.96,
      transparent: true,
      opacity: 0,
    })
  );
  dtfPowderCoatMesh.rotation.x = -Math.PI / 2;
  dtfPowderCoatMesh.position.set(0, 1.038, -0.34);
  shaker.add(dtfPowderCoatMesh);

  // Dense animated falling white TPU powder shower curtain (36 particles)
  const dtfPowderGroup = new THREE.Group();
  dtfPowderGroup.position.set(0, 1.03, -0.36);
  const dtfPowderPuffs = [];
  for (let i = 0; i < 36; i++) {
    const r = 0.01 + (i % 3) * 0.0045;
    const pMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.9 });
    const p = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 6), pMat);
    p.position.set(((i % 12) - 5.5) * 0.072, 0.24 - Math.floor(i / 12) * 0.07, ((i % 4) - 1.5) * 0.075);
    p.userData.phase = (i * 0.073) % 1;
    p.userData.baseX = p.position.x;
    p.userData.baseZ = p.position.z;
    dtfPowderGroup.add(p);
    dtfPowderPuffs.push(p);
  }
  dtfPowderGroup.visible = false;
  shaker.add(dtfPowderGroup);

  // Mechanical shaker beater bar + rubber impact rollers underneath the powder zone
  const shakerBar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.96, 14), accentBlue);
  shakerBar.rotation.z = Math.PI / 2;
  shakerBar.position.set(0, 0.95, -0.24);
  shaker.add(shakerBar);

  // B) Enclosed IR Curing Tunnel Oven (middle-to-rear, z = +0.22) with metallic frame & caution plate
  const ovenHousing = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.44, 0.82), chassisDark);
  ovenHousing.position.set(0, 1.22, 0.22);
  ovenHousing.castShadow = true;
  const ovenTopShell = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.05, 0.84), panelWhite);
  ovenTopShell.position.set(0, 1.44, 0.22);
  const ovenBezel = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.025, 0.58), silverSteel);
  ovenBezel.position.set(0, 1.466, 0.22);
  // Heat caution plate on oven side
  const cautionCan = document.createElement("canvas");
  cautionCan.width = 192;
  cautionCan.height = 64;
  const cctx = cautionCan.getContext?.("2d");
  if (cctx) {
    cctx.fillStyle = "#facc15";
    cctx.fillRect(0, 0, 192, 64);
    cctx.strokeStyle = "#0f172a";
    cctx.lineWidth = 5;
    cctx.strokeRect(4, 4, 184, 56);
    cctx.fillStyle = "#0f172a";
    cctx.font = "900 18px sans-serif";
    cctx.fillText("⚠ HOT SURFACE", 16, 30);
    cctx.font = "800 14px sans-serif";
    cctx.fillText("IR CURE 120-160°C", 18, 50);
  }
  const cautionTex = new THREE.CanvasTexture(cautionCan);
  cautionTex.colorSpace = THREE.SRGBColorSpace;
  const cautionPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.095),
    new THREE.MeshBasicMaterial({ map: cautionTex })
  );
  cautionPlate.rotation.y = Math.PI / 2;
  cautionPlate.position.set(0.563, 1.24, 0.28);
  shaker.add(ovenHousing, ovenTopShell, ovenBezel, cautionPlate);

  // Smoked glass viewing window on top of curing oven
  const ovenWindow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.88, 0.52),
    new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.1,
      transparent: true,
      opacity: 0.32,
      clearcoat: 0.95,
    })
  );
  ovenWindow.rotation.x = -Math.PI / 2;
  ovenWindow.position.set(0, 1.482, 0.22);
  shaker.add(ovenWindow);

  // 4 Glowing Quartz IR Heating Tubes + internal warm PointLight + rising heat steam puffs
  const dtfIrTubes = [];
  for (const tz of [-0.04, 0.13, 0.3, 0.47]) {
    const reflector = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.015, 0.085), silverSteel);
    reflector.position.set(0, 1.41, tz);
    const tubeMat = new THREE.MeshStandardMaterial({
      color: 0x7c2d12,
      emissive: 0xff4500,
      emissiveIntensity: 0.4,
      roughness: 0.2,
    });
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.88, 12), tubeMat);
    tube.rotation.z = Math.PI / 2;
    tube.position.set(0, 1.37, tz);
    shaker.add(reflector, tube);
    dtfIrTubes.push(tube);
  }
  const dtfCureLight = new THREE.PointLight(0xff5500, 0, 2.8);
  dtfCureLight.position.set(0, 1.32, 0.22);
  shaker.add(dtfCureLight);

  const dtfCureSteamGroup = new THREE.Group();
  dtfCureSteamGroup.position.set(0.36, 1.82, 0.22);
  const dtfCureSteamPuffs = [];
  for (let i = 0; i < 8; i++) {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.28, depthWrite: false })
    );
    puff.userData.phase = i / 8;
    puff.userData.offX = ((i % 3) - 1) * 0.04;
    dtfCureSteamGroup.add(puff);
    dtfCureSteamPuffs.push(puff);
  }
  dtfCureSteamGroup.visible = false;
  shaker.add(dtfCureSteamGroup);

  // Teflon Mesh Conveyor Belt running through the shaker & curing tunnel
  const meshBelt = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.025, 1.32), beltMat);
  meshBelt.position.set(0, 1.01, 0.05);
  shaker.add(meshBelt);

  // Top Fume Exhaust Duct Port + corrugated silver exhaust rings
  const exhaustCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.098, 0.38, 18), silverSteel);
  exhaustCollar.position.set(0.36, 1.64, 0.22);
  shaker.add(exhaustCollar);
  for (let r = 0; r < 4; r++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.008, 8, 18), chassisDark);
    rib.rotation.x = Math.PI / 2;
    rib.position.set(0.36, 1.52 + r * 0.07, 0.22);
    shaker.add(rib);
  }

  // C) Side HMI Touch Control Panel (live CanvasTexture!) + Red Emergency Stop Button
  const hmiCanvas = createHmiCanvas();
  redrawDtfHmiCanvas(hmiCanvas, { cureTemp: 130, cureSec: 75, curing: false, shaking: false });
  const hmiTexture = new THREE.CanvasTexture(hmiCanvas);
  hmiTexture.colorSpace = THREE.SRGBColorSpace;

  const hmiArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.04), chassisDark);
  hmiArm.position.set(0.66, 1.32, -0.18);
  const hmiBezel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.36), chassisDark);
  hmiBezel.position.set(0.74, 1.36, -0.18);
  const hmiScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.24),
    new THREE.MeshBasicMaterial({ map: hmiTexture })
  );
  hmiScreen.rotation.y = Math.PI / 2;
  hmiScreen.position.set(0.768, 1.36, -0.18);
  const eStopBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.032, 14),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 })
  );
  eStopBtn.rotation.z = -Math.PI / 2;
  eStopBtn.position.set(0.77, 1.18, -0.18);
  shaker.add(hmiArm, hmiBezel, hmiScreen, eStopBtn);

  // D) Industrial 6-Blade Axial Cooling Fans with Shroud & Wire Finger Grills (z = +0.66)
  const dtfCoolingFans = [];
  for (const fx of [-0.28, 0, 0.28]) {
    const fanFrame = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.21, 0.036), chassisDark);
    fanFrame.position.set(fx, 1.12, 0.65);
    const fanCavity = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.088, 0.038, 18),
      new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.85 })
    );
    fanCavity.rotation.x = Math.PI / 2;
    fanCavity.position.set(fx, 1.12, 0.652);
    // Protective wire grill rings
    for (const gr of [0.035, 0.062, 0.086]) {
      const wireRing = new THREE.Mesh(new THREE.TorusGeometry(gr, 0.0025, 6, 20), silverSteel);
      wireRing.position.set(fx, 1.12, 0.674);
      shaker.add(wireRing);
    }
    shaker.add(fanFrame, fanCavity);

    const fanRotor = new THREE.Group();
    fanRotor.position.set(fx, 1.12, 0.66);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.018, 14), silverSteel);
    hub.rotation.x = Math.PI / 2;
    fanRotor.add(hub);
    for (let b = 0; b < 6; b++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = (b * Math.PI) / 3;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.072, 0.006), chassisDark);
      blade.position.y = 0.044;
      blade.rotation.y = 0.38;
      bladeWrap.add(blade);
      fanRotor.add(bladeWrap);
    }
    shaker.add(fanRotor);
    dtfCoolingFans.push(fanRotor);
  }

  const dtfTakeUpRoll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, 0.86, 20),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.26, metalness: 0.08 })
  );
  dtfTakeUpRoll.rotation.z = Math.PI / 2;
  dtfTakeUpRoll.position.set(0, 0.72, 0.84);
  shaker.add(dtfTakeUpRoll);

  group.add(shaker);

  return {
    group,
    dtfCarriage,
    dtfWhiteStirLed,
    dtfWhiteBottle,
    dtfBottleFluidUpper: bottleFluidUpper,
    dtfFilmSheet,
    dtfShakerFilm,
    dtfHopperBody: hopperBody,
    dtfOvenWindow: ovenWindow,
    dtfHmiScreen: hmiScreen,
    dtfPowderCoatMesh,
    dtfPowderGroup,
    dtfPowderPuffs,
    shakerBar,
    dtfIrTubes,
    dtfCureLight,
    dtfCureSteamGroup,
    dtfCureSteamPuffs,
    dtfCoolingFans,
    dtfTakeUpRoll,
    dtfHmiCanvas: hmiCanvas,
    dtfHmiTexture: hmiTexture,
  };
}
