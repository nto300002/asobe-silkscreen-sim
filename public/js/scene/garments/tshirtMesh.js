import * as THREE from "three";

/**
 * Compute tonal shade variants that stay readable on both pure white and pitch-black fabrics.
 */
function getFabricTones(hexColor) {
  const base = new THREE.Color(hexColor || "#f8f9fa");
  const hsl = { h: 0, s: 0, l: 0 };
  base.getHSL(hsl);
  const isDark = hsl.l < 0.28;

  const ribColor = base.clone();
  ribColor.setHSL(hsl.h, hsl.s, isDark ? Math.min(1, hsl.l + 0.06) : Math.max(0, hsl.l - 0.045));

  const innerNeckColor = base.clone();
  innerNeckColor.setHSL(hsl.h, hsl.s, isDark ? Math.max(0, hsl.l - 0.04) : Math.max(0, hsl.l - 0.14));

  const stitchColor = base.clone();
  stitchColor.setHSL(hsl.h, hsl.s, isDark ? Math.min(1, hsl.l + 0.14) : Math.max(0, hsl.l - 0.16));

  return { base, ribColor, innerNeckColor, stitchColor, isDark };
}

/**
 * Build a continuous crew-neck T-shirt 2D silhouette (in XY plane: +Y = collar, -Y = hem).
 * Proportions match a realistic classic 5.6oz–6.2oz unisex T-shirt.
 */
function buildTShirtSilhouetteShape(halfBodyW = 0.68, topY = 0.78, bottomY = -0.76) {
  const neckHalfW = halfBodyW * 0.34;
  const neckFrontDip = topY - 0.16;
  const shoulderOutX = halfBodyW * 1.04;
  const shoulderOutY = topY - 0.12;
  const sleeveTipX = halfBodyW * 1.54;
  const sleeveTopY = topY - 0.38;
  const sleeveBotX = halfBodyW * 1.36;
  const sleeveBotY = topY - 0.68;
  const armpitX = halfBodyW * 0.99;
  const armpitY = topY - 0.56;

  const s = new THREE.Shape();
  // Start at left collar-shoulder junction
  s.moveTo(-neckHalfW, topY);
  // Crew-neck U curve across front collar
  s.bezierCurveTo(-neckHalfW * 0.62, neckFrontDip, neckHalfW * 0.62, neckFrontDip, neckHalfW, topY);
  // Right shoulder slope
  s.quadraticCurveTo(halfBodyW * 0.72, topY - 0.04, shoulderOutX, shoulderOutY);
  // Right upper sleeve edge
  s.lineTo(sleeveTipX, sleeveTopY);
  // Right sleeve cuff opening
  s.lineTo(sleeveBotX, sleeveBotY);
  // Right underarm curve into torso side
  s.quadraticCurveTo(armpitX + 0.12, sleeveBotY + 0.08, armpitX, armpitY);
  // Right torso side gently tapering to hem
  s.bezierCurveTo(halfBodyW * 0.98, 0.0, halfBodyW * 1.01, bottomY + 0.35, halfBodyW * 1.02, bottomY);
  // Gently curved bottom hem
  s.quadraticCurveTo(0, bottomY - 0.025, -halfBodyW * 1.02, bottomY);
  // Left torso side up to armpit
  s.bezierCurveTo(-halfBodyW * 1.01, bottomY + 0.35, -halfBodyW * 0.98, 0.0, -armpitX, armpitY);
  // Left underarm curve out to sleeve bottom
  s.quadraticCurveTo(-armpitX - 0.12, sleeveBotY + 0.08, -sleeveBotX, sleeveBotY);
  // Left sleeve cuff opening
  s.lineTo(-sleeveTipX, sleeveTopY);
  // Left upper sleeve back to shoulder
  s.lineTo(-shoulderOutX, shoulderOutY);
  // Left shoulder slope back to collar
  s.quadraticCurveTo(-halfBodyW * 0.72, topY - 0.04, -neckHalfW, topY);
  return s;
}

/**
 * Create a realistic crew-neck T-shirt mesh lying FLAT on the XZ plane
 * (collar toward -Z, hem toward +Z, face up toward +Y).
 * Designed to frame the platen printable canvas cleanly without Z-fighting.
 */
export function createFlatTShirtGroup({
  color = "#f8f9fa",
  halfBodyW = 0.68,
  topY = 0.78,
  bottomY = -0.76,
  depth = 0.018,
  scale = 1,
} = {}) {
  const group = new THREE.Group();
  const { base, ribColor, innerNeckColor, stitchColor } = getFabricTones(color);

  const fabricMat = new THREE.MeshStandardMaterial({
    color: base,
    roughness: 0.88,
    metalness: 0.02,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: ribColor,
    roughness: 0.92,
  });
  const innerMat = new THREE.MeshStandardMaterial({
    color: innerNeckColor,
    roughness: 0.95,
  });
  const stitchMat = new THREE.MeshBasicMaterial({
    color: stitchColor,
    transparent: true,
    opacity: 0.48,
  });

  // 1) Continuous extruded T-shirt body + sleeves with subtle beveled fabric edge
  const shape = buildTShirtSilhouetteShape(halfBodyW, topY, bottomY);
  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 18,
  });
  // Rotate from XY (+Y=collar) to XZ (-Z=collar, +Y=up)
  bodyGeo.rotateX(-Math.PI / 2);
  const bodyMesh = new THREE.Mesh(bodyGeo, fabricMat);
  bodyMesh.position.y = -depth * 0.65;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // 2) Inner back neck panel (gives realistic collar opening depth)
  const neckHalfW = halfBodyW * 0.34;
  const backNeckShape = new THREE.Shape();
  backNeckShape.moveTo(-neckHalfW, topY);
  backNeckShape.quadraticCurveTo(0, topY - 0.035, neckHalfW, topY);
  backNeckShape.bezierCurveTo(neckHalfW * 0.62, topY - 0.16, -neckHalfW * 0.62, topY - 0.16, -neckHalfW, topY);
  const backNeckGeo = new THREE.ShapeGeometry(backNeckShape, 16);
  backNeckGeo.rotateX(-Math.PI / 2);
  const backNeckMesh = new THREE.Mesh(backNeckGeo, innerMat);
  backNeckMesh.position.y = 0.003;
  group.add(backNeckMesh);

  // 3) 3D Ribbed crew-neck collar band
  const collarCurve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(-neckHalfW * 1.02, 0.012, -topY + 0.005),
    new THREE.Vector3(-neckHalfW * 0.62, 0.013, -(topY - 0.165)),
    new THREE.Vector3(neckHalfW * 0.62, 0.013, -(topY - 0.165)),
    new THREE.Vector3(neckHalfW * 1.02, 0.012, -topY + 0.005)
  );
  const frontRib = new THREE.Mesh(new THREE.TubeGeometry(collarCurve, 22, 0.022, 8, false), ribMat);
  frontRib.scale.set(1, 0.45, 1);
  group.add(frontRib);

  const backCollarCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-neckHalfW * 1.01, 0.01, -topY + 0.004),
    new THREE.Vector3(0, 0.01, -(topY - 0.032)),
    new THREE.Vector3(neckHalfW * 1.01, 0.01, -topY + 0.004)
  );
  const backRib = new THREE.Mesh(new THREE.TubeGeometry(backCollarCurve, 16, 0.018, 8, false), ribMat);
  backRib.scale.set(1, 0.42, 1);
  group.add(backRib);

  // 4) Woven white neck brand/size tag inside back collar
  const tagGroup = new THREE.Group();
  const tagMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.088, 0.095),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 })
  );
  tagMesh.rotation.x = -Math.PI / 2;
  const tagStripe = new THREE.Mesh(
    new THREE.PlaneGeometry(0.056, 0.014),
    new THREE.MeshBasicMaterial({ color: 0x6366f1 })
  );
  tagStripe.rotation.x = -Math.PI / 2;
  tagStripe.position.set(0, 0.001, -0.012);
  const tagSub = new THREE.Mesh(
    new THREE.PlaneGeometry(0.042, 0.008),
    new THREE.MeshBasicMaterial({ color: 0x94a3b8 })
  );
  tagSub.rotation.x = -Math.PI / 2;
  tagSub.position.set(0, 0.001, 0.016);
  tagGroup.add(tagMesh, tagStripe, tagSub);
  tagGroup.position.set(0, 0.006, -(topY - 0.072));
  group.add(tagGroup);

  // 5) Subtle double-needle hem & sleeve cuff stitch lines
  const hemStitch = new THREE.Mesh(new THREE.PlaneGeometry(halfBodyW * 1.98, 0.008), stitchMat);
  hemStitch.rotation.x = -Math.PI / 2;
  hemStitch.position.set(0, 0.009, -bottomY - 0.045);
  group.add(hemStitch);

  for (const dir of [-1, 1]) {
    const cuffStitch = new THREE.Mesh(new THREE.PlaneGeometry(0.008, 0.31), stitchMat);
    cuffStitch.rotation.x = -Math.PI / 2;
    cuffStitch.rotation.z = dir * -0.52;
    cuffStitch.position.set(dir * halfBodyW * 1.4, 0.009, -(topY - 0.52));
    group.add(cuffStitch);
  }

  if (scale !== 1) group.scale.set(scale, scale, scale);
  return group;
}

/**
 * Recursively dispose geometries and materials on a THREE.Object3D hierarchy.
 */
export function disposeObject3D(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === "function") {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && typeof m.dispose === "function") m.dispose();
      }
    }
  });
}

/**
 * Build a 3D upright delivery showcase garment matching garmentType ("tshirt" | "tote" | "apron")
 * with the live printed design texture mounted on the front surface.
 */
export function createShowcaseGarmentGroup({ garmentType = "tshirt", color = "#f8f9fa", printTexture = null } = {}) {
  const root = new THREE.Group();
  const { base, ribColor, stitchColor } = getFabricTones(color);

  const fabricMat = new THREE.MeshStandardMaterial({
    color: base,
    roughness: 0.88,
    metalness: 0.02,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: ribColor,
    roughness: 0.9,
  });
  const stitchMat = new THREE.MeshBasicMaterial({
    color: stitchColor,
    transparent: true,
    opacity: 0.45,
  });
  const printMat = new THREE.MeshStandardMaterial({
    map: printTexture,
    roughness: 0.84,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  if (garmentType === "tote") {
    // Realistic 3D canvas tote bag with gusseted depth, top hem band, dual arched handles & front print
    const bagW = 1.28;
    const bagH = 1.38;
    const bagD = 0.28;

    const bagBody = new THREE.Mesh(new THREE.BoxGeometry(bagW, bagH, bagD), fabricMat);
    bagBody.castShadow = true;
    bagBody.receiveShadow = true;
    root.add(bagBody);

    // Top stitched hem cuff
    const topBand = new THREE.Mesh(new THREE.BoxGeometry(bagW + 0.014, 0.11, bagD + 0.014), trimMat);
    topBand.position.y = bagH / 2 - 0.055;
    root.add(topBand);

    // Inner dark opening at top of tote
    const innerOpening = new THREE.Mesh(
      new THREE.PlaneGeometry(bagW - 0.06, bagD - 0.06),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.95 })
    );
    innerOpening.rotation.x = -Math.PI / 2;
    innerOpening.position.y = bagH / 2 + 0.002;
    root.add(innerOpening);

    // Front & back woven cotton strap handles
    for (const sz of [bagD * 0.42, -bagD * 0.42]) {
      const handleCurve = new THREE.CubicBezierCurve3(
        new THREE.Vector3(-0.32, bagH / 2 - 0.04, sz),
        new THREE.Vector3(-0.3, bagH / 2 + 0.62, sz),
        new THREE.Vector3(0.3, bagH / 2 + 0.62, sz),
        new THREE.Vector3(0.32, bagH / 2 - 0.04, sz)
      );
      const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 24, 0.036, 8, false), trimMat);
      handle.scale.set(1, 1, 0.45);
      handle.castShadow = true;
      root.add(handle);
    }

    // Printed design cleanly mounted on front face of tote
    const frontPrint = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 1.14), printMat);
    frontPrint.position.set(0, -0.02, bagD / 2 + 0.005);
    root.add(frontPrint);

    root.position.y = -0.08;
    return root;
  }

  if (garmentType === "apron") {
    // Realistic 3D café/workshop apron with contoured bib, flared skirt, neck loop, waist ties & front pocket
    const s = new THREE.Shape();
    s.moveTo(-0.34, 0.78);
    s.lineTo(0.34, 0.78);
    s.quadraticCurveTo(0.38, 0.34, 0.64, 0.16);
    s.lineTo(0.68, -0.78);
    s.quadraticCurveTo(0, -0.81, -0.68, -0.78);
    s.lineTo(-0.64, 0.16);
    s.quadraticCurveTo(-0.38, 0.34, -0.34, 0.78);

    const apronGeo = new THREE.ExtrudeGeometry(s, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 2,
      curveSegments: 16,
    });
    apronGeo.translate(0, 0, -0.018);
    const apronBody = new THREE.Mesh(apronGeo, fabricMat);
    apronBody.castShadow = true;
    apronBody.receiveShadow = true;
    root.add(apronBody);

    // Neck strap loop
    const neckLoop = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.024, 8, 24, Math.PI), trimMat);
    neckLoop.position.set(0, 0.76, 0);
    neckLoop.scale.set(1.18, 1.35, 0.55);
    root.add(neckLoop);

    // Left & right waist tie straps
    for (const dir of [-1, 1]) {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.055, 0.016), trimMat);
      tie.position.set(dir * 0.76, 0.11, -0.01);
      tie.rotation.z = dir * -0.45;
      root.add(tie);
    }

    // Subtle front pocket seam below print area
    const pocketLine = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.012), stitchMat);
    pocketLine.position.set(0, -0.32, 0.026);
    root.add(pocketLine);

    // Printed design mounted on apron chest/upper body
    const frontPrint = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.88), printMat);
    frontPrint.position.set(0, 0.18, 0.027);
    root.add(frontPrint);

    root.position.y = -0.04;
    return root;
  }

  // Default: Realistic crew-neck T-shirt upright on showcase display
  const teeBody = createFlatTShirtGroup({
    color,
    halfBodyW: 0.72,
    topY: 0.86,
    bottomY: -0.78,
    depth: 0.056,
    scale: 1.06,
  });
  // Rotate from XZ-flat (+Y=front, -Z=collar) to XY-upright (+Z=front, +Y=collar)
  teeBody.rotation.x = Math.PI / 2;
  root.add(teeBody);

  // Subtle wooden hanger hook peeking out from collar
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xb07d4f, roughness: 0.65 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.012, 8, 16, Math.PI * 1.35), chromeMat);
  hook.position.set(0, 0.99, -0.015);
  const hangerNeck = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.032, 0.025), woodMat);
  hangerNeck.position.set(0, 0.89, -0.02);
  root.add(hook, hangerNeck);

  // Printed design mounted flush on the T-shirt chest
  const frontPrint = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 1.22), printMat);
  frontPrint.position.set(0, -0.02, 0.025);
  root.add(frontPrint);

  return root;
}
