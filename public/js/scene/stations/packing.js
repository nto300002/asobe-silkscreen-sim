/**
 * Folding, OPP Pillow Bag, & Shipping Cardboard Box Packing 3D Station.
 * Extracted from scene.js to keep StudioScene modular.
 */
import * as THREE from "three";

/**
 * Generates a realistic corrugated kraft cardboard CanvasTexture:
 * - Natural unbleached kraft base with organic paper mottling
 * - Subtle B-flute horizontal corrugation rib highlights/shadows
 * - Recycled wood-pulp fibers & speckles
 * - Edge crease shading + optional Japanese care stamps (天地無用 / 水濡れ厳禁)
 */
function createCorrugatedKraftTexture(baseHex, { isInner = false, withCareMarks = false } = {}) {
  const can = document.createElement("canvas");
  can.width = 512;
  can.height = 512;
  const ctx = can.getContext("2d");
  if (!ctx) return null;

  // Base kraft gradient
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  if (isInner) {
    grad.addColorStop(0, "#9c7344");
    grad.addColorStop(0.5, baseHex);
    grad.addColorStop(1, "#825d33");
  } else {
    grad.addColorStop(0, "#c89b63");
    grad.addColorStop(0.5, baseHex);
    grad.addColorStop(1, "#ae804a");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle B-flute horizontal corrugation ribs (~8px pitch)
  for (let y = 0; y < 512; y += 8) {
    ctx.fillStyle = "rgba(255, 245, 225, 0.055)";
    ctx.fillRect(0, y, 512, 3);
    ctx.fillStyle = "rgba(62, 38, 14, 0.065)";
    ctx.fillRect(0, y + 4, 512, 3);
  }

  // Deterministic organic kraft pulp speckles & fine fibers
  let seed = isInner ? 7919 : 3571;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 620; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const dark = rand() > 0.38;
    ctx.fillStyle = dark
      ? `rgba(74, 46, 18, ${(0.07 + rand() * 0.14).toFixed(3)})`
      : `rgba(244, 224, 190, ${(0.06 + rand() * 0.11).toFixed(3)})`;
    const w = 1 + rand() * 4.5;
    const h = 0.8 + rand() * 1.6;
    ctx.fillRect(x, y, w, h);
  }
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 160; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const ang = rand() * Math.PI * 2;
    const len = 3 + rand() * 9;
    ctx.strokeStyle =
      rand() > 0.45 ? "rgba(82, 50, 20, 0.14)" : "rgba(235, 210, 170, 0.12)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Edge crease / fold-wear border shading
  ctx.strokeStyle = "rgba(58, 34, 12, 0.24)";
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 498, 498);
  ctx.strokeStyle = "rgba(248, 228, 195, 0.14)";
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 16, 480, 480);

  // Subtle dark-brown industrial care marks in bottom-right corner
  if (withCareMarks) {
    ctx.strokeStyle = "rgba(55, 33, 14, 0.55)";
    ctx.fillStyle = "rgba(55, 33, 14, 0.55)";
    ctx.lineWidth = 3;
    // Double up arrows ("THIS SIDE UP / 天地無用")
    for (const ax of [412, 434]) {
      ctx.beginPath();
      ctx.moveTo(ax, 462);
      ctx.lineTo(ax, 432);
      ctx.moveTo(ax - 6, 440);
      ctx.lineTo(ax, 431);
      ctx.lineTo(ax + 6, 440);
      ctx.stroke();
    }
    ctx.fillRect(404, 466, 38, 3);
    // Keep-dry umbrella icon
    ctx.beginPath();
    ctx.arc(470, 446, 13, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(470, 433);
    ctx.lineTo(470, 466);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCorrugatedEdgeTexture() {
  const can = document.createElement("canvas");
  can.width = 256;
  can.height = 32;
  const ctx = can.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#8a6236";
  ctx.fillRect(0, 0, 256, 32);
  // Top & bottom kraft liner strips
  ctx.fillStyle = "#c2935b";
  ctx.fillRect(0, 0, 256, 5);
  ctx.fillRect(0, 27, 256, 5);
  // Dark shadowed sinusoidal flute cells (中芯の波目断面)
  ctx.fillStyle = "#3f2710";
  for (let x = 2; x < 256; x += 12) {
    ctx.beginPath();
    ctx.arc(x + 4, 16, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildPackingStation() {
  // Dedicated Finishing & Packing Station at (-4.8, 0, 2.8) — clear of back desks, press & showcase!
  // Supports two body-dependent workflows:
  //  1) Hanger Rack (ハンガー掛け) for T-shirts / apparel
  //  2) OPP Poly Bag + Kraft Cardboard Shipping Box (袋詰め → 納品用段ボール梱包) for totes / aprons
  const group = new THREE.Group();
  group.position.set(-4.8, 0, 2.8);

  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.85 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.5 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.72 });
  const kraftOuterTex = createCorrugatedKraftTexture("#bd8e56", { isInner: false, withCareMarks: false });
  const kraftFrontTex = createCorrugatedKraftTexture("#bd8e56", { isInner: false, withCareMarks: true });
  const kraftInnerTex = createCorrugatedKraftTexture("#946c3e", { isInner: true });
  const kraftEdgeTex = createCorrugatedEdgeTexture();
  const kraftMat = new THREE.MeshStandardMaterial({ map: kraftOuterTex, color: 0xffffff, roughness: 0.9, metalness: 0.02 });
  const kraftFrontMat = new THREE.MeshStandardMaterial({ map: kraftFrontTex, color: 0xffffff, roughness: 0.9, metalness: 0.02 });
  const kraftInner = new THREE.MeshStandardMaterial({ map: kraftInnerTex, color: 0xffffff, roughness: 0.94, metalness: 0.01 });
  const kraftEdgeMat = new THREE.MeshStandardMaterial({ map: kraftEdgeTex, color: 0xffffff, roughness: 0.92 });
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0xe5ca95, roughness: 0.34, metalness: 0.06 });

  // --- 1) HANGER RACK SUBGROUP (ハンガー掛け) ---
  this.hangerStationGroup = new THREE.Group();
  const rackW = 1.65;
  const rackH = 2.05;
  const baseL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.65), darkSteel);
  baseL.position.set(-rackW / 2, 0.03, 0);
  const baseR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.65), darkSteel);
  baseR.position.set(rackW / 2, 0.03, 0);
  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, rackH, 12), chromeMat);
  postL.position.set(-rackW / 2, rackH / 2, 0);
  const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, rackH, 12), chromeMat);
  postR.position.set(rackW / 2, rackH / 2, 0);
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, rackW + 0.16, 14), chromeMat);
  topBar.rotation.z = Math.PI / 2;
  topBar.position.set(0, rackH, 0);
  this.hangerStationGroup.add(baseL, baseR, postL, postR, topBar);

  // 2 interactive hanging garment slots on the rack
  this.hangerSleeveMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e6, roughness: 0.88 });
  this.hungGarmentSlots = [];
  for (let i = 0; i < 2; i++) {
    const slot = new THREE.Group();
    const xPos = i === 0 ? -0.4 : 0.4;
    slot.position.set(xPos, rackH, 0);

    // Hook + triangular wooden hanger
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 14, Math.PI * 1.35), chromeMat);
    hook.position.set(0, 0.01, 0);
    const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.022, 0.02), woodMat);
    shoulderL.position.set(-0.12, -0.09, 0);
    shoulderL.rotation.z = 0.32;
    const shoulderR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.022, 0.02), woodMat);
    shoulderR.position.set(0.12, -0.09, 0);
    shoulderR.rotation.z = -0.32;
    const hangerBar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.018, 0.018), woodMat);
    hangerBar.position.set(0, -0.15, 0);

    // Realistic crew-neck T-shirt hanging cleanly from hanger (rebuilt per order color)
    const shirtPrint = new THREE.Mesh(
      new THREE.PlaneGeometry(0.54, 0.62),
      new THREE.MeshStandardMaterial({ map: this.garmentTexture, roughness: 0.88 })
    );
    shirtPrint.position.set(0, -0.5, 0.014);
    const hangerTrim = new THREE.Group();
    hangerTrim.position.set(0, -0.49, 0);
    hangerTrim.rotation.x = Math.PI / 2;
    slot.userData.hangerTrim = hangerTrim;

    slot.add(hook, shoulderL, shoulderR, hangerBar, hangerTrim, shirtPrint);
    slot.visible = false;
    this.hangerStationGroup.add(slot);
    this.hungGarmentSlots.push(slot);
  }

  // Waiting folded garment on a small bench below rack (clickable to hang next!)
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.7), woodMat);
  bench.position.set(0, 0.56, 0.28);
  const benchLegL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 0.6), darkSteel);
  benchLegL.position.set(-0.68, 0.28, 0.28);
  const benchLegR = benchLegL.clone();
  benchLegR.position.x = 0.68;
  this.hangerWaitingGarment = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.05, 0.62),
    new THREE.MeshStandardMaterial({ map: this.garmentTexture, roughness: 0.88 })
  );
  this.hangerWaitingGarment.position.set(0, 0.63, 0.28);
  this.hangerWaitingGarment.userData.packTarget = "hanger";
  this.hangerStationGroup.add(bench, benchLegL, benchLegR, this.hangerWaitingGarment);
  this.hangerStationGroup.visible = false;
  group.add(this.hangerStationGroup);

  // --- 2) BAG & CARDBOARD BOX PACKING SUBGROUP (OPP袋詰め → 納品用段ボール梱包) ---
  this.boxStationGroup = new THREE.Group();

  // Packing table
  const pTableTop = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 1.25), woodMat);
  pTableTop.position.set(0, 0.96, 0);
  pTableTop.receiveShadow = true;
  this.boxStationGroup.add(pTableTop);
  for (const [lx, lz] of [[-1.05, -0.52], [1.05, -0.52], [-1.05, 0.52], [1.05, 0.52]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.96, 0.07), darkSteel);
    leg.position.set(lx, 0.48, lz);
    this.boxStationGroup.add(leg);
  }

  // 1) Separate Clear Glossy OPP Poly Bag on the left of the table (x=-0.82) — opens mouth toward +X!
  // Built with subdivided parametric cloth-like film meshes so edges heat-seal smoothly (no rigid sandwich plates!)
  this.packOppBagGroup = new THREE.Group();
  this.packOppBagGroup.position.set(-0.82, 1.02, 0.08);
  const oppMat = new THREE.MeshPhysicalMaterial({
    color: 0xe8f6ff,
    transparent: true,
    opacity: 0.34,
    roughness: 0.06,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const oppRimMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.82 });

  const bagW = 0.54;
  const bagD = 0.58;
  const oppBottomGeo = new THREE.PlaneGeometry(bagW, bagD, 16, 16);
  if (oppBottomGeo.rotateX) oppBottomGeo.rotateX(-Math.PI / 2);
  const oppBottom = new THREE.Mesh(oppBottomGeo, oppMat);
  oppBottom.position.y = 0.008;

  const oppTopGeo = new THREE.PlaneGeometry(bagW, bagD, 24, 24);
  if (oppTopGeo.rotateX) oppTopGeo.rotateX(-Math.PI / 2);
  const oppTop = new THREE.Mesh(oppTopGeo, oppMat);
  oppTop.position.y = 0.008;
  this.oppTopSheet = oppTop;
  this.oppBagDims = { w: bagW, d: bagD };
  this.oppBagDeform = { openAmt: -1, fillAmt: -1 };
  this._updateOppBagMesh(0, 0);

  // Thin glossy cyan opening mouth indicator along the +X lip
  this.oppMouthRim = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.008, bagD * 0.98), oppRimMat);
  this.oppMouthRim.position.set(bagW * 0.5, 0.016, 0);

  // 3D Hand gripping the cyan opening mouth rim (+X side, matching Image 1 red box!) to pull the bag open
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.65 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
  this.oppBagHand = new THREE.Group();
  const oppPalm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.13), skinMat);
  const oppThumb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, 0.045), skinMat);
  oppThumb.position.set(-0.035, -0.025, 0.055);
  const oppWrist = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.16, 10), sleeveMat);
  oppWrist.rotation.z = Math.PI / 2;
  oppWrist.position.set(0.12, 0.02, 0);
  this.oppBagHand.add(oppPalm, oppThumb, oppWrist);
  this.oppBagHand.position.set(0.25, 0.14, 0.02);
  this.oppBagHand.visible = false;

  [oppBottom, oppTop, this.oppMouthRim, oppPalm, oppThumb, oppWrist].forEach((m) => {
    m.userData.packTarget = "open_bag";
  });
  this.packOppBagGroup.add(oppBottom, oppTop, this.oppMouthRim, this.oppBagHand);
  this.boxStationGroup.add(this.packOppBagGroup);

  // 2) Finished printed item with articulated hinged Left / Right / Bottom folding flaps (design always visible on top!)
  this.packItemGroup = new THREE.Group();
  this.packItemGroup.position.set(-0.16, 1.03, 0.08);
  this.packFabricBaseMat = new THREE.MeshStandardMaterial({ color: 0xefe9dc, roughness: 0.88 });
  const fabricBaseMat = this.packFabricBaseMat;
  const printedTopMat = new THREE.MeshStandardMaterial({ map: this.garmentTexture, roughness: 0.88 });

  // Center printed body (remains face-up with design clearly visible before & after folding!)
  const centerBody = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.032, 0.44), fabricBaseMat);
  centerBody.userData.packTarget = "item";
  const centerPrint = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.42), printedTopMat);
  centerPrint.rotation.x = -Math.PI / 2;
  centerPrint.position.y = 0.018;
  centerPrint.userData.packTarget = "item";
  this.packItemGroup.add(centerBody, centerPrint);

  // Articulated Left Flap (hinges inward underneath/over on fold!)
  this.foldFlapL = new THREE.Group();
  this.foldFlapL.position.set(-0.2, 0, 0);
  const flL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.026, 0.44), fabricBaseMat);
  flL.position.x = -0.09;
  flL.userData.packTarget = "item";
  this.foldFlapL.add(flL);
  this.packItemGroup.add(this.foldFlapL);

  // Articulated Right Flap
  this.foldFlapR = new THREE.Group();
  this.foldFlapR.position.set(0.2, 0, 0);
  const flR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.026, 0.44), fabricBaseMat);
  flR.position.x = 0.09;
  flR.userData.packTarget = "item";
  this.foldFlapR.add(flR);
  this.packItemGroup.add(this.foldFlapR);

  // Articulated Bottom Flap
  this.foldFlapB = new THREE.Group();
  this.foldFlapB.position.set(0, 0, 0.22);
  const flB = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.026, 0.18), fabricBaseMat);
  flB.position.z = 0.09;
  flB.userData.packTarget = "item";
  this.foldFlapB.add(flB);
  this.packItemGroup.add(this.foldFlapB);

  // 3D Carrying Hand that holds the folded garment when putting into OPP bag & lifting over cardboard box!
  this.packCarryHand = new THREE.Group();
  const cPalm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, 0.15), skinMat);
  cPalm.position.set(0, 0.06, 0.06);
  const cArm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.36, 12), sleeveMat);
  cArm.rotation.x = Math.PI / 2.6;
  cArm.position.set(0.02, 0.15, 0.25);
  this.packCarryHand.add(cPalm, cArm);
  this.packCarryHand.visible = false;
  this.packItemGroup.add(this.packCarryHand);
  this.boxStationGroup.add(this.packItemGroup);

  // Smooth animation targets & realistic mouth-entry + high-arc box drop + 4-flap lid close & tape seal state
  this.packAnimTargets = {
    itemPos: new THREE.Vector3(-0.16, 1.03, 0.08),
    bagPos: new THREE.Vector3(-0.82, 1.02, 0.08),
    bagOpenTarget: 0,
    bagOpenCur: 0,
    bagFillTarget: 0,
    bagFillCur: 0,
    foldTarget: 0,
    foldProgress: 0,
    slideArc: null, // { t, from, entry, to }
    boxArc: null,   // { t, fromItem, toItem, fromBag, toBag, peakY }
    boxSealTarget: 0,
    boxSealProgress: 0,
  };

  // Right on table: Realistic Kraft Cardboard Shipping Box with foldable top flaps + label
  this.cardboardBoxGroup = new THREE.Group();
  this.cardboardBoxGroup.position.set(0.64, 1.0, 0.04);

  const bw = 0.88;
  const bh = 0.52;
  const bd = 0.84;
  const wallT = 0.03;

  const boxBottom = new THREE.Mesh(new THREE.BoxGeometry(bw, wallT, bd), kraftInner);
  boxBottom.position.y = wallT / 2;
  const boxFront = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, wallT), [
    kraftEdgeMat,
    kraftEdgeMat,
    kraftEdgeMat,
    kraftEdgeMat,
    kraftFrontMat,
    kraftInner,
  ]);
  boxFront.position.set(0, bh / 2, bd / 2);
  const boxBack = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, wallT), [
    kraftEdgeMat,
    kraftEdgeMat,
    kraftEdgeMat,
    kraftEdgeMat,
    kraftInner,
    kraftMat,
  ]);
  boxBack.position.set(0, bh / 2, -bd / 2);
  const boxLeft = new THREE.Mesh(new THREE.BoxGeometry(wallT, bh, bd), [
    kraftInner,
    kraftMat,
    kraftEdgeMat,
    kraftEdgeMat,
    kraftEdgeMat,
    kraftEdgeMat,
  ]);
  boxLeft.position.set(-bw / 2, bh / 2, 0);
  const boxRight = new THREE.Mesh(new THREE.BoxGeometry(wallT, bh, bd), [
    kraftMat,
    kraftInner,
    kraftEdgeMat,
    kraftEdgeMat,
    kraftEdgeMat,
    kraftEdgeMat,
  ]);
  boxRight.position.set(bw / 2, bh / 2, 0);

  // Crisp Japanese "納品用 / 取扱注意" shipping label on the front of the box
  const lblCan = document.createElement("canvas");
  lblCan.width = 256;
  lblCan.height = 128;
  const lctx = lblCan.getContext("2d");
  lctx.fillStyle = "#f8fafc";
  lctx.fillRect(0, 0, 256, 128);
  lctx.strokeStyle = "#dc2626";
  lctx.lineWidth = 6;
  lctx.strokeRect(8, 8, 240, 112);
  lctx.fillStyle = "#dc2626";
  lctx.font = "bold 30px 'Noto Sans JP', sans-serif";
  lctx.textAlign = "center";
  lctx.fillText("納品用・取扱注意", 128, 56);
  lctx.fillStyle = "#1e293b";
  lctx.font = "bold 22px sans-serif";
  lctx.fillText("SILKSCREEN STUDIO", 128, 96);
  const lblTex = new THREE.CanvasTexture(lblCan);
  lblTex.colorSpace = THREE.SRGBColorSpace;
  const boxLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.21),
    new THREE.MeshBasicMaterial({ map: lblTex })
  );
  boxLabel.position.set(0, bh * 0.52, bd / 2 + 0.018);

  // Foldable 4-flap cardboard lid: front/back inner dust flaps + left/right outer flaps!
  const flapMats = [kraftEdgeMat, kraftEdgeMat, kraftMat, kraftInner, kraftEdgeMat, kraftEdgeMat];
  const dustFlapD = 0.26;
  this.boxFlapB = new THREE.Group();
  this.boxFlapB.position.set(0, bh - 0.012, -bd / 2);
  const flapBMesh = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.05, 0.02, dustFlapD), flapMats);
  flapBMesh.position.z = dustFlapD / 2;
  this.boxFlapB.add(flapBMesh);

  this.boxFlapF = new THREE.Group();
  this.boxFlapF.position.set(0, bh - 0.012, bd / 2);
  const flapFMesh = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.05, 0.02, dustFlapD), flapMats);
  flapFMesh.position.z = -dustFlapD / 2;
  this.boxFlapF.add(flapFMesh);

  this.boxFlapL = new THREE.Group();
  this.boxFlapL.position.set(-bw / 2, bh + 0.004, 0);
  const flapLMesh = new THREE.Mesh(new THREE.BoxGeometry(bw / 2, 0.024, bd - 0.02), flapMats);
  flapLMesh.position.x = bw / 4;
  this.boxFlapL.add(flapLMesh);

  this.boxFlapR = new THREE.Group();
  this.boxFlapR.position.set(bw / 2, bh + 0.004, 0);
  const flapRMesh = new THREE.Mesh(new THREE.BoxGeometry(bw / 2, 0.024, bd - 0.02), flapMats);
  flapRMesh.position.x = -bw / 4;
  this.boxFlapR.add(flapRMesh);

  // Craft tape strip anchored at back seam (-bd/2) so scaling Z unrolls cleanly back-to-front!
  this.boxTapeStrip = new THREE.Group();
  this.boxTapeStrip.position.set(0, bh + 0.022, -bd / 2);
  const tapeTopMesh = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.01, bd + 0.01), tapeMat);
  tapeTopMesh.position.z = (bd + 0.01) / 2;
  this.boxTapeStrip.add(tapeTopMesh);
  this.boxTapeStrip.scale.z = 0.001;
  this.boxTapeStrip.visible = false;

  // Front & back vertical tape fold-down tabs (press down onto the box walls at end of tape stroke)
  const tabH = 0.12;
  this.boxTapeTabB = new THREE.Group();
  this.boxTapeTabB.position.set(0, bh + 0.02, -bd / 2 - 0.016);
  const tabBMesh = new THREE.Mesh(new THREE.BoxGeometry(0.095, tabH, 0.008), tapeMat);
  tabBMesh.position.y = -tabH / 2;
  this.boxTapeTabB.add(tabBMesh);
  this.boxTapeTabB.visible = false;

  this.boxTapeTabF = new THREE.Group();
  this.boxTapeTabF.position.set(0, bh + 0.02, bd / 2 + 0.016);
  const tabFMesh = new THREE.Mesh(new THREE.BoxGeometry(0.095, tabH, 0.008), tapeMat);
  tabFMesh.position.y = -tabH / 2;
  this.boxTapeTabF.add(tabFMesh);
  this.boxTapeTabF.visible = false;

  // 3D Kraft Packing Tape Roll + Dispenser Cutter gliding along the seam during sealing animation
  this.boxTapeRoll = new THREE.Group();
  const rollOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.092, 20), tapeMat);
  rollOuter.rotation.z = Math.PI / 2;
  const rollCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.048, 0.096, 16),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85 })
  );
  rollCore.rotation.z = Math.PI / 2;
  const rollDispenser = new THREE.Mesh(
    new THREE.BoxGeometry(0.104, 0.055, 0.13),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.42, metalness: 0.15 })
  );
  rollDispenser.position.set(0, -0.025, 0.068);
  const rollWheel = new THREE.Group();
  rollWheel.add(rollOuter, rollCore);
  this.boxTapeRoll.userData.wheel = rollWheel;
  this.boxTapeRoll.add(rollWheel, rollDispenser);
  this.boxTapeRoll.position.set(0, bh + 0.12, -bd / 2);
  this.boxTapeRoll.visible = false;

  this._boxDims = { bw, bh, bd };

  [boxBottom, boxFront, boxBack, boxLeft, boxRight, flapLMesh, flapRMesh, flapBMesh, flapFMesh, boxLabel].forEach((m) => {
    m.userData.packTarget = "box";
  });
  this.cardboardBoxGroup.add(
    boxBottom,
    boxFront,
    boxBack,
    boxLeft,
    boxRight,
    boxLabel,
    this.boxFlapB,
    this.boxFlapF,
    this.boxFlapL,
    this.boxFlapR,
    this.boxTapeStrip,
    this.boxTapeTabB,
    this.boxTapeTabF,
    this.boxTapeRoll
  );
  this.boxStationGroup.add(this.cardboardBoxGroup);
  this.boxStationGroup.visible = false;
  group.add(this.boxStationGroup);

  this.packingGroup = group;
  this.scene.add(group);
}

export function updateOppBagMesh(openAmt = 0, fillAmt = 0) {
  if (!this.oppTopSheet || !this.oppBagDims) return;
  if (
    this.oppBagDeform &&
    Math.abs(this.oppBagDeform.openAmt - openAmt) < 0.004 &&
    Math.abs(this.oppBagDeform.fillAmt - fillAmt) < 0.004
  ) {
    return;
  }
  this.oppBagDeform = { openAmt, fillAmt };

  const geo = this.oppTopSheet.geometry;
  if (!geo || !geo.attributes || !geo.attributes.position || typeof geo.attributes.position.setXYZ !== "function") {
    return;
  }
  const pos = geo.attributes.position;
  const halfW = this.oppBagDims.w * 0.5;
  const halfD = this.oppBagDims.d * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = Math.max(-1, Math.min(1, x / halfW));
    const nz = Math.max(-1, Math.min(1, z / halfD));

    const envX = Math.max(0, 1 - Math.pow(Math.abs(nx), 4.2));
    const envZ = Math.max(0, 1 - Math.pow(Math.abs(nz), 4.2));
    const pillow = Math.pow(envX * envZ, 0.42);
    const fillH = fillAmt * (0.068 * pillow + 0.008 * Math.max(0, envZ));

    const uMouth = (nx + 1) * 0.5;
    const archTent = 1 + 0.24 * (1 - nz * nz);
    const openH = openAmt * Math.pow(uMouth, 1.55) * 0.21 * archTent;

    const crinkle =
      (fillAmt * 0.0024 + openAmt * 0.003) *
      Math.sin(nx * 9.0 + nz * 6.5) *
      Math.max(0, 1 - Math.abs(nz) * 0.85);

    const y = 0.003 + Math.max(fillH, openH) + crinkle;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  if (typeof geo.computeVertexNormals === "function") {
    geo.computeVertexNormals();
  }
}
