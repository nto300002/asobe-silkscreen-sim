/**
 * Handheld Hair Dryer & Industrial Heat Gun 3D Models.
 * Extracted from scene.js to keep StudioScene modular.
 */
import * as THREE from "three";

export function createTShapedHairDryer({ withArm = false } = {}) {
  const group = new THREE.Group();

  // Matte dark charcoal-slate body matching reference T-shaped hair dryer (Image 2)
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x3f4652,
    roughness: 0.42,
    metalness: 0.25,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x161b24,
    roughness: 0.55,
    metalness: 0.2,
  });
  const glossAccentMat = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    roughness: 0.16,
    metalness: 0.45,
  });
  const switchMat = new THREE.MeshStandardMaterial({
    color: 0x1e2430,
    roughness: 0.3,
    metalness: 0.35,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.65 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });

  // Main horizontal barrel along X axis: -X is nozzle tip, +X is rounded back
  const barrelLen = 0.34;
  const barrelR = 0.088;
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(barrelR, barrelR * 0.96, barrelLen, 24),
    bodyMat
  );
  barrel.rotation.z = Math.PI / 2;
  barrel.castShadow = true;
  group.add(barrel);

  // Rounded rear cap (+X) with intake grill
  const rearCap = new THREE.Mesh(
    new THREE.SphereGeometry(barrelR, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    bodyMat
  );
  rearCap.rotation.z = -Math.PI / 2;
  rearCap.scale.set(1, 0.42, 1);
  rearCap.position.x = barrelLen / 2;
  group.add(rearCap);

  // Front recessed nozzle ring & dark cavity (-X)
  const nozzleRing = new THREE.Mesh(
    new THREE.TorusGeometry(barrelR * 0.88, 0.014, 12, 24),
    bodyMat
  );
  nozzleRing.rotation.y = Math.PI / 2;
  nozzleRing.position.x = -barrelLen / 2;
  group.add(nozzleRing);

  const nozzleCavity = new THREE.Mesh(
    new THREE.CylinderGeometry(barrelR * 0.78, barrelR * 0.72, 0.04, 20),
    darkMat
  );
  nozzleCavity.rotation.z = Math.PI / 2;
  nozzleCavity.position.x = -barrelLen / 2 + 0.01;
  group.add(nozzleCavity);

  // Center vertical diffuser fin inside the nozzle (signature detail from Image 2)
  const diffuserFin = new THREE.Mesh(
    new THREE.BoxGeometry(0.032, barrelR * 1.48, 0.014),
    glossAccentMat
  );
  diffuserFin.position.set(-barrelLen / 2 + 0.006, 0, 0);
  group.add(diffuserFin);

  // Top glossy ion-outlet pod with two tiny vent ports (detail from Image 2)
  const topPod = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), glossAccentMat);
  topPod.scale.set(1.25, 0.36, 0.72);
  topPod.position.set(-0.045, barrelR * 0.92, 0);
  group.add(topPod);
  for (const zOff of [-0.014, 0.014]) {
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.012, 10), darkMat);
    vent.rotation.z = Math.PI / 2;
    vent.position.set(-0.105, barrelR * 0.96, zOff);
    group.add(vent);
  }

  // Perpendicular T-shaped handle extending downward (-Y) with slight natural grip angle
  const handleGroup = new THREE.Group();
  handleGroup.position.set(0.02, -barrelR * 0.82, 0);
  handleGroup.rotation.z = 0.14;

  const handleMain = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.032, 0.28, 18),
    bodyMat
  );
  handleMain.position.y = -0.14;
  handleMain.scale.set(1.18, 1, 0.86);
  handleMain.castShadow = true;
  handleGroup.add(handleMain);

  // Rounded handle bottom cap
  const handleCap = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), bodyMat);
  handleCap.scale.set(1.14, 0.72, 0.84);
  handleCap.position.y = -0.28;
  handleGroup.add(handleCap);

  // Folding seam ring & slide power switch on handle front (-X side)
  const seamRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 0.008, 18),
    darkMat
  );
  seamRing.position.y = -0.085;
  seamRing.scale.set(1.18, 1, 0.86);
  handleGroup.add(seamRing);

  const switchPlate = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.085, 0.028), darkMat);
  switchPlate.position.set(-0.039, -0.16, 0);
  handleGroup.add(switchPlate);

  const switchKnob = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.022), switchMat);
  switchKnob.position.set(-0.043, -0.145, 0);
  handleGroup.add(switchKnob);

  // Hanging loop + black power cord strain relief at handle bottom
  const cordRelief = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.009, 0.06, 10), darkMat);
  cordRelief.position.y = -0.315;
  handleGroup.add(cordRelief);

  const hangLoop = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.004, 8, 14), darkMat);
  hangLoop.position.set(0.018, -0.3, 0);
  handleGroup.add(hangLoop);

  // 3D Hand gripping the lower handle cleanly (leaving T-junction & switch clearly visible!)
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.11, 0.095), skinMat);
  palm.position.set(0.012, -0.19, 0.008);
  handleGroup.add(palm);

  if (withArm) {
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.2, 12), skinMat);
    wrist.position.set(0.11, -0.26, 0.06);
    wrist.rotation.set(0.25, 0.1, -Math.PI / 2.6);
    handleGroup.add(wrist);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.078, 0.46, 14), sleeveMat);
    arm.position.set(0.35, -0.35, 0.14);
    arm.rotation.set(0.25, 0.1, -Math.PI / 2.6);
    handleGroup.add(arm);
  }

  group.add(handleGroup);

  // Stylized Wavy Wind Ribbons shooting out of the nozzle tip (-X direction, Image 3!)
  const windGroup = new THREE.Group();
  windGroup.position.set(-barrelLen / 2 - 0.02, 0, 0);
  windGroup.visible = false;

  const windTex = this._createWindRibbonTexture();
  const layers = [];
  for (let layerIdx = 0; layerIdx < 2; layerIdx++) {
    const layer = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      map: windTex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Crossed planes so wavy ribbons are clearly visible from both top-down and 3/4 views
    const planeH = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.25), mat);
    planeH.position.x = -0.24;
    const planeV = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.25), mat);
    planeV.position.x = -0.24;
    planeV.rotation.x = Math.PI / 2;

    layer.add(planeH, planeV);
    layer.userData = { phase: layerIdx * 0.5, mat };
    windGroup.add(layer);
    layers.push(layer);
  }
  windGroup.userData = { layers };
  group.add(windGroup);

  return { group, windGroup };
}

export function createIndustrialHeatGun() {
  const group = new THREE.Group();

  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf5b800, roughness: 0.36, metalness: 0.08 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65, metalness: 0.15 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, roughness: 0.14, metalness: 0.94 });
  const coilMat = new THREE.MeshStandardMaterial({
    color: 0xff4500,
    emissive: 0xff3b00,
    emissiveIntensity: 1.6,
    roughness: 0.3,
  });

  // 1) Yellow rear motor housing (centered slightly back on +X)
  const yellowBody = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.22, 24), yellowMat);
  yellowBody.rotation.z = Math.PI / 2;
  yellowBody.position.set(0.07, 0, 0);
  yellowBody.castShadow = true;
  group.add(yellowBody);

  // Rear black ribbed intake cap (+X end)
  const rearCap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.074, 0.036, 22), blackMat);
  rearCap.rotation.z = Math.PI / 2;
  rearCap.position.set(0.19, 0, 0);
  group.add(rearCap);

  // Side dark label plate on yellow housing (like Image 2, no brand text)
  for (const sz of [-1, 1]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.048, 0.008), blackMat);
    plate.position.set(0.08, 0.015, sz * 0.076);
    group.add(plate);
  }

  // 2) Thick matte-black ribbed barrel guard (front half)
  const blackBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.088, 0.21, 24), blackMat);
  blackBarrel.rotation.z = Math.PI / 2;
  blackBarrel.position.set(-0.13, 0, 0);
  blackBarrel.castShadow = true;
  group.add(blackBarrel);

  // Raised longitudinal grip ribs along the black barrel guard
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.01, 0.01), blackMat);
    rib.position.set(-0.13, Math.cos(ang) * 0.083, Math.sin(ang) * 0.083);
    rib.rotation.x = ang;
    group.add(rib);
  }

  // 3) Gleaming chrome stainless-steel heat nozzle (-X tip)
  const chromeNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.13, 24), chromeMat);
  chromeNozzle.rotation.z = Math.PI / 2;
  chromeNozzle.position.set(-0.29, 0, 0);
  chromeNozzle.castShadow = true;
  group.add(chromeNozzle);

  const nozzleRim = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.006, 10, 24), chromeMat);
  nozzleRim.rotation.y = Math.PI / 2;
  nozzleRim.position.set(-0.355, 0, 0);
  group.add(nozzleRim);

  // Glowing red-orange heating coil inside nozzle mouth
  const coilDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.012, 18), coilMat);
  coilDisc.rotation.z = Math.PI / 2;
  coilDisc.position.set(-0.34, 0, 0);
  group.add(coilDisc);

  // 4) Angled yellow pistol-grip handle (-Y) + black I/O/II rocker switch on front
  const handleGroup = new THREE.Group();
  handleGroup.position.set(0.055, -0.068, 0);
  handleGroup.rotation.z = 0.24;

  const handleShaft = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.29, 0.054), yellowMat);
  handleShaft.position.y = -0.145;
  handleShaft.castShadow = true;
  handleGroup.add(handleShaft);

  const handleFoot = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.036, 0.062), yellowMat);
  handleFoot.position.set(0.006, -0.29, 0);
  handleGroup.add(handleFoot);

  // Black I / O / II rocker switch on the front face of the grip
  const rockerSwitch = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.062, 0.028), blackMat);
  rockerSwitch.position.set(-0.04, -0.085, 0);
  handleGroup.add(rockerSwitch);

  // 3D Hand & Forearm gripping the pistol handle
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.6 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.11, 0.082), skinMat);
  palm.position.set(0.02, -0.16, 0);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.34, 12), sleeveMat);
  arm.position.set(0.16, -0.22, 0.02);
  arm.rotation.z = Math.PI / 2.25;
  handleGroup.add(palm, arm);
  group.add(handleGroup);

  // 5) Hot-air shimmering orange-amber heat wave ribbons emerging from chrome nozzle (-X)
  const windGroup = new THREE.Group();
  windGroup.position.set(-0.36, 0, 0);
  windGroup.visible = false;
  const windTex = this._createWindRibbonTexture();
  const layers = [];
  for (let layerIdx = 0; layerIdx < 2; layerIdx++) {
    const layer = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      map: windTex,
      color: 0xff8c38,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const planeH = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.24), mat);
    planeH.position.x = -0.24;
    const planeV = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.24), mat);
    planeV.position.x = -0.24;
    planeV.rotation.x = Math.PI / 2;
    layer.add(planeH, planeV);
    layer.userData = { phase: layerIdx * 0.5, mat };
    windGroup.add(layer);
    layers.push(layer);
  }
  windGroup.userData = { layers };
  group.add(windGroup);

  return { group, windGroup };
}
