/**
 * Anatomically Sculpted 3D Hand & Forearm Gripping an Aerosol Spray Can.
 * Uses continuous mathematically lofted BufferGeometry meshes (zero sphere/capsule seams),
 * procedural skin texture with warm subsurface tones, sculpted knuckle bulges,
 * curved oval fingernails, dorsal metacarpal contours, and a cuffed workshop sleeve.
 */
import * as THREE from "three";

let cachedSkinTex = null;
let cachedClothTex = null;

function getSkinTexture() {
  if (cachedSkinTex) return cachedSkinTex;
  const w = 128;
  const h = 128;
  const can = document.createElement("canvas");
  can.width = w;
  can.height = h;
  const ctx = can.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#f5cdb0");
  grad.addColorStop(0.35, "#e9b693");
  grad.addColorStop(0.7, "#f0c2a0");
  grad.addColorStop(1, "#dfa580");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Warm subtle subsurface blush & organic fine skin grain
  for (let i = 0; i < 420; i++) {
    const x = (i * 53) % w;
    const y = (i * 97) % h;
    ctx.fillStyle = i % 3 === 0 ? "rgba(220, 118, 92, 0.08)" : "rgba(255, 240, 228, 0.09)";
    ctx.fillRect(x, y, 2, 2);
  }
  // Fine transverse skin crease hints
  ctx.strokeStyle = "rgba(154, 92, 62, 0.14)";
  ctx.lineWidth = 1;
  for (let y = 16; y < h; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(w * 0.5, y + 3, w, y - 1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedSkinTex = tex;
  return tex;
}

function getWorkClothTexture() {
  if (cachedClothTex) return cachedClothTex;
  const w = 64;
  const h = 64;
  const can = document.createElement("canvas");
  can.width = w;
  can.height = h;
  const ctx = can.getContext("2d");
  ctx.fillStyle = "#334155";
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.14)";
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 4) {
    ctx.fillStyle = "rgba(148,163,184,0.06)";
    ctx.fillRect(x, 0, 1, h);
  }
  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedClothTex = tex;
  return tex;
}

/**
 * Evaluates a smooth Catmull-Rom point along a 3D control-point chain.
 */
function sampleChain(pts, t) {
  const n = pts.length;
  if (n === 1) return [...pts[0]];
  const f = Math.max(0, Math.min(n - 1, t * (n - 1)));
  const i1 = Math.min(n - 2, Math.floor(f));
  const u = f - i1;
  const i0 = Math.max(0, i1 - 1);
  const i2 = Math.min(n - 1, i1 + 1);
  const i3 = Math.min(n - 1, i1 + 2);
  const u2 = u * u;
  const u3 = u2 * u;
  const out = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const p0 = pts[i0][k];
    const p1 = pts[i1][k];
    const p2 = pts[i2][k];
    const p3 = pts[i3][k];
    out[k] =
      0.5 *
      (2 * p1 +
        (-p0 + p2) * u +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
  }
  return out;
}

function sampleScalarChain(vals, t) {
  const n = vals.length;
  const f = Math.max(0, Math.min(n - 1, t * (n - 1)));
  const i = Math.min(n - 2, Math.floor(f));
  const u = f - i;
  return vals[i] + (vals[i + 1] - vals[i]) * u;
}

function norm3(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function cross3(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/**
 * Builds a single continuous anatomically-contoured lofted finger/thumb mesh
 * with natural knuckle bulges, smooth fingertip dome, and curved oval fingernail.
 */
function createLoftedFinger(points, radii, skinMat, nailMat, options = {}) {
  const {
    lengthSegs = 22,
    radialSegs = 14,
    knuckleTs = [0.36, 0.7],
    withNail = true,
    nailUpHint = [0, 1, 0],
  } = options;

  const group = new THREE.Group();
  const geo = new THREE.BufferGeometry();
  const positions = [];
  const uvs = [];
  const indices = [];

  // Precompute smooth parallel-transport frame along the finger spine
  const centers = [];
  const tangents = [];
  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    centers.push(sampleChain(points, t));
  }
  for (let i = 0; i <= lengthSegs; i++) {
    const prev = centers[Math.max(0, i - 1)];
    const next = centers[Math.min(lengthSegs, i + 1)];
    tangents.push(norm3([next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]]));
  }

  let refUp = norm3(nailUpHint);
  let tipCenter = null;
  let tipT = null;
  let tipN = null;
  let tipB = null;
  let tipR = radii[radii.length - 1];

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const c = centers[i];
    const T = tangents[i];
    // Orthonormal frame (N = dorsal/up, B = lateral)
    let B = cross3(T, refUp);
    if (Math.hypot(B[0], B[1], B[2]) < 0.05) {
      B = cross3(T, [1, 0, 0]);
    }
    B = norm3(B);
    const N = norm3(cross3(B, T));

    // Smooth hemispherical dome cap near the fingertip (t > 0.88)
    let baseR = sampleScalarChain(radii, t);
    if (t > 0.88) {
      const capU = (t - 0.88) / 0.12;
      baseR *= Math.sqrt(Math.max(0.02, 1 - capU * capU * 0.96));
    }

    // Subtle anatomical knuckle swellings
    let knuckleBoost = 0;
    for (const kt of knuckleTs) {
      const d = (t - kt) / 0.065;
      knuckleBoost += 0.11 * Math.exp(-d * d);
    }

    if (i === lengthSegs - 2) {
      tipCenter = c;
      tipT = T;
      tipN = N;
      tipB = B;
      tipR = sampleScalarChain(radii, 0.9);
    }

    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a); // dorsal (+N) / palmar (-N)
      const sa = Math.sin(a); // lateral (+/-B)

      // Slightly wider laterally than dorso-palmarly, with subtle knuckle dorsal bump
      const rN = baseR * (0.9 + (ca > 0 ? knuckleBoost : knuckleBoost * 0.35));
      const rB = baseR * (1.04 + knuckleBoost * 0.5);

      const px = c[0] + N[0] * ca * rN + B[0] * sa * rB;
      const py = c[1] + N[1] * ca * rN + B[1] * sa * rB;
      const pz = c[2] + N[2] * ca * rN + B[2] * sa * rB;
      positions.push(px, py, pz);
      uvs.push(j / radialSegs, t * 2);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  if (typeof geo.setIndex === "function") geo.setIndex(indices);
  if (typeof geo.setAttribute === "function") {
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  }
  if (typeof geo.computeVertexNormals === "function") geo.computeVertexNormals();
  const fingerMesh = new THREE.Mesh(geo, skinMat);
  fingerMesh.castShadow = true;
  group.add(fingerMesh);

  // Curved oval fingernail sitting flush on the dorsal fingertip
  if (withNail && tipCenter && tipT && tipN && tipB) {
    const nail = new THREE.Mesh(new THREE.SphereGeometry(tipR * 0.78, 12, 10), nailMat);
    nail.scale.set(0.95, 0.32, 1.25);
    nail.position.set(
      tipCenter[0] + tipN[0] * tipR * 0.76,
      tipCenter[1] + tipN[1] * tipR * 0.76,
      tipCenter[2] + tipN[2] * tipR * 0.76
    );
    // Align nail cleanly with the fingertip's (B, N, T) basis if Matrix4.makeBasis is available
    if (typeof THREE.Matrix4 === "function" && typeof THREE.Vector3 === "function") {
      const m = new THREE.Matrix4();
      if (typeof m.makeBasis === "function") {
        m.makeBasis(
          new THREE.Vector3(tipB[0], tipB[1], tipB[2]),
          new THREE.Vector3(tipN[0], tipN[1], tipN[2]),
          new THREE.Vector3(tipT[0], tipT[1], tipT[2])
        );
        if (nail.quaternion && typeof nail.quaternion.setFromRotationMatrix === "function") {
          nail.quaternion.setFromRotationMatrix(m);
        }
      }
    }
    group.add(nail);
  }

  return group;
}

/**
 * Builds the sculpted continuous palm-to-wrist anatomy mesh wrapping ergonomically
 * behind and around the right side of the spray can.
 */
function createSculptedPalmMesh(skinMat) {
  const segU = 18; // wrist -> knuckles
  const segV = 18; // circumferential wrap
  const geo = new THREE.BufferGeometry();
  const positions = [];
  const uvs = [];
  const indices = [];

  // Spine from wrist back-right (0.21, -0.02, 0.085) into palm center (0.095, 0.06, 0.015)
  const spine = [
    [0.24, -0.025, 0.095],
    [0.165, 0.01, 0.065],
    [0.125, 0.045, 0.032],
    [0.095, 0.072, 0.004],
  ];

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU; // 0 = wrist, 1 = knuckle line
    const c = sampleChain(spine, u);
    // Broadens from cylindrical wrist to wider flattened palm
    const halfY = 0.048 + Math.sin(u * Math.PI * 0.78) * 0.042;
    const halfZ = 0.046 + Math.sin(u * Math.PI * 0.85) * 0.036;
    const halfX = 0.042 - u * 0.014;
    const endCap = u > 0.88 ? Math.sqrt(Math.max(0.04, 1 - Math.pow((u - 0.88) / 0.12, 2) * 0.92)) : 1;

    for (let iv = 0; iv <= segV; iv++) {
      const a = (iv / segV) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);

      // Subtle dorsal metacarpal tendon ridges on outer (+X) side of hand
      const tendon = ca > 0.2 && u > 0.25 && u < 0.92 ? 0.0035 * Math.sin(sa * Math.PI * 3.5) * u : 0;
      // Soft palmar concavity facing the can (-X)
      const palmConcave = ca < -0.25 && u > 0.35 ? 0.008 * Math.sin(u * Math.PI) : 0;

      const px = c[0] + (ca * halfX + tendon + palmConcave) * endCap;
      const py = c[1] + sa * halfY * endCap;
      const pz = c[2] + Math.sin(a * 1.0 + 0.55) * halfZ * 0.45 * endCap + Math.cos(a - 0.8) * halfZ * 0.65 * endCap;
      positions.push(px, py, pz);
      uvs.push(iv / segV, u * 1.5);
    }
  }

  const stride = segV + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * stride + iv;
      const b = a + 1;
      const c = (iu + 1) * stride + iv;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  if (typeof geo.setIndex === "function") geo.setIndex(indices);
  if (typeof geo.setAttribute === "function") {
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  }
  if (typeof geo.computeVertexNormals === "function") geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, skinMat);
  mesh.castShadow = true;
  return mesh;
}

function createSharedHandMaterials() {
  const skinTex = getSkinTexture();
  const clothTex = getWorkClothTexture();
  // DoubleSide prevents WebGL backface culling when left hands are mirrored with scale.x = -1!
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: skinTex,
    emissive: 0x3a1e12,
    emissiveIntensity: 0.08,
    roughness: 0.56,
    metalness: 0.0,
    clearcoat: 0.14,
    clearcoatRoughness: 0.62,
    side: THREE.DoubleSide,
  });
  const skinShadowMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4dccb,
    map: skinTex,
    emissive: 0x3a1c10,
    emissiveIntensity: 0.08,
    roughness: 0.6,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const nailMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8dcd0,
    roughness: 0.22,
    metalness: 0.0,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
    side: THREE.DoubleSide,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x26354d,
    map: clothTex,
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: 0x1b2638,
    map: clothTex,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const btnMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.45,
    side: THREE.DoubleSide,
  });
  return { skinMat, skinShadowMat, nailMat, sleeveMat, cuffMat, btnMat };
}

/**
 * Builds the complete realistic hand & cuffed forearm gripping the spray can.
 * Returns { handGroup, sprayIndexFinger } so Scene can depress the index finger when spraying!
 */
export function createSprayCanHand() {
  const handGroup = new THREE.Group();
  const { skinMat, skinShadowMat, nailMat, sleeveMat, cuffMat, btnMat } = createSharedHandMaterials();

  // 1) Continuous sculpted palm & thenar muscle pad hugging the can
  handGroup.add(createSculptedPalmMesh(skinMat));
  const thenarPad = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 14), skinShadowMat);
  thenarPad.scale.set(0.88, 1.18, 0.84);
  thenarPad.position.set(0.072, 0.025, 0.074);
  handGroup.add(thenarPad);

  // 2) Articulated Index Finger arched gracefully over the can shoulder onto the white nozzle cap (0, 0.295, 0)
  const sprayIndexFinger = new THREE.Group();
  sprayIndexFinger.position.set(0.095, 0.125, 0.015);
  const indexMesh = createLoftedFinger(
    [
      [0.0, 0.0, 0.0],
      [0.015, 0.088, 0.004],
      [-0.024, 0.168, -0.006],
      [-0.095, 0.175, -0.014],
    ],
    [0.022, 0.0195, 0.0175, 0.0155],
    skinMat,
    nailMat,
    { nailUpHint: [0.2, 1, 0] }
  );
  sprayIndexFinger.add(indexMesh);
  handGroup.add(sprayIndexFinger);

  // 3) Broad sculpted Thumb wrapping naturally across the front face of the spray can (matching reference photo!)
  const thumbMesh = createLoftedFinger(
    [
      [0.088, 0.018, 0.078],
      [0.042, 0.052, 0.098],
      [-0.018, 0.078, 0.096],
      [-0.068, 0.092, 0.084],
    ],
    [0.028, 0.024, 0.0215, 0.019],
    skinMat,
    nailMat,
    { knuckleTs: [0.46], nailUpHint: [0, 0.45, 1] }
  );
  handGroup.add(thumbMesh);

  // 4) Middle, Ring, and Pinky fingers wrapping tightly around the exact can radius (r ≈ 0.092)
  const wrapFingers = [
    {
      y: 0.072,
      pts: [
        [0.096, 0.078, -0.018],
        [0.068, 0.075, -0.086],
        [-0.018, 0.068, -0.096],
        [-0.086, 0.064, -0.046],
        [-0.098, 0.062, 0.022],
      ],
      rads: [0.021, 0.019, 0.0175, 0.016, 0.0145],
    },
    {
      y: 0.018,
      pts: [
        [0.098, 0.022, -0.02],
        [0.068, 0.018, -0.086],
        [-0.018, 0.012, -0.096],
        [-0.084, 0.008, -0.046],
        [-0.096, 0.006, 0.016],
      ],
      rads: [0.0195, 0.018, 0.0165, 0.015, 0.0135],
    },
    {
      y: -0.036,
      pts: [
        [0.096, -0.032, -0.018],
        [0.064, -0.036, -0.082],
        [-0.016, -0.04, -0.094],
        [-0.078, -0.042, -0.044],
        [-0.088, -0.044, 0.008],
      ],
      rads: [0.0175, 0.016, 0.0145, 0.0135, 0.012],
    },
  ];
  for (const wf of wrapFingers) {
    handGroup.add(
      createLoftedFinger(wf.pts, wf.rads, skinMat, nailMat, {
        nailUpHint: [-1, 0.15, 0.4],
      })
    );
  }

  // 5) Seamless Wrist -> Forearm -> Folded Workshop Jacket Cuff with Button
  const forearmSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.2, 18), skinMat);
  forearmSkin.position.set(0.285, -0.022, 0.13);
  forearmSkin.rotation.set(0.32, 0, -Math.PI / 2.15);
  handGroup.add(forearmSkin);

  const cuffEdge = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.012, 10, 22), cuffMat);
  cuffEdge.position.set(0.345, -0.032, 0.162);
  cuffEdge.rotation.set(0.32, Math.PI / 2 - 0.1, 0);
  handGroup.add(cuffEdge);

  const sleeveCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.072, 18), cuffMat);
  sleeveCuff.position.set(0.382, -0.038, 0.182);
  sleeveCuff.rotation.set(0.32, 0, -Math.PI / 2.15);
  handGroup.add(sleeveCuff);

  const cuffBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, 0.008, 12),
    btnMat
  );
  cuffBtn.position.set(0.378, 0.034, 0.182);
  handGroup.add(cuffBtn);

  const forearmSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.098, 0.56, 18), sleeveMat);
  forearmSleeve.position.set(0.63, -0.078, 0.315);
  forearmSleeve.rotation.set(0.32, 0, -Math.PI / 2.15);
  handGroup.add(forearmSleeve);

  return { handGroup, sprayIndexFinger };
}

/**
 * Helper: builds one sculpted first-person artisan hand (palm, thumb on top, 4 curled fingers underneath,
 * anatomical wrist, folded navy cuff + button, forearm sleeve).
 * Built in canonical RIGHT-hand local space (thumb pointing toward -X / -Z, arm extending toward +X / +Z).
 * Mirroring scale.x = -1 yields a natural anatomically symmetric LEFT hand!
 */
function createPinchGripHand(mats, { withSleeve = true, scale = 1.0, userDataTag = null } = {}) {
  const { skinMat, skinShadowMat, nailMat, sleeveMat, cuffMat, btnMat } = mats;
  const h = new THREE.Group();

  // Sculpted dorsal/palmar hand core (flattened anatomical palm tapering smoothly to wrist)
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.082, 18, 14), skinMat);
  palm.scale.set(1.15, 0.44, 0.96);
  palm.position.set(0.065, 0.018, 0.048);
  palm.rotation.y = -0.22;
  h.add(palm);

  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 12), skinShadowMat);
  thenar.scale.set(1.1, 0.56, 0.88);
  thenar.position.set(0.025, 0.012, 0.015);
  h.add(thenar);

  const knuckleRidge = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.095, 8, 12), skinMat);
  knuckleRidge.rotation.x = Math.PI / 2;
  knuckleRidge.rotation.z = 0.18;
  knuckleRidge.position.set(-0.005, 0.016, 0.032);
  h.add(knuckleRidge);

  // Broad sculpted thumb pressing on TOP of the fabric / frame edge (pointing inward-forward like reference photo!)
  const thumb = createLoftedFinger(
    [
      [0.055, 0.024, 0.018],
      [0.002, 0.034, -0.016],
      [-0.054, 0.032, -0.044],
      [-0.098, 0.024, -0.056],
    ],
    [0.026, 0.0225, 0.02, 0.0175],
    skinMat,
    nailMat,
    { knuckleTs: [0.48], nailUpHint: [0, 1, 0.1] }
  );
  h.add(thumb);

  // 4 sculpted fingers curling smoothly underneath to pinch the edge
  const fingerSpecs = [
    { z: -0.022, reach: -0.088, rads: [0.019, 0.017, 0.015, 0.0135] },
    { z: 0.014, reach: -0.095, rads: [0.0195, 0.0175, 0.0155, 0.0135] },
    { z: 0.05, reach: -0.086, rads: [0.018, 0.016, 0.0145, 0.0125] },
    { z: 0.084, reach: -0.07, rads: [0.016, 0.014, 0.0125, 0.011] },
  ];
  for (const fs of fingerSpecs) {
    h.add(
      createLoftedFinger(
        [
          [0.015, 0.012, fs.z],
          [-0.026, -0.008, fs.z - 0.008],
          [fs.reach * 0.72, -0.022, fs.z - 0.014],
          [fs.reach, -0.016, fs.z - 0.016],
        ],
        fs.rads,
        skinMat,
        nailMat,
        { nailUpHint: [-0.2, -1, 0] }
      )
    );
  }

  // Seamless anatomical wrist -> forearm -> folded navy workshop cuff
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.054, 0.16, 18), skinMat);
  wrist.position.set(0.165, 0.04, 0.145);
  wrist.rotation.set(0.32, -0.52, -Math.PI / 2.25);
  h.add(wrist);

  if (withSleeve) {
    const cuffRim = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.012, 10, 22), cuffMat);
    cuffRim.position.set(0.228, 0.062, 0.21);
    cuffRim.rotation.set(0.32, Math.PI / 2 - 0.52, 0);
    h.add(cuffRim);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.075, 18), cuffMat);
    cuff.position.set(0.26, 0.072, 0.245);
    cuff.rotation.set(0.32, -0.52, -Math.PI / 2.25);
    h.add(cuff);

    const cuffBtn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, 0.008, 10),
      btnMat
    );
    cuffBtn.position.set(0.245, 0.132, 0.235);
    h.add(cuffBtn);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.52, 18), sleeveMat);
    sleeve.position.set(0.45, 0.135, 0.445);
    sleeve.rotation.set(0.32, -0.52, -Math.PI / 2.25);
    h.add(sleeve);
  }

  if (scale !== 1.0) h.scale.set(scale, scale, scale);
  if (userDataTag && typeof h.traverse === "function") {
    h.traverse((obj) => {
      if (obj.userData) obj.userData[userDataTag.key] = userDataTag.value;
    });
  }
  return h;
}

/**
 * 1) Left & Right Artisan Hands gripping the fabric edges on the platen (matching reference photo!).
 */
export function createFabricGripHands() {
  const grp = new THREE.Group();
  const mats = createSharedHandMaterials();
  for (const side of [-1, 1]) {
    const h = createPinchGripHand(mats, { withSleeve: true, scale: 1.05 });
    h.position.set(side * 0.65, 0.025, 0.06);
    if (side === -1) h.scale.x *= -1;
    grp.add(h);
  }
  return grp;
}

/**
 * 2) Realistic Left Artisan Hand holding the L-shaped steel carpenter's square (曲尺).
 */
export function createCarpenterSquareHand() {
  const mats = createSharedHandMaterials();
  const { skinMat, skinShadowMat, nailMat, sleeveMat, cuffMat } = mats;
  const h = new THREE.Group();

  // Palm arched softly over the corner of the steel square
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.078, 18, 14), skinMat);
  palm.scale.set(1.08, 0.44, 0.96);
  palm.position.set(-0.045, 0.042, 0.12);
  palm.rotation.y = 0.28;
  h.add(palm);

  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 12), skinShadowMat);
  thenar.scale.set(1.0, 0.55, 0.9);
  thenar.position.set(-0.015, 0.035, 0.155);
  h.add(thenar);

  // Thumb pressing down along the vertical scale rail
  h.add(
    createLoftedFinger(
      [
        [-0.032, 0.044, 0.165],
        [-0.008, 0.042, 0.215],
        [0.008, 0.026, 0.265],
        [0.012, 0.016, 0.295],
      ],
      [0.025, 0.022, 0.0195, 0.017],
      skinMat,
      nailMat,
      { knuckleTs: [0.46], nailUpHint: [0, 1, 0.1] }
    )
  );

  // Index & middle fingers resting delicately along the horizontal top arm of the square
  const topFingers = [
    {
      pts: [
        [-0.008, 0.045, 0.075],
        [0.038, 0.046, 0.05],
        [0.088, 0.03, 0.035],
        [0.125, 0.018, 0.03],
      ],
      rads: [0.02, 0.018, 0.016, 0.014],
    },
    {
      pts: [
        [-0.004, 0.042, 0.105],
        [0.042, 0.042, 0.095],
        [0.088, 0.026, 0.09],
        [0.118, 0.016, 0.092],
      ],
      rads: [0.019, 0.0175, 0.0155, 0.0135],
    },
    {
      pts: [
        [-0.012, 0.038, 0.135],
        [0.026, 0.034, 0.14],
        [0.06, 0.022, 0.146],
        [0.082, 0.016, 0.152],
      ],
      rads: [0.0175, 0.016, 0.014, 0.0125],
    },
  ];
  for (const tf of topFingers) {
    h.add(createLoftedFinger(tf.pts, tf.rads, skinMat, nailMat, { nailUpHint: [0, 1, 0] }));
  }

  // Wrist + folded navy cuff + forearm angled toward lower-left
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.055, 0.18, 18), skinMat);
  wrist.position.set(-0.145, 0.078, 0.21);
  wrist.rotation.set(0.34, 0.42, Math.PI / 2.25);
  h.add(wrist);

  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.074, 0.072, 18), cuffMat);
  cuff.position.set(-0.245, 0.118, 0.295);
  cuff.rotation.set(0.34, 0.42, Math.PI / 2.25);
  h.add(cuff);

  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.092, 0.52, 18), sleeveMat);
  sleeve.position.set(-0.44, 0.195, 0.465);
  sleeve.rotation.set(0.34, 0.42, Math.PI / 2.25);
  h.add(sleeve);

  return h;
}

/**
 * 3) Left & Right Artisan Hands holding the aluminum screen frame rails when sliding it into the drying rack.
 */
export function createScreenCarryHands() {
  const grp = new THREE.Group();
  const mats = createSharedHandMaterials();
  for (const sx of [-1, 1]) {
    const h = createPinchGripHand(mats, { withSleeve: true, scale: 0.96 });
    // Screen local space has XY in the frame plane and +Z pointing up out of the mesh
    h.rotation.x = Math.PI / 2;
    h.position.set(sx * 0.81, -0.02, 0.04);
    if (sx === -1) h.scale.x *= -1;
    grp.add(h);
  }
  return grp;
}

/**
 * 4) Left & Right Artisan Hands carrying the printed garment onto the Heat Press silicone pad.
 */
export function createHeatPressCarryHands() {
  const grp = new THREE.Group();
  const mats = createSharedHandMaterials();
  for (const side of [-1, 1]) {
    const h = createPinchGripHand(mats, {
      withSleeve: true,
      scale: 0.82,
      userDataTag: { key: "heatPressPart", value: "carry" },
    });
    h.position.set(side * 0.42, 0.015, 0.04);
    if (side === -1) h.scale.x *= -1;
    grp.add(h);
  }
  return grp;
}

