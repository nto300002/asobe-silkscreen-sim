/**
 * 4-Station PAT-Series Rotary Screen Printing Press 3D Station.
 * Extracted from scene.js to keep StudioScene modular.
 */
import * as THREE from "three";
import {
  createRealisticSpatula,
  createLiquidInkMaterial,
  createLiquidInkSurfaceGeometry,
  createViscousInkBeadGeometry,
} from "../props/spatulaAndInk.js";
import { createSprayCanHand } from "../props/sprayHand.js";

export function buildRotaryPressStation(INK_JAR_LOCAL) {
  // Industrial 4-Color / 4-Station Rotary Screen Printing Press at x = 2.4, y = 0, z = 1.25
  const group = new THREE.Group();
  group.position.set(2.4, 0, 1.25);

  // Authentic powder-coated industrial rotary press palette (blue A-frame, yellow arms, silver turrets & gas springs)
  const blueFrameMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.36, metalness: 0.22 });
  const yellowArmMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.34, metalness: 0.18 });
  const silverSteelMat = new THREE.MeshStandardMaterial({
    color: 0xe5ecf4,
    emissive: 0xd0dae6,
    emissiveIntensity: 0.1,
    roughness: 0.26,
    metalness: 0.28,
  });
  const chromeRodMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    emissive: 0xdce4ee,
    emissiveIntensity: 0.16,
    roughness: 0.14,
    metalness: 0.32,
  });
  const darkKnobMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.48, metalness: 0.18 });
  const yellowWheelMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32, metalness: 0.06 });
  const mdfEdgeMat = new THREE.MeshStandardMaterial({ color: 0xb08968, roughness: 0.72 });
  const whitePlatenMat = new THREE.MeshStandardMaterial({ color: 0xf8f9fa, roughness: 0.58 });

  // Helper: black fluted star-shaped clamping knob on a threaded silver stud
  const createStarKnob = (scale = 1) => {
    const kGroup = new THREE.Group();
    const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * scale, 0.012 * scale, 0.11 * scale, 10), chromeRodMat);
    stud.position.y = 0.055 * scale;
    kGroup.add(stud);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * scale, 0.026 * scale, 0.042 * scale, 12), darkKnobMat);
    core.position.y = 0.118 * scale;
    kGroup.add(core);
    for (let l = 0; l < 5; l++) {
      const a = (l / 5) * Math.PI * 2;
      const lobe = new THREE.Mesh(new THREE.CylinderGeometry(0.016 * scale, 0.014 * scale, 0.04 * scale, 8), darkKnobMat);
      lobe.position.set(Math.cos(a) * 0.026 * scale, 0.118 * scale, Math.sin(a) * 0.026 * scale);
      kGroup.add(lobe);
    }
    return kGroup;
  };

  // Helper: twin pillow-block hinge bearing assembly
  const createPillowBlock = () => {
    const pb = new THREE.Group();
    for (const sx of [-0.085, 0.085]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.022, 0.095), silverSteelMat);
      base.position.set(sx, 0.011, 0);
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.036, 14), silverSteelMat);
      housing.rotation.z = Math.PI / 2;
      housing.position.set(sx, 0.044, 0);
      const bearingRing = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 12), darkKnobMat);
      bearingRing.rotation.z = Math.PI / 2;
      bearingRing.position.set(sx, 0.044, 0);
      pb.add(base, housing, bearingRing);
    }
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 12), chromeRodMat);
    pin.rotation.z = Math.PI / 2;
    pin.position.set(0, 0.044, 0);
    pb.add(pin);
    return pb;
  };

  // Helper: blue U-shaped registration gate with dual yellow nylon roller wheels
  const createRegistrationGate = (compact = false) => {
    const gate = new THREE.Group();
    const s = compact ? 0.82 : 1.0;
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.19 * s, 0.018 * s, 0.14 * s), blueFrameMat);
    basePlate.position.y = 0.009 * s;
    gate.add(basePlate);
    for (const sx of [-0.078 * s, 0.078 * s]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.02 * s, 0.115 * s, 0.12 * s), blueFrameMat);
      ear.position.set(sx, 0.065 * s, 0);
      gate.add(ear);
      // Yellow nylon registration roller wheel
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * s, 0.042 * s, 0.026 * s, 16), yellowWheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx * 0.72, 0.095 * s, 0);
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.011 * s, 0.011 * s, 0.05 * s, 10), chromeRodMat);
      axle.rotation.z = Math.PI / 2;
      axle.position.set(sx * 0.85, 0.095 * s, 0);
      gate.add(wheel, axle);
    }
    // Twin black micro-registration lock bolts on front face of gate
    for (const bx of [-0.028 * s, 0.028 * s]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.016 * s, 0.016 * s, 0.03 * s, 8), darkKnobMat);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(bx, 0.048 * s, 0.065 * s);
      gate.add(bolt);
    }
    return gate;
  };

  // 1) Blue 4-Leg A-Frame Steel Base Stand (y = 0 to y = 0.94)
  for (let i = 0; i < 4; i++) {
    const legWrap = new THREE.Group();
    legWrap.rotation.y = Math.PI / 4 + (i * Math.PI) / 2;

    // Angled blue square leg
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.96, 0.1), blueFrameMat);
    leg.position.set(0, 0.45, 0.44);
    leg.rotation.x = -0.25;
    leg.castShadow = true;
    legWrap.add(leg);

    // Rubber leveling foot pad
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.03, 12), darkKnobMat);
    foot.position.set(0, 0.015, 0.56);
    legWrap.add(foot);

    // Lower & mid horizontal cross-brace beams connecting adjacent legs
    const lowerBrace = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.065, 0.055), blueFrameMat);
    lowerBrace.position.set(0.34, 0.22, 0.34);
    lowerBrace.rotation.y = Math.PI / 4;
    legWrap.add(lowerBrace);

    const midBrace = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.055, 0.05), blueFrameMat);
    midBrace.position.set(0.27, 0.5, 0.27);
    midBrace.rotation.y = Math.PI / 4;
    legWrap.add(midBrace);

    group.add(legWrap);
  }

  // Heavy circular blue top flange plate with 8 perimeter hex bolts + central bearing collar
  const baseFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.045, 28), blueFrameMat);
  baseFlange.position.y = 0.89;
  baseFlange.castShadow = true;
  group.add(baseFlange);

  const bearingCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.085, 20), blueFrameMat);
  bearingCollar.position.y = 0.945;
  group.add(bearingCollar);

  for (let b = 0; b < 8; b++) {
    const a = (b / 8) * Math.PI * 2;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.028, 6), darkKnobMat);
    bolt.position.set(Math.cos(a) * 0.34, 0.922, Math.sin(a) * 0.34);
    group.add(bolt);
  }

  // 2) Central Brushed-Silver Spindle & Dual Circular Turret Discs
  const centralSpindle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.66, 20), silverSteelMat);
  centralSpindle.position.y = 1.29;
  centralSpindle.castShadow = true;
  group.add(centralSpindle);

  // Lower silver turret plate (supports 4 platen arms) + 4 diagonal support struts
  const lowerTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.036, 28), silverSteelMat);
  lowerTurret.position.y = 1.07;
  group.add(lowerTurret);

  for (let s = 0; s < 4; s++) {
    const a = Math.PI / 4 + (s * Math.PI) / 2;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 10), silverSteelMat);
    strut.position.set(Math.cos(a) * 0.16, 1.01, Math.sin(a) * 0.16);
    strut.rotation.z = -Math.cos(a) * 0.65;
    strut.rotation.x = Math.sin(a) * 0.65;
    group.add(strut);
  }

  // Upper silver turret plate (supports 4 print head arms, pillow blocks & gas springs)
  const upperTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 28), silverSteelMat);
  upperTurret.position.y = 1.36;
  group.add(upperTurret);

  // Central tension post anchor cap (where all 8 hydraulic gas springs terminate)
  const tensionHub = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.16, 16), silverSteelMat);
  tensionHub.position.y = 1.46;
  group.add(tensionHub);

  // 3) 4 Yellow Square Platen Arms, Blue Registration Gates & MDF-Edged Melamine Platens
  for (let i = 0; i < 4; i++) {
    const armWrap = new THREE.Group();
    armWrap.rotation.y = (i * Math.PI) / 2;

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.11, 1.38), yellowArmMat);
    arm.position.set(0, 1.18, 0.78);
    arm.castShadow = true;
    armWrap.add(arm);

    // Blue U-bracket registration gate with dual yellow roller wheels
    const regGate = createRegistrationGate(i === 0);
    regGate.position.set(0, 1.235, i === 0 ? 0.36 : 0.42);
    armWrap.add(regGate);

    // Under-platen mounting bracket & black micro-leveling thumb-screws
    const underBracket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.42), darkKnobMat);
    underBracket.position.set(0, 1.23, 1.12);
    armWrap.add(underBracket);
    for (const kz of [0.96, 1.28]) {
      const underKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.075, 10), darkKnobMat);
      underKnob.position.set(0, 1.175, kz);
      armWrap.add(underKnob);
    }

    if (i === 0) {
      // Active front platen (+Z) scaled to 0.7x realistic chest-board proportions with MDF wood edges
      const frontPlaten = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 0.055, 1.1),
        [
          mdfEdgeMat,
          mdfEdgeMat,
          new THREE.MeshStandardMaterial({ map: this.platenTexture, roughness: 0.55 }),
          mdfEdgeMat,
          mdfEdgeMat,
          mdfEdgeMat,
        ]
      );
      frontPlaten.position.set(0, 1.28, 1.15);
      frontPlaten.receiveShadow = true;
      armWrap.add(frontPlaten);
      this.frontPlatenMesh = frontPlaten;

      // T-shirt neck tab on front platen (0.7x scaled) with matching MDF side edges
      const neckTab = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.055, 0.17),
        [mdfEdgeMat, mdfEdgeMat, whitePlatenMat, mdfEdgeMat, mdfEdgeMat, mdfEdgeMat]
      );
      neckTab.position.set(0, 1.28, 1.77);
      armWrap.add(neckTab);
    } else {
      // Other 3 rotary platens (0.7x scaled) with white melamine top, MDF wood edges & black center line
      const platen = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, 0.05, 0.97),
        [mdfEdgeMat, mdfEdgeMat, whitePlatenMat, mdfEdgeMat, mdfEdgeMat, mdfEdgeMat]
      );
      platen.position.set(0, 1.28, 1.12);
      armWrap.add(platen);

      const centerLine = new THREE.Mesh(
        new THREE.PlaneGeometry(0.02, 0.95),
        new THREE.MeshBasicMaterial({ color: 0x111111 })
      );
      centerLine.rotation.x = -Math.PI / 2;
      centerLine.position.set(0, 1.307, 1.12);
      armWrap.add(centerLine);
    }
    group.add(armWrap);
  }

  // 4) 3 Raised Decorative Rear/Side Print Head Arms (yellow arms + pillow blocks + dual gas springs + 4 star knobs)
  for (const i of [1, 2, 3]) {
    const headWrap = new THREE.Group();
    headWrap.rotation.y = (i * Math.PI) / 2;

    // Pillow-block hinge bearing on upper silver turret
    const pb = createPillowBlock();
    pb.position.set(0, 1.38, 0.27);
    headWrap.add(pb);

    // Raised yellow square print arm (angled ~36 deg upward)
    const armPivot = new THREE.Group();
    armPivot.position.set(0, 1.424, 0.27);
    armPivot.rotation.x = -0.62;

    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.62), yellowArmMat);
    upperArm.position.set(0, 0.02, 0.28);
    upperArm.castShadow = true;
    armPivot.add(upperArm);

    // Yellow U-channel screen clamp cradle with flared wings
    const cradleBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.032, 0.34), yellowArmMat);
    cradleBase.position.set(0, 0.08, 0.56);
    armPivot.add(cradleBase);
    for (const sx of [-0.275, 0.275]) {
      const sideFlange = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.34), yellowArmMat);
      sideFlange.position.set(sx, 0.035, 0.56);
      armPivot.add(sideFlange);
    }

    // Silver aluminum clamping bar across the outer jaw
    const clampBar = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.042, 0.045), silverSteelMat);
    clampBar.position.set(0, 0.03, 0.72);
    armPivot.add(clampBar);

    // 4 black star-shaped hand-tightening knobs (2 left, 2 right)
    for (const kx of [-0.18, 0.18]) {
      for (const kz of [0.47, 0.64]) {
        const starKnob = createStarKnob(0.95);
        starKnob.position.set(kx, 0.095, kz);
        armPivot.add(starKnob);
      }
    }
    headWrap.add(armPivot);

    // Dual silver hydraulic gas springs flanking the arm (connecting central tension hub to raised arm)
    for (const sx of [-0.095, 0.095]) {
      const springCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.26, 12), silverSteelMat);
      springCyl.position.set(sx, 1.56, 0.22);
      springCyl.rotation.x = 1.02;
      const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.22, 10), darkKnobMat);
      pistonRod.position.set(sx, 1.65, 0.38);
      pistonRod.rotation.x = 1.02;
      headWrap.add(springCyl, pistonRod);
    }

    group.add(headWrap);
  }

  // 5) Active Front Hinged Screen Clamp Arm (pivots down to lay screen flat on front platen!)
  const frontPb = createPillowBlock();
  frontPb.position.set(0, 1.38, 0.24);
  group.add(frontPb);

  // Dual silver gas springs flanking the front hinge
  for (const sx of [-0.11, 0.11]) {
    const springCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 12), silverSteelMat);
    springCyl.position.set(sx, 1.49, 0.14);
    springCyl.rotation.x = 1.25;
    group.add(springCyl);
  }

  this.screenArmPivot = new THREE.Group();
  this.screenArmPivot.position.set(0, 1.38, 0.28);

  // Yellow U-channel front clamp cradle with flared wings
  const clampHead = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.075, 0.22), yellowArmMat);
  clampHead.position.set(0, 0.048, 0.11);
  this.screenArmPivot.add(clampHead);
  for (const sx of [-0.285, 0.285]) {
    const sideWing = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.095, 0.24), yellowArmMat);
    sideWing.position.set(sx, 0.032, 0.11);
    this.screenArmPivot.add(sideWing);
  }

  // Silver aluminum screen clamping bar holding the top edge of the active screen
  const frontClampBar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.042, 0.048), silverSteelMat);
  frontClampBar.position.set(0, 0.045, 0.225);
  this.screenArmPivot.add(frontClampBar);

  // 4 black star-shaped hand-tightening knobs on the active front clamp cradle
  for (const kx of [-0.19, 0.19]) {
    for (const kz of [0.05, 0.16]) {
      const starKnob = createStarKnob(0.82);
      starKnob.position.set(kx, 0.085, kz);
      this.screenArmPivot.add(starKnob);
    }
  }

  // Side micro-registration adjustment levers
  for (const sx of [-0.34, 0.34]) {
    const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 10), chromeRodMat);
    lever.rotation.z = Math.PI / 2;
    lever.position.set(sx, 0.048, 0.11);
    const tipKnob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), darkKnobMat);
    tipKnob.position.set(sx + (sx > 0 ? 0.07 : -0.07), 0.048, 0.11);
    this.screenArmPivot.add(lever, tipKnob);
  }

  // Container where activeScreen docks during printing (0.8x scaled to match 0.7x rotary platen)
  this.screenDock = new THREE.Group();
  this.screenDock.position.set(0, 0.04, 0.87);
  this.screenDock.scale.set(0.8, 0.8, 0.8);
  this.screenArmPivot.add(this.screenDock);

  group.add(this.screenArmPivot);

  // Garment sitting on the active front platen (0.7x matched to front platen)
  this.garmentGroup = new THREE.Group();
  this.garmentGroup.position.set(0, 1.315, 1.15);
  this.garmentGroup.scale.set(0.7, 0.7, 0.7);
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

  // 3D Spray Glue Can held at an angle by an anatomically sculpted 3D Hand & Forearm
  this.sprayCan = new THREE.Group();

  // Tilted can assembly (~62 deg sideways from top-right, matching overhead spray reference photo)
  const canTilt = new THREE.Group();
  canTilt.rotation.set(-0.18, -0.15, 1.08);

  const canAlumMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    emissive: 0xdbe3ec,
    emissiveIntensity: 0.14,
    metalness: 0.28,
    roughness: 0.2,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const canBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, 0.38, 28),
    canAlumMat
  );
  const canLabel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0865, 0.0865, 0.2, 28),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
  );
  const canStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0872, 0.0872, 0.055, 28),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 })
  );
  canStripe.position.y = 0.04;
  const canRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.083, 0.007, 10, 28),
    canAlumMat
  );
  canRim.rotation.x = Math.PI / 2;
  canRim.position.y = 0.19;
  const canShoulder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.084, 0.068, 28),
    canAlumMat
  );
  canShoulder.position.y = 0.222;
  const valveCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.042, 0.022, 20),
    canAlumMat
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

  // Anatomically sculpted continuous-mesh 3D Hand gripping the spray can
  const builtSprayHand = createSprayCanHand();
  this.sprayIndexFinger = builtSprayHand.sprayIndexFinger;
  canTilt.add(builtSprayHand.handGroup);

  this.sprayCan.add(canTilt);

  // Realistic Multi-Layer Feathered Aerosol Mist Cone + 120 Dynamic Droplets
  // Attached directly to canTilt at the red nozzle orifice, spraying straight out of the orifice (-X in canTilt) onto the platen
  this.sprayMistGroup = new THREE.Group();
  this.sprayMistGroup.position.set(-0.032, 0.289, 0);
  this.sprayMistGroup.rotation.set(0, 0, -Math.PI / 2);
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
  canTilt.add(this.sprayMistGroup);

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
  this.squeegee.position.set(0, 1.48, 0.73);
  this.squeegee.scale.set(0.8, 0.8, 0.8);
  this.squeegee.rotation.x = 0.25;
  this.squeegee.visible = false;
  group.add(this.squeegee);

  // Realistic stainless fan-blade spatula with rosewood handle, rivets & glossy ink scoop
  const builtSpatula = createRealisticSpatula({ withInkBlob: true });
  this.spatula = builtSpatula.group;
  this.spatulaInkBlob = builtSpatula.spatulaInkBlob;
  this.spatula.visible = false;
  group.add(this.spatula);

  this.inkBead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 1.1, 16),
    createLiquidInkMaterial(0x1d3557)
  );
  this.inkBead.rotation.z = Math.PI / 2;
  this.inkBead.position.set(0, 1.44, 0.73);
  this.inkBead.scale.set(0.8, 0.8, 0.8);
  this.inkBead.visible = false;
  group.add(this.inkBead);

  // Continuous sculpted viscous liquid-paste ink ribbon along the top edge of the design (spread dynamically by spatula!)
  this.inkBeadSegmentsGroup = new THREE.Group();
  this.inkBeadSegmentsGroup.position.set(0, 1.412, 0.73);
  this.inkBeadSegmentsGroup.scale.set(0.8, 0.8, 0.8);
  this.inkSegmentMat = createLiquidInkMaterial(0x1d3557, {
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    side: THREE.DoubleSide,
  });
  this.inkBeadRibbonGeo = createViscousInkBeadGeometry();
  this.inkBeadRibbonMesh = new THREE.Mesh(this.inkBeadRibbonGeo, this.inkSegmentMat);
  this.inkBeadRibbonMesh.visible = false;
  this.inkBeadSegmentsGroup.add(this.inkBeadRibbonMesh);
  this.inkBeadSegments = [this.inkBeadRibbonMesh];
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

  // Inner thick glossy liquid/paste ink volume
  this.activeInkJarBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.185, 0.185, 0.25, 28),
    createLiquidInkMaterial(0x1d3557)
  );
  this.activeInkJarBody.position.y = -0.025;
  this.activeInkJar.add(this.activeInkJarBody);

  // 3D mathematically-sculpted swirling liquid ink top surface (rotates as spatula stirs!)
  this.inkSwirlCanvas = this._makeCanvas(256);
  this.inkSwirlTexture = new THREE.CanvasTexture(this.inkSwirlCanvas);
  this.inkSwirlTexture.colorSpace = THREE.SRGBColorSpace;
  this.inkSurfaceMesh = new THREE.Mesh(
    createLiquidInkSurfaceGeometry(0.184, 20, 48),
    createLiquidInkMaterial(0xffffff, { map: this.inkSwirlTexture })
  );
  this.inkSurfaceMesh.rotation.x = -Math.PI / 2;
  this.inkSurfaceMesh.position.y = 0.102;
  this.activeInkJar.add(this.inkSurfaceMesh);

  // Glossy black wide-mouth jar collar rim (like real plastisol ink tubs!)
  const blackRimMat = new THREE.MeshPhysicalMaterial({
    color: 0x111318,
    roughness: 0.2,
    metalness: 0.12,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  const topCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.214, 0.208, 0.068, 32, 1, true), blackRimMat);
  topCollar.position.y = 0.155;
  const topLip = new THREE.Mesh(new THREE.TorusGeometry(0.206, 0.014, 12, 32), blackRimMat);
  topLip.rotation.x = Math.PI / 2;
  topLip.position.y = 0.188;
  this.activeInkJar.add(topCollar, topLip);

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
