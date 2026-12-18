/**
 * Folding, OPP Pillow Bag, & Shipping Cardboard Box Packing 3D Station.
 * Extracted from scene.js to keep StudioScene modular.
 */
import * as THREE from "three";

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
  const kraftMat = new THREE.MeshStandardMaterial({ color: 0xc2935b, roughness: 0.85 });
  const kraftInner = new THREE.MeshStandardMaterial({ color: 0x9c7242, roughness: 0.9 });
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0xead2a6, roughness: 0.45 });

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

  // Smooth animation targets & realistic mouth-entry + high-arc box drop trajectory state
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
  const boxFront = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, wallT), kraftMat);
  boxFront.position.set(0, bh / 2, bd / 2);
  const boxBack = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, wallT), kraftMat);
  boxBack.position.set(0, bh / 2, -bd / 2);
  const boxLeft = new THREE.Mesh(new THREE.BoxGeometry(wallT, bh, bd), kraftMat);
  boxLeft.position.set(-bw / 2, bh / 2, 0);
  const boxRight = new THREE.Mesh(new THREE.BoxGeometry(wallT, bh, bd), kraftMat);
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

  // Foldable left & right cardboard flaps (hinged at top edges)
  this.boxFlapL = new THREE.Group();
  this.boxFlapL.position.set(-bw / 2, bh, 0);
  const flapLMesh = new THREE.Mesh(new THREE.BoxGeometry(bw / 2, 0.024, bd - 0.02), kraftMat);
  flapLMesh.position.x = bw / 4;
  this.boxFlapL.add(flapLMesh);

  this.boxFlapR = new THREE.Group();
  this.boxFlapR.position.set(bw / 2, bh, 0);
  const flapRMesh = new THREE.Mesh(new THREE.BoxGeometry(bw / 2, 0.024, bd - 0.02), kraftMat);
  flapRMesh.position.x = -bw / 4;
  this.boxFlapR.add(flapRMesh);

  // Craft tape sealing the closed top flaps
  this.boxTapeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.012, bd + 0.04), tapeMat);
  this.boxTapeStrip.position.set(0, bh + 0.02, 0);
  this.boxTapeStrip.visible = false;

  [boxBottom, boxFront, boxBack, boxLeft, boxRight, flapLMesh, flapRMesh, boxLabel].forEach((m) => {
    m.userData.packTarget = "box";
  });
  this.cardboardBoxGroup.add(
    boxBottom,
    boxFront,
    boxBack,
    boxLeft,
    boxRight,
    boxLabel,
    this.boxFlapL,
    this.boxFlapR,
    this.boxTapeStrip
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
