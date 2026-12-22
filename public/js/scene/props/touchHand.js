/**
 * Anatomically sculpted 3D Right Hand for feeling damp emulsion spots on the screen mesh.
 * Modeled from the first-person studio reference:
 * - Approaches diagonally from bottom-right in a dark navy workshop cuff
 * - Sculpted domed dorsum, thenar/hypothenar pads, subtle dorsal tendons & 4 MCP knuckles
 * - 4 gently arched, naturally spread 3-joint fingers + relaxed 2-joint left-side thumb with fingernails
 */

function createHandMaterials(THREE) {
  return {
    skinMat: new THREE.MeshStandardMaterial({ color: 0xe8b996, roughness: 0.64, metalness: 0.02 }),
    skinShadeMat: new THREE.MeshStandardMaterial({ color: 0xdca580, roughness: 0.68, metalness: 0.02 }),
    nailMat: new THREE.MeshStandardMaterial({ color: 0xf6dfd2, roughness: 0.32, metalness: 0.06 }),
    sleeveMat: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88, metalness: 0.04 }),
    cuffTrimMat: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92, metalness: 0.05 }),
  };
}

export function createTouchCheckHand(THREE) {
  const root = new THREE.Group();
  const { skinMat, skinShadeMat, nailMat, sleeveMat, cuffTrimMat } = createHandMaterials(THREE);

  // Hand local group angled diagonally from bottom-right (matching POV reference photo)
  const hand = new THREE.Group();
  hand.rotation.y = 0.44;
  hand.rotation.x = 0.06;
  root.add(hand);

  // 1) Sculpted Palm / Dorsum (organic tapered flattened ellipsoid)
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.105, 22, 18), skinMat);
  palm.scale.set(0.96, 0.34, 1.12);
  palm.position.set(0, 0.028, 0.01);
  palm.castShadow = true;
  hand.add(palm);

  // Dorsal arch fullness toward knuckles
  const dorsumPad = new THREE.Mesh(new THREE.SphereGeometry(0.088, 18, 14), skinMat);
  dorsumPad.scale.set(1.06, 0.32, 0.82);
  dorsumPad.position.set(0.005, 0.036, -0.045);
  hand.add(dorsumPad);

  // Thenar pad (thumb muscle base on left side of right hand)
  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 12), skinShadeMat);
  thenar.scale.set(0.88, 0.56, 1.28);
  thenar.position.set(-0.072, 0.02, 0.032);
  thenar.rotation.y = 0.36;
  hand.add(thenar);

  // Hypothenar pad (outer right edge of palm)
  const hypothenar = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 10), skinShadeMat);
  hypothenar.scale.set(0.75, 0.54, 1.45);
  hypothenar.position.set(0.082, 0.022, 0.022);
  hand.add(hypothenar);

  // 2) Helper: build a 3-segment gently arched finger with joints & curved fingernail
  function buildFinger({ x, z, spreadY, len1, len2, len3, rBase, pitch1, pitch2, pitch3 }) {
    const fRoot = new THREE.Group();
    fRoot.position.set(x, 0.03, z);
    fRoot.rotation.y = spreadY;

    // MCP Knuckle bump
    const mcp = new THREE.Mesh(new THREE.SphereGeometry(rBase * 1.16, 12, 10), skinShadeMat);
    mcp.scale.set(1.05, 0.82, 1.0);
    fRoot.add(mcp);

    // Subtle dorsal tendon leading from palm to knuckle
    const tendon = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.075, 4, 8), skinShadeMat);
    tendon.rotation.x = Math.PI / 2;
    tendon.position.set(0, 0.011, 0.052);
    fRoot.add(tendon);

    // Proximal phalanx
    const seg1 = new THREE.Group();
    seg1.rotation.x = pitch1;
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(rBase * 0.88, rBase, len1, 12), skinMat);
    p1.rotation.x = Math.PI / 2;
    p1.position.z = -len1 / 2;
    p1.castShadow = true;
    seg1.add(p1);

    // PIP joint
    const pip = new THREE.Mesh(new THREE.SphereGeometry(rBase * 0.9, 10, 8), skinShadeMat);
    pip.position.z = -len1;
    seg1.add(pip);

    // Middle phalanx
    const seg2 = new THREE.Group();
    seg2.position.z = -len1;
    seg2.rotation.x = pitch2;
    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(rBase * 0.78, rBase * 0.86, len2, 12), skinMat);
    p2.rotation.x = Math.PI / 2;
    p2.position.z = -len2 / 2;
    p2.castShadow = true;
    seg2.add(p2);

    // DIP joint
    const dip = new THREE.Mesh(new THREE.SphereGeometry(rBase * 0.8, 10, 8), skinShadeMat);
    dip.position.z = -len2;
    seg2.add(dip);

    // Distal phalanx + rounded fingertip + fingernail
    const seg3 = new THREE.Group();
    seg3.position.z = -len2;
    seg3.rotation.x = pitch3;
    const p3 = new THREE.Mesh(new THREE.CylinderGeometry(rBase * 0.64, rBase * 0.77, len3, 12), skinMat);
    p3.rotation.x = Math.PI / 2;
    p3.position.z = -len3 / 2;
    seg3.add(p3);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(rBase * 0.66, 12, 10), skinMat);
    tip.scale.set(1.0, 0.84, 1.12);
    tip.position.z = -len3;
    seg3.add(tip);

    // Fingernail resting on top of distal phalanx
    const nail = new THREE.Mesh(new THREE.SphereGeometry(rBase * 0.56, 10, 8), nailMat);
    nail.scale.set(0.92, 0.24, 1.25);
    nail.position.set(0, rBase * 0.56, -len3 * 0.72);
    seg3.add(nail);

    seg2.add(seg3);
    seg1.add(seg2);
    fRoot.add(seg1);
    return fRoot;
  }

  // Four fingers matching reference photo: natural splay + gentle downward arch touching mesh
  // Index (leftmost of 4 fingers on right hand)
  hand.add(
    buildFinger({
      x: -0.064,
      z: -0.088,
      spreadY: 0.16,
      len1: 0.082,
      len2: 0.056,
      len3: 0.04,
      rBase: 0.02,
      pitch1: -0.14,
      pitch2: -0.22,
      pitch3: -0.16,
    })
  );
  // Middle (longest, center-left)
  hand.add(
    buildFinger({
      x: -0.02,
      z: -0.098,
      spreadY: 0.04,
      len1: 0.092,
      len2: 0.062,
      len3: 0.042,
      rBase: 0.021,
      pitch1: -0.13,
      pitch2: -0.23,
      pitch3: -0.16,
    })
  );
  // Ring
  hand.add(
    buildFinger({
      x: 0.025,
      z: -0.092,
      spreadY: -0.07,
      len1: 0.084,
      len2: 0.056,
      len3: 0.039,
      rBase: 0.0195,
      pitch1: -0.15,
      pitch2: -0.24,
      pitch3: -0.16,
    })
  );
  // Pinky (shortest, angled gently outward)
  hand.add(
    buildFinger({
      x: 0.067,
      z: -0.076,
      spreadY: -0.2,
      len1: 0.064,
      len2: 0.044,
      len3: 0.034,
      rBase: 0.017,
      pitch1: -0.17,
      pitch2: -0.25,
      pitch3: -0.15,
    })
  );

  // 3) Relaxed Thumb extending to the left side (matching reference photo)
  const thumbRoot = new THREE.Group();
  thumbRoot.position.set(-0.084, 0.022, 0.012);
  thumbRoot.rotation.y = 0.72;
  thumbRoot.rotation.z = 0.14;

  const tSeg1 = new THREE.Group();
  tSeg1.rotation.x = -0.14;
  const tp1 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.068, 12), skinMat);
  tp1.rotation.x = Math.PI / 2;
  tp1.position.z = -0.034;
  tSeg1.add(tp1);

  const tIp = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), skinShadeMat);
  tIp.position.z = -0.068;
  tSeg1.add(tIp);

  const tSeg2 = new THREE.Group();
  tSeg2.position.z = -0.068;
  tSeg2.rotation.x = -0.16;
  const tp2 = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.021, 0.048, 12), skinMat);
  tp2.rotation.x = Math.PI / 2;
  tp2.position.z = -0.024;
  tSeg2.add(tp2);

  const tTip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), skinMat);
  tTip.scale.set(1.05, 0.8, 1.15);
  tTip.position.z = -0.048;
  tSeg2.add(tTip);

  const tNail = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), nailMat);
  tNail.scale.set(1.0, 0.24, 1.25);
  tNail.position.set(0, 0.013, -0.036);
  tSeg2.add(tNail);

  tSeg1.add(tSeg2);
  thumbRoot.add(tSeg1);
  hand.add(thumbRoot);

  // 4) Rounded Wrist + Dark Navy Workshop Sleeve Cuff
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.15, 16), skinMat);
  wrist.scale.set(1.16, 1.0, 0.62);
  wrist.rotation.x = Math.PI / 2 - 0.16;
  wrist.position.set(0.008, 0.046, 0.16);
  hand.add(wrist);

  const cuffRim = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.078, 0.045, 18), cuffTrimMat);
  cuffRim.scale.set(1.18, 1.0, 0.72);
  cuffRim.rotation.x = Math.PI / 2 - 0.22;
  cuffRim.position.set(0.012, 0.064, 0.235);
  hand.add(cuffRim);

  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.098, 0.44, 18), sleeveMat);
  sleeve.scale.set(1.18, 1.0, 0.76);
  sleeve.rotation.x = Math.PI / 2 - 0.24;
  sleeve.position.set(0.022, 0.118, 0.45);
  sleeve.castShadow = true;
  hand.add(sleeve);

  return root;
}

/**
 * Anatomically sculpted 3D Right Hand pinching the front edge of a DTF PET film sheet
 * to peel it smoothly forward (+Z, toward the viewer) off the garment.
 * Local origin (0, 0, 0) sits right at the thumb-index pinch contact point on the film edge!
 */
export function createPeelPinchHand(THREE) {
  const root = new THREE.Group();
  const { skinMat, skinShadeMat, nailMat, sleeveMat, cuffTrimMat } = createHandMaterials(THREE);

  // Hand approaches from front-right (+X, +Z) pinching the film edge at local (0, 0, 0)
  const hand = new THREE.Group();
  hand.position.set(0.11, 0.055, 0.14);
  hand.rotation.set(0.14, 0.42, -0.22);
  root.add(hand);

  // 1) Sculpted Palm & Dorsum
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.088, 20, 16), skinMat);
  palm.scale.set(0.92, 0.42, 1.08);
  palm.castShadow = true;
  hand.add(palm);

  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 12), skinShadeMat);
  thenar.scale.set(0.88, 0.66, 1.22);
  thenar.position.set(-0.055, -0.016, -0.015);
  thenar.rotation.y = 0.4;
  hand.add(thenar);

  // Helper for articulated 3-joint finger
  function makePinchFinger({ x, y, z, spreadY, len1, len2, len3, r, p1, p2, p3 }) {
    const fRoot = new THREE.Group();
    fRoot.position.set(x, y, z);
    fRoot.rotation.y = spreadY;

    const mcp = new THREE.Mesh(new THREE.SphereGeometry(r * 1.12, 10, 8), skinShadeMat);
    fRoot.add(mcp);

    const s1 = new THREE.Group();
    s1.rotation.x = p1;
    const c1 = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r, len1, 12), skinMat);
    c1.rotation.x = Math.PI / 2;
    c1.position.z = -len1 / 2;
    s1.add(c1);

    const pip = new THREE.Mesh(new THREE.SphereGeometry(r * 0.88, 10, 8), skinShadeMat);
    pip.position.z = -len1;
    s1.add(pip);

    const s2 = new THREE.Group();
    s2.position.z = -len1;
    s2.rotation.x = p2;
    const c2 = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.78, r * 0.86, len2, 12), skinMat);
    c2.rotation.x = Math.PI / 2;
    c2.position.z = -len2 / 2;
    s2.add(c2);

    const dip = new THREE.Mesh(new THREE.SphereGeometry(r * 0.78, 10, 8), skinShadeMat);
    dip.position.z = -len2;
    s2.add(dip);

    const s3 = new THREE.Group();
    s3.position.z = -len2;
    s3.rotation.x = p3;
    const c3 = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.64, r * 0.76, len3, 12), skinMat);
    c3.rotation.x = Math.PI / 2;
    c3.position.z = -len3 / 2;
    s3.add(c3);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(r * 0.66, 10, 8), skinMat);
    tip.position.z = -len3;
    s3.add(tip);

    const nail = new THREE.Mesh(new THREE.SphereGeometry(r * 0.55, 8, 6), nailMat);
    nail.scale.set(0.92, 0.24, 1.24);
    nail.position.set(0, r * 0.54, -len3 * 0.7);
    s3.add(nail);

    s2.add(s3);
    s1.add(s2);
    fRoot.add(s1);
    return fRoot;
  }

  // 2) Index finger arching down from above to pinch the top of the film edge
  hand.add(
    makePinchFinger({
      x: -0.048,
      y: 0.018,
      z: -0.072,
      spreadY: 0.14,
      len1: 0.072,
      len2: 0.048,
      len3: 0.036,
      r: 0.018,
      p1: -0.22,
      p2: -0.44,
      p3: -0.28,
    })
  );

  // 3) Middle, Ring, Pinky gently curled back out of the way
  hand.add(
    makePinchFinger({
      x: -0.008,
      y: 0.015,
      z: -0.078,
      spreadY: 0.02,
      len1: 0.074,
      len2: 0.05,
      len3: 0.035,
      r: 0.0185,
      p1: -0.45,
      p2: -0.82,
      p3: -0.62,
    })
  );
  hand.add(
    makePinchFinger({
      x: 0.032,
      y: 0.01,
      z: -0.072,
      spreadY: -0.08,
      len1: 0.068,
      len2: 0.046,
      len3: 0.032,
      r: 0.017,
      p1: -0.58,
      p2: -0.96,
      p3: -0.7,
    })
  );
  hand.add(
    makePinchFinger({
      x: 0.066,
      y: 0.004,
      z: -0.058,
      spreadY: -0.18,
      len1: 0.054,
      len2: 0.038,
      len3: 0.028,
      r: 0.015,
      p1: -0.68,
      p2: -1.04,
      p3: -0.74,
    })
  );

  // 4) Opposed Thumb pressing firmly underneath the front film edge against the index tip
  const thumb = new THREE.Group();
  thumb.position.set(-0.068, -0.022, -0.024);
  thumb.rotation.set(0.08, 0.34, 0.32);

  const ts1 = new THREE.Group();
  ts1.rotation.x = 0.04;
  const tc1 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.062, 12), skinMat);
  tc1.rotation.x = Math.PI / 2;
  tc1.position.z = -0.031;
  ts1.add(tc1);

  const tipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), skinShadeMat);
  tipJoint.position.z = -0.062;
  ts1.add(tipJoint);

  const ts2 = new THREE.Group();
  ts2.position.z = -0.062;
  ts2.rotation.x = 0.14;
  const tc2 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.046, 12), skinMat);
  tc2.rotation.x = Math.PI / 2;
  tc2.position.z = -0.023;
  ts2.add(tc2);

  const tTip = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), skinMat);
  tTip.position.z = -0.046;
  ts2.add(tTip);

  const tNail = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), nailMat);
  tNail.scale.set(1.0, 0.24, 1.24);
  tNail.position.set(0, -0.012, -0.034);
  ts2.add(tNail);

  ts1.add(ts2);
  thumb.add(ts1);
  hand.add(thumb);

  // 5) Rounded Wrist + Dark Navy Workshop Cuff
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.06, 0.13, 14), skinMat);
  wrist.scale.set(1.14, 1.0, 0.66);
  wrist.rotation.x = Math.PI / 2 - 0.1;
  wrist.position.set(0.008, 0.018, 0.135);
  hand.add(wrist);

  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.042, 16), cuffTrimMat);
  cuff.scale.set(1.16, 1.0, 0.74);
  cuff.rotation.x = Math.PI / 2 - 0.14;
  cuff.position.set(0.012, 0.028, 0.205);
  hand.add(cuff);

  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.09, 0.38, 16), sleeveMat);
  sleeve.scale.set(1.16, 1.0, 0.78);
  sleeve.rotation.x = Math.PI / 2 - 0.16;
  sleeve.position.set(0.02, 0.064, 0.39);
  sleeve.castShadow = true;
  hand.add(sleeve);

  return root;
}
