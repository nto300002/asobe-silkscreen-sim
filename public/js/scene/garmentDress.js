/**
 * 3D Platen-Dressed Tubular Garment Builder (independent module)
 * Used for tubular apparel (T-shirts, Hoodies, Workwear Jackets) so the shirt is
 * physically threaded ONTO the rotary press platen like real silkscreen printing:
 * - Operator holds the COLLAR / SHOULDER side (首側, +Z) with both hands
 * - Open BOTTOM HEM / TORSO (胴の部分, -Z) slides ONTO the platen first
 * - Seamless vertex-deformed draped sleeves (single continuous Bezier cloth curve +
 *   double-layer tube + computed smooth vertex normals — zero cylinder/box seams!)
 * - Back panel tucks underneath the platen so ink never bleeds through
 */

function cubicBezier(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
}

/**
 * Build a single continuous, vertex-deformed cloth sleeve draping smoothly over the platen edge.
 * u in [0, 1]: platen torso edge -> hanging sleeve cuff
 * v in [-1, 1]: underarm side -> shoulder side
 */
function buildDrapedSleeveMesh(THREE, sx, mat, isUnderside = false) {
  const segU = 22;
  const segV = 14;
  const geo = new THREE.PlaneGeometry(1, 1, segU, segV);

  if (geo.attributes && geo.attributes.position && typeof geo.attributes.position.setXYZ === "function") {
    const pos = geo.attributes.position;
    // Outward X (from torso edge ±0.68) & vertical Y Bezier control points:
    // P0 -> P1 is strictly horizontal so the cloth meets the platen top tangentially with ZERO seam!
    const x0 = 0.0;
    const x1 = isUnderside ? 0.075 : 0.095;
    const x2 = isUnderside ? 0.165 : 0.195;
    const x3 = isUnderside ? 0.272 : 0.292;

    const y0 = isUnderside ? -0.022 : 0.012;
    const y1 = isUnderside ? -0.026 : 0.012;
    const y2 = isUnderside ? -0.075 : -0.048;
    const y3 = isUnderside ? -0.372 : -0.382;

    for (let i = 0; i < pos.count; i++) {
      // PlaneGeometry spans [-0.5, +0.5] in X and Y
      const u = pos.getX(i) + 0.5; // 0 (torso edge) -> 1 (sleeve cuff)
      const v = pos.getY(i) * 2.0; // -1 (armpit) -> +1 (shoulder)

      const outBase = cubicBezier(x0, x1, x2, x3, u);
      const yBase = cubicBezier(y0, y1, y2, y3, u);

      // Subtle organic gravity drape folds that grow smoothly toward the hanging cuff
      const foldAmp = 0.013 * Math.pow(u, 1.35);
      const foldWave = Math.sin(v * Math.PI * 1.5 + sx * 0.5) * foldAmp;
      const centerSag = -0.014 * (1 - v * v) * Math.pow(u, 1.1);

      // Slight sleeve taper from wide armhole (0.245) to natural cuff opening (0.19)
      const zCenter = 0.43 + u * 0.055;
      const halfW = 0.245 - u * 0.055;

      const worldX = sx * (0.68 + outBase + foldWave);
      const worldY = yBase + centerSag;
      const worldZ = zCenter + v * halfW;

      pos.setXYZ(i, worldX, worldY, worldZ);
    }
    pos.needsUpdate = true;
    if (typeof geo.computeVertexNormals === "function") {
      geo.computeVertexNormals();
    }
  }

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createDressedTeeGroup(THREE, garmentColor) {
  const group = new THREE.Group();
  const baseColor = new THREE.Color(garmentColor || "#f8f9fa");
  const hsl = { h: 0, s: 0, l: 0 };
  if (typeof baseColor.getHSL === "function") baseColor.getHSL(hsl);
  const isDark = hsl.l < 0.28;

  const ribColor = typeof baseColor.clone === "function" ? baseColor.clone() : baseColor;
  if (typeof ribColor.setHSL === "function") {
    ribColor.setHSL(hsl.h, hsl.s, isDark ? Math.min(1, hsl.l + 0.06) : Math.max(0, hsl.l - 0.045));
  }
  const innerNeckColor = typeof baseColor.clone === "function" ? baseColor.clone() : baseColor;
  if (typeof innerNeckColor.setHSL === "function") {
    innerNeckColor.setHSL(hsl.h, hsl.s, isDark ? Math.max(0, hsl.l - 0.04) : Math.max(0, hsl.l - 0.12));
  }

  const baseMat = new THREE.MeshStandardMaterial({
    color: garmentColor,
    roughness: 0.9,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const backMat = new THREE.MeshStandardMaterial({
    color: garmentColor,
    roughness: 0.94,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: ribColor,
    roughness: 0.88,
  });
  const innerNeckMat = new THREE.MeshStandardMaterial({
    color: innerNeckColor,
    roughness: 0.95,
    side: THREE.DoubleSide,
  });

  // 1) COLLAR / SHOULDER SIDE (+Z, front side toward operator!)
  const shoulderFront = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.018, 0.18), baseMat);
  shoulderFront.position.set(0, 0.008, 0.75);
  group.add(shoulderFront);

  // Inner back-neck panel inside the crew-neck opening (+Z, facing +Y upward!)
  const innerNeck = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24, 0, Math.PI), innerNeckMat);
  innerNeck.rotation.x = -Math.PI / 2;
  innerNeck.position.set(0, 0.0175, 0.82);
  group.add(innerNeck);

  // Soft, flattened cotton crew-neck collar rib sitting flush on the shirt top (+Z)
  const collarRib = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.024, 12, 32, Math.PI), ribMat);
  collarRib.rotation.x = -Math.PI / 2;
  collarRib.scale.set(1, 0.35, 1);
  collarRib.position.set(0, 0.018, 0.82);
  group.add(collarRib);

  // Small woven white neck tag inside the collar
  const neckTag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.08, 0.075),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc })
  );
  neckTag.rotation.x = -Math.PI / 2;
  neckTag.position.set(0, 0.019, 0.77);
  group.add(neckTag);

  // 2) Left & right side wraps + SEAMLESS VERTEX-DEFORMED DRAPED SLEEVES (zero cylinders!)
  for (const sx of [-1, 1]) {
    const sideWrap = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.105, 1.54), baseMat);
    sideWrap.position.set(sx * 0.72, -0.04, 0.04);
    group.add(sideWrap);

    // Seamless double-layer draped cloth sleeve (top outer drape + inner underside layer)
    const sleeveOuter = buildDrapedSleeveMesh(THREE, sx, baseMat, false);
    const sleeveInner = buildDrapedSleeveMesh(THREE, sx, backMat, true);
    group.add(sleeveOuter, sleeveInner);
  }

  // 4) Back panel tucked cleanly UNDERNEATH the platen (y = -0.095)
  const backPanel = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 1.56), backMat);
  backPanel.rotation.x = Math.PI / 2;
  backPanel.position.set(0, -0.095, 0.04);
  group.add(backPanel);

  // 5) OPEN BOTTOM HEM / TORSO LEADING EDGE (-Z) that threads onto the platen FIRST!
  const torsoHemTop = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.018, 0.16), baseMat);
  torsoHemTop.position.set(0, 0.004, -0.75);
  group.add(torsoHemTop);

  const torsoHemUnder = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.13, 0.024), backMat);
  torsoHemUnder.position.set(0, -0.145, -0.74);
  torsoHemUnder.rotation.x = -0.22;
  group.add(torsoHemUnder);

  // 6) Two 3D Hands gripping the COLLAR / SHOULDER corners (首側, +Z) during "Dress onto Platen"
  const dressHands = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.62 });
  const wristMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  for (const sx of [-1, 1]) {
    const h = new THREE.Group();
    h.position.set(sx * 0.56, 0.032, 0.85);
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 12), skinMat);
    palm.scale.set(0.95, 0.58, 1.12);
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.055, 6, 10), skinMat);
    thumb.rotation.x = Math.PI / 2;
    thumb.position.set(-sx * 0.075, 0.018, -0.045);
    const fingers = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.075, 6, 10), skinMat);
    fingers.rotation.z = Math.PI / 2;
    fingers.position.set(sx * 0.01, -0.01, -0.078);
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.054, 0.14, 12), skinMat);
    wrist.rotation.x = Math.PI / 2.25;
    wrist.position.set(sx * 0.02, -0.015, 0.12);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.36, 12), wristMat);
    arm.rotation.x = Math.PI / 2.25;
    arm.position.set(sx * 0.05, -0.05, 0.32);
    h.add(palm, thumb, fingers, wrist, arm);
    dressHands.add(h);
  }
  dressHands.visible = false;
  group.add(dressHands);

  group.userData.dressHands = dressHands;
  return group;
}
