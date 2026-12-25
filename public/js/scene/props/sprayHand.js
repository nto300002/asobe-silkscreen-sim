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

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross3(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const u = clamp01((x - edge0) / (edge1 - edge0 || 1));
  return u * u * (3 - 2 * u);
}

function signedPow(v, exp) {
  return Math.sign(v) * Math.pow(Math.abs(v), exp);
}

/**
 * Computes a rotation-minimizing parallel-transport frame (Bishop Frame) along a
 * C1 Catmull-Rom 3D centerline spline using Rodrigues' rotation formula.
 * Guarantees zero twist, zero gimbal lock, and seamless joint cross-sections.
 */
function computeBishopFrames(spinePts, segs = 64, upHint = [0, 1, 0]) {
  const centers = [];
  const tangents = [];
  for (let i = 0; i <= segs; i++) {
    centers.push(sampleChain(spinePts, i / segs));
  }
  for (let i = 0; i <= segs; i++) {
    const prev = centers[Math.max(0, i - 1)];
    const next = centers[Math.min(segs, i + 1)];
    tangents.push(norm3([next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]]));
  }

  const frames = [];
  const T0 = tangents[0];
  let ref = norm3(upHint);
  if (Math.abs(dot3(ref, T0)) > 0.94) {
    ref = Math.abs(T0[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1];
  }
  const d0 = dot3(ref, T0);
  let N = norm3([ref[0] - T0[0] * d0, ref[1] - T0[1] * d0, ref[2] - T0[2] * d0]);
  let B = norm3(cross3(T0, N));
  frames.push({ t: 0, c: centers[0], T: T0, N, B });

  for (let i = 1; i <= segs; i++) {
    const prevT = tangents[i - 1];
    const currT = tangents[i];
    const axis = cross3(prevT, currT);
    const sinA = Math.hypot(axis[0], axis[1], axis[2]);
    const cosA = Math.max(-1, Math.min(1, dot3(prevT, currT)));
    if (sinA > 1e-5) {
      const k = [axis[0] / sinA, axis[1] / sinA, axis[2] / sinA];
      const angle = Math.atan2(sinA, cosA);
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);
      const kCrossN = cross3(k, N);
      const kDotN = dot3(k, N);
      N = [
        N[0] * ca + kCrossN[0] * sa + k[0] * kDotN * (1 - ca),
        N[1] * ca + kCrossN[1] * sa + k[1] * kDotN * (1 - ca),
        N[2] * ca + kCrossN[2] * sa + k[2] * kDotN * (1 - ca),
      ];
    }
    const proj = dot3(N, currT);
    N = norm3([N[0] - currT[0] * proj, N[1] - currT[1] * proj, N[2] - currT[2] * proj]);
    B = norm3(cross3(currT, N));
    frames.push({ t: i / segs, c: centers[i], T: currT, N, B });
  }
  return frames;
}

function sampleBishopFrame(frames, t) {
  const clamped = clamp01(t);
  const f = clamped * (frames.length - 1);
  const i0 = Math.min(frames.length - 2, Math.floor(f));
  const i1 = i0 + 1;
  const u = f - i0;
  const a = frames[i0];
  const b = frames[i1];
  const c = [lerp(a.c[0], b.c[0], u), lerp(a.c[1], b.c[1], u), lerp(a.c[2], b.c[2], u)];
  const T = norm3([lerp(a.T[0], b.T[0], u), lerp(a.T[1], b.T[1], u), lerp(a.T[2], b.T[2], u)]);
  let N = [lerp(a.N[0], b.N[0], u), lerp(a.N[1], b.N[1], u), lerp(a.N[2], b.N[2], u)];
  const proj = dot3(N, T);
  N = norm3([N[0] - T[0] * proj, N[1] - T[1] * proj, N[2] - T[2] * proj]);
  const B = norm3(cross3(T, N));
  return { t: clamped, c, T, N, B };
}

/**
 * Builds a single watertight, mathematically lofted superellipse BufferGeometry
 * along a sub-range [tStart, tEnd] of a shared Bishop frame table.
 */
function createLoftedTubeMesh(frames, profileFn, mat, options = {}) {
  const {
    tStart = 0,
    tEnd = 1,
    lengthSegs = 28,
    radialSegs = 22,
    uvScale = 1.6,
    capStart = false,
    capEnd = false,
  } = options;

  const geo = new THREE.BufferGeometry();
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= lengthSegs; i++) {
    const s = i / lengthSegs;
    const t = lerp(tStart, tEnd, s);
    const fr = sampleBishopFrame(frames, t);
    const prof = profileFn(s, t, fr);
    const pExp = 2 / Math.max(0.25, prof.p || 2.0);
    const offN = prof.offN || 0;
    const offB = prof.offB || 0;

    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      const ca = Math.cos(theta);
      const sa = Math.sin(theta);
      const csN = signedPow(ca, pExp);
      const csB = signedPow(sa, pExp);
      const mod = prof.mod ? prof.mod(theta, ca, sa) : { dN: 0, dB: 0, scale: 1 };
      const sc = mod.scale === undefined ? 1 : mod.scale;
      const rN = (prof.rN * sc + (mod.dN || 0)) * csN + offN;
      const rB = (prof.rB * sc + (mod.dB || 0)) * csB + offB;

      positions.push(
        fr.c[0] + fr.N[0] * rN + fr.B[0] * rB,
        fr.c[1] + fr.N[1] * rN + fr.B[1] * rB,
        fr.c[2] + fr.N[2] * rN + fr.B[2] * rB
      );
      uvs.push(j / radialSegs, s * uvScale);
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

  if (capStart) {
    const fr0 = sampleBishopFrame(frames, tStart);
    const centerIdx = positions.length / 3;
    positions.push(fr0.c[0], fr0.c[1], fr0.c[2]);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(centerIdx, j + 1, j);
    }
  }
  if (capEnd) {
    const fr1 = sampleBishopFrame(frames, tEnd);
    const centerIdx = positions.length / 3;
    positions.push(fr1.c[0], fr1.c[1], fr1.c[2]);
    uvs.push(0.5, uvScale);
    const base = lengthSegs * stride;
    for (let j = 0; j < radialSegs; j++) {
      indices.push(centerIdx, base + j, base + j + 1);
    }
  }

  if (typeof geo.setIndex === "function") geo.setIndex(indices);
  if (typeof geo.setAttribute === "function") {
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  }
  if (typeof geo.computeVertexNormals === "function") geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Builds a continuous rolled-cuff + tapered workshop sleeve aligned 100% along
 * the same Bishop frame table as the arm skin (zero floating torus or cylinder seams),
 * plus a flush-mounted cuff button oriented by the exact surface frame.
 */
function createContinuousSleeveGroup(frames, mats, options = {}) {
  const {
    tStart = 0.44,
    tEnd = 1.0,
    cuffRN = 0.058,
    cuffRB = 0.052,
    endRN = 0.088,
    endRB = 0.08,
    withButton = true,
    buttonTheta = 0.15,
  } = options;
  const { sleeveMat, cuffMat, btnMat } = mats;
  const grp = new THREE.Group();

  // 1) Rolled cuff band (smoothly hugs skin at lip, flares gently into structured cuff)
  const tCuffEnd = lerp(tStart, tEnd, 0.22);
  const cuffMesh = createLoftedTubeMesh(
    frames,
    (s) => {
      // Smooth inward hem lip at s in [0, 0.18], structured cuff body [0.18, 0.92], subtle seam [0.92, 1]
      const lipCurve = s < 0.18 ? 0.84 + 0.16 * Math.sin((s / 0.18) * (Math.PI / 2)) : 1.0;
      const seamDip = 1 - 0.03 * Math.exp(-Math.pow((s - 0.96) / 0.06, 2));
      const flare = lerp(1.0, 1.07, s);
      return {
        rN: cuffRN * lipCurve * flare * seamDip,
        rB: cuffRB * lipCurve * flare * seamDip,
        p: 2.04,
      };
    },
    cuffMat,
    { tStart, tEnd: tCuffEnd, lengthSegs: 14, radialSegs: 24, uvScale: 0.7, capStart: true }
  );
  grp.add(cuffMesh);

  // 2) Continuous forearm sleeve extending seamlessly from cuff seam to elbow
  const sleeveMesh = createLoftedTubeMesh(
    frames,
    (s) => {
      const ease = smoothstep(0, 1, s);
      const rN = lerp(cuffRN * 1.06, endRN, ease);
      const rB = lerp(cuffRB * 1.06, endRB, ease);
      return {
        rN,
        rB,
        p: 2.0,
        mod: (theta) => ({
          scale: 1 + 0.022 * Math.cos(3 * theta + s * 1.4) * smoothstep(0.05, 0.35, s),
        }),
      };
    },
    sleeveMat,
    { tStart: tCuffEnd - 0.008, tEnd, lengthSegs: 20, radialSegs: 24, uvScale: 2.4, capEnd: true }
  );
  grp.add(sleeveMesh);

  // 3) Flush-mounted cuff button positioned & oriented by exact Bishop frame
  if (withButton && btnMat) {
    const tBtn = lerp(tStart, tCuffEnd, 0.52);
    const fr = sampleBishopFrame(frames, tBtn);
    const ca = Math.cos(buttonTheta);
    const sa = Math.sin(buttonTheta);
    const outDir = norm3([
      fr.N[0] * ca + fr.B[0] * sa,
      fr.N[1] * ca + fr.B[1] * sa,
      fr.N[2] * ca + fr.B[2] * sa,
    ]);
    const surfR = Math.hypot(cuffRN * 1.03 * ca, cuffRB * 1.03 * sa);
    const cuffBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.007, 12), btnMat);
    cuffBtn.position.set(
      fr.c[0] + outDir[0] * (surfR + 0.002),
      fr.c[1] + outDir[1] * (surfR + 0.002),
      fr.c[2] + outDir[2] * (surfR + 0.002)
    );
    if (typeof THREE.Matrix4 === "function" && typeof THREE.Vector3 === "function") {
      const m = new THREE.Matrix4();
      if (typeof m.makeBasis === "function") {
        const tangB = norm3(cross3(fr.T, outDir));
        m.makeBasis(
          new THREE.Vector3(tangB[0], tangB[1], tangB[2]),
          new THREE.Vector3(outDir[0], outDir[1], outDir[2]),
          new THREE.Vector3(fr.T[0], fr.T[1], fr.T[2])
        );
        if (cuffBtn.quaternion && typeof cuffBtn.quaternion.setFromRotationMatrix === "function") {
          cuffBtn.quaternion.setFromRotationMatrix(m);
        }
      }
    }
    grp.add(cuffBtn);
  }

  return grp;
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
 * Builds the continuous mathematically lofted Palm -> Wrist -> Distal Forearm
 * AND seamlessly aligned Workshop Cuff + Sleeve along ONE shared Catmull-Rom spine
 * using a rotation-minimizing Bishop Frame (zero disconnected cylinders or wrist kinks).
 */
function createContinuousSprayArm(mats) {
  const { skinMat } = mats;
  const armGrp = new THREE.Group();

  // Single C1 centerline spine: knuckle arch -> palm dorsum -> wrist -> forearm -> sleeve
  const spinePts = [
    [0.095, 0.068, 0.004],
    [0.125, 0.042, 0.032],
    [0.172, 0.008, 0.066],
    [0.242, -0.016, 0.104],
    [0.345, -0.038, 0.158],
    [0.505, -0.068, 0.242],
    [0.82, -0.122, 0.405],
  ];
  const frames = computeBishopFrames(spinePts, 64, [0, 1, 0]);

  // 1) Continuous Skin Loft: Knuckle Dome -> Flattened Palm -> Narrowed Elliptical Wrist -> Tapered Forearm
  // Runs t in [0.0, 0.56] so the forearm tucks deeply inside the sleeve cuff (starts at t=0.45) with zero gap.
  const skinMesh = createLoftedTubeMesh(
    frames,
    (s) => {
      // Smooth hemispherical dome cap at knuckle edge (s in [0, 0.10])
      const knuckleCap =
        s < 0.1
          ? Math.sqrt(Math.max(0.06, 1 - Math.pow((0.1 - s) / 0.1, 2) * 0.92))
          : 1.0;

      // Anatomical profile transitions via C1 smoothstep:
      // Palm (s ~ 0.10..0.38): tall along N (~+Y, thumb-to-pinky span), flatter along B (dorso-palmar)
      // Wrist (s ~ 0.50..0.68): smooth narrowing into physiological elliptical wrist
      // Forearm (s ~ 0.68..1.0): gentle muscular broadening toward mid-forearm
      const palmToWrist = smoothstep(0.24, 0.62, s);
      const wristToForearm = smoothstep(0.62, 1.0, s);

      const palmRN = 0.072; // radial-ulnar palm half-span
      const palmRB = 0.036; // dorso-palmar palm half-thickness
      const wristRN = 0.045;
      const wristRB = 0.035;
      const forearmRN = 0.055;
      const forearmRB = 0.046;

      // Smooth two-stage blend (palm -> wrist -> forearm)
      const rNBase = lerp(lerp(palmRN, wristRN, palmToWrist), forearmRN, wristToForearm);
      const rBBase = lerp(lerp(palmRB, wristRB, palmToWrist), forearmRB, wristToForearm);

      // Subtle dorsal-radial palm arch & superellipse transition (squared metacarpals -> round wrist)
      const p = lerp(2.35, 2.0, smoothstep(0.18, 0.56, s));

      return {
        rN: rNBase * knuckleCap,
        rB: rBBase * knuckleCap,
        p,
        mod: (theta, ca, sa) => {
          // -B is dorsal (back of hand), +B is palmar (facing can)
          const palmFactor = smoothstep(0.08, 0.2, s) * (1 - smoothstep(0.42, 0.58, s));
          // Subtle metacarpal tendon contours on dorsal side (sa < -0.15)
          const tendon =
            sa < -0.15 ? 0.0028 * Math.sin(ca * Math.PI * 3.0) * palmFactor : 0;
          // Gentle palmar concavity hugging the cylindrical can (sa > 0.25)
          const concave = sa > 0.25 ? -0.0065 * Math.pow(sa, 2) * palmFactor : 0;
          // Subtle anatomical ulnar styloid bone contour near pinky-side dorsal wrist (s ~ 0.56)
          const ulnarBump =
            ca < -0.15 && sa < 0.2
              ? 0.0038 * Math.exp(-Math.pow((s - 0.56) / 0.08, 2)) * Math.abs(ca)
              : 0;
          return {
            dN: ulnarBump,
            dB: tendon + concave,
          };
        },
      };
    },
    skinMat,
    { tStart: 0.0, tEnd: 0.56, lengthSegs: 36, radialSegs: 26, uvScale: 1.8, capStart: true, capEnd: true }
  );
  armGrp.add(skinMesh);

  // 2) Continuous Rolled Cuff + Tapered Workshop Sleeve along the EXACT same Bishop frame
  armGrp.add(
    createContinuousSleeveGroup(frames, mats, {
      tStart: 0.45,
      tEnd: 1.0,
      cuffRN: 0.059,
      cuffRB: 0.052,
      endRN: 0.088,
      endRB: 0.079,
      withButton: true,
      buttonTheta: 0.05,
    })
  );

  return armGrp;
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
  const mats = createSharedHandMaterials();
  const { skinMat, skinShadowMat, nailMat } = mats;

  // 1) Single continuous sculpted Palm -> Wrist -> Forearm -> Rolled Cuff -> Sleeve mesh
  handGroup.add(createContinuousSprayArm(mats));
  const thenarPad = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 14), skinShadowMat);
  thenarPad.scale.set(0.86, 1.15, 0.82);
  thenarPad.position.set(0.078, 0.024, 0.068);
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

  return { handGroup, sprayIndexFinger };
}

/**
 * Helper: builds one sculpted first-person artisan hand (palm, thumb on top, 4 curled fingers underneath,
 * anatomical wrist, folded navy cuff + button, forearm sleeve).
 * Built in canonical RIGHT-hand local space (thumb pointing toward -X / -Z, arm extending toward +X / +Z).
 * Mirroring scale.x = -1 yields a natural anatomically symmetric LEFT hand!
 */
function createPinchGripHand(mats, { withSleeve = true, scale = 1.0, userDataTag = null } = {}) {
  const { skinMat, skinShadowMat, nailMat } = mats;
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

  // Seamless mathematically lofted anatomical wrist -> forearm -> rolled navy workshop cuff
  const pinchSpine = [
    [0.068, 0.018, 0.052],
    [0.142, 0.036, 0.128],
    [0.232, 0.064, 0.218],
    [0.365, 0.106, 0.352],
    [0.54, 0.162, 0.525],
  ];
  const pinchFrames = computeBishopFrames(pinchSpine, 48, [0, 1, 0]);
  const wristMesh = createLoftedTubeMesh(
    pinchFrames,
    (s) => {
      // Palm-down hand: N (~+Y) is dorso-palmar thickness, B is wider radial-ulnar width
      const taper = smoothstep(0.0, 0.55, s);
      const flare = smoothstep(0.55, 1.0, s);
      const rN = lerp(lerp(0.034, 0.035, taper), 0.045, flare);
      const rB = lerp(lerp(0.064, 0.046, taper), 0.055, flare);
      return { rN, rB, p: lerp(2.2, 2.0, taper) };
    },
    skinMat,
    { tStart: 0.0, tEnd: withSleeve ? 0.52 : 0.45, lengthSegs: 20, radialSegs: 22, capStart: true, capEnd: true }
  );
  h.add(wristMesh);

  if (withSleeve) {
    h.add(
      createContinuousSleeveGroup(pinchFrames, mats, {
        tStart: 0.4,
        tEnd: 1.0,
        cuffRN: 0.052,
        cuffRB: 0.06,
        endRN: 0.078,
        endRB: 0.088,
        withButton: true,
        buttonTheta: 0.0,
      })
    );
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
 * Modeled from overhead anatomical reference (left_hand_carpenter_square_reference_v3):
 * - Single continuous C1 Catmull-Rom + Bishop-frame lofted Palm -> Wrist -> Forearm -> Rolled Cuff -> Sleeve
 * - All 5 anatomically proportioned digits: thumb pressing vertical blade, index & middle steadying the L-corner,
 *   ring & pinky gently curled on the cotton fabric to the left of the corner.
 */
export function createCarpenterSquareHand() {
  const mats = createSharedHandMaterials();
  const { skinMat, skinShadowMat, nailMat } = mats;
  const h = new THREE.Group();

  // Single continuous C1 spine from knuckle arch -> dorsal palm -> wrist -> cuffed forearm (lower-left diagonal)
  const sqSpine = [
    [-0.095, 0.032, 0.122],
    [-0.145, 0.035, 0.178],
    [-0.208, 0.043, 0.244],
    [-0.278, 0.055, 0.318],
    [-0.435, 0.082, 0.478],
    [-0.695, 0.126, 0.735],
  ];
  const sqFrames = computeBishopFrames(sqSpine, 64, [0, 1, 0]);

  // 1) Continuous Palm -> Wrist -> Distal Forearm Skin Loft (zero sphere/cylinder seams!)
  const palmArmSkin = createLoftedTubeMesh(
    sqFrames,
    (s) => {
      // Rounded knuckle-line dome cap at front of palm (s in [0, 0.11])
      const knuckleCap =
        s < 0.11
          ? Math.sqrt(Math.max(0.06, 1 - Math.pow((0.11 - s) / 0.11, 2) * 0.92))
          : 1.0;

      // Palm-down hand: N (~+Y) is dorso-palmar thickness, B is medio-lateral width
      const palmToWrist = smoothstep(0.22, 0.62, s);
      const wristToForearm = smoothstep(0.62, 1.0, s);

      const rN = lerp(lerp(0.025, 0.03, palmToWrist), 0.039, wristToForearm);
      const rB = lerp(lerp(0.066, 0.045, palmToWrist), 0.054, wristToForearm);
      const p = lerp(2.35, 2.0, smoothstep(0.16, 0.56, s));

      return {
        rN: rN * knuckleCap,
        rB: rB * knuckleCap,
        p,
        mod: (theta, ca, sa) => {
          const palmFactor = smoothstep(0.08, 0.22, s) * (1 - smoothstep(0.45, 0.6, s));
          // Subtle dorsal metacarpal tendon contours on top (+N, ca > 0.2)
          const tendon = ca > 0.2 ? 0.0024 * Math.sin(sa * Math.PI * 3.5) * palmFactor : 0;
          // Gentle ulnar styloid contour on outer-dorsal wrist (s ~ 0.56)
          const ulnarBump =
            ca > 0.1 && sa < -0.15
              ? 0.0032 * Math.exp(-Math.pow((s - 0.56) / 0.08, 2)) * Math.abs(sa)
              : 0;
          return { dN: tendon + ulnarBump, dB: 0 };
        },
      };
    },
    skinMat,
    { tStart: 0.0, tEnd: 0.45, lengthSegs: 34, radialSegs: 26, uvScale: 1.8, capStart: true, capEnd: true }
  );
  h.add(palmArmSkin);

  // Sculpted thenar muscle pad blending thumb base seamlessly into inner-right palm
  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.044, 16, 14), skinShadowMat);
  thenar.scale.set(1.05, 0.52, 0.95);
  thenar.position.set(-0.115, 0.024, 0.192);
  thenar.rotation.y = 0.68;
  h.add(thenar);

  // 2) Continuous Rolled Navy Workshop Cuff + Tapered Sleeve along the EXACT same Bishop frame
  h.add(
    createContinuousSleeveGroup(sqFrames, mats, {
      tStart: 0.35,
      tEnd: 1.0,
      cuffRN: 0.046,
      cuffRB: 0.058,
      endRN: 0.072,
      endRB: 0.086,
      withButton: true,
      buttonTheta: -0.35,
    })
  );

  // 3) Thumb pressing inward onto the vertical steel blade (matching reference photo!)
  h.add(
    createLoftedFinger(
      [
        [-0.105, 0.026, 0.205],
        [-0.064, 0.028, 0.202],
        [-0.024, 0.021, 0.195],
        [0.012, 0.015, 0.188],
      ],
      [0.023, 0.02, 0.0175, 0.0155],
      skinMat,
      nailMat,
      { knuckleTs: [0.48], nailUpHint: [0.1, 1, 0.15] }
    )
  );

  // 4) Index, Middle (extended across L-corner), Ring & Pinky (softly curled on fabric left of corner)
  const fingers = [
    {
      // Index finger pressing across inner L-corner / upper vertical blade
      pts: [
        [-0.088, 0.031, 0.145],
        [-0.052, 0.034, 0.108],
        [-0.015, 0.024, 0.076],
        [0.018, 0.015, 0.052],
      ],
      rads: [0.019, 0.0168, 0.015, 0.013],
    },
    {
      // Middle finger resting firmly on the L-corner apex
      pts: [
        [-0.104, 0.032, 0.122],
        [-0.068, 0.035, 0.084],
        [-0.03, 0.025, 0.05],
        [0.004, 0.015, 0.024],
      ],
      rads: [0.0195, 0.0172, 0.0152, 0.013],
    },
    {
      // Ring finger gently arched & curled on fabric just left of corner
      pts: [
        [-0.122, 0.031, 0.102],
        [-0.1, 0.036, 0.064],
        [-0.072, 0.024, 0.044],
        [-0.05, 0.014, 0.048],
      ],
      rads: [0.018, 0.016, 0.0142, 0.0122],
    },
    {
      // Pinky finger softly curled beside ring finger
      pts: [
        [-0.138, 0.027, 0.088],
        [-0.132, 0.031, 0.056],
        [-0.114, 0.02, 0.042],
        [-0.098, 0.013, 0.048],
      ],
      rads: [0.016, 0.0142, 0.0125, 0.0108],
    },
  ];
  for (const f of fingers) {
    h.add(createLoftedFinger(f.pts, f.rads, skinMat, nailMat, { nailUpHint: [0, 1, 0] }));
  }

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

/**
 * 5) Anatomically Sculpted Right Hand & Forearm gripping an Industrial Heat Gun / Hair Dryer pistol handle.
 * Built in handleGroup local space (handle shaft x:[-0.036, 0.036], y:[-0.29, 0], z:[-0.027, 0.027],
 * rocker switch on -X front face at y ≈ -0.085) using continuous Bishop-frame superellipse lofting,
 * warm subsurface skin shader, 5 articulated fingers with knuckle bulges & oval fingernails, and cuffed sleeve.
 */
export function createHeatGunHand({ withSleeve = true } = {}) {
  const handGroup = new THREE.Group();
  const mats = createSharedHandMaterials();
  const { skinMat, skinShadowMat, nailMat } = mats;

  // 1) Continuous Bishop-frame lofted Palm -> Anatomical Wrist -> Forearm -> Rolled Cuff Sleeve
  const spinePts = [
    [0.034, -0.145, 0.012],
    [0.068, -0.155, 0.022],
    [0.125, -0.182, 0.036],
    [0.245, -0.228, 0.062],
    [0.440, -0.295, 0.098],
  ];
  const frames = computeBishopFrames(spinePts, 52, [0, 1, 0]);

  const armSkin = createLoftedTubeMesh(
    frames,
    (s, t) => {
      // Smooth palm-to-wrist-to-forearm radius profile using superellipse cross-sections
      const palmWeight = 1 - smoothstep(0.06, 0.30, t);
      const wristDip = Math.exp(-Math.pow((t - 0.33) / 0.10, 2));
      const ulnaBump = 0.004 * Math.exp(-Math.pow((t - 0.31) / 0.045, 2));
      const forearmSwell = smoothstep(0.36, 0.85, t);
      const capTaper = s < 0.06 ? 0.72 + 0.28 * Math.sin((s / 0.06) * (Math.PI / 2)) : 1.0;

      const rN = (lerp(0.056, 0.044, smoothstep(0.0, 0.34, t)) - 0.007 * wristDip + 0.014 * forearmSwell) * capTaper;
      const rB = (lerp(0.032, 0.036, smoothstep(0.0, 0.34, t)) - 0.005 * wristDip + 0.012 * forearmSwell) * capTaper;
      const p = lerp(2.05, 2.55, palmWeight);

      return {
        rN,
        rB,
        p,
        mod: (theta, ca, sa) => {
          // Dorsal metacarpal tendon contour + subtle ulnar styloid bone hint
          const dorsal = Math.max(0, sa);
          const tendon = palmWeight * 0.0022 * Math.sin(theta * 4) * dorsal;
          const bone = ulnaBump * Math.max(0, -ca);
          return { dN: bone, dB: tendon, scale: 1 };
        },
      };
    },
    skinMat,
    {
      tStart: 0.0,
      tEnd: withSleeve ? 0.56 : 0.44,
      lengthSegs: 30,
      radialSegs: 22,
      uvScale: 1.5,
      capStart: true,
      capEnd: !withSleeve,
    }
  );
  handGroup.add(armSkin);

  if (withSleeve) {
    handGroup.add(
      createContinuousSleeveGroup(frames, mats, {
        tStart: 0.42,
        tEnd: 1.0,
        cuffRN: 0.050,
        cuffRB: 0.045,
        endRN: 0.072,
        endRB: 0.064,
        withButton: true,
        buttonTheta: 0.4,
      })
    );
  }

  // Sculpted thenar (thumb base) & hypothenar (heel of palm) organic muscle pads
  const thenarPad = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 14), skinShadowMat);
  thenarPad.scale.set(0.92, 1.15, 0.78);
  thenarPad.position.set(0.042, -0.104, 0.034);
  handGroup.add(thenarPad);

  const hypothenarPad = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 12), skinShadowMat);
  hypothenarPad.scale.set(0.88, 1.25, 0.80);
  hypothenarPad.position.set(0.048, -0.190, 0.022);
  handGroup.add(hypothenarPad);

  // 2) Broad sculpted Thumb wrapping naturally across the upper +Z (camera-facing) side of the grip
  const thumbMesh = createLoftedFinger(
    [
      [0.046, -0.100, 0.032],
      [0.018, -0.076, 0.043],
      [-0.016, -0.064, 0.042],
      [-0.042, -0.068, 0.030],
    ],
    [0.019, 0.0168, 0.015, 0.0132],
    skinMat,
    nailMat,
    { knuckleTs: [0.46], nailUpHint: [0, 0.35, 1] }
  );
  handGroup.add(thumbMesh);

  // 3) Index Finger resting naturally on the front black rocker switch (x ≈ -0.045, y ≈ -0.088)
  const indexMesh = createLoftedFinger(
    [
      [0.040, -0.094, -0.018],
      [0.008, -0.090, -0.042],
      [-0.030, -0.088, -0.034],
      [-0.052, -0.088, -0.006],
      [-0.048, -0.090, 0.016],
    ],
    [0.0155, 0.0142, 0.013, 0.0118, 0.0108],
    skinMat,
    nailMat,
    { nailUpHint: [-0.85, 0.25, 0.45] }
  );
  handGroup.add(indexMesh);

  // 4) Middle, Ring, and Pinky fingers wrapping tightly around the pistol grip shaft
  const wrapFingers = [
    {
      pts: [
        [0.044, -0.130, -0.019],
        [0.010, -0.132, -0.043],
        [-0.032, -0.134, -0.035],
        [-0.048, -0.135, -0.005],
        [-0.041, -0.135, 0.026],
      ],
      rads: [0.0158, 0.0145, 0.0132, 0.012, 0.011],
    },
    {
      pts: [
        [0.043, -0.165, -0.018],
        [0.009, -0.167, -0.041],
        [-0.032, -0.169, -0.034],
        [-0.047, -0.170, -0.005],
        [-0.040, -0.170, 0.024],
      ],
      rads: [0.0148, 0.0136, 0.0124, 0.0114, 0.0104],
    },
    {
      pts: [
        [0.041, -0.198, -0.016],
        [0.008, -0.200, -0.038],
        [-0.030, -0.202, -0.031],
        [-0.044, -0.203, -0.004],
        [-0.038, -0.203, 0.020],
      ],
      rads: [0.0132, 0.0122, 0.0112, 0.0102, 0.0094],
    },
  ];
  for (const wf of wrapFingers) {
    handGroup.add(
      createLoftedFinger(wf.pts, wf.rads, skinMat, nailMat, {
        nailUpHint: [-0.85, 0.1, 0.52],
      })
    );
  }

  return handGroup;
}

