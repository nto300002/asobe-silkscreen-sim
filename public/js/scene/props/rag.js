/**
 * Realistic Procedural Cotton Terry Rag (雑巾) & Folded Rag Stack 3D Models.
 * Uses smooth mathematical vertex deformation (superellipse soft bevel,
 * multi-frequency Fourier cloth waves, Gaussian puff, and layered fold offsets)
 * plus procedural cotton terry-loop albedo & bump textures.
 */
import * as THREE from "three";

let cachedTerryTextures = null;

function getTerryTextures() {
  if (cachedTerryTextures) return cachedTerryTextures;

  const size = 256;
  const colCan = document.createElement("canvas");
  colCan.width = size;
  colCan.height = size;
  const ctx = colCan.getContext("2d");

  const bumpCan = document.createElement("canvas");
  bumpCan.width = size;
  bumpCan.height = size;
  const bctx = bumpCan.getContext("2d");

  // Warm unbleached cotton base (like real workshop terry rags)
  ctx.fillStyle = "#e8e0d4";
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);

  // Subtle woven warp/weft grid
  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? "rgba(182, 168, 150, 0.18)" : "rgba(255, 252, 245, 0.16)";
    ctx.fillRect(0, y, size, 2);
    bctx.fillStyle = y % 8 === 0 ? "rgba(95, 95, 95, 0.35)" : "rgba(165, 165, 165, 0.35)";
    bctx.fillRect(0, y, size, 2);
  }

  // Deterministic pseudo-random terry cloth loops (piles)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 3600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.1 + rand() * 1.9;
    const shade = Math.floor(210 + rand() * 38);
    const warm = Math.floor(shade - 8 - rand() * 10);
    const cool = Math.floor(warm - 8 - rand() * 8);
    ctx.fillStyle = `rgba(${shade}, ${warm}, ${cool}, 0.55)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bVal = Math.floor(110 + rand() * 130);
    bctx.fillStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.65)`;
    bctx.beginPath();
    bctx.arc(x, y, r * 0.9, 0, Math.PI * 2);
    bctx.fill();
  }

  // Subtle overlock hem stitch border around all 4 edges
  ctx.strokeStyle = "rgba(168, 154, 136, 0.55)";
  ctx.lineWidth = 3;
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(8, 8, size - 16, size - 16);
  ctx.setLineDash([]);

  const map = new THREE.CanvasTexture(colCan);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCan);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  cachedTerryTextures = { map, bumpMap };
  return cachedTerryTextures;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Creates a mathematically deformed soft cloth layer with:
 * - Superellipse soft-rounded corners & pillowed edges
 * - Multi-frequency Fourier cloth waves (stronger toward the wavy hem edges)
 * - Gaussian central softness puff
 */
function createSoftClothLayerGeometry(width, height, depth, { phase = 0, edgeWaveAmp = 0.009, puffAmp = 0.011 } = {}) {
  const geo = new THREE.BoxGeometry(width, height, depth, 18, 3, 14);
  const pos = geo.attributes?.position;
  if (!pos || !pos.array || typeof pos.count !== "number") {
    return geo;
  }

  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const halfD = depth * 0.5;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const u = halfW > 0 ? x / halfW : 0; // [-1, 1]
    const v = halfD > 0 ? z / halfD : 0; // [-1, 1]
    const wY = halfH > 0 ? y / halfH : 0; // [-1, 1]

    // 1) Superellipse radial metric (p = 6) for organic rounded corners & soft edge taper
    const rSuper = Math.pow(Math.pow(Math.abs(u), 6) + Math.pow(Math.abs(v), 6), 1 / 6);
    const cornerSoft = 1 - 0.045 * smoothstep(0.82, 1.12, rSuper);
    x *= cornerSoft;
    z *= cornerSoft;

    // 2) Pillowed thickness profile (softly rounded hem edges)
    const edgeTaper = smoothstep(0.76, 1.06, rSuper);
    const thicknessScale = 1 - 0.42 * edgeTaper;
    y *= thicknessScale;

    // 3) Multi-frequency Fourier cloth undulation (stronger near the outer towel hem!)
    const edgeFactor = 0.35 + 0.95 * smoothstep(0.45, 1.0, rSuper);
    const fourierY =
      (Math.sin(u * 2.7 + v * 1.4 + phase) * 0.55 +
        Math.cos(u * 4.3 - v * 2.5 + phase * 1.3) * 0.3 +
        Math.sin(v * 5.6 + u * 1.9 - phase * 0.7) * 0.15) *
      edgeWaveAmp *
      edgeFactor;

    // Subtle horizontal edge flutter so the cloth perimeter looks naturally hand-folded
    const hemFlutter = Math.sin(v * 4.8 + phase) * 0.008 * edgeTaper;
    const hemFlutterZ = Math.cos(u * 4.2 - phase) * 0.007 * edgeTaper;
    x += Math.sign(u) * hemFlutter;
    z += Math.sign(v) * hemFlutterZ;

    // 4) Central Gaussian puff (soft folded cotton volume)
    const puff = puffAmp * Math.exp(-1.9 * (u * u + v * v)) * (wY >= 0 ? 1 : -0.35);

    y += fourierY + puff;
    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  if (typeof geo.computeVertexNormals === "function") {
    geo.computeVertexNormals();
  }
  return geo;
}

/**
 * Builds the active folded wet rag (雑巾) used during Washout (STEP 5-1) & Cleanup Wash (STEP 7-2).
 * Composed of 3 stacked mathematically-deformed terry cloth layers so folded edges are visible.
 */
export function createWetRagAssembly() {
  const { map, bumpMap } = getTerryTextures();
  const group = new THREE.Group();

  // Slightly damp warm-ivory terry material
  const layerColors = [0xd8cfc2, 0xe2d9cc, 0xebe4d8];
  const layerCount = 3;
  const layerH = 0.022;

  for (let li = 0; li < layerCount; li++) {
    const mat = new THREE.MeshStandardMaterial({
      color: layerColors[li],
      map,
      bumpMap,
      bumpScale: 0.012,
      roughness: 0.92,
      metalness: 0.01,
    });
    const w = 0.37 - li * 0.008;
    const d = 0.29 - li * 0.006;
    const geo = createSoftClothLayerGeometry(w, layerH, d, {
      phase: li * 1.45,
      edgeWaveAmp: 0.009 + li * 0.0018,
      puffAmp: li === layerCount - 1 ? 0.015 : 0.006,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((li - 1) * 0.004, li * 0.02 + 0.012, (li - 1) * -0.003);
    mesh.rotation.y = (li - 1) * 0.032;
    // Avoid harsh dark directional shadow over the delicate screen design; use a subtle soft contact shadow instead
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
  }

  // Very subtle, soft radial contact shadow directly beneath the wet rag
  const shCan = document.createElement("canvas");
  shCan.width = 128;
  shCan.height = 128;
  const sctx = shCan.getContext("2d");
  const rg = sctx.createRadialGradient(64, 64, 14, 64, 64, 60);
  rg.addColorStop(0, "rgba(15, 23, 42, 0.16)");
  rg.addColorStop(0.65, "rgba(15, 23, 42, 0.07)");
  rg.addColorStop(1, "rgba(15, 23, 42, 0)");
  sctx.fillStyle = rg;
  sctx.fillRect(0, 0, 128, 128);
  const shTex = new THREE.CanvasTexture(shCan);
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.4, 0.32),
    new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.002, 0);
  group.add(contactShadow);

  return group;
}

/**
 * Builds a realistic stack of folded cotton terry rags (like the studio reserve stack)
 * to sit beside the water bucket on the washout workbench.
 */
export function createFoldedRagStack(count = 6) {
  const { map, bumpMap } = getTerryTextures();
  const stack = new THREE.Group();

  for (let i = 0; i < count; i++) {
    const tint = i % 2 === 0 ? 0xe7dfd3 : 0xdcd3c5;
    const mat = new THREE.MeshStandardMaterial({
      color: tint,
      map,
      bumpMap,
      bumpScale: 0.014,
      roughness: 0.96,
      metalness: 0.0,
    });
    const geo = createSoftClothLayerGeometry(0.35, 0.02, 0.27, {
      phase: i * 1.18 + 0.4,
      edgeWaveAmp: 0.0085,
      puffAmp: i === count - 1 ? 0.012 : 0.004,
    });
    const mesh = new THREE.Mesh(geo, mat);
    // Slight organic shift & twist per rag in the pile
    const jitterX = Math.sin(i * 2.3) * 0.007;
    const jitterZ = Math.cos(i * 1.9) * 0.006;
    mesh.position.set(jitterX, i * 0.021 + 0.012, jitterZ);
    mesh.rotation.y = Math.sin(i * 1.7) * 0.055;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    stack.add(mesh);
  }

  return stack;
}
