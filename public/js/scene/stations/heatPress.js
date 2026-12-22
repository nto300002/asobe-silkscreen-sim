/**
 * 3D Clamshell Heat Press Station Builder (independent module)
 * Modeled from user reference (Left = Closed, Right = Open)
 * Placed at x = 5.6, y = 0, z = 5.2 (clear of Stand Flash Dryer & Conveyor camera)
 */
import { createHeatPressCarryHands } from "../props/sprayHand.js";

export function createHeatPressStation(THREE, { garmentTexture, makeRectCanvas }) {
  const group = new THREE.Group();
  group.position.set(5.6, 0, 5.2);

  const matteBlack = new THREE.MeshStandardMaterial({ color: 0x16181f, roughness: 0.48, metalness: 0.42 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x222631, roughness: 0.42, metalness: 0.58 });
  const alumMat = new THREE.MeshStandardMaterial({ color: 0xd4d8e0, roughness: 0.25, metalness: 0.8 });
  const redPadMat = new THREE.MeshStandardMaterial({ color: 0xc93b2b, roughness: 0.72 });
  const rubberGripMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.85 });
  const tableWood = new THREE.MeshStandardMaterial({ color: 0x3b332b, roughness: 0.78 });

  // Dedicated worktable beneath the heat press (top surface y = 0.88)
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 1.55), tableWood);
  tableTop.position.set(0, 0.84, 0);
  tableTop.receiveShadow = true;
  group.add(tableTop);
  for (const [lx, lz] of [[-0.78, -0.68], [0.78, -0.68], [-0.78, 0.68], [0.78, 0.68]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.84, 0.07), darkSteel);
    leg.position.set(lx, 0.42, lz);
    group.add(leg);
  }

  // 1) Twin-rail black steel base + 4 silver L-brackets
  for (const sx of [-0.26, 0.26]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 1.08), matteBlack);
    rail.position.set(sx, 0.94, 0.02);
    rail.castShadow = true;
    group.add(rail);
  }
  const frontTieBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 14), matteBlack);
  frontTieBar.rotation.z = Math.PI / 2;
  frontTieBar.position.set(0, 0.93, 0.46);
  group.add(frontTieBar);

  for (const [bx, bz] of [[-0.36, -0.4], [0.36, -0.4], [-0.36, 0.42], [0.36, 0.42]]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.12), alumMat);
    bracket.position.set(bx, 0.91, bz);
    group.add(bracket);
  }

  // 2) Lower Platen Assembly: Aluminum base + vivid RED Silicone Pad
  const lowerPedestal = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.58), darkSteel);
  lowerPedestal.position.set(0, 1.04, 0.06);
  group.add(lowerPedestal);

  const lowerAlum = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.05, 0.92), alumMat);
  lowerAlum.position.set(0, 1.125, 0.08);
  lowerAlum.castShadow = true;
  group.add(lowerAlum);

  const redSiliconePad = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.032, 0.9), redPadMat);
  redSiliconePad.position.set(0, 1.166, 0.08);
  redSiliconePad.receiveShadow = true;
  group.add(redSiliconePad);

  // Printed garment + translucent release paper resting on the red silicone pad
  const heatPressGarment = new THREE.Mesh(
    new THREE.PlaneGeometry(0.84, 0.78),
    new THREE.MeshStandardMaterial({ map: garmentTexture, roughness: 0.86 })
  );
  heatPressGarment.rotation.x = -Math.PI / 2;
  heatPressGarment.position.set(0, 1.192, 0.08);
  heatPressGarment.visible = false;
  const hpTrimGroup = new THREE.Group();
  hpTrimGroup.rotation.x = Math.PI / 2;
  hpTrimGroup.position.z = -0.006;
  heatPressGarment.add(hpTrimGroup);
  heatPressGarment.userData.trimGroup = hpTrimGroup;
  group.add(heatPressGarment);

  const heatPressPaper = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.84),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.34,
      roughness: 0.25,
      side: THREE.DoubleSide,
    })
  );
  heatPressPaper.rotation.x = -Math.PI / 2;
  heatPressPaper.position.set(0, 1.196, 0.08);
  heatPressPaper.visible = false;
  group.add(heatPressPaper);

  // Glowing Circular Grab Handle on the front edge (+Z) of the PET film for pull-forward cold peel
  const peelHandleGroup = new THREE.Group();
  const peelRingMat = new THREE.MeshBasicMaterial({
    color: 0x4ade80,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
  });
  const peelOuterRing = new THREE.Mesh(new THREE.RingGeometry(0.058, 0.088, 28), peelRingMat);
  peelOuterRing.rotation.x = -Math.PI / 2;
  const peelCoreMat = new THREE.MeshBasicMaterial({
    color: 0xbbf7d0,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const peelCoreDot = new THREE.Mesh(new THREE.CircleGeometry(0.036, 22), peelCoreMat);
  peelCoreDot.rotation.x = -Math.PI / 2;
  peelCoreDot.position.y = 0.002;
  peelHandleGroup.add(peelOuterRing, peelCoreDot);
  // Placed at the camera-facing front-left corner (-X, +Z) of the PET film
  peelHandleGroup.position.set(-0.34, 1.21, 0.42);
  peelHandleGroup.visible = false;
  peelHandleGroup.userData = { ringMat: peelRingMat, coreMat: peelCoreMat };
  group.add(peelHandleGroup);

  // 2d) Glowing 3D pull-direction arrow extending from the peel circle toward the player camera (-X, +Z)
  const peelArrowGroup = new THREE.Group();
  const arrowCan = makeRectCanvas(256, 128);
  const actx = arrowCan.getContext("2d");
  actx.clearRect(0, 0, 256, 128);
  actx.fillStyle = "#4ade80";
  actx.strokeStyle = "#ffffff";
  actx.lineWidth = 7;
  actx.beginPath();
  actx.moveTo(240, 64);
  actx.lineTo(148, 16);
  actx.lineTo(148, 42);
  actx.lineTo(24, 42);
  actx.lineTo(24, 86);
  actx.lineTo(148, 86);
  actx.lineTo(148, 112);
  actx.closePath();
  actx.fill();
  actx.stroke();
  const arrowTex = new THREE.CanvasTexture(arrowCan);
  arrowTex.colorSpace = THREE.SRGBColorSpace;
  const peelArrowMat = new THREE.MeshBasicMaterial({
    map: arrowTex,
    transparent: true,
    opacity: 0.94,
    side: THREE.DoubleSide,
  });
  const peelArrowPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.17), peelArrowMat);
  peelArrowPlane.rotation.x = -Math.PI / 2;
  // Local +X points along pull direction (-0.58, 0, +0.54) -> rotate Y so +X aims toward (-0.58, +0.54)
  peelArrowGroup.rotation.y = Math.atan2(-0.54, -0.58);
  peelArrowGroup.add(peelArrowPlane);
  peelArrowGroup.position.set(-0.5, 1.225, 0.57);
  peelArrowGroup.visible = false;
  peelArrowGroup.userData = { baseX: -0.5, baseY: 1.225, baseZ: 0.57, mat: peelArrowMat };
  group.add(peelArrowGroup);

  // 3) Rear Hinge Column + Blue-Backlit Digital Console (165°C / 12s)
  const rearTower = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.24), matteBlack);
  rearTower.position.set(0, 1.2, -0.44);
  rearTower.castShadow = true;
  group.add(rearTower);

  const consoleHead = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.2), darkSteel);
  consoleHead.position.set(0, 1.48, -0.46);
  consoleHead.rotation.x = 0.25;
  group.add(consoleHead);

  const lcdCan = makeRectCanvas(256, 128);
  const lctx = lcdCan.getContext("2d");
  lctx.fillStyle = "#1d4ed8";
  lctx.fillRect(0, 0, 256, 128);
  lctx.strokeStyle = "#93c5fd";
  lctx.lineWidth = 6;
  lctx.strokeRect(4, 4, 248, 120);
  lctx.fillStyle = "#e0f2fe";
  lctx.font = "900 44px monospace";
  lctx.textAlign = "center";
  lctx.fillText("165°C", 128, 56);
  lctx.font = "700 30px monospace";
  lctx.fillText("12s  OK", 128, 102);
  const lcdScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.11),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(lcdCan) })
  );
  lcdScreen.position.set(0, 1.5, -0.355);
  lcdScreen.rotation.x = -0.32;
  group.add(lcdScreen);

  // 4) Clamshell Pivot (rotation.x = 0 -> CLOSED; -0.86 -> OPEN)
  const heatPressPivot = new THREE.Group();
  heatPressPivot.position.set(0, 1.24, -0.4);
  heatPressPivot.rotation.x = -0.86;

  const upperPlaten = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.14, 0.94), matteBlack);
  upperPlaten.position.set(0, 0.02, 0.48);
  upperPlaten.castShadow = true;
  heatPressPivot.add(upperPlaten);

  // Yellow CAUTION sticker on front-right of upper platen
  const cautCan = makeRectCanvas(256, 96);
  const cctx = cautCan.getContext("2d");
  cctx.fillStyle = "#facc15";
  cctx.fillRect(0, 0, 256, 96);
  cctx.strokeStyle = "#111827";
  cctx.lineWidth = 8;
  cctx.strokeRect(4, 4, 248, 88);
  cctx.fillStyle = "#111827";
  cctx.font = "900 42px sans-serif";
  cctx.textAlign = "center";
  cctx.textBaseline = "middle";
  cctx.fillText("CAUTION", 128, 50);
  const cautSticker = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.11),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cautCan) })
  );
  cautSticker.position.set(0.32, 0.02, 0.955);
  heatPressPivot.add(cautSticker);

  const centerPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.18, 16), darkSteel);
  centerPost.position.set(0, 0.18, 0.48);
  heatPressPivot.add(centerPost);

  for (const sx of [-0.14, 0.14]) {
    const armTop = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.055, 1.24), matteBlack);
    armTop.position.set(sx, 0.3, 0.56);
    armTop.rotation.x = 0.08;
    armTop.castShadow = true;
    heatPressPivot.add(armTop);

    const armBot = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.045, 1.18), darkSteel);
    armBot.position.set(sx, 0.19, 0.54);
    armBot.rotation.x = -0.06;
    heatPressPivot.add(armBot);
  }
  const gripBar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.34, 16), rubberGripMat);
  gripBar.rotation.z = Math.PI / 2;
  gripBar.position.set(0, 0.24, 1.18);
  gripBar.userData.heatPressPart = "lever";
  heatPressPivot.add(gripBar);

  // Vivid amber highlight collar on the lever grip so player immediately sees where to grab & pull down
  const leverGlowMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.72,
  });
  const leverGlowRing = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.36, 16, 1, true), leverGlowMat);
  leverGlowRing.rotation.z = Math.PI / 2;
  leverGlowRing.position.set(0, 0.24, 1.18);
  leverGlowRing.userData.heatPressPart = "lever";
  leverGlowRing.visible = false;
  heatPressPivot.add(leverGlowRing);

  // Invisible larger hit target around lever grip for easy dragging
  const leverHitBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.32, 0.42),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  leverHitBox.position.set(0, 0.24, 1.12);
  leverHitBox.userData.heatPressPart = "lever";
  heatPressPivot.add(leverHitBox);
  group.add(heatPressPivot);

  // 4b) Hand-carried garment assembly (slides onto red silicone pad before pressing)
  const heatPressCarryGroup = new THREE.Group();
  const carryCloth = new THREE.Mesh(
    new THREE.PlaneGeometry(0.84, 0.78),
    new THREE.MeshStandardMaterial({ map: garmentTexture, roughness: 0.86, side: THREE.DoubleSide })
  );
  carryCloth.rotation.x = -Math.PI / 2;
  carryCloth.userData.heatPressPart = "carry";
  heatPressCarryGroup.add(carryCloth);

  // Anatomically sculpted artisan hands carrying the printed garment onto the silicone pad
  heatPressCarryGroup.add(createHeatPressCarryHands());
  heatPressCarryGroup.position.set(-0.76, 1.38, 0.74);
  heatPressCarryGroup.visible = false;
  group.add(heatPressCarryGroup);

  // 5) Rising steam particles
  const heatPressSteam = new THREE.Group();
  heatPressSteam.position.set(0, 1.25, 0.08);
  const steamMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.48 });
  const heatPressSteamPuffs = [];
  for (let i = 0; i < 8; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.07 + (i % 3) * 0.02, 10, 8), steamMat.clone());
    puff.position.set(((i % 4) - 1.5) * 0.22, (i % 3) * 0.08, (Math.floor(i / 4) - 0.5) * 0.24);
    puff.userData.phase = i * 0.19;
    heatPressSteam.add(puff);
    heatPressSteamPuffs.push(puff);
  }
  heatPressSteam.visible = false;
  group.add(heatPressSteam);

  const heatPressLight = new THREE.PointLight(0xff7a2f, 0, 4.5);
  heatPressLight.position.set(0, 1.32, 0.08);
  group.add(heatPressLight);

  return {
    heatPressGroup: group,
    heatPressGarment,
    heatPressPaper,
    heatPressPeelHandle: peelHandleGroup,
    heatPressPeelArrow: peelArrowGroup,
    heatPressPivot,
    heatPressCarryGroup,
    heatPressLeverGlow: leverGlowRing,
    heatPressSteam,
    heatPressSteamPuffs,
    heatPressLight,
    heatPressState: { closed: false, pressing: false, steam: false, carryProgress: null, leverProgress: null },
  };
}
