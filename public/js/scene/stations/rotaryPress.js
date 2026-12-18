/**
 * 4-Station PAT-Series Rotary Screen Printing Press 3D Station.
 * Extracted from scene.js to keep StudioScene modular.
 */
import * as THREE from "three";

export function buildRotaryPressStation(INK_JAR_LOCAL) {
  // PAT-series 4-Station Rotary Screen Printing Press (Image 1!) at x = 2.4, y = 0, z = 1.25
  const group = new THREE.Group();
  group.position.set(2.4, 0, 1.25);

  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.5, metalness: 0.55 });
  const orangeSteel = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.42, metalness: 0.35 });
  const alumMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.75 });
  const whitePlatenMat = new THREE.MeshStandardMaterial({ color: 0xf8f9fa, roughness: 0.6 });

  // Central dark steel column
  const column = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.05, 0.42), darkSteel);
  column.position.y = 0.56;
  column.castShadow = true;
  group.add(column);

  // 4-leg X-shaped base
  for (let i = 0; i < 4; i++) {
    const legWrap = new THREE.Group();
    legWrap.rotation.y = Math.PI / 4 + (i * Math.PI) / 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 1.15), darkSteel);
    leg.position.set(0, 0.08, 0.55);
    leg.rotation.x = 0.08;
    legWrap.add(leg);
    group.add(legWrap);
  }

  // Orange rotary hub
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.32, 8), orangeSteel);
  hub.position.y = 1.18;
  group.add(hub);

  // 4 Orange Platen Arms & White Platens (front +Z is the active working platen!)
  for (let i = 0; i < 4; i++) {
    const armWrap = new THREE.Group();
    armWrap.rotation.y = (i * Math.PI) / 2;

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 1.35), orangeSteel);
    arm.position.set(0, 1.18, 0.78);
    armWrap.add(arm);

    if (i === 0) {
      // Active front platen (+Z) with dynamic canvas texture (white board + BLACK VERTICAL CENTER LINE + adhesive sheen!)
      const frontPlaten = new THREE.Mesh(
        new THREE.BoxGeometry(1.42, 0.06, 1.56),
        [
          whitePlatenMat,
          whitePlatenMat,
          new THREE.MeshStandardMaterial({ map: this.platenTexture, roughness: 0.55 }),
          whitePlatenMat,
          whitePlatenMat,
          whitePlatenMat,
        ]
      );
      frontPlaten.position.set(0, 1.28, 1.15);
      frontPlaten.receiveShadow = true;
      armWrap.add(frontPlaten);
      this.frontPlatenMesh = frontPlaten;

      // T-shirt neck tab on front platen
      const neckTab = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 0.24), whitePlatenMat);
      neckTab.position.set(0, 1.28, 2.02);
      armWrap.add(neckTab);
    } else {
      // Other 3 rotary platens with black center line decal
      const platen = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.055, 1.38), whitePlatenMat);
      platen.position.set(0, 1.28, 1.12);
      armWrap.add(platen);

      const centerLine = new THREE.Mesh(
        new THREE.PlaneGeometry(0.025, 1.36),
        new THREE.MeshBasicMaterial({ color: 0x111111 })
      );
      centerLine.rotation.x = -Math.PI / 2;
      centerLine.position.set(0, 1.312, 1.12);
      armWrap.add(centerLine);
    }
    group.add(armWrap);
  }

  // Upper 4-arm aluminum clamp turret
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.24, 16), darkSteel);
  turret.position.y = 1.48;
  group.add(turret);

  // 3 decorative rear/side screen clamp arms
  for (const i of [1, 2, 3]) {
    const clampWrap = new THREE.Group();
    clampWrap.rotation.y = (i * Math.PI) / 2;
    const clampArm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.62), alumMat);
    clampArm.position.set(0, 1.72, 0.42);
    clampArm.rotation.x = -0.55;
    clampWrap.add(clampArm);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 10), darkSteel);
    knob.position.set(0, 1.92, 0.56);
    clampWrap.add(knob);
    group.add(clampWrap);
  }

  // Active front hinged Screen Clamp Arm (pivots down to lay screen flat on front platen!)
  this.screenArmPivot = new THREE.Group();
  this.screenArmPivot.position.set(0, 1.38, 0.28);

  const clampHead = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.22), alumMat);
  clampHead.position.set(0, 0.04, 0.12);
  this.screenArmPivot.add(clampHead);

  // Orange adjustment handles (matching PAT inset!)
  for (const sx of [-0.32, 0.32]) {
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.04), orangeSteel);
    lever.position.set(sx, 0.04, 0.12);
    this.screenArmPivot.add(lever);
  }

  // Container where activeScreen docks during printing
  this.screenDock = new THREE.Group();
  this.screenDock.position.set(0, 0.04, 0.87);
  this.screenArmPivot.add(this.screenDock);

  group.add(this.screenArmPivot);

  // Garment sitting on the active front platen (world pos approx: 2.4, 1.32, 2.4)
  this.garmentGroup = new THREE.Group();
  this.garmentGroup.position.set(0, 1.32, 1.15);
  this.garmentGroup.visible = false;
  group.add(this.garmentGroup);

  this.garmentPrintPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.36, 1.36),
    new THREE.MeshStandardMaterial({
      map: this.garmentTexture,
      roughness: 0.9,
    })
  );
  this.garmentPrintPlane.rotation.x = -Math.PI / 2;
  this.garmentPrintPlane.position.y = 0.012;
  this.garmentGroup.add(this.garmentPrintPlane);

  this.garmentTrimGroup = new THREE.Group();
  this.garmentGroup.add(this.garmentTrimGroup);

  // 3D 曲尺 (Carpenter's Steel Square / 差金) held by a 3D Hand for checking fabric alignment!
  this.carpenterSquare = this._buildCarpenterSquare();
  this.carpenterSquare.position.set(-0.48, 1.36, 0.62);
  this.carpenterSquare.visible = false;
  group.add(this.carpenterSquare);

  // 3D Hands gripping the garment sides when moving the fabric directly (生地を手で持つ)
  this.fabricHands = this._buildFabricHands();
  this.fabricHands.visible = false;
  this.garmentGroup.add(this.fabricHands);

  // 3D Spray Glue Can held at an angle by a detailed articulated 3D Hand & Forearm
  this.sprayCan = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.64 });
  const skinShadeMat = new THREE.MeshStandardMaterial({ color: 0xe3ad82, roughness: 0.68 });
  const nailMat = new THREE.MeshStandardMaterial({ color: 0xf9dfd0, roughness: 0.35 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 });

  // Helper to build a rounded finger segment with knuckle joint and optional fingernail
  const makeFinger = (segLens, radii, curls, withNail = true) => {
    const root = new THREE.Group();
    let parent = root;
    for (let i = 0; i < segLens.length; i++) {
      const len = segLens[i];
      const r = radii[i];
      const joint = new THREE.Group();
      joint.rotation.z = curls[i] || 0;
      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(r * 1.04, 12, 10), i === 0 ? skinShadeMat : skinMat);
      joint.add(knuckle);
      const seg = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.94, Math.max(0.008, len - r), 8, 12), skinMat);
      seg.position.y = len * 0.5;
      joint.add(seg);
      if (i === segLens.length - 1) {
        const tip = new THREE.Mesh(new THREE.SphereGeometry(r * 0.92, 12, 10), skinMat);
        tip.position.y = len;
        joint.add(tip);
        if (withNail) {
          const nail = new THREE.Mesh(new THREE.BoxGeometry(r * 1.15, r * 1.25, r * 0.35), nailMat);
          nail.position.set(0, len - r * 0.15, r * 0.72);
          joint.add(nail);
        }
      }
      const nextAnchor = new THREE.Group();
      nextAnchor.position.y = len;
      joint.add(nextAnchor);
      parent.add(joint);
      parent = nextAnchor;
    }
    return root;
  };

  // Tilted can assembly (~42 deg angled toward platen)
  const canTilt = new THREE.Group();
  canTilt.rotation.set(0.52, 0, 0.36);

  const canBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, 0.38, 24),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.28, metalness: 0.32 })
  );
  const canLabel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0865, 0.0865, 0.2, 24),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
  );
  const canStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0872, 0.0872, 0.055, 24),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 })
  );
  canStripe.position.y = 0.04;
  const canRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.083, 0.007, 10, 24),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.82, roughness: 0.22 })
  );
  canRim.rotation.x = Math.PI / 2;
  canRim.position.y = 0.19;
  const canShoulder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.084, 0.068, 24),
    new THREE.MeshStandardMaterial({ color: 0xdbe2ea, metalness: 0.78, roughness: 0.22 })
  );
  canShoulder.position.y = 0.222;
  const valveCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.042, 0.022, 18),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 })
  );
  valveCollar.position.y = 0.258;

  this.sprayNozzleBtn = new THREE.Group();
  this.sprayNozzleBtn.position.set(0, 0.285, 0);
  const nozzleCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.027, 0.03, 0.046, 18),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32 })
  );
  // Red spray orifice dot facing spray direction (-x, -z)
  const nozzleOrifice = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0065, 0.0065, 0.012, 10),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 })
  );
  nozzleOrifice.rotation.z = Math.PI / 2;
  nozzleOrifice.position.set(-0.026, 0.004, 0);
  this.sprayNozzleBtn.add(nozzleCap, nozzleOrifice);
  canTilt.add(canBody, canLabel, canStripe, canRim, canShoulder, valveCollar, this.sprayNozzleBtn);

  // Sculpted 3D Hand gripping the spray can naturally
  const handGroup = new THREE.Group();
  const palmCore = new THREE.Mesh(new THREE.SphereGeometry(0.092, 18, 14), skinMat);
  palmCore.scale.set(0.82, 1.05, 0.72);
  palmCore.position.set(0.105, 0.055, 0.028);
  const palmBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.095, 10, 14), skinMat);
  palmBack.scale.set(0.9, 1.0, 0.78);
  palmBack.position.set(0.13, 0.045, 0.04);
  palmBack.rotation.z = -0.18;
  const thenarPad = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), skinShadeMat);
  thenarPad.scale.set(1.0, 1.15, 0.85);
  thenarPad.position.set(0.058, 0.025, 0.078);
  handGroup.add(palmCore, palmBack, thenarPad);

  // Articulated Index Finger arched over top of nozzle cap (depresses when spraying!)
  this.sprayIndexFinger = new THREE.Group();
  this.sprayIndexFinger.position.set(0.105, 0.148, 0.01);
  const indexRoot = makeFinger([0.072, 0.054, 0.044], [0.021, 0.0185, 0.0165], [0.34, 0.92, 0.42], true);
  indexRoot.rotation.set(0.08, 0.15, 0.18);
  this.sprayIndexFinger.add(indexRoot);
  handGroup.add(this.sprayIndexFinger);

  // Thumb wrapping along front-left of can body
  const thumbFinger = makeFinger([0.058, 0.048], [0.024, 0.021], [0.32, 0.48], true);
  thumbFinger.position.set(0.048, 0.032, 0.092);
  thumbFinger.rotation.set(-0.22, -1.25, 0.65);
  handGroup.add(thumbFinger);

  // Middle, Ring, and Pinky fingers wrapping smoothly around the cylindrical body
  const wrapSpecs = [
    { y: 0.068, z: -0.028, lens: [0.072, 0.054, 0.042], rads: [0.02, 0.018, 0.016] },
    { y: 0.012, z: -0.032, lens: [0.068, 0.05, 0.04], rads: [0.019, 0.017, 0.015] },
    { y: -0.042, z: -0.026, lens: [0.056, 0.042, 0.034], rads: [0.017, 0.015, 0.0135] },
  ];
  for (const sp of wrapSpecs) {
    const f = makeFinger(sp.lens, sp.rads, [0.85, 0.95, 0.65], true);
    f.position.set(0.092, sp.y, sp.z);
    f.rotation.set(-0.18, 1.38, 0.12);
    handGroup.add(f);
  }

  // Seamless Wrist -> Forearm -> Cuffed Workshop Sleeve
  const wristJoint = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), skinMat);
  wristJoint.position.set(0.165, 0.01, 0.065);
  const wristArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.18, 10, 14), skinMat);
  wristArm.position.set(0.275, -0.015, 0.125);
  wristArm.rotation.set(0.32, 0, -Math.PI / 2.15);
  const sleeveCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.078, 0.065, 16), cuffMat);
  sleeveCuff.position.set(0.37, -0.035, 0.175);
  sleeveCuff.rotation.set(0.32, 0, -Math.PI / 2.15);
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.098, 0.56, 16), sleeveMat);
  forearm.position.set(0.62, -0.075, 0.31);
  forearm.rotation.set(0.32, 0, -Math.PI / 2.15);
  handGroup.add(wristJoint, wristArm, sleeveCuff, forearm);
  canTilt.add(handGroup);

  this.sprayCan.add(canTilt);

  // Realistic Multi-Layer Feathered Aerosol Mist Cone + 120 Dynamic Droplets
  this.sprayMistGroup = new THREE.Group();
  this.sprayMistGroup.position.set(-0.11, 0.08, -0.06);
  const mistCanvas = document.createElement("canvas");
  mistCanvas.width = 128;
  mistCanvas.height = 128;
  const mctx = mistCanvas.getContext("2d");
  const mGrad = mctx.createLinearGradient(0, 0, 0, 128);
  mGrad.addColorStop(0.0, "rgba(255,255,255,0.85)");
  mGrad.addColorStop(0.35, "rgba(241,245,249,0.42)");
  mGrad.addColorStop(0.78, "rgba(226,232,240,0.14)");
  mGrad.addColorStop(1.0, "rgba(226,232,240,0.0)");
  mctx.fillStyle = mGrad;
  mctx.fillRect(0, 0, 128, 128);
  const mistTex = new THREE.CanvasTexture(mistCanvas);

  this.sprayMistCones = [];
  const coneSpecs = [
    { rad: 0.13, len: 0.44, op: 0.34 },
    { rad: 0.24, len: 0.52, op: 0.22 },
    { rad: 0.34, len: 0.58, op: 0.12 },
  ];
  for (const cs of coneSpecs) {
    const mat = new THREE.MeshBasicMaterial({
      map: mistTex,
      color: 0xf8fafc,
      transparent: true,
      opacity: cs.op,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    mat.userData.baseOpacity = cs.op;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(cs.rad, cs.len, 22, 1, true), mat);
    cone.position.y = -cs.len * 0.5;
    this.sprayMistGroup.add(cone);
    this.sprayMistCones.push(cone);
  }

  const mistCount = 120;
  const mistPositions = new Float32Array(mistCount * 3);
  for (let i = 0; i < mistCount; i++) {
    const h = Math.random();
    const angle = Math.random() * Math.PI * 2;
    const rad = (0.012 + h * 0.3) * Math.sqrt(Math.random());
    mistPositions[i * 3] = Math.cos(angle) * rad;
    mistPositions[i * 3 + 1] = -h * 0.56;
    mistPositions[i * 3 + 2] = Math.sin(angle) * rad;
  }
  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute("position", new THREE.BufferAttribute(mistPositions, 3));
  this.sprayMistPoints = new THREE.Points(
    mistGeo,
    new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 0.032,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  this.sprayMistGroup.add(this.sprayMistPoints);
  this.sprayMistGroup.visible = false;
  this.sprayMistFade = 0;
  this.sprayCan.add(this.sprayMistGroup);

  this.sprayCan.position.set(0.35, 1.76, 1.25);
  this.sprayCan.visible = false;
  group.add(this.sprayCan);

  // 3D Hand Dryer held by a 3D Hand & Forearm (T字ドライヤー + 先端からの波状風エフェクト)
  const builtHandDryer = this._createTShapedHairDryer({ withArm: true });
  this.handDryer = builtHandDryer.group;
  this.dryerWindCone = builtHandDryer.windGroup;
  this.handDryer.position.set(0.38, 1.78, 1.12);
  this.handDryer.rotation.set(-0.46, 0.16, 0.42);
  this.handDryer.visible = false;
  group.add(this.handDryer);

  // 3D Industrial Yellow & Black Heat Gun (油性インク薄塗り乾燥用ヒートガン)
  const builtHeatGun = this._createIndustrialHeatGun();
  this.heatGun = builtHeatGun.group;
  this.heatGunWindCone = builtHeatGun.windGroup;
  this.heatGun.position.set(0.38, 1.78, 1.12);
  this.heatGun.rotation.set(-0.46, 0.16, 0.42);
  this.heatGun.visible = false;
  group.add(this.heatGun);

  // 3D Wooden Squeegee & Spatula & Ink Bead (attached in press space over front platen)
  this.squeegee = new THREE.Group();
  const sqHandle = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.2, 0.065),
    new THREE.MeshStandardMaterial({ color: 0xc58b51, roughness: 0.65 })
  );
  sqHandle.position.y = 0.14;
  const sqBlade = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.09, 0.024),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4 })
  );
  sqBlade.position.y = 0.02;
  this.squeegee.add(sqHandle, sqBlade);
  this.squeegee.position.set(0, 1.5, 0.65);
  this.squeegee.rotation.x = 0.25;
  this.squeegee.visible = false;
  group.add(this.squeegee);

  this.spatula = new THREE.Group();
  const spHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.32, 10),
    new THREE.MeshStandardMaterial({ color: 0xe76f51, roughness: 0.5 })
  );
  spHandle.rotation.x = Math.PI / 2;
  spHandle.position.z = 0.2;
  const spBlade = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.015, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 })
  );
  // Thick scoop of ink sitting on the spatula blade tip!
  this.spatulaInkBlob = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.22 })
  );
  this.spatulaInkBlob.scale.set(1.15, 0.55, 1.1);
  this.spatulaInkBlob.position.set(0, 0.032, -0.05);
  this.spatulaInkBlob.visible = false;
  this.spatula.add(spHandle, spBlade, this.spatulaInkBlob);
  this.spatula.visible = false;
  group.add(this.spatula);

  this.inkBead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 1.1, 12),
    new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.22 })
  );
  this.inkBead.rotation.z = Math.PI / 2;
  this.inkBead.position.set(0, 1.44, 0.62);
  this.inkBead.visible = false;
  group.add(this.inkBead);

  // 10 segmented thick glossy ink mounds along the top edge of the design (built up by spatula!)
  this.inkBeadSegmentsGroup = new THREE.Group();
  this.inkBeadSegmentsGroup.position.set(0, 1.44, 0.62);
  this.inkBeadSegments = [];
  this.inkSegmentMat = new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.2 });
  for (let i = 0; i < 10; i++) {
    const seg = new THREE.Mesh(new THREE.SphereGeometry(0.065, 14, 10), this.inkSegmentMat);
    seg.position.x = -0.52 + (i / 9) * 1.04;
    seg.scale.set(1.25, 0.68, 0.95);
    seg.visible = false;
    this.inkBeadSegmentsGroup.add(seg);
    this.inkBeadSegments.push(seg);
  }
  group.add(this.inkBeadSegmentsGroup);

  // Realistic Wide-Mouth Silkscreen Ink Jar on dedicated LEFT-side ink zone (clear of right-side dryers!)
  this.activeInkJar = new THREE.Group();
  this.activeInkJar.position.set(INK_JAR_LOCAL.x, INK_JAR_LOCAL.y, INK_JAR_LOCAL.z);

  // Compact dark steel ink side-stand underneath the jar so it rests cleanly beside the press
  const inkStandTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.05, 0.68),
    new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.65, metalness: 0.25 })
  );
  inkStandTop.position.set(0, -0.175, 0);
  inkStandTop.receiveShadow = true;
  const inkStandLeg = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.06, 1.04, 12),
    new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.5, metalness: 0.5 })
  );
  inkStandLeg.position.set(0, -0.71, 0);
  this.activeInkJar.add(inkStandTop, inkStandLeg);

  // Inner thick ink volume
  this.activeInkJarBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.185, 0.185, 0.25, 24),
    new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.2 })
  );
  this.activeInkJarBody.position.y = -0.025;
  this.activeInkJar.add(this.activeInkJarBody);

  // Glossy swirling ink top surface (rotates as spatula stirs!)
  this.inkSwirlCanvas = this._makeCanvas(256);
  this.inkSwirlTexture = new THREE.CanvasTexture(this.inkSwirlCanvas);
  this.inkSwirlTexture.colorSpace = THREE.SRGBColorSpace;
  this.inkSurfaceMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.184, 28),
    new THREE.MeshStandardMaterial({
      map: this.inkSwirlTexture,
      roughness: 0.12,
      metalness: 0.15,
    })
  );
  this.inkSurfaceMesh.rotation.x = -Math.PI / 2;
  this.inkSurfaceMesh.position.y = 0.102;
  this.activeInkJar.add(this.inkSurfaceMesh);

  // Clear plastic outer wide-mouth jar wall & threaded rim
  const clearJarMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.28,
    roughness: 0.08,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const outerJar = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.202, 0.36, 28, 1, true), clearJarMat);
  outerJar.position.y = 0.02;
  this.activeInkJar.add(outerJar);

  for (const ry of [0.16, 0.185]) {
    const threadRing = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.008, 8, 28), clearJarMat);
    threadRing.rotation.x = Math.PI / 2;
    threadRing.position.y = ry;
    this.activeInkJar.add(threadRing);
  }

  // White Japanese Silkscreen Ink Label wrapped around the front of the jar
  const lblCanvas = this._makeRectCanvas(512, 256);
  const lctx = lblCanvas.getContext("2d");
  lctx.fillStyle = "#f8fafc";
  lctx.fillRect(0, 0, 512, 256);
  lctx.fillStyle = "#111827";
  lctx.font = "900 44px system-ui, sans-serif";
  lctx.fillText("シルクインク", 36, 98);
  lctx.font = "700 26px system-ui, sans-serif";
  lctx.fillText("プロ用 500g", 40, 146);
  lctx.fillStyle = "#334155";
  lctx.font = "600 18px system-ui, sans-serif";
  lctx.fillText("発色がよい高濃度シルクスクリーンインク", 40, 190);
  // Mini squeegee icon on label
  lctx.fillStyle = "#111827";
  lctx.fillRect(350, 56, 92, 54);
  lctx.fillStyle = "#38bdf8";
  lctx.fillRect(356, 110, 80, 14);
  const lblTex = new THREE.CanvasTexture(lblCanvas);
  lblTex.colorSpace = THREE.SRGBColorSpace;
  const jarLabel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.207, 0.205, 0.22, 28, 1, true, -Math.PI * 0.45, Math.PI * 1.15),
    new THREE.MeshStandardMaterial({ map: lblTex, roughness: 0.5 })
  );
  jarLabel.position.y = -0.02;
  this.activeInkJar.add(jarLabel);

  // Detached Black Ribbed Screw Cap leaning next to the jar (as in photo!)
  this.activeInkJarLid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.208, 0.208, 0.065, 28),
    new THREE.MeshStandardMaterial({ color: 0x181a20, roughness: 0.35, metalness: 0.2 })
  );
  this.activeInkJarLid.position.set(0.29, -0.02, 0.06);
  this.activeInkJarLid.rotation.z = -1.18;
  this.activeInkJar.add(this.activeInkJarLid);
  group.add(this.activeInkJar);

  this._redrawInkSwirl("#1d3557");

  this.pressGroup = group;
  this.scene.add(group);
}
