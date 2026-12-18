/**
 * Realistic Stainless Steel Ink Spatula (金属ヘラ) & Glossy Liquid/Paste Ink Surface (油性ゾルインク).
 * - Spatula: Fan-shaped brushed stainless steel blade with metallic sheen, bevelled edges,
 *   tapered rosewood grain handle, dual silver rivets, hanging hole, and glossy ink blob.
 * - Ink Surface: Mathematically deformed polar swirl mesh (Archimedean spiral ridges +
 *   central stirred peak + surface-tension meniscus) with wet clearcoat physical material.
 */
import * as THREE from "three";

let cachedMetalTex = null;
let cachedWoodTex = null;

function getBrushedSteelTexture() {
  if (cachedMetalTex) return cachedMetalTex;
  const w = 128;
  const h = 256;
  const can = document.createElement("canvas");
  can.width = w;
  can.height = h;
  const ctx = can.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#f8fafc");
  grad.addColorStop(0.32, "#e2e8f0");
  grad.addColorStop(0.62, "#ffffff");
  grad.addColorStop(1, "#d5dde8");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Fine longitudinal brushed stainless hairline grain
  for (let x = 0; x < w; x += 2) {
    const alpha = 0.04 + ((x * 37) % 13) * 0.006;
    ctx.fillStyle = x % 4 === 0 ? `rgba(255,255,255,${alpha * 1.4})` : `rgba(100,116,139,${alpha * 0.65})`;
    ctx.fillRect(x, 0, 1, h);
  }
  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedMetalTex = tex;
  return tex;
}

function getRosewoodTexture() {
  if (cachedWoodTex) return cachedWoodTex;
  const w = 128;
  const h = 256;
  const can = document.createElement("canvas");
  can.width = w;
  can.height = h;
  const ctx = can.getContext("2d");

  // Warm natural wood grain (mahogany / walnut wood tone, clearly visible under studio lighting)
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, "#8f4e32");
  grad.addColorStop(0.35, "#b36d47");
  grad.addColorStop(0.68, "#9c5938");
  grad.addColorStop(1, "#7d4228");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let x = 0; x < w; x += 3) {
    ctx.strokeStyle = x % 6 === 0 ? "rgba(74, 34, 18, 0.36)" : "rgba(222, 168, 126, 0.32)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= h; y += 16) {
      ctx.lineTo(x + Math.sin(y * 0.04 + x * 0.15) * 2.5, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  cachedWoodTex = tex;
  return tex;
}

/**
 * Creates a glossy wet-ink MeshPhysicalMaterial for liquid/paste silkscreen ink.
 */
export function createLiquidInkMaterial(hex = 0x1d3557, extra = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: hex,
    roughness: 0.09,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.045,
    reflectivity: 0.95,
    ...extra,
  });
}

/**
 * Builds the realistic fan-blade stainless spatula (matching reference photo):
 * - Local -Z = wide thin blade tip (dips into ink / presses onto screen)
 * - Local +Z = tapered rosewood handle with 2 silver rivets & hanging hole
 */
export function createRealisticSpatula({ withInkBlob = true } = {}) {
  const group = new THREE.Group();
  const steelTex = getBrushedSteelTexture();
  const woodTex = getRosewoodTexture();

  const steelMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    map: steelTex,
    emissive: 0xdbe4ee,
    emissiveIntensity: 0.16,
    metalness: 0.26,
    roughness: 0.2,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
    reflectivity: 0.96,
  });

  // 1) Fan-shaped thin stainless blade (narrow at handle z=+0.055, wide at tip z=-0.165)
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.036, -0.055); // near handle (will rotateX(+PI/2) so +Y -> +Z, -Y -> -Z)
  bladeShape.lineTo(0.036, -0.055);
  bladeShape.lineTo(0.105, 0.165); // wide flat tip
  bladeShape.lineTo(-0.105, 0.165);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.0055,
    bevelEnabled: true,
    bevelThickness: 0.0018,
    bevelSize: 0.0015,
    bevelSegments: 2,
  });
  bladeGeo.rotateX(-Math.PI / 2); // +Y in shape -> -Z in local space (blade tip at z = -0.165)
  bladeGeo.translate(0, -0.0028, 0);
  const bladeMesh = new THREE.Mesh(bladeGeo, steelMat);
  bladeMesh.castShadow = true;
  bladeMesh.receiveShadow = true;
  group.add(bladeMesh);

  // 2) Tapered wooden handle (+Z side, z = +0.045 to +0.285) with rounded butt & hanging hole
  const handleMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: woodTex,
    emissive: 0x3b1e12,
    emissiveIntensity: 0.14,
    roughness: 0.48,
    metalness: 0.02,
    clearcoat: 0.28,
    clearcoatRoughness: 0.28,
  });
  const handleShape = new THREE.Shape();
  handleShape.moveTo(-0.038, 0.045);
  handleShape.lineTo(0.038, 0.045);
  handleShape.lineTo(0.046, 0.262);
  handleShape.quadraticCurveTo(0.046, 0.288, 0.022, 0.288);
  handleShape.lineTo(-0.022, 0.288);
  handleShape.quadraticCurveTo(-0.046, 0.288, -0.046, 0.262);
  handleShape.closePath();

  // Hanging hole at butt of handle
  if (typeof THREE.Path === "function") {
    const hole = new THREE.Path();
    hole.absarc(0, 0.262, 0.011, 0, Math.PI * 2, true);
    handleShape.holes.push(hole);
  }

  const handleGeo = new THREE.ExtrudeGeometry(handleShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 3,
  });
  handleGeo.rotateX(Math.PI / 2); // +Y in shape -> +Z in local space
  handleGeo.translate(0, 0.012, 0);
  const handleMesh = new THREE.Mesh(handleGeo, handleMat);
  handleMesh.castShadow = true;
  group.add(handleMesh);

  // 3) Dual polished silver rivets through the wooden handle
  const rivetMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xdbe4ee,
    emissiveIntensity: 0.22,
    metalness: 0.22,
    roughness: 0.16,
  });
  for (const rz of [0.115, 0.215]) {
    const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.036, 12), rivetMat);
    rivet.position.set(0, 0, rz);
    group.add(rivet);
  }

  // 4) Glossy wet scoop of ink clinging to the spatula blade tip
  let spatulaInkBlob = null;
  if (withInkBlob) {
    spatulaInkBlob = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 18, 14),
      createLiquidInkMaterial(0x1d3557)
    );
    spatulaInkBlob.scale.set(1.35, 0.42, 0.95);
    spatulaInkBlob.position.set(0, 0.024, -0.095);
    spatulaInkBlob.visible = false;
    group.add(spatulaInkBlob);
  }

  return { group, spatulaInkBlob };
}

/**
 * Builds a 3D mathematically deformed liquid/paste ink top surface in the XY plane (+Z up)
 * so rotating X by -PI/2 places it horizontally in the jar and rotating Z spins the swirl!
 * - Archimedean spiral ridges (thick stirred plastisol texture)
 * - Central stirred cream peak
 * - Edge surface-tension meniscus clinging slightly up the jar wall
 */
export function createLiquidInkSurfaceGeometry(radius = 0.184, radialSegs = 20, angularSegs = 48) {
  const geo = new THREE.BufferGeometry();
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let ir = 0; ir <= radialSegs; ir++) {
    const rn = ir / radialSegs; // [0, 1]
    const r = rn * radius;
    for (let ia = 0; ia <= angularSegs; ia++) {
      const an = ia / angularSegs;
      const theta = an * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const y = Math.sin(theta) * r;

      // Smooth mathematical liquid paste surface height (+Z in local XY plane)
      const spiral = Math.sin(theta * 3 - rn * 15.5) * 0.0095 * rn * (1 - 0.45 * rn * rn);
      const subWave = Math.cos(theta * 6 - rn * 24.0) * 0.0028 * rn * (1 - rn * 0.6);
      const centerPeak = 0.013 * Math.exp(-18 * rn * rn);
      const meniscus = 0.0095 * Math.pow(rn, 6);
      const z = spiral + subWave + centerPeak + meniscus;

      positions.push(x, y, z);
      uvs.push(0.5 + (x / (radius * 2)), 0.5 + (y / (radius * 2)));
    }
  }

  const stride = angularSegs + 1;
  for (let ir = 0; ir < radialSegs; ir++) {
    for (let ia = 0; ia < angularSegs; ia++) {
      const a = ir * stride + ia;
      const b = a + 1;
      const c = (ir + 1) * stride + ia;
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
  if (typeof geo.computeVertexNormals === "function") {
    geo.computeVertexNormals();
  }
  return geo;
}

const INK_RIBBON_SEG_X = 72;
const INK_RIBBON_SEG_Z = 16;

/**
 * Creates a continuous sculpted viscous ink ribbon BufferGeometry along the top edge of the screen.
 * Updated dynamically by updateViscousInkBeadGeometry() as the spatula deposits & spreads ink!
 */
export function createViscousInkBeadGeometry() {
  const geo = new THREE.BufferGeometry();
  const vertCount = (INK_RIBBON_SEG_X + 1) * (INK_RIBBON_SEG_Z + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = [];

  for (let ix = 0; ix <= INK_RIBBON_SEG_X; ix++) {
    const u = ix / INK_RIBBON_SEG_X;
    for (let iz = 0; iz <= INK_RIBBON_SEG_Z; iz++) {
      const v = iz / INK_RIBBON_SEG_Z;
      const idx = ix * (INK_RIBBON_SEG_Z + 1) + iz;
      positions[idx * 3 + 0] = (u - 0.5) * 1.18;
      positions[idx * 3 + 1] = -0.015;
      positions[idx * 3 + 2] = (v - 0.5) * 0.002;
      uvs[idx * 2 + 0] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  const stride = INK_RIBBON_SEG_Z + 1;
  for (let ix = 0; ix < INK_RIBBON_SEG_X; ix++) {
    for (let iz = 0; iz < INK_RIBBON_SEG_Z; iz++) {
      const a = ix * stride + iz;
      const b = a + 1;
      const c = (ix + 1) * stride + iz;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  if (typeof geo.setIndex === "function") geo.setIndex(indices);
  if (typeof geo.setAttribute === "function") {
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  }
  if (typeof geo.computeVertexNormals === "function") geo.computeVertexNormals();
  return geo;
}

/**
 * Samples the 10-element ink level array smoothly with Catmull-Rom spline interpolation
 * and sculpts a realistic organic viscous ink ribbon with a directional spreading bow-wave
 * ahead of the moving spatula!
 */
export function updateViscousInkBeadGeometry(geo, levels, wave = null) {
  const posAttr = geo?.attributes?.position;
  if (!posAttr || !posAttr.array) return false;
  const arr = posAttr.array;
  const n = levels.length || 10;

  let maxLevel = 0;
  for (let i = 0; i < n; i++) {
    if ((levels[i] || 0) > maxLevel) maxLevel = levels[i] || 0;
  }

  const sampleLevel = (u) => {
    const f = Math.max(0, Math.min(n - 1, u * (n - 1)));
    const i1 = Math.floor(f);
    const t = f - i1;
    const i0 = Math.max(0, i1 - 1);
    const i2 = Math.min(n - 1, i1 + 1);
    const i3 = Math.min(n - 1, i1 + 2);
    const p0 = levels[i0] || 0;
    const p1 = levels[i1] || 0;
    const p2 = levels[i2] || 0;
    const p3 = levels[i3] || 0;
    const t2 = t * t;
    const t3 = t2 * t;
    const val =
      0.5 *
      (2 * p1 +
        (-p0 + p2) * t +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
    return Math.max(0, Math.min(1.15, val));
  };

  const wU = wave ? wave.u : 0.5;
  const wDir = wave ? wave.dir : 0;
  const wEnergy = wave ? wave.energy : 0;
  const bowCenter = Math.max(0.02, Math.min(0.98, wU + wDir * 0.048));

  const stride = INK_RIBBON_SEG_Z + 1;
  for (let ix = 0; ix <= INK_RIBBON_SEG_X; ix++) {
    const u = ix / INK_RIBBON_SEG_X;
    const baseLv = sampleLevel(u);

    const dBow = u - bowCenter;
    const bowWave = wEnergy * Math.exp(-(dBow * dBow) / (2 * 0.06 * 0.06));
    const spreadTail = baseLv > 0.02 ? bowWave : bowWave * 0.45 * Math.min(1, maxLevel * 2);
    const effLv = Math.min(1.25, baseLv + spreadTail * 0.45);

    const edgeFade = Math.min(1, u * 16, (1 - u) * 16);
    const lv = effLv * edgeFade;

    const backWobble = 1 + 0.17 * Math.sin(u * 23.0 + 0.7) + 0.09 * Math.cos(u * 41.0);
    const frontWobble = 1 + 0.2 * Math.sin(u * 19.0 + 2.1) + 0.11 * Math.cos(u * 37.0 - 0.5);
    const zShift = 0.012 * Math.sin(u * 11.5 + 0.4) + bowWave * 0.02;

    const x = (u - 0.5) * 1.18;

    for (let iz = 0; iz <= INK_RIBBON_SEG_Z; iz++) {
      const v = iz / INK_RIBBON_SEG_Z;
      const idx = (ix * stride + iz) * 3;

      if (lv <= 0.012) {
        arr[idx + 0] = x;
        arr[idx + 1] = -0.015;
        arr[idx + 2] = zShift;
      } else {
        const smoothLv = Math.min(1, (lv - 0.012) / 0.12) * lv;
        const halfW =
          (0.014 + Math.pow(smoothLv, 0.62) * 0.068 + bowWave * 0.028) *
          (v < 0.5 ? backWobble : frontWobble);
        const z = zShift + (v - 0.5) * 2 * halfW;

        const dome = Math.pow(Math.sin(Math.PI * v), 0.68);
        const streak = 1 + 0.065 * Math.sin(v * Math.PI * 5 + u * 9.0) * Math.min(1, smoothLv);
        const y = -0.002 + dome * (0.008 + smoothLv * 0.044 + bowWave * 0.02) * streak;

        arr[idx + 0] = x;
        arr[idx + 1] = y;
        arr[idx + 2] = z;
      }
    }
  }

  posAttr.needsUpdate = true;
  if (typeof geo.computeVertexNormals === "function") geo.computeVertexNormals();
  return maxLevel > 0.012 || wEnergy > 0.02;
}
