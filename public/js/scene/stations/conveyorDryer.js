/**
 * Industrial Tunnel Conveyor Dryer 3D Station & Switch Panel Renderer.
 * Extracted from scene.js to keep StudioScene modular.
 */
import * as THREE from "three";

export function buildConveyorDryer() {
  // Realistic SLK-CK1220 Industrial Conveyor Dryer (modeled after Image 1!) at x = 6.6, z = 0.25
  const group = new THREE.Group();
  group.position.set(6.6, 0, 0.25);

  const blueSteel = new THREE.MeshStandardMaterial({ color: 0x164e78, roughness: 0.36, metalness: 0.42 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.48, metalness: 0.6 });
  const whitePanel = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 });
  const latchMat = new THREE.MeshStandardMaterial({ color: 0x86a397, roughness: 0.4, metalness: 0.65 });

  // Woven black PTFE mesh belt texture
  const beltCanvas = this._makeCanvas(128);
  const bctx = beltCanvas.getContext("2d");
  bctx.fillStyle = "#18191e";
  bctx.fillRect(0, 0, 128, 128);
  bctx.strokeStyle = "rgba(255,255,255,0.08)";
  bctx.lineWidth = 2;
  for (let i = 0; i < 128; i += 8) {
    bctx.beginPath();
    bctx.moveTo(i, 0);
    bctx.lineTo(i, 128);
    bctx.moveTo(0, i);
    bctx.lineTo(128, i);
    bctx.stroke();
  }
  const beltTex = new THREE.CanvasTexture(beltCanvas);
  beltTex.wrapS = THREE.RepeatWrapping;
  beltTex.wrapT = THREE.RepeatWrapping;
  beltTex.repeat.set(4, 14);
  this.conveyorBeltTex = beltTex;
  const beltMat = new THREE.MeshStandardMaterial({ map: beltTex, roughness: 0.85 });

  // Wide flat steel-blue sheet-metal leg frames + horizontal cross-braces (SLK-CK1220 style)
  for (const lz of [-0.95, 0.85]) {
    for (const lx of [-0.66, 0.66]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.98, 0.22), blueSteel);
      leg.position.set(lx, 0.49, lz);
      leg.castShadow = true;
      group.add(leg);
    }
    const brace = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.24, 0.045), blueSteel);
    brace.position.set(0, 0.52, lz);
    group.add(brace);
  }

  // Long steel-blue conveyor rails (extending out front & back)
  for (const lx of [-0.67, 0.67]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 3.85), blueSteel);
    rail.position.set(lx, 1.03, 0.05);
    rail.castShadow = true;
    group.add(rail);
  }

  // Black mesh conveyor belt + front/rear steel rollers
  const belt = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.05, 3.82), beltMat);
  belt.position.set(0, 1.06, 0.05);
  belt.receiveShadow = true;
  group.add(belt);

  for (const rz of [-1.86, 1.96]) {
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.3, 16), darkSteel);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(0, 1.05, rz);
    group.add(roller);
  }

  // Hollow Blue Tunnel Oven Chamber (side walls + roof + adjustable entry/exit shutters)
  const chamberZ = -0.18;
  const chamberLen = 1.92;
  for (const lx of [-0.69, 0.69]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, chamberLen), blueSteel);
    sideWall.position.set(lx, 1.46, chamberZ);
    sideWall.castShadow = true;
    group.add(sideWall);

    // 2 Side Toggle Latches per side (matching SLK-CK1220!)
    for (const lz of [-0.55, 0.42]) {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.1), latchMat);
      latch.position.set(lx + (lx < 0 ? -0.045 : 0.045), 1.66, chamberZ + lz);
      group.add(latch);
    }
  }

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.09, chamberLen), blueSteel);
  roof.position.set(0, 1.82, chamberZ);
  roof.castShadow = true;
  group.add(roof);

  // Front & rear adjustable shutter gates leaving open tunnel mouth for the garment
  for (const sz of [chamberZ + chamberLen / 2, chamberZ - chamberLen / 2]) {
    const shutter = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.38, 0.05), blueSteel);
    shutter.position.set(0, 1.61, sz);
    group.add(shutter);
  }

  // Yellow heat warning triangle on front entry shutter
  const warn = new THREE.Mesh(
    new THREE.ConeGeometry(0.06, 0.1, 3),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
  );
  warn.rotation.y = Math.PI;
  warn.position.set(0, 1.46, chamberZ + chamberLen / 2 + 0.032);
  group.add(warn);

  // Warm internal infrared oven glow inside the tunnel
  this.conveyorGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff6b2b,
    transparent: true,
    opacity: 0.12,
  });
  const innerGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 1.6), this.conveyorGlowMat);
  innerGlow.rotation.x = Math.PI / 2;
  innerGlow.position.set(0, 1.74, chamberZ);
  group.add(innerGlow);

  // Top-Left White Digital Control Console (temperature & belt speed display + green LEDs!)
  const ctrlBox = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.24, 0.34), whitePanel);
  ctrlBox.position.set(-0.22, 1.98, chamberZ + 0.56);
  ctrlBox.castShadow = true;
  group.add(ctrlBox);

  const ctrlFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.16),
    new THREE.MeshBasicMaterial({ color: 0x1e293b })
  );
  ctrlFace.position.set(-0.22, 1.98, chamberZ + 0.735);
  group.add(ctrlFace);

  for (let i = 0; i < 4; i++) {
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.05, 0.015),
      new THREE.MeshBasicMaterial({ color: i < 3 ? 0x22c55e : 0xef4444 })
    );
    led.position.set(-0.4 + i * 0.11, 1.98, chamberZ + 0.742);
    group.add(led);
  }

  // Top-Rear Twin Black Circular Blower Fans (蝸牛型ブロワー2基)
  for (const bx of [-0.24, 0.26]) {
    const blower = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.22, 20), darkSteel);
    blower.rotation.z = Math.PI / 2;
    blower.position.set(bx, 2.08, chamberZ - 0.32);
    blower.castShadow = true;
    group.add(blower);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.25, 14), whitePanel);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(bx, 2.08, chamberZ - 0.32);
    group.add(hub);
  }
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 16), darkSteel);
  exhaust.position.set(0.26, 2.18, chamberZ - 0.58);
  group.add(exhaust);

  // 3 Side Switches on the +X side wall (facing camera): Left = コンベア起動, Center = 主電源, Right = 加熱
  const swBezel = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.48, 1.16),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.65 })
  );
  swBezel.position.set(0.742, 1.32, chamberZ);
  group.add(swBezel);

  const swPanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.44, 1.12),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.3 })
  );
  swPanel.position.set(0.752, 1.32, chamberZ);
  group.add(swPanel);

  // Self-lit high-contrast faceplate showing clear Japanese labels & live next-step cues even without the guide!
  this.conveyorPanelCanvas = document.createElement("canvas");
  this.conveyorPanelCanvas.width = 560;
  this.conveyorPanelCanvas.height = 220;
  this.conveyorPanelTex = new THREE.CanvasTexture(this.conveyorPanelCanvas);
  this.conveyorPanelTex.colorSpace = THREE.SRGBColorSpace;
  const swFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.42),
    new THREE.MeshBasicMaterial({ map: this.conveyorPanelTex })
  );
  swFace.rotation.y = Math.PI / 2;
  swFace.position.set(0.779, 1.32, chamberZ);
  group.add(swFace);

  // Facing +X wall from outside: Left is +Z (belt), Center is 0 (power), Right is -Z (heat)
  this.conveyorSwitchMeshes = {};
  this.conveyorSwitchState = { power: false, belt: false, heat: false };
  const swDefs = [
    { key: "belt", z: 0.33, offCol: 0x166534, onCol: 0x22c55e, haloCol: 0x4ade80, icon: "▶", sub: "BELT" },
    { key: "power", z: 0.0, offCol: 0x991b1b, onCol: 0xef4444, haloCol: 0xfacc15, icon: "⏻", sub: "POWER" },
    { key: "heat", z: -0.33, offCol: 0x9a3412, onCol: 0xf97316, haloCol: 0xfb923c, icon: "🔥", sub: "HEAT" },
  ];
  for (const d of swDefs) {
    // Crisp self-lit button face texture (icon + ON/OFF label)
    const bCan = document.createElement("canvas");
    bCan.width = 128;
    bCan.height = 96;
    const bTex = new THREE.CanvasTexture(bCan);
    bTex.colorSpace = THREE.SRGBColorSpace;

    const mat = new THREE.MeshStandardMaterial({
      color: d.offCol,
      emissive: d.onCol,
      emissiveIntensity: 0.22,
      roughness: 0.28,
    });
    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.14, 0.22), mat);
    btn.position.set(0.79, 1.32, chamberZ + d.z);
    btn.userData.conveyorSwitch = d.key;
    group.add(btn);

    // Button icon faceplate attached directly to +X front of button
    const iconPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.20, 0.125),
      new THREE.MeshBasicMaterial({ map: bTex, transparent: true })
    );
    iconPlane.rotation.y = Math.PI / 2;
    iconPlane.position.set(0.034, 0, 0);
    iconPlane.userData.conveyorSwitch = d.key;
    btn.add(iconPlane);

    // Pulsing luminous guide halo around the button to indicate which switch to press next!
    const haloMat = new THREE.MeshBasicMaterial({
      color: d.haloCol,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    });
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.115, 0.145, 4), haloMat);
    halo.rotation.y = Math.PI / 2;
    halo.rotation.x = Math.PI / 4;
    halo.scale.set(1.22, 0.85, 1);
    halo.position.set(0.782, 1.32, chamberZ + d.z);
    group.add(halo);

    this.conveyorSwitchMeshes[d.key] = {
      mesh: btn,
      iconPlane,
      mat,
      bCan,
      bTex,
      halo,
      haloMat,
      icon: d.icon,
      sub: d.sub,
      offCol: d.offCol,
      onCol: d.onCol,
    };
  }
  this.state.conveyorRunning = false;
  this.state.conveyorHeating = false;
  this._redrawConveyorSwitchPanel();

  // Printed Garment riding smoothly on the black mesh conveyor belt through the tunnel!
  this.conveyorGarment = new THREE.Mesh(
    new THREE.PlaneGeometry(0.96, 0.96),
    new THREE.MeshStandardMaterial({ map: this.garmentTexture, roughness: 0.88 })
  );
  this.conveyorGarment.rotation.x = -Math.PI / 2;
  this.conveyorGarment.position.set(0, 1.1, 1.32);
  this.conveyorGarment.visible = false;
  this.conveyorTrimGroup = new THREE.Group();
  this.conveyorTrimGroup.rotation.x = Math.PI / 2;
  this.conveyorTrimGroup.position.z = -0.008;
  this.conveyorGarment.add(this.conveyorTrimGroup);
  group.add(this.conveyorGarment);

  this.conveyorGroup = group;
  this.scene.add(group);
}

export function redrawConveyorSwitchPanel() {
  if (!this.conveyorPanelCanvas || !this.conveyorSwitchMeshes) return;
  const { power, belt, heat } = this.conveyorSwitchState || { power: false, belt: false, heat: false };

  const ctx = this.conveyorPanelCanvas.getContext("2d");
  const W = this.conveyorPanelCanvas.width;
  const H = this.conveyorPanelCanvas.height;

  ctx.fillStyle = "#162033";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  const cols = [
    { key: "belt", cx: W * 0.2, title: "コンベア", on: belt, next: power && !belt, accent: "#4ade80" },
    { key: "power", cx: W * 0.5, title: "主電源", on: power, next: !power, accent: "#facc15" },
    { key: "heat", cx: W * 0.8, title: "加熱", on: heat, next: power && !heat, accent: "#fb923c" },
  ];

  for (const c of cols) {
    // Top Japanese label (large, crisp, high-contrast)
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 30px 'Noto Sans JP', sans-serif";
    ctx.fillStyle = c.on ? c.accent : c.next ? "#fef08a" : "#e2e8f0";
    ctx.fillText(c.title, c.cx, 30);

    // Bottom status badge (clearly tells player which button to press next without guide!)
    const badgeW = 148;
    const badgeH = 34;
    const bx = c.cx - badgeW / 2;
    const by = H - 46;
    ctx.fillStyle = c.on ? "rgba(34,197,94,0.28)" : c.next ? "rgba(250,204,21,0.92)" : "rgba(51,65,85,0.85)";
    ctx.beginPath();
    ctx.roundRect(bx, by, badgeW, badgeH, 8);
    ctx.fill();

    ctx.font = "bold 20px 'Noto Sans JP', sans-serif";
    ctx.fillStyle = c.on ? "#86efac" : c.next ? "#111827" : "#94a3b8";
    const statusText = c.on
      ? "● ON"
      : c.key === "power"
        ? "① まず押す!"
        : power
          ? "② 押す!"
          : "主電源待ち";
    ctx.fillText(statusText, c.cx, by + badgeH / 2 + 1);
  }
  this.conveyorPanelTex.needsUpdate = true;

  // Redraw each 3D button's crisp icon/status face
  const flags = { power, belt, heat };
  for (const [key, item] of Object.entries(this.conveyorSwitchMeshes)) {
    const on = Boolean(flags[key]);
    const isNext = (key === "power" && !power) || (key !== "power" && power && !on);
    const bctx = item.bCan.getContext("2d");
    bctx.clearRect(0, 0, 128, 96);
    bctx.fillStyle = on ? "rgba(255,255,255,0.18)" : isNext ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.22)";
    bctx.fillRect(0, 0, 128, 96);
    bctx.strokeStyle = on ? "#ffffff" : isNext ? "#fef08a" : "rgba(255,255,255,0.35)";
    bctx.lineWidth = 6;
    bctx.strokeRect(4, 4, 120, 88);

    bctx.textAlign = "center";
    bctx.textBaseline = "middle";
    bctx.font = "bold 38px sans-serif";
    bctx.fillStyle = "#ffffff";
    bctx.fillText(item.icon, 64, 38);

    bctx.font = "bold 20px sans-serif";
    bctx.fillStyle = on ? "#fef9c3" : "#e2e8f0";
    bctx.fillText(on ? "ON" : "OFF", 64, 74);
    item.bTex.needsUpdate = true;
  }
}
