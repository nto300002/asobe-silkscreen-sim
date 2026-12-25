/**
 * 3D Workshop Interior Themes (4 styles) & Decorative Props (6 assemblies)
 * Mounted directly inside StudioScene so every theme/decor change appears live
 * in both the 2-pane Studio Manager preview AND during all workshop stages.
 */
import * as THREE from "three";

function makeBrickTexture() {
  const can = document.createElement("canvas");
  can.width = 512;
  can.height = 512;
  const ctx = can.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#5c4a3e"; // mortar
    ctx.fillRect(0, 0, 512, 512);
    const rows = 12;
    const cols = 6;
    const rh = 512 / rows;
    const cw = 512 / cols;
    const palette = ["#8b3a2b", "#7c2d23", "#9b4432", "#6e2920", "#a14c38"];
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        ctx.fillStyle = palette[(r * 7 + c * 3 + 11) % palette.length];
        ctx.fillRect(c * cw + offset + 3, r * rh + 3, cw - 6, rh - 6);
      }
    }
  }
  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (tex.wrapS !== undefined) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat?.set?.(6, 2.5);
  }
  return tex;
}

function makeWoodFloorTexture() {
  const can = document.createElement("canvas");
  can.width = 512;
  can.height = 512;
  const ctx = can.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#c8a27a";
    ctx.fillRect(0, 0, 512, 512);
    const planks = 8;
    const ph = 512 / planks;
    const tones = ["#d4b08c", "#c69e74", "#cca67e", "#bc9369"];
    for (let i = 0; i < planks; i++) {
      ctx.fillStyle = tones[i % tones.length];
      ctx.fillRect(0, i * ph + 1, 512, ph - 2);
      ctx.fillStyle = "rgba(92, 60, 32, 0.28)";
      ctx.fillRect(0, i * ph, 512, 2);
      const seamX = ((i * 157 + 80) % 440) + 32;
      ctx.fillRect(seamX, i * ph, 2, ph);
    }
  }
  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (tex.wrapS !== undefined) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat?.set?.(7, 5);
  }
  return tex;
}

function makePosterTexture(kind) {
  const can = document.createElement("canvas");
  can.width = 256;
  can.height = 320;
  const ctx = can.getContext("2d");
  if (ctx) {
    if (kind === 0) {
      ctx.fillStyle = "#f8f5ee";
      ctx.fillRect(0, 0, 256, 320);
      ctx.strokeStyle = "#1d3557";
      ctx.lineWidth = 10;
      ctx.strokeRect(18, 18, 220, 284);
      ctx.fillStyle = "#1d3557";
      ctx.beginPath();
      ctx.arc(128, 145, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f8f5ee";
      ctx.fillRect(96, 128, 64, 42);
      ctx.fillStyle = "#e76f51";
      ctx.fillRect(62, 232, 132, 18);
    } else if (kind === 1) {
      const grad = ctx.createLinearGradient(0, 0, 0, 320);
      grad.addColorStop(0, "#1e1b4b");
      grad.addColorStop(0.55, "#f97316");
      grad.addColorStop(1, "#0284c7");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 320);
      ctx.fillStyle = "#fef9c3";
      ctx.beginPath();
      ctx.arc(128, 152, 46, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, 256, 320);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 6;
      for (let r = 24; r <= 96; r += 24) {
        ctx.beginPath();
        ctx.arc(128, 160, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = "#f472b6";
      ctx.strokeRect(56, 88, 144, 144);
    }
  }
  const tex = new THREE.CanvasTexture(can);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function redrawNeonSignCanvas(canvas, text) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const label = String(text || "アソベ印刷工房").trim().slice(0, 18) || "アソベ印刷工房";
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#0b1120";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Outer neon border
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 8;
  ctx.shadowColor = "#38bdf8";
  ctx.shadowBlur = 22;
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

  // Inner glowing studio name
  ctx.fillStyle = "#fdf2f8";
  ctx.shadowColor = "#ec4899";
  ctx.shadowBlur = 28;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const fontSize = label.length > 12 ? 42 : label.length > 8 ? 54 : 66;
  ctx.font = `900 ${fontSize}px 'Noto Sans JP', sans-serif`;
  ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2, canvas.width - 64);
}

export function buildStudioThemeAndDecor() {
  this._themeTextures = {
    brickWall: makeBrickTexture(),
    nordicFloor: makeWoodFloorTexture(),
  };

  // Neon Theme accent strips & lights (toggled only when theme === "neon")
  const neonThemeGroup = new THREE.Group();
  const cyanBar = new THREE.Mesh(
    new THREE.BoxGeometry(14, 0.08, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee })
  );
  cyanBar.position.set(-2.2, 5.2, -3.52);
  const pinkBar = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.08, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xf472b6 })
  );
  pinkBar.position.set(4.5, 4.8, -3.52);
  const neonLightL = new THREE.PointLight(0x22d3ee, 2.2, 14, 1.6);
  neonLightL.position.set(-3.5, 4.6, -1.8);
  const neonLightR = new THREE.PointLight(0xec4899, 2.0, 14, 1.6);
  neonLightR.position.set(4.2, 4.5, -1.8);
  neonThemeGroup.add(cyanBar, pinkBar, neonLightL, neonLightR);
  neonThemeGroup.visible = false;
  this.scene.add(neonThemeGroup);
  this._neonThemeGroup = neonThemeGroup;

  // Brick Theme warm pendant lights (toggled only when theme === "brick")
  const brickThemeGroup = new THREE.Group();
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  for (const px of [-3.5, 1.5, 5.2]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.8, 8), shadeMat);
    cord.position.set(px, 5.6, -1.4);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.34, 0.24, 14), shadeMat);
    shade.position.set(px, 4.7, -1.4);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), bulbMat);
    bulb.position.set(px, 4.58, -1.4);
    brickThemeGroup.add(cord, shade, bulb);
  }
  const warmLamp = new THREE.PointLight(0xffb76b, 2.4, 16, 1.4);
  warmLamp.position.set(0.8, 4.3, -0.8);
  brickThemeGroup.add(warmLamp);
  brickThemeGroup.visible = false;
  this.scene.add(brickThemeGroup);
  this._brickThemeGroup = brickThemeGroup;

  // --- 6 Decorative Prop Assemblies ---
  this._decorGroups = {};

  // 1) plants: Potted Monstera (left) + Snake Plant (back-right)
  const plantsGroup = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ color: 0xd97742, roughness: 0.8 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.95 });
  const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.65 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.6 });

  const makePlant = (x, z, scale = 1) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.set(scale, scale, scale);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.42, 16), potMat);
    pot.position.y = 0.21;
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 14), soilMat);
    soil.position.y = 0.41;
    g.add(pot, soil);
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.46, 0.03), i % 2 === 0 ? leafMat1 : leafMat2);
      leaf.position.set(Math.cos(ang) * 0.16, 0.62 + (i % 3) * 0.08, Math.sin(ang) * 0.16);
      leaf.rotation.set(0.38, -ang, 0.12);
      g.add(leaf);
    }
    return g;
  };
  plantsGroup.add(makePlant(-7.3, -1.6, 1.15), makePlant(6.0, -2.5, 0.95));
  plantsGroup.visible = false;
  this.scene.add(plantsGroup);
  this._decorGroups.plants = plantsGroup;

  // 2) pegboard: Back-wall tool pegboard with squeegees & hooks
  const pegGroup = new THREE.Group();
  pegGroup.position.set(-1.1, 3.05, -3.52);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 1.15, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xd6b88e, roughness: 0.8 })
  );
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.25, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
  );
  frame.position.z = -0.02;
  pegGroup.add(frame, board);
  const toolWood = new THREE.MeshStandardMaterial({ color: 0xb07d4f, roughness: 0.7 });
  const toolBlade = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.4 });
  for (let i = 0; i < 3; i++) {
    const sq = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 0.04), toolWood);
    sq.position.set(-0.62 + i * 0.62, 0.25, 0.06);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.02), toolBlade);
    bl.position.set(-0.62 + i * 0.62, 0.19, 0.06);
    pegGroup.add(sq, bl);
  }
  pegGroup.visible = false;
  this.scene.add(pegGroup);
  this._decorGroups.pegboard = pegGroup;

  // 3) art_frames: 3 framed screenprint art posters on left back wall
  const framesGroup = new THREE.Group();
  framesGroup.position.set(-5.0, 3.25, -3.52);
  const frameWood = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45 });
  for (let i = 0; i < 3; i++) {
    const fg = new THREE.Group();
    fg.position.x = (i - 1) * 1.05;
    const outer = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.08, 0.05), frameWood);
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 0.96),
      new THREE.MeshBasicMaterial({ map: makePosterTexture(i) })
    );
    art.position.z = 0.03;
    fg.add(outer, art);
    framesGroup.add(fg);
  }
  framesGroup.visible = false;
  this.scene.add(framesGroup);
  this._decorGroups.art_frames = framesGroup;

  // 4) coffee_bar: Side espresso table & coffee machine
  const coffeeGroup = new THREE.Group();
  coffeeGroup.position.set(-7.2, 0, 0.45);
  const cabMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.72 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.92, 0.62), cabMat);
  cab.position.y = 0.46;
  const machine = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.36), steelMat);
  machine.position.set(-0.12, 1.13, 0);
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.05, 0.11, 12),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
  );
  mug.position.set(0.24, 0.98, 0.08);
  coffeeGroup.add(cab, machine, mug);
  coffeeGroup.visible = false;
  this.scene.add(coffeeGroup);
  this._decorGroups.coffee_bar = coffeeGroup;

  // 5) neon_sign: Glowing custom studio-name neon sign high on the back wall
  const signGroup = new THREE.Group();
  signGroup.position.set(0.6, 4.45, -3.5);
  this._neonSignCanvas = document.createElement("canvas");
  this._neonSignCanvas.width = 768;
  this._neonSignCanvas.height = 192;
  redrawNeonSignCanvas(this._neonSignCanvas, "アソベ印刷工房");
  this._neonSignTex = new THREE.CanvasTexture(this._neonSignCanvas);
  this._neonSignTex.colorSpace = THREE.SRGBColorSpace;
  const signBack = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.92, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
  );
  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(3.52, 0.86),
    new THREE.MeshBasicMaterial({ map: this._neonSignTex })
  );
  signFace.position.z = 0.045;
  const signGlow = new THREE.PointLight(0xf472b6, 1.35, 8, 1.6);
  signGlow.position.set(0, 0, 0.75);
  signGroup.add(signBack, signFace, signGlow);
  signGroup.visible = false;
  this.scene.add(signGroup);
  this._decorGroups.neon_sign = signGroup;

  // 6) vinyl_rig: Analog turntable & twin studio speakers
  const vinylGroup = new THREE.Group();
  vinylGroup.position.set(7.4, 0, -2.15);
  const consoleWood = new THREE.MeshStandardMaterial({ color: 0x7c4f2c, roughness: 0.65 });
  const darkSpeaker = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, metalness: 0.3 });
  const stand = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.55), consoleWood);
  stand.position.y = 0.425;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.44), darkSpeaker);
  deck.position.y = 0.9;
  const record = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.17, 0.015, 20),
    new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.2 })
  );
  record.position.set(-0.06, 0.96, 0);
  vinylGroup.add(stand, deck, record);
  for (const sx of [-0.88, 0.88]) {
    const spk = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.05, 0.38), darkSpeaker);
    spk.position.set(sx, 0.525, 0);
    const woofer = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 16), coneMat);
    woofer.rotation.x = Math.PI / 2;
    woofer.position.set(sx, 0.42, 0.195);
    const tweeter = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.02, 14), coneMat);
    tweeter.rotation.x = Math.PI / 2;
    tweeter.position.set(sx, 0.78, 0.195);
    vinylGroup.add(spk, woofer, tweeter);
  }
  vinylGroup.visible = false;
  this.scene.add(vinylGroup);
  this._decorGroups.vinyl_rig = vinylGroup;
}

export function applyStudioAppearance({ theme = "garage", enabledDecor = [], studioName = "" } = {}) {
  if (!this.roomFloor || !this.roomWall) return;
  const fMat = this.roomFloor.material;
  const wMat = this.roomWall.material;

  if (theme === "brick") {
    this.scene.background?.set?.(0x281c18);
    if (this.scene.fog?.color) this.scene.fog.color.set(0x281c18);
    fMat.map = null;
    fMat.color?.set?.(0x3a2e28);
    fMat.roughness = 0.86;
    wMat.map = this._themeTextures?.brickWall || null;
    wMat.color?.set?.(0xffffff);
    wMat.roughness = 0.92;
    if (this.roomKeyLight) {
      this.roomKeyLight.color?.set?.(0xffe2be);
      this.roomKeyLight.intensity = 1.48;
    }
  } else if (theme === "nordic") {
    this.scene.background?.set?.(0x3b485b);
    if (this.scene.fog?.color) this.scene.fog.color.set(0x3b485b);
    fMat.map = this._themeTextures?.nordicFloor || null;
    fMat.color?.set?.(0xffffff);
    fMat.roughness = 0.72;
    wMat.map = null;
    wMat.color?.set?.(0xeae6dc);
    wMat.roughness = 0.88;
    if (this.roomKeyLight) {
      this.roomKeyLight.color?.set?.(0xffffff);
      this.roomKeyLight.intensity = 1.55;
    }
  } else if (theme === "neon") {
    this.scene.background?.set?.(0x0f1422);
    if (this.scene.fog?.color) this.scene.fog.color.set(0x0f1422);
    fMat.map = null;
    fMat.color?.set?.(0x161d2b);
    fMat.roughness = 0.45;
    wMat.map = null;
    wMat.color?.set?.(0x1b2336);
    wMat.roughness = 0.78;
    if (this.roomKeyLight) {
      this.roomKeyLight.color?.set?.(0xdbeafe);
      this.roomKeyLight.intensity = 1.15;
    }
  } else {
    // garage (default)
    this.scene.background?.set?.(0x232936);
    if (this.scene.fog?.color) this.scene.fog.color.set(0x232936);
    fMat.map = null;
    fMat.color?.set?.(0x2e3443);
    fMat.roughness = 0.88;
    wMat.map = null;
    wMat.color?.set?.(0x3b4354);
    wMat.roughness = 0.92;
    if (this.roomKeyLight) {
      this.roomKeyLight.color?.set?.(0xfffaf2);
      this.roomKeyLight.intensity = 1.4;
    }
  }

  fMat.needsUpdate = true;
  wMat.needsUpdate = true;
  if (this._neonThemeGroup) this._neonThemeGroup.visible = theme === "neon";
  if (this._brickThemeGroup) this._brickThemeGroup.visible = theme === "brick";

  const activeSet = new Set(Array.isArray(enabledDecor) ? enabledDecor : []);
  if (this._decorGroups) {
    for (const [id, grp] of Object.entries(this._decorGroups)) {
      grp.visible = activeSet.has(id);
    }
  }

  if (studioName && this._neonSignCanvas && this._neonSignTex && this._lastNeonLabel !== studioName) {
    this._lastNeonLabel = studioName;
    redrawNeonSignCanvas(this._neonSignCanvas, studioName);
    this._neonSignTex.needsUpdate = true;
  }

  // Trigger one render frame even if paused on the title screen so backdrop updates immediately
  this._hasRenderedInitialFrame = false;
}
