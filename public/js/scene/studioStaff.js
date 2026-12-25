/**
 * Phase 3: 3D Workshop Staff Avatars & Subtle Station Work Animations.
 * Places hired staff members at their assigned stations in the 3D studio:
 *  - pack_staff   : Packing table / dryer side (Blue apron)
 *  - plate_staff  : UV Exposure & Washout station (Cyan apron)
 *  - print_assist : 4-head Rotary Press side (Amber apron)
 * Zero-allocation update loop compatible with both real Three.js and headless unit test mocks.
 */
import * as THREE from "three";

// Exact 2D floor footprints (minX, maxX, minZ, maxZ) of all studio equipment so
// roaming & working staff avatars never clip through platens, tables, or dryers.
export const STUDIO_OBSTACLES = [
  { id: "workbench", minX: -6.95, maxX: 2.55, minZ: -2.55, maxZ: -0.25 },
  { id: "drying_rack", minX: 3.60, maxX: 5.65, minZ: -2.75, maxZ: -1.35 },
  { id: "press_lr_platens", minX: 0.65, maxX: 4.15, minZ: 0.55, maxZ: 1.95 },
  { id: "press_front_platen", minX: 1.75, maxX: 3.05, minZ: 1.25, maxZ: 3.25 },
  { id: "press_back_platen", minX: 1.75, maxX: 3.05, minZ: -0.55, maxZ: 1.25 },
  { id: "ink_side_table", minX: 0.70, maxX: 1.58, minZ: 1.82, maxZ: 2.58 },
  { id: "flash_dryer", minX: 4.65, maxX: 6.10, minZ: 1.80, maxZ: 3.05 },
  { id: "conveyor_dryer", minX: 5.80, maxX: 7.45, minZ: -1.45, maxZ: 1.95 },
  { id: "heat_press", minX: 4.80, maxX: 6.45, minZ: 4.50, maxZ: 5.95 },
  { id: "showcase_base", minX: -2.85, maxX: -0.15, minZ: 3.85, maxZ: 6.55 },
];

export const STAFF_BODY_RADIUS = 0.40;

/**
 * Resolves circle-vs-AABB overlap against all studio furniture/equipment.
 * Returns a collision-free { x, z, collided } position, pushing out along the shallowest axis.
 */
export function resolveStaffObstacleCollision(x, z, radius = STAFF_BODY_RADIUS, obstacles = STUDIO_OBSTACLES) {
  let rx = x;
  let rz = z;
  let collided = false;
  for (let pass = 0; pass < 3; pass++) {
    let movedThisPass = false;
    for (const obs of obstacles) {
      const closestX = Math.max(obs.minX, Math.min(rx, obs.maxX));
      const closestZ = Math.max(obs.minZ, Math.min(rz, obs.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        collided = true;
        movedThisPass = true;
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist + 0.002;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          // Point is strictly inside AABB: push out along nearest edge
          const penLeft = rx - obs.minX;
          const penRight = obs.maxX - rx;
          const penTop = rz - obs.minZ;
          const penBottom = obs.maxZ - rz;
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) rx = obs.minX - radius - 0.002;
          else if (minPen === penRight) rx = obs.maxX + radius + 0.002;
          else if (minPen === penTop) rz = obs.minZ - radius - 0.002;
          else rz = obs.maxZ + radius + 0.002;
        }
      }
    }
    if (!movedThisPass) break;
  }
  return { x: rx, z: rz, collided };
}

// Every waypoint & connecting segment is strictly clear of all STUDIO_OBSTACLES
// (Workbench, Drying Rack, Rotary Press 4 Platens, Ink Table, Flash Dryer, Conveyor Dryer, Heat Press).
const STAFF_STATION_CONFIGS = [
  {
    id: "pack_staff",
    personName: "佐藤 ハル",
    apronColor: 0xd5c5a8, // Warm heavy canvas beige (exact reference match)
    capColor: 0x355c9c,   // Structured work-blue cap
    shirtColor: 0x2d3542, // Charcoal-navy work shirt
    pantsColor: 0x4b515a, // Dark slate-gray chinos
    pos: [4.85, 0, -0.75],
    rotY: Math.PI,
    phaseOffset: 0.0,
    roamPoints: [
      [4.85, -0.75],
      [5.05, 0.20],
      [4.92, 1.18],
      [4.68, 0.25],
    ],
  },
  {
    id: "plate_staff",
    personName: "高橋 レン",
    apronColor: 0xc9d2c8, // Sage-stone canvas apron
    capColor: 0x1d5f72,   // Deep teal work cap
    shirtColor: 0x262e3a,
    pantsColor: 0x454b54,
    pos: [-1.15, 0, 0.45],
    rotY: Math.PI,
    phaseOffset: 2.1,
    roamPoints: [
      [-1.15, 0.45],
      [-3.05, 0.55],
      [-2.75, 2.25],
      [-0.35, 2.40],
      [-0.25, 0.55],
    ],
  },
  {
    id: "print_assist",
    personName: "鈴木 カナ",
    apronColor: 0xd3be9a, // Tan canvas apron
    capColor: 0xb45309,   // Workshop ochre cap
    shirtColor: 0x2a2f38,
    pantsColor: 0x474c54,
    pos: [0.35, 0, 3.75],
    rotY: Math.PI * 0.85,
    phaseOffset: 4.2,
    roamPoints: [
      [0.35, 3.75],
      [1.55, 3.92],
      [3.35, 3.92],
      [4.15, 3.72],
      [2.35, 3.98],
      [0.35, 3.75],
      [0.18, 3.15],
      [0.18, 1.55],
      [0.18, 3.15],
    ],
  },
];

function createStaffNameTag(personName, level = 1) {
  if (
    typeof document === "undefined" ||
    typeof THREE.Sprite !== "function" ||
    typeof THREE.SpriteMaterial !== "function" ||
    typeof THREE.CanvasTexture !== "function"
  ) {
    return null;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const drawLabel = (lv) => {
    ctx.clearRect(0, 0, 256, 72);
    const accent = lv >= 3 ? "#fbbf24" : lv === 2 ? "#38bdf8" : "#34d399";
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    const r = 18;
    ctx.beginPath();
    ctx.moveTo(8 + r, 8);
    ctx.lineTo(248 - r, 8);
    ctx.quadraticCurveTo(248, 8, 248, 8 + r);
    ctx.lineTo(248, 64 - r);
    ctx.quadraticCurveTo(248, 64, 248 - r, 64);
    ctx.lineTo(8 + r, 64);
    ctx.quadraticCurveTo(8, 64, 8, 64 - r);
    ctx.lineTo(8, 8 + r);
    ctx.quadraticCurveTo(8, 8, 8 + r, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${personName}  Lv.${lv}`, 128, 37);
  };

  drawLabel(level);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.95, 0.27, 1);
  sprite.position.set(0, 1.72, 0);
  sprite.renderOrder = 25;
  sprite.userData = { isNameTag: true };
  return {
    sprite,
    updateLevel: (lv) => {
      drawLabel(lv);
      tex.needsUpdate = true;
    },
  };
}

function buildSingleStaffAvatar(cfg) {
  const root = new THREE.Group();
  root.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
  root.rotation.y = cfg.rotY;
  root.scale.set(1.38, 1.38, 1.38);
  root.visible = false;

  // Realistic smooth-shaded workshop materials inspired by turnaround reference
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6be9a, roughness: 0.64 });
  const handMat = new THREE.MeshStandardMaterial({ color: 0xe6be9a, roughness: 0.64 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1c1816, roughness: 0.88 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a1614, roughness: 0.3 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xc48b78, roughness: 0.7 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: cfg.pantsColor || 0x4b515a, roughness: 0.86 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: cfg.shirtColor, roughness: 0.8 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0x232a35, roughness: 0.82 });
  const apronMat = new THREE.MeshStandardMaterial({ color: cfg.apronColor, roughness: 0.86 });
  const pocketMat = new THREE.MeshStandardMaterial({ color: 0xc4b396, roughness: 0.88 });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0xc9b99c, roughness: 0.85 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.62 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xb58b46, metalness: 0.7, roughness: 0.35 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.72, roughness: 0.28 });
  const capMat = new THREE.MeshStandardMaterial({ color: cfg.capColor, roughness: 0.74 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.85 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0xe5e0d5, roughness: 0.82 });

  const bodyMaterials = [
    skinMat, hairMat, eyeMat, lipMat, pantsMat, shirtMat, collarMat,
    apronMat, pocketMat, strapMat, leatherMat, brassMat, metalMat,
    capMat, shoeMat, rubberMat,
  ];

  // Pelvis / hips (smooth natural proportions)
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.138, 0.14, 14), pantsMat);
  pelvis.scale.set(1.1, 1.0, 0.72);
  pelvis.position.set(0, 0.74, 0);
  root.add(pelvis);

  // Realistic tapered chinos legs + canvas work sneakers (with hip pivots for calm roaming stride)
  const legPivots = [];
  for (const sx of [-0.092, 0.092]) {
    const legPivot = new THREE.Group();
    legPivot.position.set(sx, 0.72, 0);
    root.add(legPivot);
    legPivots.push(legPivot);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.056, 0.37, 14), pantsMat);
    thigh.position.set(0, -0.19, 0);
    legPivot.add(thigh);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), pantsMat);
    knee.position.set(0, -0.37, 0.005);
    legPivot.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.044, 0.33, 14), pantsMat);
    shin.position.set(0, -0.52, -0.008);
    legPivot.add(shin);

    // Canvas sneaker body
    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.068, 0.185), shoeMat);
    shoeUpper.position.set(0, -0.67, 0.032);
    legPivot.add(shoeUpper);

    // Off-white rubber toe cap (signature detail from reference!)
    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.047, 10, 8), rubberMat);
    toeCap.scale.set(1.0, 0.65, 1.1);
    toeCap.position.set(0, -0.684, 0.12);
    legPivot.add(toeCap);

    // Off-white rubber foxing sole
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.022, 0.215), rubberMat);
    sole.position.set(0, -0.709, 0.038);
    legPivot.add(sole);
  }
  const [leftLegPivot, rightLegPivot] = legPivots;

  // Upper body group (breathing / leaning)
  const upper = new THREE.Group();
  upper.position.set(0, 0.78, 0);
  root.add(upper);

  // Untucked charcoal-navy work shirt torso (natural chest-to-waist taper)
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.184, 0.15, 0.46, 16), shirtMat);
  chest.scale.set(1.1, 1.0, 0.68);
  chest.position.set(0, 0.22, 0);
  upper.add(chest);

  // Smooth sloped shoulders
  const shoulderBar = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.38, 12), shirtMat);
  shoulderBar.rotation.z = Math.PI / 2;
  shoulderBar.scale.set(0.86, 1.0, 0.76);
  shoulderBar.position.set(0, 0.42, 0);
  upper.add(shoulderBar);

  // Folded shirt collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.088, 0.055, 14), collarMat);
  collar.position.set(0, 0.465, 0);
  upper.add(collar);

  // Heavy Warm-Beige Canvas Workshop Apron (Front bib + pockets + tools + knee skirt)
  const apronBib = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.29, 0.026), apronMat);
  apronBib.position.set(0, 0.255, 0.122);
  upper.add(apronBib);

  // Brass grommets + brown leather tabs at top corners of apron bib
  for (const sx of [-0.098, 0.098]) {
    const grommet = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 12), brassMat);
    grommet.rotation.x = Math.PI / 2;
    grommet.position.set(sx, 0.375, 0.136);
    upper.add(grommet);

    const leatherTab = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.055, 0.016), leatherMat);
    leatherTab.position.set(sx, 0.415, 0.115);
    leatherTab.rotation.x = 0.38;
    upper.add(leatherTab);
  }

  // Chest pocket with black pen & metal mini-spatula (reference detail!)
  const chestPocket = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.095, 0.018), pocketMat);
  chestPocket.position.set(0, 0.22, 0.138);
  upper.add(chestPocket);

  const penMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.07, 8), eyeMat);
  penMesh.position.set(0.018, 0.275, 0.142);
  upper.add(penMesh);

  const miniTool = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.068, 0.005), metalMat);
  miniTool.position.set(0.044, 0.278, 0.142);
  upper.add(miniTool);

  // Knee-length apron skirt (front + sides)
  const apronSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.184, 0.44, 14, 1, false, -Math.PI * 0.48, Math.PI * 0.96),
    apronMat
  );
  apronSkirt.scale.set(1.12, 1.0, 0.78);
  apronSkirt.position.set(0, -0.09, 0.025);
  upper.add(apronSkirt);

  // Twin lower utility pockets on apron front
  for (const sx of [-0.068, 0.068]) {
    const lowPocket = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.125, 0.018), pocketMat);
    lowPocket.position.set(sx, -0.02, 0.145);
    upper.add(lowPocket);
  }

  // BACK VIEW SIGNATURE: Cross-back "X" straps with brown leather upper shoulders + waist bow tie!
  for (const side of [-1, 1]) {
    // Upper leather shoulder strap crossing diagonally down the back
    const upperLeatherStrap = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.24, 0.014), leatherMat);
    upperLeatherStrap.position.set(side * 0.055, 0.345, -0.118);
    upperLeatherStrap.rotation.z = side * 0.48;
    upper.add(upperLeatherStrap);

    // Lower beige cotton strap continuing the X down to the opposite waist side
    const lowerCrossStrap = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.26, 0.012), strapMat);
    lowerCrossStrap.position.set(-side * 0.052, 0.155, -0.116);
    lowerCrossStrap.rotation.z = side * 0.46;
    upper.add(lowerCrossStrap);
  }

  // Waist tie band & tied bow with two hanging tails at lower back (exact reference back view!)
  const waistBand = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.026, 14), strapMat);
  waistBand.scale.set(1.12, 1.0, 0.74);
  waistBand.position.set(0, 0.04, 0);
  upper.add(waistBand);

  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), strapMat);
  knot.position.set(0, 0.04, -0.12);
  upper.add(knot);
  for (const side of [-1, 1]) {
    const bowLoop = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.024, 0.014), strapMat);
    bowLoop.position.set(side * 0.036, 0.04, -0.122);
    bowLoop.rotation.z = -side * 0.22;
    upper.add(bowLoop);

    const bowTail = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.15, 0.01), strapMat);
    bowTail.position.set(side * 0.022, -0.045, -0.122);
    bowTail.rotation.z = side * 0.14;
    upper.add(bowTail);
  }

  // Natural Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.095, 12), skinMat);
  neck.position.set(0, 0.505, 0);
  upper.add(neck);

  // Realistic Head (natural proportions, face features, short dark hair, structured cap)
  const head = new THREE.Group();
  head.position.set(0, 0.625, 0);
  upper.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.126, 16, 14), skinMat);
  cranium.scale.set(0.87, 1.05, 0.94);
  head.add(cranium);

  // Subtle jaw / chin contour
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), skinMat);
  jaw.scale.set(0.84, 0.85, 0.88);
  jaw.position.set(0, -0.058, 0.024);
  head.add(jaw);

  // Facial features (eyes, eyebrows, nose, gentle smile — visible in front/3-4 views)
  for (const sx of [-0.042, 0.042]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), eyeMat);
    eye.position.set(sx, 0.012, 0.106);
    head.add(eye);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.008, 0.01), hairMat);
    brow.position.set(sx, 0.034, 0.106);
    brow.rotation.z = sx < 0 ? 0.08 : -0.08;
    head.add(brow);
  }
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.013, 0.034, 8), skinMat);
  nose.position.set(0, -0.01, 0.116);
  nose.rotation.x = -0.2;
  head.add(nose);

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.008, 0.008), lipMat);
  mouth.position.set(0, -0.052, 0.106);
  head.add(mouth);

  // Natural ears
  for (const sx of [-0.108, 0.108]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), skinMat);
    ear.scale.set(0.55, 1.15, 0.8);
    ear.position.set(sx, -0.008, -0.005);
    head.add(ear);
  }

  // Short dark hair around back nape & sideburns (centered on -Z back of head: phi = 1.5*PI)
  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.128, 14, 10, Math.PI * 1.08, Math.PI * 0.84, Math.PI * 0.36, Math.PI * 0.44),
    hairMat
  );
  hairBack.scale.set(0.89, 1.04, 0.96);
  head.add(hairBack);

  for (const sx of [-0.102, 0.102]) {
    const sideburn = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.048, 0.036), hairMat);
    sideburn.position.set(sx, 0.016, 0.012);
    head.add(sideburn);
  }

  // Structured Royal-Blue Work Cap (smooth dome + top button + curved visor + rear strap)
  const capDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.132, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    capMat
  );
  capDome.scale.set(0.92, 0.96, 1.02);
  capDome.position.set(0, 0.036, 0.002);
  head.add(capDome);

  const capButton = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), capMat);
  capButton.position.set(0, 0.165, 0.002);
  head.add(capButton);

  // Curved visor
  const capBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.12, 0.014, 14, 1, false, -Math.PI * 0.38, Math.PI * 0.76), capMat);
  capBrim.position.set(0, 0.052, 0.075);
  capBrim.rotation.x = 0.12;
  head.add(capBrim);

  // Rear adjustment strap detail on back of cap
  const capBackStrap = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.016, 0.016), collarMat);
  capBackStrap.position.set(0, 0.042, -0.125);
  head.add(capBackStrap);

  // Realistic Rolled-Sleeve Arms (charcoal sleeve -> rolled cuff -> bare skin forearm -> multi-fingered hand!)
  function buildArm(sideSign) {
    const pivot = new THREE.Group();
    pivot.position.set(sideSign * 0.212, 0.41, 0);

    const armBody = new THREE.Group();
    pivot.add(armBody);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), shirtMat);
    armBody.add(shoulderCap);

    // Rolled-up charcoal shirt sleeve (upper arm + rolled cuff just below elbow)
    const upperSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.25, 12), shirtMat);
    upperSleeve.position.set(0, -0.125, 0);
    armBody.add(upperSleeve);

    const rolledCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.052, 0.042, 12), collarMat);
    rolledCuff.position.set(0, -0.255, 0);
    armBody.add(rolledCuff);

    // Bare skin forearm & wrist (matches reference turnaround!)
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.033, 0.21, 12), handMat);
    forearm.position.set(0, -0.37, 0);
    armBody.add(forearm);

    // Sculpted realistic hand (palm + thumb + fingers)
    const hand = new THREE.Group();
    hand.position.set(0, -0.49, 0);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.066, 0.032), handMat);
    const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.048, 0.024), handMat);
    fingers.position.set(0, -0.048, 0.008);
    fingers.rotation.x = 0.25;
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.044, 0.022), handMat);
    thumb.position.set(-sideSign * 0.036, -0.008, 0.016);
    thumb.rotation.z = sideSign * 0.35;
    hand.add(palm, fingers, thumb);
    armBody.add(hand);

    return { pivot, armBody, hand, shoulderLocal: [sideSign * 0.212, 0.41, 0] };
  }

  const leftArmRig = buildArm(-1);
  const leftArmPivot = leftArmRig.pivot;
  upper.add(leftArmPivot);

  const rightArmRig = buildArm(1);
  const rightArmPivot = rightArmRig.pivot;
  const spatulaGroup = new THREE.Group();
  spatulaGroup.position.set(0, -0.51, 0.04);
  spatulaGroup.visible = false;
  const spHandle = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.14, 0.025),
    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 })
  );
  const spBlade = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.1, 0.008),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.3 })
  );
  spBlade.position.set(0, -0.1, 0.02);
  spatulaGroup.add(spHandle, spBlade);
  rightArmRig.armBody.add(spatulaGroup);
  upper.add(rightArmPivot);

  // Subtle floor status ring (color reflects staff Lv.1 slate / Lv.2 cyan / Lv.3 gold)
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.45,
  });
  const floorRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.4, 24), ringMat);
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.set(0, 0.015, 0);
  root.add(floorRing);

  // Depth-prepass shell meshes (enabled ONLY when translucent) so internal body parts
  // never show through as X-ray artifacts!
  const depthOnlyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true });
  const depthPrepassMeshes = [];
  const collectMeshes = (obj) => {
    if (!obj || !Array.isArray(obj.children)) return;
    const snap = [...obj.children];
    for (const child of snap) {
      if (child === floorRing || child === spatulaGroup || child.userData?.isDepthPrepass) continue;
      collectMeshes(child);
      if (child.geometry && child.material && child.material !== ringMat) {
        child.renderOrder = 11;
        const pre = new THREE.Mesh(child.geometry, depthOnlyMat);
        pre.userData = { isDepthPrepass: true };
        pre.renderOrder = 10;
        pre.visible = false;
        child.add(pre);
        depthPrepassMeshes.push(pre);
      }
    }
  };
  collectMeshes(root);

  const nameTag = createStaffNameTag(cfg.personName || cfg.id, 1);
  if (nameTag?.sprite) {
    root.add(nameTag.sprite);
  }

  return {
    id: cfg.id,
    personName: cfg.personName || cfg.id,
    homePos: [...cfg.pos],
    homeRotY: cfg.rotY,
    roamPoints: Array.isArray(cfg.roamPoints) ? cfg.roamPoints : [[cfg.pos[0], cfg.pos[2]]],
    roamIdx: 1 % (cfg.roamPoints?.length || 1),
    roamPauseTimer: 1.5 + (cfg.phaseOffset || 0) * 0.6,
    roamWalkPhase: 0,
    root,
    upper,
    head,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    leftArmRig,
    rightArmRig,
    bodyMaterials,
    handMat,
    depthPrepassMeshes,
    spatulaGroup,
    ringMat,
    nameTag,
    phaseOffset: cfg.phaseOffset,
    active: false,
    isBusy: false,
    spectating: false,
    level: 1,
  };
}

export function buildStudioStaffAvatars(scene) {
  const container = new THREE.Group();
  scene.add(container);

  const avatars = {};
  for (const cfg of STAFF_STATION_CONFIGS) {
    const av = buildSingleStaffAvatar(cfg);
    container.add(av.root);
    avatars[cfg.id] = av;
  }

  return { container, avatars, lastElapsedSec: null };
}

export function applyStudioStaffVisibility(staffRig, staffList = [], busyStaffIds = []) {
  if (!staffRig || !staffRig.avatars) return;
  const byId = new Map();
  if (Array.isArray(staffList)) {
    for (const s of staffList) {
      if (s && s.id) byId.set(s.id, s);
    }
  }
  const busySet = new Set(Array.isArray(busyStaffIds) ? busyStaffIds : []);
  for (const [id, av] of Object.entries(staffRig.avatars)) {
    const rec = byId.get(id);
    const hired = Boolean(rec && rec.hired);
    const nextLv = Math.max(1, Math.min(3, Number(rec?.level) || 1));
    av.active = hired;
    av.isBusy = busySet.has(id);
    if (av.level !== nextLv) {
      av.level = nextLv;
      av.nameTag?.updateLevel?.(nextLv);
    }
    // Working (busy) staff are away on their production line; only IDLE hired staff roam in the studio!
    if (!av.spectating) {
      av.root.visible = hired && !av.isBusy;
    }
    if (av.nameTag?.sprite) {
      av.nameTag.sprite.visible = !av.spectating;
    }
    if (hired && av.ringMat?.color?.setHex) {
      const ringCol = av.level >= 3 ? 0xfbbf24 : av.level === 2 ? 0x38bdf8 : 0x34d399;
      av.ringMat.color.setHex(ringCol);
    }
  }
}

function setAvatarOpacity(av, bodyOpacity = 1.0, handOpacity = 1.0) {
  const bodyTrans = bodyOpacity < 0.99;
  // Toggle depth-only prepass shell so translucent rendering shows ONLY the outer silhouette (zero internal X-ray!)
  if (Array.isArray(av.depthPrepassMeshes)) {
    for (const pre of av.depthPrepassMeshes) {
      if (pre) pre.visible = bodyTrans;
    }
  }
  if (Array.isArray(av.bodyMaterials)) {
    for (const m of av.bodyMaterials) {
      if (!m) continue;
      if (m.opacity !== bodyOpacity || m.transparent !== bodyTrans) {
        m.transparent = bodyTrans;
        m.opacity = bodyOpacity;
        m.depthWrite = !bodyTrans;
        m.polygonOffset = bodyTrans;
        m.polygonOffsetFactor = bodyTrans ? -1 : 0;
        m.polygonOffsetUnits = bodyTrans ? -1 : 0;
        m.needsUpdate = true;
      }
    }
  }
  if (av.handMat) {
    const handTrans = handOpacity < 0.99;
    if (av.handMat.opacity !== handOpacity || av.handMat.transparent !== handTrans) {
      av.handMat.transparent = handTrans;
      av.handMat.opacity = handOpacity;
      av.handMat.depthWrite = !bodyTrans;
      av.handMat.polygonOffset = bodyTrans;
      av.handMat.polygonOffsetFactor = bodyTrans ? -1 : 0;
      av.handMat.polygonOffsetUnits = bodyTrans ? -1 : 0;
      av.handMat.needsUpdate = true;
    }
  }
}

/**
 * Analytical aim-and-reach solver: aims `armRig.pivot` from its shoulder directly to
 * world point `(tx, ty, tz)` and adjusts arm reach scale so the hand physically grips the tool!
 */
function aimArmAtWorldTarget(av, armRig, tx, ty, tz) {
  if (!armRig || !armRig.pivot || !armRig.armBody) return;
  const scale = av.root.scale?.x || 1.38;
  const ry = av.root.rotation.y || 0;
  const cosY = Math.cos(ry);
  const sinY = Math.sin(ry);
  const rx = av.upper.rotation.x || 0;
  const cosX = Math.cos(rx);
  const sinX = Math.sin(rx);

  // Compute shoulder world position
  const [slx, sly, slz] = armRig.shoulderLocal;
  // Rotate shoulder local by upper.rotation.x around (0, 0.78, 0)
  const ux = slx;
  const uy = 0.78 + sly * cosX - slz * sinX;
  const uz = sly * sinX + slz * cosX;
  // Rotate by root.rotation.y & scale & translate
  const swx = av.root.position.x + (ux * cosY + uz * sinY) * scale;
  const swy = av.root.position.y + uy * scale;
  const swz = av.root.position.z + (-ux * sinY + uz * cosY) * scale;

  // World delta from shoulder to target
  const dwx = tx - swx;
  const dwy = ty - swy;
  const dwz = tz - swz;

  // Inverse rotate into root local space (rotate by -ry)
  const lrx = (dwx * cosY - dwz * sinY) / scale;
  const lry = dwy / scale;
  const lrz = (dwx * sinY + dwz * cosY) / scale;

  // Inverse rotate into upper local space (rotate by -rx)
  const dx = lrx;
  const dy = lry * cosX + lrz * sinX;
  const dz = -lry * sinX + lrz * cosX;

  const dist = Math.hypot(dx, dy, dz) || 0.001;
  // Arm rests along -Y (length 0.49 from shoulder to palm center).
  // Use YXZ rotation so local -Y aligns directly with (dx, dy, dz)!
  const horiz = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz);
  const pitchFromDown = Math.atan2(horiz, -dy);

  armRig.pivot.rotation.order = "YXZ";
  armRig.pivot.rotation.y = yaw;
  armRig.pivot.rotation.x = -pitchFromDown;
  armRig.pivot.rotation.z = 0;

  // Scale arm reach cleanly (0.75..2.25) so palms stay physically locked on tools even while standing clear of the platen!
  const reachScale = Math.max(0.75, Math.min(2.25, dist / 0.49));
  armRig.armBody.scale.set(1, reachScale, 1);
}

function resetArmPose(armRig, rotX = 0, rotZ = 0) {
  if (!armRig || !armRig.pivot || !armRig.armBody) return;
  armRig.pivot.rotation.order = "XYZ";
  armRig.pivot.rotation.set(rotX, 0, rotZ);
  armRig.armBody.scale.set(1, 1, 1);
}

function setStandingPosture(av, handsBehindBack = false) {
  av.upper.rotation.x = 0.01;
  if (handsBehindBack) {
    // Hands neatly clasped behind the lower back (steady, no arm swinging)
    resetArmPose(av.leftArmRig, 0.26, 0.22);
    resetArmPose(av.rightArmRig, 0.26, -0.22);
  } else {
    // Crisp upright standing posture with arms straight at sides
    resetArmPose(av.leftArmRig, 0.02, -0.04);
    resetArmPose(av.rightArmRig, 0.02, 0.04);
  }
}

function pointToSegmentDist2D(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

export function updateStudioStaffAnimation(staffRig, elapsedSec, viewCtx = null) {
  if (!staffRig || !staffRig.avatars) return;
  const dt = staffRig.lastElapsedSec == null ? 0.016 : Math.min(0.1, Math.max(0, elapsedSec - staffRig.lastElapsedSec));
  staffRig.lastElapsedSec = elapsedSec;

  const station = viewCtx?.station || "overview";
  const isPlayerWorkStation = station !== "overview";
  const camPos = viewCtx?.camPos || null;
  const camTarget = viewCtx?.camTarget || null;

  let idx = 0;
  for (const av of Object.values(staffRig.avatars)) {
    const useHandsBehindBack = idx % 2 === 0;
    idx++;
    if (!av.active || av.spectating || av.isBusy) {
      if (av.leftLegPivot) av.leftLegPivot.rotation.x = 0;
      if (av.rightLegPivot) av.rightLegPivot.rotation.x = 0;
      continue;
    }

    const pts = av.roamPoints;
    let isWalking = false;
    if (Array.isArray(pts) && pts.length > 1) {
      if (av.roamPauseTimer > 0) {
        av.roamPauseTimer = Math.max(0, av.roamPauseTimer - dt);
      } else {
        const target = pts[av.roamIdx % pts.length];
        const dx = target[0] - av.root.position.x;
        const dz = target[1] - av.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.08) {
          av.roamIdx = (av.roamIdx + 1) % pts.length;
          av.roamPauseTimer = 2.6 + (idx % 3) * 0.9;
        } else {
          isWalking = true;
          const moveSpeed = 0.62;
          const step = Math.min(dist, moveSpeed * dt);
          const nextX = av.root.position.x + (dx / dist) * step;
          const nextZ = av.root.position.z + (dz / dist) * step;
          const safe = resolveStaffObstacleCollision(nextX, nextZ, STAFF_BODY_RADIUS);
          const moveDx = safe.x - av.root.position.x;
          const moveDz = safe.z - av.root.position.z;
          av.root.position.x = safe.x;
          av.root.position.z = safe.z;
          const headingX = Math.hypot(moveDx, moveDz) > 1e-4 ? moveDx : dx;
          const headingZ = Math.hypot(moveDx, moveDz) > 1e-4 ? moveDz : dz;
          const desiredYaw = Math.atan2(headingX, headingZ);
          let diff = desiredYaw - av.root.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          av.root.rotation.y += diff * Math.min(1, dt * 5.0);
          av.roamWalkPhase += dt * 5.2;
        }
      }
    }

    // Soft staff-to-staff separation so roaming avatars never walk through one another
    for (const other of Object.values(staffRig.avatars)) {
      if (other === av || !other.active || other.spectating || other.isBusy) continue;
      const sdx = av.root.position.x - other.root.position.x;
      const sdz = av.root.position.z - other.root.position.z;
      const sdist = Math.hypot(sdx, sdz);
      const minSep = 0.78;
      if (sdist > 1e-4 && sdist < minSep) {
        const push = (minSep - sdist) * 0.5;
        const pushed = resolveStaffObstacleCollision(
          av.root.position.x + (sdx / sdist) * push,
          av.root.position.z + (sdz / sdist) * push,
          STAFF_BODY_RADIUS
        );
        av.root.position.x = pushed.x;
        av.root.position.z = pushed.z;
      }
    }

    if (isWalking) {
      const stride = Math.sin(av.roamWalkPhase) * 0.24;
      if (av.leftLegPivot) av.leftLegPivot.rotation.x = stride;
      if (av.rightLegPivot) av.rightLegPivot.rotation.x = -stride;
      av.upper.position.y = 0.78 + Math.abs(Math.cos(av.roamWalkPhase)) * 0.012;
      // Keep arms steady while walking (no swinging)
      setStandingPosture(av, useHandsBehindBack);
    } else {
      if (av.leftLegPivot) av.leftLegPivot.rotation.x = 0;
      if (av.rightLegPivot) av.rightLegPivot.rotation.x = 0;
      av.upper.position.y = 0.78 + Math.sin(elapsedSec * 1.5 + av.phaseOffset) * 0.004;
      setStandingPosture(av, useHandsBehindBack);
    }

    // During active player crafting stations, keep roaming staff out of the player's camera view
    // (completely hidden when inside/near the sightline or workspace, smoothly faded at the fringe).
    if (isPlayerWorkStation && camPos && camTarget) {
      const px = av.root.position.x;
      const pz = av.root.position.z;
      const distTarget = Math.hypot(px - camTarget.x, pz - camTarget.z);
      const distRay = pointToSegmentDist2D(px, pz, camPos.x, camPos.z, camTarget.x, camTarget.z);
      const minClearance = Math.min(distTarget, distRay * 1.35);
      if (minClearance < 3.8) {
        av.root.visible = false;
        setAvatarOpacity(av, 0.0, 0.0);
        if (av.nameTag?.sprite) av.nameTag.sprite.visible = false;
      } else if (minClearance < 5.0) {
        const fade = Math.max(0, Math.min(1, (minClearance - 3.8) / 1.2)) * 0.45;
        av.root.visible = fade > 0.04;
        setAvatarOpacity(av, fade, fade);
        if (av.nameTag?.sprite) av.nameTag.sprite.visible = false;
      } else {
        av.root.visible = true;
        setAvatarOpacity(av, 0.55, 0.55);
        if (av.nameTag?.sprite) av.nameTag.sprite.visible = false;
      }
    } else {
      av.root.visible = true;
      setAvatarOpacity(av, 1.0, 1.0);
      if (av.nameTag?.sprite) av.nameTag.sprite.visible = true;
    }
    if (av.spatulaGroup) av.spatulaGroup.visible = false;
  }
}

/**
 * Drives the assigned staff avatar through the exact 6-phase physical silkscreen cycle
 * while the player is spectating the staff line (案A: camera switch view).
 * Uses analytical IK (`aimArmAtWorldTarget`) to lock the staff's hands directly onto
 * the spatula handle / squeegee handles, and smoothly fades the staff torso to translucent
 * whenever overlapping the camera-to-machine/ink view!
 */
export function applyStaffSpectatePose(staffRig, jobState, toolTargets = null) {
  if (!staffRig || !staffRig.avatars) return;
  if (!jobState) {
    for (const av of Object.values(staffRig.avatars)) {
      av.spectating = false;
      av.root.position.set(av.homePos[0], av.homePos[1], av.homePos[2]);
      av.root.rotation.y = av.homeRotY;
      av.root.visible = av.active && !av.isBusy;
      if (av.nameTag?.sprite) av.nameTag.sprite.visible = true;
      av.upper.rotation.x = 0;
      if (av.head) av.head.rotation.z = 0;
      if (av.leftLegPivot) av.leftLegPivot.rotation.x = 0;
      if (av.rightLegPivot) av.rightLegPivot.rotation.x = 0;
      resetArmPose(av.leftArmRig, 0, 0);
      resetArmPose(av.rightArmRig, 0, 0);
      setAvatarOpacity(av, 1.0, 1.0);
      if (av.spatulaGroup) av.spatulaGroup.visible = false;
    }
    return;
  }

  const targetId = jobState.staffId || "pack_staff";
  const av = staffRig.avatars[targetId] || Object.values(staffRig.avatars)[0];
  if (!av) return;

  for (const other of Object.values(staffRig.avatars)) {
    if (other !== av && other.spectating) {
      other.spectating = false;
      other.root.position.set(other.homePos[0], other.homePos[1], other.homePos[2]);
      other.root.rotation.y = other.homeRotY;
      resetArmPose(other.leftArmRig, 0, 0);
      resetArmPose(other.rightArmRig, 0, 0);
      setAvatarOpacity(other, 1.0, 1.0);
      if (other.spatulaGroup) other.spatulaGroup.visible = false;
    }
  }

  av.spectating = true;
  av.root.visible = true;
  if (av.nameTag?.sprite) av.nameTag.sprite.visible = false;
  if (av.leftLegPivot) av.leftLegPivot.rotation.x = 0;
  if (av.rightLegPivot) av.rightLegPivot.rotation.x = 0;
  if (av.spatulaGroup) av.spatulaGroup.visible = false;
  const ph = jobState.phase || "SET_GARMENT";
  const p = Math.max(0, Math.min(1, Number(jobState.phaseProgress) || 0));

  if (ph === "DRY_CURE") {
    // Standing cleanly aside to the left while flash dryer cures — hands clasped behind back, full opacity!
    av.root.position.set(1.22, 0, 3.35);
    av.root.rotation.y = Math.PI * 0.68;
    setStandingPosture(av, true);
    setAvatarOpacity(av, 1.0, 1.0);
    return;
  }

  // Whenever the staff stands in front of the press/ink (between camera and work surface),
  // make body semi-transparent (0.50) while keeping hands crisp (0.92) so tools & print stay clearly visible!
  setAvatarOpacity(av, 0.5, 0.92);

  if (ph === "PLACE_INK") {
    // Note: when rotY ≈ PI (facing -Z, away from camera), leftArmRig (-X local -> +X world) is the character's anatomical RIGHT arm!
    // 3 sub-steps: 0..0.45 stir ink in jar -> 0.45..0.72 scoop & carry -> 0.72..1.0 deposit onto screen
    if (p < 0.45) {
      // Stand just left-front of the ink jar (world x=1.14, z=2.20) so anatomical right arm grips spatula cleanly!
      av.root.position.set(0.88, 0, 2.98);
      av.root.rotation.y = Math.PI * 0.90;
      av.upper.rotation.x = 0.16;
      resetArmPose(av.rightArmRig, -0.22, -0.1);
    } else if (p < 0.72) {
      const cp = (p - 0.45) / 0.27;
      // Arc outward in +Z so the staff steps cleanly around the front-left corner of the platen (never grazing!)
      const arcOutZ = Math.sin(cp * Math.PI) * 0.36;
      av.root.position.set(0.88 + (2.2 - 0.88) * cp, 0, 2.98 + (3.64 - 2.98) * cp + arcOutZ);
      av.root.rotation.y = Math.PI * (0.90 + 0.10 * cp);
      av.upper.rotation.x = 0.14;
      resetArmPose(av.rightArmRig, -0.22, -0.08);
    } else {
      av.root.position.set(2.2, 0, 3.64);
      av.root.rotation.y = Math.PI;
      av.upper.rotation.x = 0.22;
      resetArmPose(av.rightArmRig, -0.24, -0.08);
    }
    // Lock anatomical RIGHT HAND (leftArmRig) physically onto the 3D spatula handle world position!
    const sp = toolTargets?.spatulaGrip;
    if (sp) {
      aimArmAtWorldTarget(av, av.leftArmRig, sp.x, sp.y, sp.z);
    } else {
      resetArmPose(av.leftArmRig, -0.75, 0);
    }
    return;
  }

  // Stand strictly clear of the platen front neck (platen neck ends at z ≈ 3.15 -> stand at z >= 3.56, zero clipping!)
  av.root.position.set(2.4, 0, 3.58);
  av.root.rotation.y = Math.PI;

  if (ph === "SET_GARMENT") {
    av.upper.rotation.x = 0.22;
    const sway = Math.sin(p * Math.PI * 6) * 0.12;
    aimArmAtWorldTarget(av, av.rightArmRig, 2.1 + sway, 1.38, 2.52);
    aimArmAtWorldTarget(av, av.leftArmRig, 2.7 - sway, 1.38, 2.52);
  } else if (ph === "ARM_DOWN") {
    av.upper.rotation.x = 0.12 + p * 0.1;
    const fL = toolTargets?.frameLeft || { x: 1.9, y: 2.05 - p * 0.62, z: 2.65 };
    const fR = toolTargets?.frameRight || { x: 2.9, y: 2.05 - p * 0.62, z: 2.65 };
    aimArmAtWorldTarget(av, av.rightArmRig, fL.x, fL.y, fL.z);
    aimArmAtWorldTarget(av, av.leftArmRig, fR.x, fR.y, fR.z);
  } else if (ph === "SQUEEGEE_PULL") {
    // Stay strictly clear of the platen neck (z = 3.56..3.72) while leaning forward so BOTH HANDS stay locked on squeegee!
    const ny = Math.max(0, Math.min(1, Number(jobState.squeegeeNormY) || 0));
    av.root.position.set(2.4, 0, 3.56 + ny * 0.16);
    av.upper.rotation.x = 0.34 - ny * 0.16;
    const sqL = toolTargets?.squeegeeLeft || { x: 2.08, y: 1.54, z: 1.98 + ny * 0.84 };
    const sqR = toolTargets?.squeegeeRight || { x: 2.72, y: 1.54, z: 1.98 + ny * 0.84 };
    aimArmAtWorldTarget(av, av.rightArmRig, sqL.x, sqL.y, sqL.z);
    aimArmAtWorldTarget(av, av.leftArmRig, sqR.x, sqR.y, sqR.z);
  } else if (ph === "ARM_UP") {
    av.upper.rotation.x = 0.22 - p * 0.14;
    const fL = toolTargets?.frameLeft || { x: 1.9, y: 1.43 + p * 0.62, z: 2.65 };
    const fR = toolTargets?.frameRight || { x: 2.9, y: 1.43 + p * 0.62, z: 2.65 };
    aimArmAtWorldTarget(av, av.rightArmRig, fL.x, fL.y, fL.z);
    aimArmAtWorldTarget(av, av.leftArmRig, fR.x, fR.y, fR.z);
    if (av.head) av.head.rotation.z = Math.sin(p * Math.PI) * 0.08;
  }
}
