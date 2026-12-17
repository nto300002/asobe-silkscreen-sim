import * as THREE from "three";
import { createHeatPressStation } from "./scene/stations/heatPress.js";
import { createFlatTShirtGroup, createShowcaseGarmentGroup, disposeObject3D } from "./scene/garments/tshirtMesh.js";
import { createDressedTeeGroup } from "./scene/garmentDress.js";

const TEX_SIZE = 512;

/**
 * Reserved workshop floor zones to prevent 3D equipment & close-up cameras from ever overlapping:
 * - Back wall row (z ≈ -1.35): PC Desk (-5.4), Exposure Table (-2.6), Wash/Film Table (+0.3), Drying Rack (+4.6, z=-2.1)
 * - Rotary Press center: (2.4, 0, 1.25) -> Front Platen at (2.4, 1.32, 2.4)
 * - Ink Prep Side (LEFT of press): local (-1.26, 1.24, 0.95) -> world (1.14, 1.24, 2.20)
 * - Stand Flash Dryer (RIGHT of press): parks at x=5.45, z=2.4; rolls to x=3.18 only in dry_flash
 * - Conveyor Dryer (far right): (6.6, 0, 0.25)
 */
const INK_JAR_LOCAL = { x: -1.26, y: 1.24, z: 0.95 };
const FLASH_DRYER_PARK_X = 5.45;
const FLASH_DRYER_ACTIVE_X = 3.18;

/**
 * 3D Silkscreen Workshop powered by Three.js
 * Modeled after the user's real studio equipment:
 * - Wet rag & water bucket station (no water-jet booth)
 * - PAT-series 4-station rotary press (orange arms, black column, white platens with black center line, clamp arms)
 * - Spray adhesive can & carpenter's square (曲尺/差金)
 * - 3 Dryers: Hand Dryer (water-based), Blue Conveyor Dryer (oil + standard), Black Stand Flash Dryer (oil + thick)
 */
export class StudioScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    // Brighter studio slate background so dark equipment (flash dryer, black lids, UV box) never blends into pitch black
    this.scene.background = new THREE.Color(0x232936);
    this.scene.fog = new THREE.Fog(0x232936, 18, 42);

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 100);
    this.camera.position.set(0.8, 4.6, 8.8);
    this.camTarget = new THREE.Vector3(0.8, 1.45, 0.6);
    this.desiredCamPos = new THREE.Vector3(0.8, 4.6, 8.8);
    this.desiredCamTarget = new THREE.Vector3(0.8, 1.45, 0.6);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    // Dynamic canvases for real-time 3D textures
    this.filmCanvas = this._makeCanvas(TEX_SIZE);
    this.filmTexture = new THREE.CanvasTexture(this.filmCanvas);
    this.filmTexture.colorSpace = THREE.SRGBColorSpace;

    this.meshCanvas = this._makeCanvas(TEX_SIZE);
    this.meshTexture = new THREE.CanvasTexture(this.meshCanvas);
    this.meshTexture.colorSpace = THREE.SRGBColorSpace;

    this.garmentCanvas = this._makeCanvas(TEX_SIZE);
    this.garmentTexture = new THREE.CanvasTexture(this.garmentCanvas);
    this.garmentTexture.colorSpace = THREE.SRGBColorSpace;

    this.platenCanvas = this._makeCanvas(TEX_SIZE);
    this.platenGlueBuffer = this._makeCanvas(TEX_SIZE);
    this.platenTexture = new THREE.CanvasTexture(this.platenCanvas);
    this.platenTexture.colorSpace = THREE.SRGBColorSpace;

    this.topEdgeCanvas = this._makeRectCanvas(512, 64);
    this.topEdgeTexture = new THREE.CanvasTexture(this.topEdgeCanvas);
    this.topEdgeTexture.colorSpace = THREE.SRGBColorSpace;

    this.bottomEdgeCanvas = this._makeRectCanvas(512, 64);
    this.bottomEdgeTexture = new THREE.CanvasTexture(this.bottomEdgeCanvas);
    this.bottomEdgeTexture.colorSpace = THREE.SRGBColorSpace;

    this.mountFilmCanvas = this._makeCanvas(TEX_SIZE);
    this.mountFilmTexture = new THREE.CanvasTexture(this.mountFilmCanvas);
    this.mountFilmTexture.colorSpace = THREE.SRGBColorSpace;

    this.state = {
      station: "overview",
      uvIntensity: 0,
      lidClosed: false,
      armDown: false,
      armAngle: -0.95,
      squeegeePos: 0,
      ragRubbing: false,
      ragTime: 0,
      sprayMistActive: false,
      inkColor: "#1d3557",
      garmentColor: "#f3efe6",
      garmentType: "tote",
      garmentOnPlaten: false,
      showSquare: false,
      screenOnRack: false,
      jarClosed: false,
      dryerMode: null, // null | 'hairdryer' | 'conveyor' | 'flash'
      dryerProgress: 0,
      garmentOffsetX: 0,
      garmentOffsetY: 0,
      screenOffsetX: 0,
      screenOffsetY: 0,
      showInkBead: false,
      inkBeadAmount: 1,
    };

    this._buildLights();
    this._buildRoom();
    this._buildDeskStation();
    this._buildExposureStation();
    this._buildRagWashStation();
    this._buildRotaryPressStation();
    this._buildConveyorDryer();
    this._buildStandFlashDryer();
    this._buildHeatPressStation();
    this._buildDryingRack();
    this._buildActiveScreen();
    this._buildPackingStation();
    this._buildShowcase();

    this.resetPlatenTexture(0);
    this.resetMeshTexture("raw");
    this.resetGarmentTexture("#f3efe6");

    window.addEventListener("resize", () => this.onResize());
    this._animate();
  }

  _makeCanvas(size) {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    return c;
  }

  _makeRectCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  _buildLights() {
    const hemi = new THREE.HemisphereLight(0xfff8ee, 0x3b4459, 1.05);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff3e0, 1.35);
    key.position.set(5, 10, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 28;
    key.shadow.camera.left = -11;
    key.shadow.camera.right = 11;
    key.shadow.camera.top = 9;
    key.shadow.camera.bottom = -9;
    this.scene.add(key);

    // Stronger cool rim / back-edge light so black & dark-metal equipment gets crisp silhouettes
    const rim = new THREE.DirectionalLight(0xbfd8ff, 0.85);
    rim.position.set(-7, 6, -5);
    this.scene.add(rim);

    // Dedicated warm-white fill light over the Drying Rack & Cleanup Tidy station (x=4.6, z=-2.1)
    const rackFill = new THREE.PointLight(0xfff6e8, 2.2, 7.5, 1.4);
    rackFill.position.set(4.6, 3.15, -0.8);
    this.scene.add(rackFill);

    // Subtle front-right fill light so dark flash dryer & conveyor dryer sides stay clearly legible
    const dryerFill = new THREE.PointLight(0xe2efff, 1.4, 9, 1.5);
    dryerFill.position.set(5.8, 3.2, 3.8);
    this.scene.add(dryerFill);

    this.uvLight = new THREE.PointLight(0x8b5cf6, 0, 7, 1.5);
    this.uvLight.position.set(-2.6, 1.6, -1.3);
    this.scene.add(this.uvLight);

    this.flashHeatLight = new THREE.PointLight(0xff5a1f, 0, 6, 1.5);
    this.flashHeatLight.position.set(2.4, 1.82, 2.4);
    this.scene.add(this.flashHeatLight);

    this.dryerHeatLight = new THREE.PointLight(0xff8c42, 0, 5, 1.6);
    this.dryerHeatLight.position.set(2.4, 2.2, 2.35);
    this.scene.add(this.dryerHeatLight);

    this.showcaseLight = new THREE.PointLight(0xfff0d4, 1.3, 8, 1.4);
    this.showcaseLight.position.set(-1.5, 4.2, 5.5);
    this.scene.add(this.showcaseLight);
  }

  _buildRoom() {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 28),
      new THREE.MeshStandardMaterial({ color: 0x2e3443, roughness: 0.88, metalness: 0.05 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 12),
      new THREE.MeshStandardMaterial({ color: 0x3b4354, roughness: 0.92 })
    );
    wall.position.set(1, 6, -3.6);
    wall.receiveShadow = true;
    this.scene.add(wall);

    // Back wooden workbench (for lightbox, UV box, and rag-wash area)
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x8b6240, roughness: 0.72 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x20232b, roughness: 0.6, metalness: 0.4 });

    const benchTop = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.14, 2.2), benchMat);
    benchTop.position.set(-2.2, 1.0, -1.4);
    benchTop.castShadow = true;
    benchTop.receiveShadow = true;
    this.scene.add(benchTop);

    for (const lx of [-6.6, -2.2, 2.2]) {
      for (const lz of [-2.35, -0.45]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), legMat);
        leg.position.set(lx, 0.5, lz);
        leg.castShadow = true;
        this.scene.add(leg);
      }
    }

    // Ink jar shelf on the back wall
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 0.45), benchMat);
    shelf.position.set(2.4, 2.8, -3.3);
    this.scene.add(shelf);

    const jarColors = [0x1d3557, 0xc1121f, 0xe76f51, 0x2a9d8f, 0x14161a, 0xf8f9fa];
    jarColors.forEach((col, i) => {
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.28, 16),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.35 })
      );
      jar.position.set(0.8 + i * 0.62, 2.98, -3.3);
      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.15, 0.06, 16),
        new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.5 })
      );
      lid.position.y = 0.16;
      jar.add(lid);
      this.scene.add(jar);
    });
  }

  _buildDeskStation() {
    // 3D PC Workstation + Lightbox at x = -5.4, z = -1.35
    const group = new THREE.Group();
    group.position.set(-5.4, 1.08, -1.35);

    const chassisMat = new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.45, metalness: 0.4 });
    const standMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.65 });

    // Monitor stand & base
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.44), standMat);
    base.position.set(0, 0.02, -0.42);
    group.add(base);

    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.08), standMat);
    neck.position.set(0, 0.28, -0.5);
    group.add(neck);

    // Wide PC Monitor bezel
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(1.96, 1.24, 0.08), chassisMat);
    bezel.position.set(0, 0.88, -0.42);
    bezel.castShadow = true;
    group.add(bezel);

    // Dark Photoshop-style monitor backdrop
    const monitorBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.84, 1.12),
      new THREE.MeshBasicMaterial({ color: 0x1e222b })
    );
    monitorBg.position.set(0, 0.88, -0.376);
    group.add(monitorBg);

    // Clickable design artboard displayed on the 3D PC screen!
    this.pcScreenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.98, 0.98),
      new THREE.MeshBasicMaterial({
        map: this.filmTexture,
        color: 0xffffff,
      })
    );
    this.pcScreenMesh.position.set(0, 0.88, -0.372);
    group.add(this.pcScreenMesh);

    // Keyboard & Mouse in front of monitor
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.035, 0.32), chassisMat);
    kb.position.set(-0.1, 0.02, 0.22);
    group.add(kb);

    const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.22), chassisMat);
    mouse.position.set(0.64, 0.02, 0.24);
    group.add(mouse);

    // Small lightbox tray to the right of keyboard for printed film preview
    this.filmMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.8, 0.8),
      new THREE.MeshBasicMaterial({
        map: this.filmTexture,
        transparent: true,
        side: THREE.DoubleSide,
      })
    );
    this.filmMesh.rotation.x = -Math.PI / 2;
    this.filmMesh.position.set(0, 0.045, 0.72);
    group.add(this.filmMesh);

    this.scene.add(group);
  }

  _buildExposureStation() {
    // UV Exposure unit at x = -2.6, z = -1.35
    const group = new THREE.Group();
    group.position.set(-2.6, 1.08, -1.35);

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.34, 1.85),
      new THREE.MeshStandardMaterial({ color: 0x262936, roughness: 0.5, metalness: 0.35 })
    );
    base.position.y = 0.17;
    base.castShadow = true;
    group.add(base);

    this.uvGlassMat = new THREE.MeshStandardMaterial({
      color: 0x4c1d95,
      emissive: 0x7c3aed,
      emissiveIntensity: 0.12,
      roughness: 0.15,
    });
    const uvGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 1.5), this.uvGlassMat);
    uvGlass.rotation.x = -Math.PI / 2;
    uvGlass.position.y = 0.345;
    group.add(uvGlass);

    // Vivid upward UV light beam sheets around the UV glass bed (shown while UV light is ON!)
    this.uvRaysGroup = new THREE.Group();
    this.uvRayMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const rayFront = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 0.52), this.uvRayMat);
    rayFront.position.set(0, 0.6, 0.78);
    const rayBack = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 0.52), this.uvRayMat);
    rayBack.position.set(0, 0.6, -0.78);
    const rayLeft = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.52), this.uvRayMat);
    rayLeft.rotation.y = Math.PI / 2;
    rayLeft.position.set(-0.96, 0.6, 0);
    const rayRight = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.52), this.uvRayMat);
    rayRight.rotation.y = Math.PI / 2;
    rayRight.position.set(0.96, 0.6, 0);
    this.uvRaysGroup.add(rayFront, rayBack, rayLeft, rayRight);
    this.uvRaysGroup.visible = false;
    group.add(this.uvRaysGroup);

    // Back-Right 3D UV Exposure Switch (positioned at x=1.30, z=-0.18 — 100% clear of the open lid!)
    this.uvSwitchGroup = new THREE.Group();
    this.uvSwitchGroup.position.set(1.3, 0.36, -0.18);
    const swHousing = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.14, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 })
    );
    swHousing.userData.uvSwitch = true;
    this.uvSwitchBtnMat = new THREE.MeshStandardMaterial({
      color: 0x7c3aed,
      emissive: 0xa855f7,
      emissiveIntensity: 0.7,
      roughness: 0.25,
    });
    this.uvSwitchBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.08, 0.07, 20), this.uvSwitchBtnMat);
    this.uvSwitchBtn.position.set(0, 0.09, 0.02);
    this.uvSwitchBtn.userData.uvSwitch = true;

    // Self-lit "⚡ UV露光SW" label mounted clearly above & behind button (zero lid clipping!)
    const uvLblCan = document.createElement("canvas");
    uvLblCan.width = 240;
    uvLblCan.height = 80;
    const ulCtx = uvLblCan.getContext("2d");
    ulCtx.fillStyle = "#1e1b4b";
    ulCtx.fillRect(0, 0, 240, 80);
    ulCtx.strokeStyle = "#c084fc";
    ulCtx.lineWidth = 6;
    ulCtx.strokeRect(4, 4, 232, 72);
    ulCtx.fillStyle = "#ffffff";
    ulCtx.font = "bold 28px 'Noto Sans JP', sans-serif";
    ulCtx.textAlign = "center";
    ulCtx.textBaseline = "middle";
    ulCtx.fillText("⚡ UV露光SW", 120, 42);
    const uvLblTex = new THREE.CanvasTexture(uvLblCan);
    uvLblTex.colorSpace = THREE.SRGBColorSpace;
    const uvLblPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.14),
      new THREE.MeshBasicMaterial({ map: uvLblTex })
    );
    uvLblPlate.position.set(0, 0.22, -0.06);
    uvLblPlate.rotation.x = -0.35;
    uvLblPlate.userData.uvSwitch = true;

    this.uvSwitchHaloMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
    });
    const uvSwitchHalo = new THREE.Mesh(new THREE.RingGeometry(0.095, 0.125, 24), this.uvSwitchHaloMat);
    uvSwitchHalo.rotation.x = -Math.PI / 2;
    uvSwitchHalo.position.set(0, 0.075, 0.02);
    this.uvSwitchGroup.add(swHousing, this.uvSwitchBtn, uvLblPlate, uvSwitchHalo);
    group.add(this.uvSwitchGroup);

    // Front-Right 3D 92-Second Digital Timer (mounted cleanly on angled front face — zero clipping!)
    this.uvTimerCanvas = document.createElement("canvas");
    this.uvTimerCanvas.width = 256;
    this.uvTimerCanvas.height = 108;
    this.uvTimerTex = new THREE.CanvasTexture(this.uvTimerCanvas);
    this.uvTimerTex.colorSpace = THREE.SRGBColorSpace;
    const timerGroup = new THREE.Group();
    timerGroup.position.set(0.76, 0.42, 0.92);
    timerGroup.rotation.x = -0.52;
    const timerBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.22, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 })
    );
    const timerFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 0.2),
      new THREE.MeshBasicMaterial({ map: this.uvTimerTex })
    );
    timerFace.position.z = 0.043;
    timerGroup.add(timerBox, timerFace);
    group.add(timerGroup);
    this.updateUVTimerDisplay(88.0, false);

    this.exposureLidPivot = new THREE.Group();
    this.exposureLidPivot.position.set(0, 0.35, -0.9);
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.08, 1.85),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.35 })
    );
    lid.position.set(0, 0.04, 0.9);
    this.exposureLidPivot.add(lid);
    this.exposureLidPivot.rotation.x = -1.35;
    group.add(this.exposureLidPivot);

    // Shared identical geometry for both Sponge & Iron Weight Plate (differing ONLY in texture/material!)
    const padGeo = new THREE.BoxGeometry(1.28, 0.045, 1.28);

    // Procedural porous black foam sponge texture
    const spongeCan = document.createElement("canvas");
    spongeCan.width = 256;
    spongeCan.height = 256;
    const spCtx = spongeCan.getContext("2d");
    spCtx.fillStyle = "#262b33";
    spCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      const px = Math.random() * 256;
      const py = Math.random() * 256;
      const r = 0.7 + Math.random() * 1.9;
      spCtx.fillStyle = i % 3 === 0 ? "rgba(12,15,20,0.72)" : "rgba(68,76,90,0.45)";
      spCtx.beginPath();
      spCtx.arc(px, py, r, 0, Math.PI * 2);
      spCtx.fill();
    }
    const spongeTex = new THREE.CanvasTexture(spongeCan);
    spongeTex.colorSpace = THREE.SRGBColorSpace;
    spongeTex.wrapS = THREE.RepeatWrapping;
    spongeTex.wrapT = THREE.RepeatWrapping;
    spongeTex.repeat.set(2, 2);

    // Procedural brushed iron/steel plate texture
    const ironCan = document.createElement("canvas");
    ironCan.width = 256;
    ironCan.height = 256;
    const irCtx = ironCan.getContext("2d");
    irCtx.fillStyle = "#7c8ea3";
    irCtx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) {
      irCtx.fillStyle = y % 4 === 0 ? "rgba(226,232,240,0.16)" : "rgba(30,41,59,0.18)";
      irCtx.fillRect(0, y, 256, 1);
    }
    irCtx.strokeStyle = "rgba(15,23,42,0.35)";
    irCtx.lineWidth = 6;
    irCtx.strokeRect(3, 3, 250, 250);
    const ironTex = new THREE.CanvasTexture(ironCan);
    ironTex.colorSpace = THREE.SRGBColorSpace;

    // Helper: crisp visible border frame around sponge & iron plate (white default -> green on hover!)
    const makePadOutline = (weightKey) => {
      const outlineGroup = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const w = 1.29;
      const d = 1.29;
      const t = 0.024;
      const y = 0.024;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(w + t, 0.012, t), mat);
      topBar.position.set(0, y, -d / 2);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(w + t, 0.012, t), mat);
      botBar.position.set(0, y, d / 2);
      const leftBar = new THREE.Mesh(new THREE.BoxGeometry(t, 0.012, d + t), mat);
      leftBar.position.set(-w / 2, y, 0);
      const rightBar = new THREE.Mesh(new THREE.BoxGeometry(t, 0.012, d + t), mat);
      rightBar.position.set(w / 2, y, 0);
      [topBar, botBar, leftBar, rightBar].forEach((m) => {
        m.userData.weightKey = weightKey;
        outlineGroup.add(m);
      });
      return { group: outlineGroup, mat };
    };

    // 1) Black Foam Sponge Pad (スポンジ) — identical dimensions to iron weight plate, porous foam texture
    this.expSponge = new THREE.Mesh(
      padGeo,
      new THREE.MeshStandardMaterial({ map: spongeTex, roughness: 0.96, metalness: 0.02 })
    );
    this.expSponge.castShadow = true;
    this.expSponge.userData.weightKey = "sponge";
    const spongeOutline = makePadOutline("sponge");
    this.expSponge.add(spongeOutline.group);
    group.add(this.expSponge);

    // 2) Heavy Iron Weight Plate (おもりの鉄板) — identical dimensions to sponge, brushed metal texture
    this.expIronPlate = new THREE.Mesh(
      padGeo,
      new THREE.MeshStandardMaterial({ map: ironTex, roughness: 0.32, metalness: 0.84 })
    );
    this.expIronPlate.castShadow = true;
    this.expIronPlate.userData.weightKey = "ironPlate";
    const ironOutline = makePadOutline("ironPlate");
    this.expIronPlate.add(ironOutline.group);
    group.add(this.expIronPlate);

    this.expWeightOutlines = {
      sponge: spongeOutline,
      ironPlate: ironOutline,
    };

    // 3) Water-filled Poly Tank (水の入ったポリタンク) — stored under the desk
    this.expWaterTank = new THREE.Group();
    const tankShell = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.58, 0.44),
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        transparent: true,
        opacity: 0.78,
        roughness: 0.3,
      })
    );
    tankShell.castShadow = true;
    tankShell.userData.weightKey = "waterTank";
    const tankWater = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.44, 0.38),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.65,
        roughness: 0.15,
      })
    );
    tankWater.position.y = -0.05;
    tankWater.userData.weightKey = "waterTank";
    const tankCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.08, 16),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4 })
    );
    tankCap.position.set(0.18, 0.32, 0);
    const tankHandle = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.06, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 })
    );
    tankHandle.position.set(-0.1, 0.32, 0);
    this.expWaterTank.add(tankShell, tankWater, tankCap, tankHandle);
    group.add(this.expWaterTank);

    // Under-desk storage positions vs. stacked-on-screen target positions (local to group at y=1.08)
    this.expWeightConfigs = {
      sponge: {
        obj: this.expSponge,
        under: new THREE.Vector3(-0.75, -0.98, 0.65),
        top: new THREE.Vector3(0, 0.463, 0),
        placed: false,
        progress: 0,
      },
      ironPlate: {
        obj: this.expIronPlate,
        under: new THREE.Vector3(0.0, -1.02, 0.72),
        top: new THREE.Vector3(0, 0.508, 0),
        placed: false,
        progress: 0,
      },
      waterTank: {
        obj: this.expWaterTank,
        under: new THREE.Vector3(0.85, -0.78, 0.68),
        top: new THREE.Vector3(0, 0.821, 0),
        placed: false,
        progress: 0,
      },
    };
    this.setExposureWeights({ sponge: false, ironPlate: false, waterTank: false }, true);

    this.scene.add(group);
  }

  setExposureWeights({ sponge = false, ironPlate = false, waterTank = false }, immediate = false) {
    if (!this.expWeightConfigs) return;
    const flags = { sponge, ironPlate, waterTank };
    for (const key of Object.keys(this.expWeightConfigs)) {
      const cfg = this.expWeightConfigs[key];
      cfg.placed = Boolean(flags[key]);
      if (immediate) {
        cfg.progress = cfg.placed ? 1 : 0;
        cfg.obj.position.copy(cfg.placed ? cfg.top : cfg.under);
      }
    }
    this.setHoveredExposureWeight(null);
  }

  setHoveredExposureWeight(key) {
    if (!this.expWeightOutlines || !this.expWeightConfigs) return;
    for (const [k, item] of Object.entries(this.expWeightOutlines)) {
      const placed = Boolean(this.expWeightConfigs[k]?.placed);
      item.group.visible = !placed;
      item.mat.color.set(k === key && !placed ? 0x22c55e : 0xffffff);
    }
    this.canvas.style.cursor =
      key && !this.expWeightConfigs[key]?.placed ? "pointer" : "";
  }

  raycastExposureWeight(clientX, clientY) {
    if (!this.expWeightConfigs) return null;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(
      [this.expSponge, this.expIronPlate, this.expWaterTank],
      true
    );
    if (hits.length > 0 && hits[0].object.userData.weightKey) {
      return hits[0].object.userData.weightKey;
    }
    return null;
  }

  raycastUVSwitch(clientX, clientY) {
    if (!this.uvSwitchGroup) return false;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.uvSwitchGroup.children, true);
    return hits.length > 0;
  }

  updateUVTimerDisplay(sec = 88.0, running = false) {
    if (!this.uvTimerCanvas) return;
    const ctx = this.uvTimerCanvas.getContext("2d");
    const W = this.uvTimerCanvas.width;
    const H = this.uvTimerCanvas.height;
    const inSweet = Math.abs(sec - 92.0) <= 0.6;
    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = inSweet ? "#22c55e" : running ? "#a855f7" : "#64748b";
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, W - 8, H - 8);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "bold 18px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("TIMER 92s", 16, 12);

    ctx.fillStyle = inSweet ? "#4ade80" : running ? "#e9d5ff" : "#ffffff";
    ctx.font = "bold 48px ui-monospace, monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText(`${sec.toFixed(1)}s`, W - 16, H - 10);
    this.uvTimerTex.needsUpdate = true;
  }

  _buildRagWashStation() {
    // Flat wet-rag rubbing mat + water bucket (for studios without water jet!) at x = 0.3, z = -1.35
    const group = new THREE.Group();
    group.position.set(0.3, 1.08, -1.35);

    // Waterproof rubber work mat
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.04, 1.85),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 })
    );
    mat.position.y = 0.02;
    group.add(mat);

    // Water bucket beside the mat
    const bucketMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 });
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.44, 20), bucketMat);
    bucket.position.set(1.38, 0.22, -0.35);
    bucket.castShadow = true;
    group.add(bucket);

    const water = new THREE.Mesh(
      new THREE.CircleGeometry(0.25, 20),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.1, metalness: 0.2 })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(1.38, 0.4, -0.35);
    group.add(water);

    // 3D Folded Wet Rag (雑巾) that tracks user's rubbing on the screen!
    this.wetRag = new THREE.Group();
    const cloth = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.07, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.95 })
    );
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.365, 0.072, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.9 })
    );
    this.wetRag.add(cloth, stripe);
    this.wetRag.position.set(0, 0.24, 0);
    this.wetRag.visible = false;
    group.add(this.wetRag);

    // 3D Touch Hand for feeling damp spots on the developed plate (手で触れて湿り確認)
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.72 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    this.plateTouchHand = new THREE.Group();
    const tPalm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.2), skinMat);
    const tFingers = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.14), skinMat);
    tFingers.position.set(0, -0.005, -0.14);
    const tWrist = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.22, 12), skinMat);
    tWrist.position.set(0, 0.06, 0.18);
    tWrist.rotation.x = Math.PI / 2.2;
    const tArm = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.48, 12), sleeveMat);
    tArm.position.set(0, 0.14, 0.48);
    tArm.rotation.x = Math.PI / 2.2;
    this.plateTouchHand.add(tPalm, tFingers, tWrist, tArm);
    this.plateTouchHand.position.set(0, 0.18, 0);
    this.plateTouchHand.visible = false;
    group.add(this.plateTouchHand);

    // 3D Plate Hair Dryer (T-shaped Panasonic-style dryer + wavy wind ribbons from nozzle tip)
    const builtPlateDryer = this._createTShapedHairDryer({ withArm: false });
    this.plateDryer = builtPlateDryer.group;
    this.plateDryerWind = builtPlateDryer.windGroup;
    this.plateDryer.rotation.set(-0.52, 0.18, 0.44);
    this.plateDryer.position.set(0.36, 0.44, -0.04);
    this.plateDryer.visible = false;
    group.add(this.plateDryer);

    this.ragStationGroup = group;
    this.scene.add(group);
  }

  _createWindRibbonTexture() {
    if (this._windRibbonTex) return this._windRibbonTex;
    const w = 512;
    const h = 256;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    // Draw 3 stylized tapered wavy wind ribbons matching user's reference (Image 3)
    const ribbons = [
      { yBase: 62, amp: 20, thickness: 11, colorStart: "rgba(186,230,253,0.0)", colorMid: "rgba(147,197,253,0.92)", colorEnd: "rgba(186,230,253,0.0)", phase: 0.0, x0: 44, x1: 486 },
      { yBase: 128, amp: 24, thickness: 14, colorStart: "rgba(125,211,252,0.0)", colorMid: "rgba(56,189,248,0.96)", colorEnd: "rgba(125,211,252,0.0)", phase: 0.35, x0: 26, x1: 468 },
      { yBase: 194, amp: 21, thickness: 13, colorStart: "rgba(56,189,248,0.0)", colorMid: "rgba(2,132,199,0.98)", colorEnd: "rgba(56,189,248,0.0)", phase: 0.7, x0: 14, x1: 440 },
    ];

    for (const r of ribbons) {
      const steps = 48;
      const topPts = [];
      const botPts = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = r.x0 + (r.x1 - r.x0) * t;
        const wave = Math.sin(t * Math.PI * 2.15 + r.phase) * r.amp;
        const y = r.yBase + wave;
        // Smooth taper to sharp tips at both ends, thickest near middle
        const halfW = Math.sin(t * Math.PI) ** 1.25 * r.thickness;
        topPts.push([x, y - halfW]);
        botPts.push([x, y + halfW]);
      }

      const grad = ctx.createLinearGradient(r.x0, r.yBase, r.x1, r.yBase);
      grad.addColorStop(0.0, r.colorStart);
      grad.addColorStop(0.18, r.colorMid);
      grad.addColorStop(0.78, r.colorMid);
      grad.addColorStop(1.0, r.colorEnd);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(topPts[0][0], topPts[0][1]);
      for (let i = 1; i <= steps; i++) ctx.lineTo(topPts[i][0], topPts[i][1]);
      for (let i = steps; i >= 0; i--) ctx.lineTo(botPts[i][0], botPts[i][1]);
      ctx.closePath();
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this._windRibbonTex = tex;
    return tex;
  }

  _createTShapedHairDryer({ withArm = false } = {}) {
    const group = new THREE.Group();

    // Matte dark charcoal-slate body matching reference T-shaped hair dryer (Image 2)
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x3f4652,
      roughness: 0.42,
      metalness: 0.25,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x161b24,
      roughness: 0.55,
      metalness: 0.2,
    });
    const glossAccentMat = new THREE.MeshStandardMaterial({
      color: 0x262c36,
      roughness: 0.16,
      metalness: 0.45,
    });
    const switchMat = new THREE.MeshStandardMaterial({
      color: 0x1e2430,
      roughness: 0.3,
      metalness: 0.35,
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.65 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });

    // Main horizontal barrel along X axis: -X is nozzle tip, +X is rounded back
    const barrelLen = 0.34;
    const barrelR = 0.088;
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(barrelR, barrelR * 0.96, barrelLen, 24),
      bodyMat
    );
    barrel.rotation.z = Math.PI / 2;
    barrel.castShadow = true;
    group.add(barrel);

    // Rounded rear cap (+X) with intake grill
    const rearCap = new THREE.Mesh(
      new THREE.SphereGeometry(barrelR, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      bodyMat
    );
    rearCap.rotation.z = -Math.PI / 2;
    rearCap.scale.set(1, 0.42, 1);
    rearCap.position.x = barrelLen / 2;
    group.add(rearCap);

    // Front recessed nozzle ring & dark cavity (-X)
    const nozzleRing = new THREE.Mesh(
      new THREE.TorusGeometry(barrelR * 0.88, 0.014, 12, 24),
      bodyMat
    );
    nozzleRing.rotation.y = Math.PI / 2;
    nozzleRing.position.x = -barrelLen / 2;
    group.add(nozzleRing);

    const nozzleCavity = new THREE.Mesh(
      new THREE.CylinderGeometry(barrelR * 0.78, barrelR * 0.72, 0.04, 20),
      darkMat
    );
    nozzleCavity.rotation.z = Math.PI / 2;
    nozzleCavity.position.x = -barrelLen / 2 + 0.01;
    group.add(nozzleCavity);

    // Center vertical diffuser fin inside the nozzle (signature detail from Image 2)
    const diffuserFin = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, barrelR * 1.48, 0.014),
      glossAccentMat
    );
    diffuserFin.position.set(-barrelLen / 2 + 0.006, 0, 0);
    group.add(diffuserFin);

    // Top glossy ion-outlet pod with two tiny vent ports (detail from Image 2)
    const topPod = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), glossAccentMat);
    topPod.scale.set(1.25, 0.36, 0.72);
    topPod.position.set(-0.045, barrelR * 0.92, 0);
    group.add(topPod);
    for (const zOff of [-0.014, 0.014]) {
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.012, 10), darkMat);
      vent.rotation.z = Math.PI / 2;
      vent.position.set(-0.105, barrelR * 0.96, zOff);
      group.add(vent);
    }

    // Perpendicular T-shaped handle extending downward (-Y) with slight natural grip angle
    const handleGroup = new THREE.Group();
    handleGroup.position.set(0.02, -barrelR * 0.82, 0);
    handleGroup.rotation.z = 0.14;

    const handleMain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.032, 0.28, 18),
      bodyMat
    );
    handleMain.position.y = -0.14;
    handleMain.scale.set(1.18, 1, 0.86);
    handleMain.castShadow = true;
    handleGroup.add(handleMain);

    // Rounded handle bottom cap
    const handleCap = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), bodyMat);
    handleCap.scale.set(1.14, 0.72, 0.84);
    handleCap.position.y = -0.28;
    handleGroup.add(handleCap);

    // Folding seam ring & slide power switch on handle front (-X side)
    const seamRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.008, 18),
      darkMat
    );
    seamRing.position.y = -0.085;
    seamRing.scale.set(1.18, 1, 0.86);
    handleGroup.add(seamRing);

    const switchPlate = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.085, 0.028), darkMat);
    switchPlate.position.set(-0.039, -0.16, 0);
    handleGroup.add(switchPlate);

    const switchKnob = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.022), switchMat);
    switchKnob.position.set(-0.043, -0.145, 0);
    handleGroup.add(switchKnob);

    // Hanging loop + black power cord strain relief at handle bottom
    const cordRelief = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.009, 0.06, 10), darkMat);
    cordRelief.position.y = -0.315;
    handleGroup.add(cordRelief);

    const hangLoop = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.004, 8, 14), darkMat);
    hangLoop.position.set(0.018, -0.3, 0);
    handleGroup.add(hangLoop);

    // 3D Hand gripping the lower handle cleanly (leaving T-junction & switch clearly visible!)
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.11, 0.095), skinMat);
    palm.position.set(0.012, -0.19, 0.008);
    handleGroup.add(palm);

    if (withArm) {
      const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.2, 12), skinMat);
      wrist.position.set(0.11, -0.26, 0.06);
      wrist.rotation.set(0.25, 0.1, -Math.PI / 2.6);
      handleGroup.add(wrist);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.078, 0.46, 14), sleeveMat);
      arm.position.set(0.35, -0.35, 0.14);
      arm.rotation.set(0.25, 0.1, -Math.PI / 2.6);
      handleGroup.add(arm);
    }

    group.add(handleGroup);

    // Stylized Wavy Wind Ribbons shooting out of the nozzle tip (-X direction, Image 3!)
    const windGroup = new THREE.Group();
    windGroup.position.set(-barrelLen / 2 - 0.02, 0, 0);
    windGroup.visible = false;

    const windTex = this._createWindRibbonTexture();
    const layers = [];
    for (let layerIdx = 0; layerIdx < 2; layerIdx++) {
      const layer = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({
        map: windTex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });

      // Crossed planes so wavy ribbons are clearly visible from both top-down and 3/4 views
      const planeH = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.25), mat);
      planeH.position.x = -0.24;
      const planeV = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.25), mat);
      planeV.position.x = -0.24;
      planeV.rotation.x = Math.PI / 2;

      layer.add(planeH, planeV);
      layer.userData = { phase: layerIdx * 0.5, mat };
      windGroup.add(layer);
      layers.push(layer);
    }
    windGroup.userData = { layers };
    group.add(windGroup);

    return { group, windGroup };
  }

  /**
   * Builds the industrial Yellow & Black Heat Gun modeled from Image 2:
   * - Yellow cylindrical motor housing + rear ribbed black intake cap + dark side spec plate
   * - Angled yellow pistol-grip handle with black I/O/II rocker switch + gripping 3D hand
   * - Thick matte-black ribbed barrel guard + polished chrome metal nozzle + glowing red coil
   * - Orange-red shimmering hot-air jet emitted from nozzle tip (-X)
   */
  _createIndustrialHeatGun() {
    const group = new THREE.Group();

    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf5b800, roughness: 0.36, metalness: 0.08 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65, metalness: 0.15 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, roughness: 0.14, metalness: 0.94 });
    const coilMat = new THREE.MeshStandardMaterial({
      color: 0xff4500,
      emissive: 0xff3b00,
      emissiveIntensity: 1.6,
      roughness: 0.3,
    });

    // 1) Yellow rear motor housing (centered slightly back on +X)
    const yellowBody = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.22, 24), yellowMat);
    yellowBody.rotation.z = Math.PI / 2;
    yellowBody.position.set(0.07, 0, 0);
    yellowBody.castShadow = true;
    group.add(yellowBody);

    // Rear black ribbed intake cap (+X end)
    const rearCap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.074, 0.036, 22), blackMat);
    rearCap.rotation.z = Math.PI / 2;
    rearCap.position.set(0.19, 0, 0);
    group.add(rearCap);

    // Side dark label plate on yellow housing (like Image 2, no brand text)
    for (const sz of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.048, 0.008), blackMat);
      plate.position.set(0.08, 0.015, sz * 0.076);
      group.add(plate);
    }

    // 2) Thick matte-black ribbed barrel guard (front half)
    const blackBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.088, 0.21, 24), blackMat);
    blackBarrel.rotation.z = Math.PI / 2;
    blackBarrel.position.set(-0.13, 0, 0);
    blackBarrel.castShadow = true;
    group.add(blackBarrel);

    // Raised longitudinal grip ribs along the black barrel guard
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.01, 0.01), blackMat);
      rib.position.set(-0.13, Math.cos(ang) * 0.083, Math.sin(ang) * 0.083);
      rib.rotation.x = ang;
      group.add(rib);
    }

    // 3) Gleaming chrome stainless-steel heat nozzle (-X tip)
    const chromeNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.13, 24), chromeMat);
    chromeNozzle.rotation.z = Math.PI / 2;
    chromeNozzle.position.set(-0.29, 0, 0);
    chromeNozzle.castShadow = true;
    group.add(chromeNozzle);

    const nozzleRim = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.006, 10, 24), chromeMat);
    nozzleRim.rotation.y = Math.PI / 2;
    nozzleRim.position.set(-0.355, 0, 0);
    group.add(nozzleRim);

    // Glowing red-orange heating coil inside nozzle mouth
    const coilDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.012, 18), coilMat);
    coilDisc.rotation.z = Math.PI / 2;
    coilDisc.position.set(-0.34, 0, 0);
    group.add(coilDisc);

    // 4) Angled yellow pistol-grip handle (-Y) + black I/O/II rocker switch on front
    const handleGroup = new THREE.Group();
    handleGroup.position.set(0.055, -0.068, 0);
    handleGroup.rotation.z = 0.24;

    const handleShaft = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.29, 0.054), yellowMat);
    handleShaft.position.y = -0.145;
    handleShaft.castShadow = true;
    handleGroup.add(handleShaft);

    const handleFoot = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.036, 0.062), yellowMat);
    handleFoot.position.set(0.006, -0.29, 0);
    handleGroup.add(handleFoot);

    // Black I / O / II rocker switch on the front face of the grip
    const rockerSwitch = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.062, 0.028), blackMat);
    rockerSwitch.position.set(-0.04, -0.085, 0);
    handleGroup.add(rockerSwitch);

    // 3D Hand & Forearm gripping the pistol handle
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.6 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.11, 0.082), skinMat);
    palm.position.set(0.02, -0.16, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.34, 12), sleeveMat);
    arm.position.set(0.16, -0.22, 0.02);
    arm.rotation.z = Math.PI / 2.25;
    handleGroup.add(palm, arm);
    group.add(handleGroup);

    // 5) Hot-air shimmering orange-amber heat wave ribbons emerging from chrome nozzle (-X)
    const windGroup = new THREE.Group();
    windGroup.position.set(-0.36, 0, 0);
    windGroup.visible = false;
    const windTex = this._createWindRibbonTexture();
    const layers = [];
    for (let layerIdx = 0; layerIdx < 2; layerIdx++) {
      const layer = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({
        map: windTex,
        color: 0xff8c38,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const planeH = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.24), mat);
      planeH.position.x = -0.24;
      const planeV = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.24), mat);
      planeV.position.x = -0.24;
      planeV.rotation.x = Math.PI / 2;
      layer.add(planeH, planeV);
      layer.userData = { phase: layerIdx * 0.5, mat };
      windGroup.add(layer);
      layers.push(layer);
    }
    windGroup.userData = { layers };
    group.add(windGroup);

    return { group, windGroup };
  }

  _buildRotaryPressStation() {
    // PAT-series 4-Station Rotary Screen Printing Press (Image 1!) at x = 2.4, y = 0, z = 1.25
    const group = new THREE.Group();
    group.position.set(2.4, 0, 1.25);

    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.5, metalness: 0.55 });
    const orangeSteel = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.42, metalness: 0.35 });
    const alumMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.75 });
    const whitePlatenMat = new THREE.MeshStandardMaterial({ color: 0xf8f9fa, roughness: 0.6 });

    // Central dark steel column
    const column = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.05, 0.42), darkSteel);
    column.position.y = 0.56;
    column.castShadow = true;
    group.add(column);

    // 4-leg X-shaped base
    for (let i = 0; i < 4; i++) {
      const legWrap = new THREE.Group();
      legWrap.rotation.y = Math.PI / 4 + (i * Math.PI) / 2;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 1.15), darkSteel);
      leg.position.set(0, 0.08, 0.55);
      leg.rotation.x = 0.08;
      legWrap.add(leg);
      group.add(legWrap);
    }

    // Orange rotary hub
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.32, 8), orangeSteel);
    hub.position.y = 1.18;
    group.add(hub);

    // 4 Orange Platen Arms & White Platens (front +Z is the active working platen!)
    for (let i = 0; i < 4; i++) {
      const armWrap = new THREE.Group();
      armWrap.rotation.y = (i * Math.PI) / 2;

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 1.35), orangeSteel);
      arm.position.set(0, 1.18, 0.78);
      armWrap.add(arm);

      if (i === 0) {
        // Active front platen (+Z) with dynamic canvas texture (white board + BLACK VERTICAL CENTER LINE + adhesive sheen!)
        const frontPlaten = new THREE.Mesh(
          new THREE.BoxGeometry(1.42, 0.06, 1.56),
          [
            whitePlatenMat,
            whitePlatenMat,
            new THREE.MeshStandardMaterial({ map: this.platenTexture, roughness: 0.55 }),
            whitePlatenMat,
            whitePlatenMat,
            whitePlatenMat,
          ]
        );
        frontPlaten.position.set(0, 1.28, 1.15);
        frontPlaten.receiveShadow = true;
        armWrap.add(frontPlaten);
        this.frontPlatenMesh = frontPlaten;

        // T-shirt neck tab on front platen
        const neckTab = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 0.24), whitePlatenMat);
        neckTab.position.set(0, 1.28, 2.02);
        armWrap.add(neckTab);
      } else {
        // Other 3 rotary platens with black center line decal
        const platen = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.055, 1.38), whitePlatenMat);
        platen.position.set(0, 1.28, 1.12);
        armWrap.add(platen);

        const centerLine = new THREE.Mesh(
          new THREE.PlaneGeometry(0.025, 1.36),
          new THREE.MeshBasicMaterial({ color: 0x111111 })
        );
        centerLine.rotation.x = -Math.PI / 2;
        centerLine.position.set(0, 1.312, 1.12);
        armWrap.add(centerLine);
      }
      group.add(armWrap);
    }

    // Upper 4-arm aluminum clamp turret
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.24, 16), darkSteel);
    turret.position.y = 1.48;
    group.add(turret);

    // 3 decorative rear/side screen clamp arms
    for (const i of [1, 2, 3]) {
      const clampWrap = new THREE.Group();
      clampWrap.rotation.y = (i * Math.PI) / 2;
      const clampArm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.62), alumMat);
      clampArm.position.set(0, 1.72, 0.42);
      clampArm.rotation.x = -0.55;
      clampWrap.add(clampArm);
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 10), darkSteel);
      knob.position.set(0, 1.92, 0.56);
      clampWrap.add(knob);
      group.add(clampWrap);
    }

    // Active front hinged Screen Clamp Arm (pivots down to lay screen flat on front platen!)
    this.screenArmPivot = new THREE.Group();
    this.screenArmPivot.position.set(0, 1.38, 0.28);

    const clampHead = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.22), alumMat);
    clampHead.position.set(0, 0.04, 0.12);
    this.screenArmPivot.add(clampHead);

    // Orange adjustment handles (matching PAT inset!)
    for (const sx of [-0.32, 0.32]) {
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.04), orangeSteel);
      lever.position.set(sx, 0.04, 0.12);
      this.screenArmPivot.add(lever);
    }

    // Container where activeScreen docks during printing
    this.screenDock = new THREE.Group();
    this.screenDock.position.set(0, 0.04, 0.87);
    this.screenArmPivot.add(this.screenDock);

    group.add(this.screenArmPivot);

    // Garment sitting on the active front platen (world pos approx: 2.4, 1.32, 2.4)
    this.garmentGroup = new THREE.Group();
    this.garmentGroup.position.set(0, 1.32, 1.15);
    this.garmentGroup.visible = false;
    group.add(this.garmentGroup);

    this.garmentPrintPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.36, 1.36),
      new THREE.MeshStandardMaterial({
        map: this.garmentTexture,
        roughness: 0.9,
      })
    );
    this.garmentPrintPlane.rotation.x = -Math.PI / 2;
    this.garmentPrintPlane.position.y = 0.012;
    this.garmentGroup.add(this.garmentPrintPlane);

    this.garmentTrimGroup = new THREE.Group();
    this.garmentGroup.add(this.garmentTrimGroup);

    // 3D 曲尺 (Carpenter's Steel Square / 差金) held by a 3D Hand for checking fabric alignment!
    this.carpenterSquare = this._buildCarpenterSquare();
    this.carpenterSquare.position.set(-0.48, 1.36, 0.62);
    this.carpenterSquare.visible = false;
    group.add(this.carpenterSquare);

    // 3D Hands gripping the garment sides when moving the fabric directly (生地を手で持つ)
    this.fabricHands = this._buildFabricHands();
    this.fabricHands.visible = false;
    this.garmentGroup.add(this.fabricHands);

    // 3D Spray Glue Can held at an angle by a detailed articulated 3D Hand & Forearm
    this.sprayCan = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.64 });
    const skinShadeMat = new THREE.MeshStandardMaterial({ color: 0xe3ad82, roughness: 0.68 });
    const nailMat = new THREE.MeshStandardMaterial({ color: 0xf9dfd0, roughness: 0.35 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    const cuffMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 });

    // Helper to build a rounded finger segment with knuckle joint and optional fingernail
    const makeFinger = (segLens, radii, curls, withNail = true) => {
      const root = new THREE.Group();
      let parent = root;
      for (let i = 0; i < segLens.length; i++) {
        const len = segLens[i];
        const r = radii[i];
        const joint = new THREE.Group();
        joint.rotation.z = curls[i] || 0;
        const knuckle = new THREE.Mesh(new THREE.SphereGeometry(r * 1.04, 12, 10), i === 0 ? skinShadeMat : skinMat);
        joint.add(knuckle);
        const seg = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.94, Math.max(0.008, len - r), 8, 12), skinMat);
        seg.position.y = len * 0.5;
        joint.add(seg);
        if (i === segLens.length - 1) {
          const tip = new THREE.Mesh(new THREE.SphereGeometry(r * 0.92, 12, 10), skinMat);
          tip.position.y = len;
          joint.add(tip);
          if (withNail) {
            const nail = new THREE.Mesh(new THREE.BoxGeometry(r * 1.15, r * 1.25, r * 0.35), nailMat);
            nail.position.set(0, len - r * 0.15, r * 0.72);
            joint.add(nail);
          }
        }
        const nextAnchor = new THREE.Group();
        nextAnchor.position.y = len;
        joint.add(nextAnchor);
        parent.add(joint);
        parent = nextAnchor;
      }
      return root;
    };

    // Tilted can assembly (~42 deg angled toward platen)
    const canTilt = new THREE.Group();
    canTilt.rotation.set(0.52, 0, 0.36);

    const canBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.38, 24),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.28, metalness: 0.32 })
    );
    const canLabel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0865, 0.0865, 0.2, 24),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
    );
    const canStripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0872, 0.0872, 0.055, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 })
    );
    canStripe.position.y = 0.04;
    const canRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.083, 0.007, 10, 24),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.82, roughness: 0.22 })
    );
    canRim.rotation.x = Math.PI / 2;
    canRim.position.y = 0.19;
    const canShoulder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.084, 0.068, 24),
      new THREE.MeshStandardMaterial({ color: 0xdbe2ea, metalness: 0.78, roughness: 0.22 })
    );
    canShoulder.position.y = 0.222;
    const valveCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.042, 0.022, 18),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 })
    );
    valveCollar.position.y = 0.258;

    this.sprayNozzleBtn = new THREE.Group();
    this.sprayNozzleBtn.position.set(0, 0.285, 0);
    const nozzleCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.027, 0.03, 0.046, 18),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32 })
    );
    // Red spray orifice dot facing spray direction (-x, -z)
    const nozzleOrifice = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0065, 0.0065, 0.012, 10),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 })
    );
    nozzleOrifice.rotation.z = Math.PI / 2;
    nozzleOrifice.position.set(-0.026, 0.004, 0);
    this.sprayNozzleBtn.add(nozzleCap, nozzleOrifice);
    canTilt.add(canBody, canLabel, canStripe, canRim, canShoulder, valveCollar, this.sprayNozzleBtn);

    // Sculpted 3D Hand gripping the spray can naturally
    const handGroup = new THREE.Group();
    const palmCore = new THREE.Mesh(new THREE.SphereGeometry(0.092, 18, 14), skinMat);
    palmCore.scale.set(0.82, 1.05, 0.72);
    palmCore.position.set(0.105, 0.055, 0.028);
    const palmBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.095, 10, 14), skinMat);
    palmBack.scale.set(0.9, 1.0, 0.78);
    palmBack.position.set(0.13, 0.045, 0.04);
    palmBack.rotation.z = -0.18;
    const thenarPad = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), skinShadeMat);
    thenarPad.scale.set(1.0, 1.15, 0.85);
    thenarPad.position.set(0.058, 0.025, 0.078);
    handGroup.add(palmCore, palmBack, thenarPad);

    // Articulated Index Finger arched over top of nozzle cap (depresses when spraying!)
    this.sprayIndexFinger = new THREE.Group();
    this.sprayIndexFinger.position.set(0.105, 0.148, 0.01);
    const indexRoot = makeFinger([0.072, 0.054, 0.044], [0.021, 0.0185, 0.0165], [0.34, 0.92, 0.42], true);
    indexRoot.rotation.set(0.08, 0.15, 0.18);
    this.sprayIndexFinger.add(indexRoot);
    handGroup.add(this.sprayIndexFinger);

    // Thumb wrapping along front-left of can body
    const thumbFinger = makeFinger([0.058, 0.048], [0.024, 0.021], [0.32, 0.48], true);
    thumbFinger.position.set(0.048, 0.032, 0.092);
    thumbFinger.rotation.set(-0.22, -1.25, 0.65);
    handGroup.add(thumbFinger);

    // Middle, Ring, and Pinky fingers wrapping smoothly around the cylindrical body
    const wrapSpecs = [
      { y: 0.068, z: -0.028, lens: [0.072, 0.054, 0.042], rads: [0.02, 0.018, 0.016] },
      { y: 0.012, z: -0.032, lens: [0.068, 0.05, 0.04], rads: [0.019, 0.017, 0.015] },
      { y: -0.042, z: -0.026, lens: [0.056, 0.042, 0.034], rads: [0.017, 0.015, 0.0135] },
    ];
    for (const sp of wrapSpecs) {
      const f = makeFinger(sp.lens, sp.rads, [0.85, 0.95, 0.65], true);
      f.position.set(0.092, sp.y, sp.z);
      f.rotation.set(-0.18, 1.38, 0.12);
      handGroup.add(f);
    }

    // Seamless Wrist -> Forearm -> Cuffed Workshop Sleeve
    const wristJoint = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), skinMat);
    wristJoint.position.set(0.165, 0.01, 0.065);
    const wristArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.18, 10, 14), skinMat);
    wristArm.position.set(0.275, -0.015, 0.125);
    wristArm.rotation.set(0.32, 0, -Math.PI / 2.15);
    const sleeveCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.078, 0.065, 16), cuffMat);
    sleeveCuff.position.set(0.37, -0.035, 0.175);
    sleeveCuff.rotation.set(0.32, 0, -Math.PI / 2.15);
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.098, 0.56, 16), sleeveMat);
    forearm.position.set(0.62, -0.075, 0.31);
    forearm.rotation.set(0.32, 0, -Math.PI / 2.15);
    handGroup.add(wristJoint, wristArm, sleeveCuff, forearm);
    canTilt.add(handGroup);

    this.sprayCan.add(canTilt);

    // Realistic Multi-Layer Feathered Aerosol Mist Cone + 120 Dynamic Droplets
    this.sprayMistGroup = new THREE.Group();
    this.sprayMistGroup.position.set(-0.11, 0.08, -0.06);
    const mistCanvas = document.createElement("canvas");
    mistCanvas.width = 128;
    mistCanvas.height = 128;
    const mctx = mistCanvas.getContext("2d");
    const mGrad = mctx.createLinearGradient(0, 0, 0, 128);
    mGrad.addColorStop(0.0, "rgba(255,255,255,0.85)");
    mGrad.addColorStop(0.35, "rgba(241,245,249,0.42)");
    mGrad.addColorStop(0.78, "rgba(226,232,240,0.14)");
    mGrad.addColorStop(1.0, "rgba(226,232,240,0.0)");
    mctx.fillStyle = mGrad;
    mctx.fillRect(0, 0, 128, 128);
    const mistTex = new THREE.CanvasTexture(mistCanvas);

    this.sprayMistCones = [];
    const coneSpecs = [
      { rad: 0.13, len: 0.44, op: 0.34 },
      { rad: 0.24, len: 0.52, op: 0.22 },
      { rad: 0.34, len: 0.58, op: 0.12 },
    ];
    for (const cs of coneSpecs) {
      const mat = new THREE.MeshBasicMaterial({
        map: mistTex,
        color: 0xf8fafc,
        transparent: true,
        opacity: cs.op,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      mat.userData.baseOpacity = cs.op;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(cs.rad, cs.len, 22, 1, true), mat);
      cone.position.y = -cs.len * 0.5;
      this.sprayMistGroup.add(cone);
      this.sprayMistCones.push(cone);
    }

    const mistCount = 120;
    const mistPositions = new Float32Array(mistCount * 3);
    for (let i = 0; i < mistCount; i++) {
      const h = Math.random();
      const angle = Math.random() * Math.PI * 2;
      const rad = (0.012 + h * 0.3) * Math.sqrt(Math.random());
      mistPositions[i * 3] = Math.cos(angle) * rad;
      mistPositions[i * 3 + 1] = -h * 0.56;
      mistPositions[i * 3 + 2] = Math.sin(angle) * rad;
    }
    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute("position", new THREE.BufferAttribute(mistPositions, 3));
    this.sprayMistPoints = new THREE.Points(
      mistGeo,
      new THREE.PointsMaterial({
        color: 0xf8fafc,
        size: 0.032,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    this.sprayMistGroup.add(this.sprayMistPoints);
    this.sprayMistGroup.visible = false;
    this.sprayMistFade = 0;
    this.sprayCan.add(this.sprayMistGroup);

    this.sprayCan.position.set(0.35, 1.76, 1.25);
    this.sprayCan.visible = false;
    group.add(this.sprayCan);

    // 3D Hand Dryer held by a 3D Hand & Forearm (T字ドライヤー + 先端からの波状風エフェクト)
    const builtHandDryer = this._createTShapedHairDryer({ withArm: true });
    this.handDryer = builtHandDryer.group;
    this.dryerWindCone = builtHandDryer.windGroup;
    this.handDryer.position.set(0.38, 1.78, 1.12);
    this.handDryer.rotation.set(-0.46, 0.16, 0.42);
    this.handDryer.visible = false;
    group.add(this.handDryer);

    // 3D Industrial Yellow & Black Heat Gun (油性インク薄塗り乾燥用ヒートガン)
    const builtHeatGun = this._createIndustrialHeatGun();
    this.heatGun = builtHeatGun.group;
    this.heatGunWindCone = builtHeatGun.windGroup;
    this.heatGun.position.set(0.38, 1.78, 1.12);
    this.heatGun.rotation.set(-0.46, 0.16, 0.42);
    this.heatGun.visible = false;
    group.add(this.heatGun);

    // 3D Wooden Squeegee & Spatula & Ink Bead (attached in press space over front platen)
    this.squeegee = new THREE.Group();
    const sqHandle = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.2, 0.065),
      new THREE.MeshStandardMaterial({ color: 0xc58b51, roughness: 0.65 })
    );
    sqHandle.position.y = 0.14;
    const sqBlade = new THREE.Mesh(
      new THREE.BoxGeometry(1.16, 0.09, 0.024),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4 })
    );
    sqBlade.position.y = 0.02;
    this.squeegee.add(sqHandle, sqBlade);
    this.squeegee.position.set(0, 1.5, 0.65);
    this.squeegee.rotation.x = 0.25;
    this.squeegee.visible = false;
    group.add(this.squeegee);

    this.spatula = new THREE.Group();
    const spHandle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.32, 10),
      new THREE.MeshStandardMaterial({ color: 0xe76f51, roughness: 0.5 })
    );
    spHandle.rotation.x = Math.PI / 2;
    spHandle.position.z = 0.2;
    const spBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.015, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 })
    );
    // Thick scoop of ink sitting on the spatula blade tip!
    this.spatulaInkBlob = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.22 })
    );
    this.spatulaInkBlob.scale.set(1.15, 0.55, 1.1);
    this.spatulaInkBlob.position.set(0, 0.032, -0.05);
    this.spatulaInkBlob.visible = false;
    this.spatula.add(spHandle, spBlade, this.spatulaInkBlob);
    this.spatula.visible = false;
    group.add(this.spatula);

    this.inkBead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 1.1, 12),
      new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.22 })
    );
    this.inkBead.rotation.z = Math.PI / 2;
    this.inkBead.position.set(0, 1.44, 0.62);
    this.inkBead.visible = false;
    group.add(this.inkBead);

    // 10 segmented thick glossy ink mounds along the top edge of the design (built up by spatula!)
    this.inkBeadSegmentsGroup = new THREE.Group();
    this.inkBeadSegmentsGroup.position.set(0, 1.44, 0.62);
    this.inkBeadSegments = [];
    this.inkSegmentMat = new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.2 });
    for (let i = 0; i < 10; i++) {
      const seg = new THREE.Mesh(new THREE.SphereGeometry(0.065, 14, 10), this.inkSegmentMat);
      seg.position.x = -0.52 + (i / 9) * 1.04;
      seg.scale.set(1.25, 0.68, 0.95);
      seg.visible = false;
      this.inkBeadSegmentsGroup.add(seg);
      this.inkBeadSegments.push(seg);
    }
    group.add(this.inkBeadSegmentsGroup);

    // Realistic Wide-Mouth Silkscreen Ink Jar on dedicated LEFT-side ink zone (clear of right-side dryers!)
    this.activeInkJar = new THREE.Group();
    this.activeInkJar.position.set(INK_JAR_LOCAL.x, INK_JAR_LOCAL.y, INK_JAR_LOCAL.z);

    // Compact dark steel ink side-stand underneath the jar so it rests cleanly beside the press
    const inkStandTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.05, 0.68),
      new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.65, metalness: 0.25 })
    );
    inkStandTop.position.set(0, -0.175, 0);
    inkStandTop.receiveShadow = true;
    const inkStandLeg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.06, 1.04, 12),
      new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.5, metalness: 0.5 })
    );
    inkStandLeg.position.set(0, -0.71, 0);
    this.activeInkJar.add(inkStandTop, inkStandLeg);

    // Inner thick ink volume
    this.activeInkJarBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.185, 0.185, 0.25, 24),
      new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.2 })
    );
    this.activeInkJarBody.position.y = -0.025;
    this.activeInkJar.add(this.activeInkJarBody);

    // Glossy swirling ink top surface (rotates as spatula stirs!)
    this.inkSwirlCanvas = this._makeCanvas(256);
    this.inkSwirlTexture = new THREE.CanvasTexture(this.inkSwirlCanvas);
    this.inkSwirlTexture.colorSpace = THREE.SRGBColorSpace;
    this.inkSurfaceMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.184, 28),
      new THREE.MeshStandardMaterial({
        map: this.inkSwirlTexture,
        roughness: 0.12,
        metalness: 0.15,
      })
    );
    this.inkSurfaceMesh.rotation.x = -Math.PI / 2;
    this.inkSurfaceMesh.position.y = 0.102;
    this.activeInkJar.add(this.inkSurfaceMesh);

    // Clear plastic outer wide-mouth jar wall & threaded rim
    const clearJarMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const outerJar = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.202, 0.36, 28, 1, true), clearJarMat);
    outerJar.position.y = 0.02;
    this.activeInkJar.add(outerJar);

    for (const ry of [0.16, 0.185]) {
      const threadRing = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.008, 8, 28), clearJarMat);
      threadRing.rotation.x = Math.PI / 2;
      threadRing.position.y = ry;
      this.activeInkJar.add(threadRing);
    }

    // White Japanese Silkscreen Ink Label wrapped around the front of the jar
    const lblCanvas = this._makeRectCanvas(512, 256);
    const lctx = lblCanvas.getContext("2d");
    lctx.fillStyle = "#f8fafc";
    lctx.fillRect(0, 0, 512, 256);
    lctx.fillStyle = "#111827";
    lctx.font = "900 44px system-ui, sans-serif";
    lctx.fillText("シルクインク", 36, 98);
    lctx.font = "700 26px system-ui, sans-serif";
    lctx.fillText("プロ用 500g", 40, 146);
    lctx.fillStyle = "#334155";
    lctx.font = "600 18px system-ui, sans-serif";
    lctx.fillText("発色がよい高濃度シルクスクリーンインク", 40, 190);
    // Mini squeegee icon on label
    lctx.fillStyle = "#111827";
    lctx.fillRect(350, 56, 92, 54);
    lctx.fillStyle = "#38bdf8";
    lctx.fillRect(356, 110, 80, 14);
    const lblTex = new THREE.CanvasTexture(lblCanvas);
    lblTex.colorSpace = THREE.SRGBColorSpace;
    const jarLabel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.207, 0.205, 0.22, 28, 1, true, -Math.PI * 0.45, Math.PI * 1.15),
      new THREE.MeshStandardMaterial({ map: lblTex, roughness: 0.5 })
    );
    jarLabel.position.y = -0.02;
    this.activeInkJar.add(jarLabel);

    // Detached Black Ribbed Screw Cap leaning next to the jar (as in photo!)
    this.activeInkJarLid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.208, 0.208, 0.065, 28),
      new THREE.MeshStandardMaterial({ color: 0x181a20, roughness: 0.35, metalness: 0.2 })
    );
    this.activeInkJarLid.position.set(0.29, -0.02, 0.06);
    this.activeInkJarLid.rotation.z = -1.18;
    this.activeInkJar.add(this.activeInkJarLid);
    group.add(this.activeInkJar);

    this._redrawInkSwirl("#1d3557");

    this.pressGroup = group;
    this.scene.add(group);
  }

  _buildCarpenterSquare() {
    // 曲尺（さしがね）L-shaped metal ruler with markings (supports translucent ghost afterimage!)
    const sq = new THREE.Group();
    this.squareSteelMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.82,
      roughness: 0.22,
      transparent: true,
      opacity: 1,
    });

    const longArm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.01, 1.15), this.squareSteelMat);
    longArm.position.set(0, 0, 0.575);
    const shortArm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.01, 0.06), this.squareSteelMat);
    shortArm.position.set(0.31, 0, 0.03);
    sq.add(longArm, shortArm);

    // Black tick lines along the arms
    this.squareTickMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 1,
    });
    for (let i = 1; i <= 10; i++) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.012, 0.008), this.squareTickMat);
      tick.position.set(0.015, 0.002, i * 0.1);
      sq.add(tick);
    }
    for (let i = 1; i <= 5; i++) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.025), this.squareTickMat);
      tick.position.set(i * 0.1, 0.002, 0.045);
      sq.add(tick);
    }
    // 3D Hand & Forearm holding the carpenter's square (曲尺を手で持つ)
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.72 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    const hand = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.06, 0.16), skinMat);
    palm.position.set(0.08, 0.04, 0.08);
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.11), skinMat);
    thumb.position.set(0.0, 0.03, 0.12);
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.24, 12), skinMat);
    wrist.position.set(-0.1, 0.09, 0.18);
    wrist.rotation.set(0.35, 0.4, Math.PI / 2.2);
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.085, 0.52, 12), sleeveMat);
    forearm.position.set(-0.36, 0.18, 0.34);
    forearm.rotation.set(0.35, 0.4, Math.PI / 2.2);
    hand.add(palm, thumb, wrist, forearm);
    this.squareHand = hand;
    sq.add(hand);

    return sq;
  }

  _buildFabricHands() {
    // 3D Left & Right Hands gripping the garment edges (生地を手で持って動かす)
    const grp = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.72 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });

    for (const side of [-1, 1]) {
      const h = new THREE.Group();
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.18), skinMat);
      palm.position.set(side * 0.66, 0.055, 0.05);
      const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.045, 0.05), skinMat);
      thumb.position.set(side * 0.56, 0.045, -0.02);
      const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.24, 12), skinMat);
      wrist.position.set(side * 0.84, 0.11, 0.18);
      wrist.rotation.set(0.35, -side * 0.35, side * Math.PI / 2.3);
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.088, 0.5, 12), sleeveMat);
      forearm.position.set(side * 1.12, 0.2, 0.36);
      forearm.rotation.set(0.35, -side * 0.35, side * Math.PI / 2.3);
      h.add(palm, thumb, wrist, forearm);
      grp.add(h);
    }
    return grp;
  }

  setSquareOffset(normX, normY) {
    // Span the full platen & neck tab area (x: -0.82..+0.82, z: 0.23..2.07)
    this.carpenterSquare.position.set(normX * 0.82, 1.36, 1.15 + normY * 0.92);
  }

  setSquareFlipped(flippedX, flippedY = false) {
    if (!this.carpenterSquare) return;
    this.carpenterSquare.scale.x = flippedX ? -1 : 1;
    this.carpenterSquare.scale.z = flippedY ? -1 : 1;
  }

  setFabricToolMode(mode) {
    if (!this.carpenterSquare || !this.fabricHands) return;
    if (mode === "square") {
      this.carpenterSquare.visible = true;
      this.squareHand.visible = true;
      if (this.squareSteelMat) this.squareSteelMat.opacity = 1;
      if (this.squareTickMat) this.squareTickMat.opacity = 1;
      this.fabricHands.visible = false;
    } else if (mode === "fabric") {
      // Keep carpenter's square in its exact recorded position as a translucent ghost afterimage!
      this.carpenterSquare.visible = true;
      this.squareHand.visible = false;
      if (this.squareSteelMat) this.squareSteelMat.opacity = 0.32;
      if (this.squareTickMat) this.squareTickMat.opacity = 0.35;
      this.fabricHands.visible = true;
    } else {
      this.carpenterSquare.visible = false;
      this.fabricHands.visible = false;
    }
  }

  _buildConveyorDryer() {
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

  _redrawConveyorSwitchPanel() {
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

  setConveyorSwitches({ power = false, belt = false, heat = false }) {
    this.conveyorSwitchState = { power: Boolean(power), belt: Boolean(belt), heat: Boolean(heat) };
    this.state.conveyorRunning = Boolean(power && belt);
    this.state.conveyorHeating = Boolean(power && heat);
    if (!this.conveyorSwitchMeshes) return;
    const flags = { power, belt, heat };
    for (const [key, item] of Object.entries(this.conveyorSwitchMeshes)) {
      const on = Boolean(flags[key]);
      item.mat.color.set(on ? item.onCol : item.offCol);
      item.mat.emissiveIntensity = on ? 1.35 : 0.25;
      item.mesh.position.x = on ? 0.778 : 0.798;
    }
    this._redrawConveyorSwitchPanel();
  }

  raycastConveyorSwitch(clientX, clientY) {
    if (!this.conveyorSwitchMeshes) return null;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const meshes = Object.values(this.conveyorSwitchMeshes).flatMap((x) => [x.mesh, x.iconPlane]);
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length > 0 && hits[0].object.userData.conveyorSwitch) {
      return hits[0].object.userData.conveyorSwitch;
    }
    return null;
  }

  _buildStandFlashDryer() {
    // Realistic Black Stand Flash Dryer (modeled after user's photo with curved insulated metal handle,
    // H-base with 4 casters, slotted post, roof bolts, warning sticker, and rear breaker!)
    // Parks well to the right of the rotary press platen (FLASH_DRYER_PARK_X) and rolls over platen (FLASH_DRYER_ACTIVE_X)
    const group = new THREE.Group();
    group.position.set(FLASH_DRYER_PARK_X, 0, 2.4);

    const blackMat = new THREE.MeshStandardMaterial({ color: 0x2b3446, roughness: 0.36, metalness: 0.5 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.88 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });

    // H-shaped steel base with 4 casters & silver bolts
    const crossFront = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.96), blackMat);
    crossFront.position.set(-0.42, 0.11, 0);
    const crossBack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.96), blackMat);
    crossBack.position.set(0.42, 0.11, 0);
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.11), blackMat);
    spine.position.set(0, 0.11, 0);
    group.add(crossFront, crossBack, spine);

    for (const cx of [-0.42, 0.42]) {
      for (const cz of [-0.45, 0.45]) {
        const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.035, 14), wheelMat);
        caster.rotation.x = Math.PI / 2;
        caster.position.set(cx, 0.05, cz);
        group.add(caster);
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 10), chromeMat);
        bolt.position.set(cx, 0.155, cz * 0.9);
        group.add(bolt);
      }
    }

    // Slotted vertical steel stand post (with adjustment slot & chrome bolts)
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.85, 0.11), blackMat);
    post.position.set(0.28, 1.04, 0);
    post.castShadow = true;
    group.add(post);

    const slot = new THREE.Mesh(
      new THREE.PlaneGeometry(0.03, 0.72),
      new THREE.MeshBasicMaterial({ color: 0x334155 })
    );
    slot.position.set(0.28, 0.85, 0.058);
    group.add(slot);

    // Top horizontal support arm + White/Blue Breaker Switch
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.11), blackMat);
    arm.position.set(0.0, 1.94, 0);
    group.add(arm);

    const breaker = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.09, 0.07),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    );
    breaker.position.set(0.18, 2.02, 0);
    const breakerBlue = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.05, 0.03),
      new THREE.MeshBasicMaterial({ color: 0x2563eb })
    );
    breakerBlue.position.set(0.18, 2.075, 0);
    group.add(breaker, breakerBlue);

    // Large Rectangular Infrared Heater Head + Crisp White Outline Frame (green on hover!)
    const headGeo = new THREE.BoxGeometry(1.22, 0.17, 0.98);
    const head = new THREE.Mesh(headGeo, blackMat);
    head.position.set(-0.78, 1.9, 0);
    head.castShadow = true;
    group.add(head);

    this.flashHeadOutlineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.flashHeadOutline = new THREE.Group();
    this.flashHeadOutline.position.set(-0.78, 1.9, 0);
    const ow = 1.24;
    const oh = 0.185;
    const od = 1.0;
    const ot = 0.022;
    const outlineBars = [
      // Top & bottom front/back horizontal bars
      [ow, ot, ot, 0, oh / 2, od / 2],
      [ow, ot, ot, 0, -oh / 2, od / 2],
      [ow, ot, ot, 0, oh / 2, -od / 2],
      [ow, ot, ot, 0, -oh / 2, -od / 2],
      // Left & right top/bottom side bars
      [ot, ot, od, -ow / 2, oh / 2, 0],
      [ot, ot, od, ow / 2, oh / 2, 0],
      [ot, ot, od, -ow / 2, -oh / 2, 0],
      [ot, ot, od, ow / 2, -oh / 2, 0],
      // 4 vertical corner bars
      [ot, oh, ot, -ow / 2, 0, od / 2],
      [ot, oh, ot, ow / 2, 0, od / 2],
      [ot, oh, ot, -ow / 2, 0, -od / 2],
      [ot, oh, ot, ow / 2, 0, -od / 2],
    ];
    for (const [bw, bh, bd, bx, by, bz] of outlineBars) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), this.flashHeadOutlineMat);
      m.position.set(bx, by, bz);
      this.flashHeadOutline.add(m);
    }
    group.add(this.flashHeadOutline);

    // Floating 3D Left-Pointing Arrow indicating "Move Flash Dryer over the Garment!"
    const arrCan = document.createElement("canvas");
    arrCan.width = 420;
    arrCan.height = 128;
    const actx = arrCan.getContext("2d");
    actx.clearRect(0, 0, 420, 128);
    // Bold bright yellow left arrow shape
    actx.fillStyle = "#facc15";
    actx.strokeStyle = "#ffffff";
    actx.lineWidth = 6;
    actx.beginPath();
    actx.moveTo(16, 64);
    actx.lineTo(106, 16);
    actx.lineTo(106, 42);
    actx.lineTo(404, 42);
    actx.lineTo(404, 86);
    actx.lineTo(106, 86);
    actx.lineTo(106, 112);
    actx.closePath();
    actx.fill();
    actx.stroke();
    actx.fillStyle = "#111827";
    actx.font = "bold 28px 'Noto Sans JP', sans-serif";
    actx.textAlign = "center";
    actx.textBaseline = "middle";
    actx.fillText("生地の上へ移動（クリック）", 242, 65);
    const arrTex = new THREE.CanvasTexture(arrCan);
    arrTex.colorSpace = THREE.SRGBColorSpace;
    this.flashMoveArrow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.32, 0.4),
      new THREE.MeshBasicMaterial({ map: arrTex, transparent: true, side: THREE.DoubleSide })
    );
    this.flashMoveArrow.position.set(3.55, 2.28, 2.55);
    this.flashMoveArrow.visible = false;
    this.scene.add(this.flashMoveArrow);

    // Silver bolts grid on top of heater box (4 x 3 matching photo!)
    for (const bx of [-1.22, -0.92, -0.62, -0.34]) {
      for (const bz of [-0.34, 0, 0.34]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.025, 8), chromeMat);
        b.position.set(bx, 1.995, bz);
        group.add(b);
      }
    }

    // Yellow heat warning sticker on front-facing side of heater box
    const warnSticker = new THREE.Mesh(
      new THREE.PlaneGeometry(0.13, 0.11),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    warnSticker.position.set(-0.42, 1.9, 0.495);
    group.add(warnSticker);

    // Curved Insulated Metal Handle extending from outer front edge (絶縁する金属製のハンドル!)
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.39, 1.9, 0),
      new THREE.Vector3(-1.58, 1.95, 0.08),
      new THREE.Vector3(-1.68, 2.18, 0.12),
      new THREE.Vector3(-1.64, 2.42, 0.1),
    ]);
    const handleGeo = new THREE.TubeGeometry(handleCurve, 20, 0.018, 10, false);
    const handleMesh = new THREE.Mesh(handleGeo, chromeMat);
    group.add(handleMesh);

    // Glowing Infrared Heater Underside
    this.flashHeaterCoilMat = new THREE.MeshStandardMaterial({
      color: 0x331100,
      emissive: 0xff4d00,
      emissiveIntensity: 0.05,
    });
    const heaterUnderside = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.86), this.flashHeaterCoilMat);
    heaterUnderside.rotation.x = Math.PI / 2;
    heaterUnderside.position.set(-0.78, 1.81, 0);
    group.add(heaterUnderside);

    this.flashGarment = null; // Uses the actual garment on the rotary press platen!
    this.state.flashOverPlaten = false;
    this.standFlashGroup = group;
    this.scene.add(group);
  }

  setFlashOverPlaten(over) {
    this.state.flashOverPlaten = Boolean(over);
    if (this.flashHeadOutline) {
      this.flashHeadOutline.visible = !this.state.flashOverPlaten;
    }
    if (this.flashMoveArrow) {
      this.flashMoveArrow.visible = this.state.station === "dry_flash" && !this.state.flashOverPlaten;
    }
  }

  setHoveredFlashDryer(hovered) {
    if (!this.flashHeadOutlineMat) return;
    const canMove = this.state.station === "dry_flash" && !this.state.flashOverPlaten;
    this.flashHeadOutlineMat.color.set(hovered && canMove ? 0x22c55e : 0xffffff);
    this.canvas.style.cursor = hovered && canMove ? "pointer" : "";
  }

  raycastFlashDryer(clientX, clientY) {
    if (!this.standFlashGroup || !this.standFlashGroup.visible) return false;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.standFlashGroup.children, true);
    return hits.length > 0;
  }

  _buildHeatPressStation() {
    const hp = createHeatPressStation(THREE, {
      garmentTexture: this.garmentTexture,
      makeRectCanvas: (w, h) => this._makeRectCanvas(w, h),
    });
    this.heatPressGroup = hp.heatPressGroup;
    this.heatPressGarment = hp.heatPressGarment;
    this.heatPressPaper = hp.heatPressPaper;
    this.heatPressPivot = hp.heatPressPivot;
    this.heatPressSteam = hp.heatPressSteam;
    this.heatPressSteamPuffs = hp.heatPressSteamPuffs;
    this.heatPressLight = hp.heatPressLight;
    this.heatPressState = hp.heatPressState;
    this.scene.add(this.heatPressGroup);
  }

  _buildDryingRack() {
    // Screen Drying Rack at x = 4.6, z = -2.1
    const group = new THREE.Group();
    group.position.set(4.6, 0, -2.1);
    // Brighter metallic steel rack so shelves stand out crisply against the studio wall
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.48, roughness: 0.4 });

    for (const sx of [-0.95, 0.95]) {
      for (const sz of [-0.75, 0.75]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.2, 0.06), frameMat);
        post.position.set(sx, 1.1, sz);
        group.add(post);
      }
    }
    for (let i = 0; i < 4; i++) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.04, 1.5), frameMat);
      rail.position.y = 0.55 + i * 0.45;
      group.add(rail);
    }

    // Open Silkscreen Ink Jar resting on the UPPER shelf (i=3, top y=1.92) right above the stored screen!
    this.rackInkJarGroup = new THREE.Group();
    this.rackInkJarGroup.position.set(0.32, 2.09, 0.25);

    this.rackInkBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.175, 0.175, 0.24, 24),
      new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.2 })
    );
    this.rackInkBody.position.y = -0.02;
    this.rackInkBody.userData.rackInk = true;

    const rackJarShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.19, 0.29, 24, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.34,
        roughness: 0.1,
        clearcoat: 1.0,
        side: THREE.DoubleSide,
      })
    );
    rackJarShell.userData.rackInk = true;

    const rackJarTopRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.185, 0.012, 10, 24),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3 })
    );
    rackJarTopRim.rotation.x = Math.PI / 2;
    rackJarTopRim.position.y = 0.145;
    rackJarTopRim.userData.rackInk = true;

    // High-Visibility Ink Jar Cap (dark slate + crisp white/silver collar & top seal ring so it never blends into the dark wall!)
    this.rackInkLid = new THREE.Group();
    const lidCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.205, 0.205, 0.068, 28),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.32, metalness: 0.25 })
    );
    const lidWhiteBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.209, 0.209, 0.018, 28),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.1 })
    );
    lidWhiteBand.position.y = -0.022;
    const lidGrip = new THREE.Mesh(
      new THREE.TorusGeometry(0.198, 0.011, 10, 28),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.35 })
    );
    lidGrip.rotation.x = Math.PI / 2;
    lidGrip.position.y = 0.032;
    const lidTopDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.16, 24),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35 })
    );
    lidTopDisc.rotation.x = -Math.PI / 2;
    lidTopDisc.position.y = 0.036;
    [lidCyl, lidWhiteBand, lidGrip, lidTopDisc].forEach((m) => {
      m.userData.rackInk = true;
    });
    this.rackInkLid.add(lidCyl, lidWhiteBand, lidGrip, lidTopDisc);
    this.rackInkLid.position.set(0.32, -0.115, 0.08);
    this.rackInkLid.rotation.set(0, 0, -0.25);

    this.rackLidAnim = { targetClosed: false, progress: 0 };

    // Green "✓ フタ密閉済" confirmation ring & badge shown when jar lid is closed!
    this.rackClosedInkBadge = new THREE.Group();
    const closedRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.225, 0.014, 10, 32),
      new THREE.MeshBasicMaterial({ color: 0x4ade80 })
    );
    closedRing.rotation.x = Math.PI / 2;
    closedRing.position.y = 0.175;
    const closedLblCan = this._makeRectCanvas(420, 96);
    const clc = closedLblCan.getContext("2d");
    clc.fillStyle = "rgba(6, 78, 59, 0.94)";
    clc.fillRect(0, 0, 420, 96);
    clc.strokeStyle = "#4ade80";
    clc.lineWidth = 8;
    clc.strokeRect(4, 4, 412, 88);
    clc.fillStyle = "#ecfdf5";
    clc.font = "900 34px sans-serif";
    clc.textAlign = "center";
    clc.textBaseline = "middle";
    clc.fillText("✓ フタ密閉済", 210, 50);
    const closedLblMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.58, 0.135),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(closedLblCan), side: THREE.DoubleSide })
    );
    closedLblMesh.position.set(0, 0.34, 0.05);
    this.rackClosedInkBadge.add(closedRing, closedLblMesh);
    this.rackClosedInkBadge.visible = false;
    this.rackInkJarGroup.add(this.rackClosedInkBadge);

    // Highlight ring + self-lit badge showing unmistakably which ink jar is OPEN!
    this.rackOpenInkHighlight = new THREE.Group();
    this.rackOpenInkRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.92,
    });
    const openInkRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.23, 0.018, 12, 32),
      this.rackOpenInkRingMat
    );
    openInkRing.rotation.x = Math.PI / 2;
    openInkRing.position.y = 0.145;
    this.rackOpenInkHighlight.add(openInkRing);

    const openLblCan = this._makeRectCanvas(512, 128);
    const olc = openLblCan.getContext("2d");
    olc.fillStyle = "rgba(15, 23, 42, 0.95)";
    olc.fillRect(0, 0, 512, 128);
    olc.strokeStyle = "#facc15";
    olc.lineWidth = 10;
    olc.strokeRect(5, 5, 502, 118);
    olc.fillStyle = "#fde047";
    olc.font = "900 36px sans-serif";
    olc.textAlign = "center";
    olc.textBaseline = "middle";
    olc.fillText("⚠ フタ開き中！クリック", 256, 66);
    const openLblMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 0.19),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(openLblCan), side: THREE.DoubleSide })
    );
    openLblMesh.position.set(0, 0.34, 0.05);
    openLblMesh.userData.rackInk = true;
    this.rackOpenInkHighlight.add(openLblMesh);
    this.rackOpenInkHighlight.visible = false;
    this.rackInkJarGroup.add(this.rackOpenInkHighlight);

    // Highlighted target shelf (i=2, y=1.47) so player clearly sees WHERE to drag & store the screen!
    this.rackTargetShelfHighlight = new THREE.Group();
    this.rackTargetShelfHighlight.position.set(0, 1.485, 0);
    this.rackShelfGlowMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
    });
    const shelfPad = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 1.38), this.rackShelfGlowMat);
    shelfPad.rotation.x = -Math.PI / 2;
    this.rackTargetShelfHighlight.add(shelfPad);

    this.rackShelfEdgeMat = new THREE.LineBasicMaterial({ color: 0x34d399 });
    const shelfBoxOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.82, 0.36, 1.42)),
      this.rackShelfEdgeMat
    );
    shelfBoxOutline.position.y = 0.18;
    this.rackTargetShelfHighlight.add(shelfBoxOutline);

    const shelfLblCan = this._makeRectCanvas(512, 112);
    const slc = shelfLblCan.getContext("2d");
    slc.fillStyle = "rgba(6, 78, 59, 0.95)";
    slc.fillRect(0, 0, 512, 112);
    slc.strokeStyle = "#34d399";
    slc.lineWidth = 9;
    slc.strokeRect(5, 5, 502, 102);
    slc.fillStyle = "#ecfdf5";
    slc.font = "900 36px sans-serif";
    slc.textAlign = "center";
    slc.textBaseline = "middle";
    slc.fillText("⬇ ここに版をドラッグ収納", 256, 58);
    const shelfLblMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.05, 0.22),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shelfLblCan), side: THREE.DoubleSide })
    );
    shelfLblMesh.position.set(0, 0.18, 0.76);
    this.rackTargetShelfHighlight.add(shelfLblMesh);
    this.rackTargetShelfHighlight.visible = false;
    group.add(this.rackTargetShelfHighlight);

    this.rackInkJarGroup.add(this.rackInkBody, rackJarShell, rackJarTopRim, this.rackInkLid);
    group.add(this.rackInkJarGroup);

    // --- Workshop Storage Props so it's immediately obvious where inks, spatulas & squeegees normally live! ---
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xc58b51, roughness: 0.65 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.55 });
    const capBlackMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.35 });
    const clearMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.34,
      roughness: 0.12,
      side: THREE.DoubleSide,
    });

    // Top shelf (y=1.92) Left: Lineup of 3 colorful spare silkscreen ink jars (closed)
    const spareInkCols = [0xc1121f, 0xe76f51, 0x2a9d8f];
    spareInkCols.forEach((hex, idx) => {
      const jar = new THREE.Group();
      jar.position.set(-0.68 + idx * 0.28, 2.04, -0.22);
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.105, 0.105, 0.2, 16),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.25 })
      );
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.22, 16, 1, true), clearMat);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.122, 0.045, 16), capBlackMat);
      cap.position.y = 0.12;
      jar.add(body, wall, cap);
      group.add(jar);
    });

    // Top shelf (y=1.92) Front-left: Metal tray holding 3 clean spatulas (ヘラ置き場)
    const spTray = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.03, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.6 })
    );
    spTray.position.set(-0.5, 1.935, 0.36);
    group.add(spTray);
    for (let s = 0; s < 3; s++) {
      const sp = new THREE.Group();
      sp.position.set(-0.64 + s * 0.14, 1.965, 0.36);
      const h = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.18, 8),
        new THREE.MeshStandardMaterial({ color: 0xe76f51, roughness: 0.5 })
      );
      h.rotation.x = Math.PI / 2;
      h.position.z = 0.07;
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, 0.01, 0.13),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 })
      );
      b.position.z = -0.05;
      sp.add(h, b);
      group.add(sp);
    }

    // Shelf 2 (i=1, top y=1.02): Wooden Squeegee Storage Row (スキージ置き場) + Spray Can + Masking Tape!
    for (let q = 0; q < 2; q++) {
      const sq = new THREE.Group();
      sq.position.set(-0.22, 1.09, -0.25 + q * 0.42);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.13, 0.055), woodMat);
      handle.position.y = 0.03;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.03, 0.07, 0.018), rubberMat);
      blade.position.y = -0.05;
      sq.add(handle, blade);
      group.add(sq);
    }

    // Spare Yellow Spray Adhesive Can & Cream Masking Tape roll on Shelf 2 right side
    const spareSpray = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.28, 16),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 })
    );
    spareSpray.position.set(0.68, 1.16, 0.24);
    const spareCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.062, 0.06, 14),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    );
    spareCap.position.set(0.68, 1.33, 0.24);
    const tapeRoll = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.032, 10, 22),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.7 })
    );
    tapeRoll.rotation.x = Math.PI / 2;
    tapeRoll.position.set(0.62, 1.055, -0.22);
    group.add(spareSpray, spareCap, tapeRoll);

    // Bottom Shelf (i=0, top y=0.57): Stack of spare wooden screen frames + clean folded rags
    const spareFrame = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.07, 1.1), woodMat);
    spareFrame.position.set(-0.2, 0.605, 0);
    const cleanRagStack = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.14, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.9 })
    );
    cleanRagStack.position.set(0.62, 0.64, 0.15);
    group.add(spareFrame, cleanRagStack);

    this.dryingRack = group;
    this.scene.add(group);
  }

  _buildActiveScreen() {
    const group = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.7 });

    const frameW = 1.62;
    const frameH = 1.62;
    const bar = 0.12;
    const depth = 0.088;
    this.screenFrameDepth = depth;

    const top = new THREE.Mesh(new THREE.BoxGeometry(frameW, bar, depth), woodMat);
    top.position.y = frameH / 2 - bar / 2;
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(frameW, bar, depth), woodMat);
    bottom.position.y = -frameH / 2 + bar / 2;
    const left = new THREE.Mesh(new THREE.BoxGeometry(bar, frameH - bar * 2, depth), woodMat);
    left.position.x = -frameW / 2 + bar / 2;
    const right = new THREE.Mesh(new THREE.BoxGeometry(bar, frameH - bar * 2, depth), woodMat);
    right.position.x = frameW / 2 - bar / 2;
    group.add(top, bottom, left, right);

    // Subtle darker inner recess walls visible when FRONT (おもて・凹みあり) faces UP!
    this.screenInnerWalls = new THREE.Group();
    const innerMat = new THREE.MeshStandardMaterial({ color: 0x8f663c, roughness: 0.85 });
    const innerSpan = frameW - bar * 2;
    const wallT = 0.012;
    const iwTop = new THREE.Mesh(new THREE.BoxGeometry(innerSpan, wallT, depth - 0.008), innerMat);
    iwTop.position.set(0, innerSpan / 2 - wallT / 2, 0);
    const iwBot = new THREE.Mesh(new THREE.BoxGeometry(innerSpan, wallT, depth - 0.008), innerMat);
    iwBot.position.set(0, -innerSpan / 2 + wallT / 2, 0);
    const iwLeft = new THREE.Mesh(new THREE.BoxGeometry(wallT, innerSpan, depth - 0.008), innerMat);
    iwLeft.position.set(-innerSpan / 2 + wallT / 2, 0, 0);
    const iwRight = new THREE.Mesh(new THREE.BoxGeometry(wallT, innerSpan, depth - 0.008), innerMat);
    iwRight.position.set(innerSpan / 2 - wallT / 2, 0, 0);
    this.screenInnerWalls.add(iwTop, iwBot, iwLeft, iwRight);
    group.add(this.screenInnerWalls);

    // Flat flush orange border overlay visible when BACK (うら・凹凸なしフラット面 / Image 2!) faces UP!
    this.screenFlatBorder = new THREE.Group();
    const flatBorderMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
    const fbZ = depth / 2 + 0.0005;
    const fbLeft = new THREE.Mesh(new THREE.PlaneGeometry(bar, frameH - bar * 2), flatBorderMat);
    fbLeft.position.set(-frameW / 2 + bar / 2, 0, fbZ);
    const fbRight = new THREE.Mesh(new THREE.PlaneGeometry(bar, frameH - bar * 2), flatBorderMat);
    fbRight.position.set(frameW / 2 - bar / 2, 0, fbZ);
    this.screenFlatBorder.add(fbLeft, fbRight);
    this.screenFlatBorder.visible = false;
    group.add(this.screenFlatBorder);

    // Interactive top & bottom wooden edge surfaces (for 22.5cm ruler + black marker marks!)
    this.topEdgePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(frameW, bar),
      new THREE.MeshStandardMaterial({ map: this.topEdgeTexture, roughness: 0.65 })
    );
    this.topEdgePlane.position.set(0, frameH / 2 - bar / 2, depth / 2 + 0.002);
    this.topEdgePlane.userData.edge = "top";
    group.add(this.topEdgePlane);

    this.bottomEdgePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(frameW, bar),
      new THREE.MeshStandardMaterial({ map: this.bottomEdgeTexture, roughness: 0.65 })
    );
    this.bottomEdgePlane.position.set(0, -frameH / 2 + bar / 2, depth / 2 + 0.002);
    this.bottomEdgePlane.userData.edge = "bottom";
    group.add(this.bottomEdgePlane);

    this.screenMeshPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(frameW - bar * 2, frameH - bar * 2),
      new THREE.MeshStandardMaterial({
        map: this.meshTexture,
        transparent: true,
        side: THREE.DoubleSide,
        roughness: 0.55,
      })
    );
    group.add(this.screenMeshPlane);

    // Transparent film positive overlay (mounted during Step 3-2)
    this.mountFilmGroup = new THREE.Group();
    this.mountFilmGroup.position.set(0, 0, depth / 2 + 0.014);
    this.mountFilmGroup.visible = false;

    const filmSheet = new THREE.Mesh(
      new THREE.PlaneGeometry(frameW - bar * 2, frameH - bar * 2),
      new THREE.MeshBasicMaterial({
        map: this.mountFilmTexture,
        transparent: true,
        side: THREE.DoubleSide,
      })
    );
    this.mountFilmGroup.add(filmSheet);

    // Subtle glossy film border
    const borderGeo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(frameW - bar * 2, frameH - bar * 2));
    const borderLine = new THREE.LineSegments(
      borderGeo,
      new THREE.LineBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.65 })
    );
    this.mountFilmGroup.add(borderLine);

    // 2 Horizontal tape strips at top-center & bottom-center edge (matching Image 2!)
    this.filmTapeGroup = new THREE.Group();
    this.filmTapeGroup.visible = false;
    const tapeMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
    });
    for (const ty of [0.69, -0.69]) {
      const tape = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.085), tapeMat);
      tape.position.set(0, ty, 0.006);
      this.filmTapeGroup.add(tape);
    }
    this.mountFilmGroup.add(this.filmTapeGroup);
    group.add(this.mountFilmGroup);

    // 3D Twin-Tip Permanent Marker Pen (油性マジック — generic design with white rings & ribbed rear cap, NO brand name!)
    this.markerPen = new THREE.Group();
    const penPivot = new THREE.Group();
    // Tilt at natural writing angle so the entire barrel, white rings & ribbed cap are clearly visible from above!
    penPivot.rotation.set(-0.48, 0.32, -0.22);

    // Generic black barrel CanvasTexture with white collar rings & "< 太  油性  細 >" graphic (no brand name)
    const mkCan = document.createElement("canvas");
    mkCan.width = 256;
    mkCan.height = 256;
    const mkCtx = mkCan.getContext("2d");
    mkCtx.fillStyle = "#181c24";
    mkCtx.fillRect(0, 0, 256, 256);
    // Two crisp white band stripes near ends of barrel
    mkCtx.fillStyle = "#f8fafc";
    mkCtx.fillRect(0, 14, 256, 12);
    mkCtx.fillRect(0, 230, 256, 12);
    // Generic white double-arrow emblem (no brand/product name)
    mkCtx.strokeStyle = "#f8fafc";
    mkCtx.lineWidth = 5;
    mkCtx.strokeRect(42, 62, 172, 132);
    mkCtx.fillStyle = "#f8fafc";
    mkCtx.font = "bold 28px 'Noto Sans JP', sans-serif";
    mkCtx.textAlign = "center";
    mkCtx.textBaseline = "middle";
    mkCtx.fillText("▲ 太", 128, 92);
    mkCtx.font = "bold 24px 'Noto Sans JP', sans-serif";
    mkCtx.fillText("油性", 128, 128);
    mkCtx.font = "bold 28px 'Noto Sans JP', sans-serif";
    mkCtx.fillText("▼ 細", 128, 164);
    const mkTex = new THREE.CanvasTexture(mkCan);
    mkTex.colorSpace = THREE.SRGBColorSpace;

    const penBlackMat = new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.28, metalness: 0.15 });
    const penBarrelMat = new THREE.MeshStandardMaterial({ map: mkTex, roughness: 0.28, metalness: 0.12 });
    const penCollarMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.2 });
    const penNibMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.7 });

    // Main barrel (along +Z from z=0.11 to z=0.39)
    const penBody = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.28, 20), penBarrelMat);
    penBody.rotation.x = Math.PI / 2;
    penBody.position.z = 0.25;

    // Stepped tapered front collar (z=0.04..0.11)
    const penCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.017, 0.075, 18), penCollarMat);
    penCollar.rotation.x = Math.PI / 2;
    penCollar.position.z = 0.075;

    // Fine felt writing nib touching z=0
    const penTip = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.005, 0.042, 12), penNibMat);
    penTip.rotation.x = Math.PI / 2;
    penTip.position.z = 0.02;

    // Rear ribbed cap on the opposite (+Z) end (z=0.39..0.54)
    const rearCap = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.036, 0.15, 16), penBlackMat);
    rearCap.rotation.x = Math.PI / 2;
    rearCap.position.z = 0.465;
    penPivot.add(penBody, penCollar, penTip, rearCap);

    // 8 subtle longitudinal grip ridges around the rear cap (signature twin-marker detail!)
    for (let r = 0; r < 8; r++) {
      const ang = (r / 8) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.135), penCollarMat);
      rib.position.set(Math.cos(ang) * 0.037, Math.sin(ang) * 0.037, 0.465);
      penPivot.add(rib);
    }

    this.markerPen.add(penPivot);
    this.markerPen.position.set(0.4, 0.75, 0.14);
    this.markerPen.visible = false;
    group.add(this.markerPen);

    this.activeScreen = group;
    this.setScreenFace("front");

    // Step 5-3: Masking tape slots (4 inner edges forming the square + top/bottom tombo covers!)
    this.maskingTapeGroup = new THREE.Group();
    this.maskingTapeGroup.position.set(0, 0, -depth / 2 + 0.014);
    this.maskingSlots = {};
    const slotDefs = [
      { key: "edge_top", w: 1.44, h: 0.11, x: 0, y: 0.65 },
      { key: "edge_bottom", w: 1.44, h: 0.11, x: 0, y: -0.65 },
      { key: "edge_left", w: 0.11, h: 1.44, x: -0.65, y: 0 },
      { key: "edge_right", w: 0.11, h: 1.44, x: 0.65, y: 0 },
      { key: "tombo_top", w: 0.24, h: 0.12, x: 0, y: 0.61, z: 0.004 },
      { key: "tombo_bottom", w: 0.24, h: 0.12, x: 0, y: -0.61, z: 0.004 },
    ];
    for (const def of slotDefs) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(def.w, def.h), mat);
      mesh.position.set(def.x, def.y, def.z || 0);
      mesh.userData.maskKey = def.key;
      mesh.visible = false;
      this.maskingTapeGroup.add(mesh);
      this.maskingSlots[def.key] = mesh;
    }
    group.add(this.maskingTapeGroup);

    this.scene.add(group);
    this.drawFrameEdgeMarks({ showRuler: false, topCm: null, bottomCm: null });
  }

  setMaskingTapeState(appliedMap, showGuides = false, translucentTombo = false) {
    if (!this.maskingSlots) return;
    for (const [key, mesh] of Object.entries(this.maskingSlots)) {
      const applied = Boolean(appliedMap && appliedMap[key]);
      mesh.userData.applied = applied;
      if (applied) {
        mesh.visible = true;
        mesh.material.color.set(0xfef08a); // realistic cream-yellow masking tape
        const isTombo = key === "tombo_top" || key === "tombo_bottom";
        mesh.material.opacity = isTombo && translucentTombo ? 0.38 : 0.94;
      } else if (showGuides) {
        mesh.visible = true;
        mesh.material.color.set(0xfacc15); // high-contrast bright yellow click target on teal emulsion
        mesh.material.opacity = 0.62;
      } else {
        mesh.visible = false;
      }
    }
  }

  setMaskingHintSlot(key = null) {
    this.maskingHintKey = key || null;
  }

  getMaskingSlotScreenPos(key) {
    if (!this.maskingSlots || !this.maskingSlots[key]) return null;
    const mesh = this.maskingSlots[key];
    const v = new THREE.Vector3();
    mesh.getWorldPosition(v);
    v.project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: rect.left + ((v.x + 1) * 0.5) * rect.width,
      y: rect.top + ((-v.y + 1) * 0.5) * rect.height,
    };
  }

  raycastMaskingSlot(clientX, clientY) {
    if (!this.maskingSlots) return null;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const meshes = Object.values(this.maskingSlots).filter((m) => m.visible);
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length > 0 && hits[0].object.userData.maskKey) {
      return hits[0].object.userData.maskKey;
    }
    return null;
  }

  /**
   * Draw 45cm ruler markings & black permanent marker ticks on top & bottom frame edges
   */
  drawFrameEdgeMarks({ showRuler = false, topCm = null, bottomCm = null }) {
    const drawEdge = (canvas, markCm, isTop) => {
      const ctx = canvas.getContext("2d");
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = "#d4a373";
      ctx.fillRect(0, 0, w, h);

      if (showRuler) {
        ctx.strokeStyle = "rgba(30, 41, 59, 0.65)";
        ctx.fillStyle = "#1e293b";
        ctx.font = "bold 14px system-ui, sans-serif";
        ctx.textAlign = "center";

        // 0cm to 45cm ruler ticks (center is 22.5cm!)
        for (let cm = 0; cm <= 45; cm += 0.5) {
          const x = (cm / 45) * w;
          const isMajor = cm % 5 === 0;
          const isCenter = Math.abs(cm - 22.5) < 0.01;
          ctx.lineWidth = isCenter ? 3 : isMajor ? 2 : 1;
          ctx.strokeStyle = isCenter ? "#dc2626" : "rgba(30, 41, 59, 0.55)";
          const tickLen = isCenter ? 28 : isMajor ? 20 : 10;
          ctx.beginPath();
          if (isTop) {
            ctx.moveTo(x, h);
            ctx.lineTo(x, h - tickLen);
          } else {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, tickLen);
          }
          ctx.stroke();

          if (isCenter) {
            ctx.fillStyle = "#b91c1c";
            ctx.fillText("22.5cm", x, isTop ? 20 : h - 10);
          } else if (cm === 10 || cm === 35) {
            ctx.fillStyle = "#334155";
            ctx.fillText(`${cm}`, x, isTop ? 20 : h - 10);
          }
        }
      }

      // Draw actual black permanent marker line where user marked!
      if (markCm !== null) {
        const mx = (markCm / 45) * w;
        ctx.fillStyle = "#09090b";
        ctx.fillRect(mx - 4, 0, 8, h);
      }
    };

    drawEdge(this.topEdgeCanvas, topCm, true);
    drawEdge(this.bottomEdgeCanvas, bottomCm, false);
    this.topEdgeTexture.needsUpdate = true;
    this.bottomEdgeTexture.needsUpdate = true;
  }

  updateMountFilmTexture(stencilCanvas) {
    const ctx = this.mountFilmCanvas.getContext("2d");
    ctx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
    // Subtle translucent acetate sheet sheen
    ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    ctx.drawImage(stencilCanvas, 0, 0, TEX_SIZE, TEX_SIZE);
    this.mountFilmTexture.needsUpdate = true;
  }

  setMountFilmState({ visible, offsetX = 0, offsetY = 0, taped = false }) {
    this.mountFilmGroup.visible = visible;
    this.mountFilmGroup.position.x = offsetX * 0.28;
    this.mountFilmGroup.position.y = -offsetY * 0.28;
    this.filmTapeGroup.visible = taped;
  }

  setMarkerPenPos(edge, u) {
    const x = (u - 0.5) * 1.62;
    const y = edge === "top" ? 0.75 : -0.75;
    this.markerPen.position.set(x, y, 0.06);
  }

  raycastFrameEdge(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects([this.topEdgePlane, this.bottomEdgePlane], false);
    if (hits.length > 0 && hits[0].uv) {
      const u = hits[0].uv.x;
      const cm = Math.round(u * 45 * 10) / 10; // 0.0 to 45.0 cm
      return { edge: hits[0].object.userData.edge, u, cm };
    }
    return null;
  }

  _buildShowcase() {
    const group = new THREE.Group();
    group.position.set(-1.5, 0, 5.2);
    group.visible = false;

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.3, 0.9, 32),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.3 })
    );
    base.position.y = 0.45;
    group.add(base);

    this.showcaseDisplay = new THREE.Group();
    this.showcaseDisplay.position.set(0, 1.85, 0);
    // Initial default showcase garment (rebuilt dynamically per order in setOrderItem!)
    this.showcaseDisplay.add(
      createShowcaseGarmentGroup({
        garmentType: "tshirt",
        color: "#f3efe6",
        printTexture: this.garmentTexture,
      })
    );

    group.add(this.showcaseDisplay);
    this.showcaseGroup = group;
    this.scene.add(group);
  }

  _buildPackingStation() {
    // Dedicated Finishing & Packing Station at (-4.8, 0, 2.8) — clear of back desks, press & showcase!
    // Supports two body-dependent workflows:
    //  1) Hanger Rack (ハンガー掛け) for T-shirts / apparel
    //  2) OPP Poly Bag + Kraft Cardboard Shipping Box (袋詰め → 納品用段ボール梱包) for totes / aprons
    const group = new THREE.Group();
    group.position.set(-4.8, 0, 2.8);

    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.85 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.5 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.72 });
    const kraftMat = new THREE.MeshStandardMaterial({ color: 0xc2935b, roughness: 0.85 });
    const kraftInner = new THREE.MeshStandardMaterial({ color: 0x9c7242, roughness: 0.9 });
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0xead2a6, roughness: 0.45 });

    // --- 1) HANGER RACK SUBGROUP (ハンガー掛け) ---
    this.hangerStationGroup = new THREE.Group();
    const rackW = 1.65;
    const rackH = 2.05;
    const baseL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.65), darkSteel);
    baseL.position.set(-rackW / 2, 0.03, 0);
    const baseR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.65), darkSteel);
    baseR.position.set(rackW / 2, 0.03, 0);
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, rackH, 12), chromeMat);
    postL.position.set(-rackW / 2, rackH / 2, 0);
    const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, rackH, 12), chromeMat);
    postR.position.set(rackW / 2, rackH / 2, 0);
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, rackW + 0.16, 14), chromeMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(0, rackH, 0);
    this.hangerStationGroup.add(baseL, baseR, postL, postR, topBar);

    // 2 interactive hanging garment slots on the rack
    this.hangerSleeveMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e6, roughness: 0.88 });
    this.hungGarmentSlots = [];
    for (let i = 0; i < 2; i++) {
      const slot = new THREE.Group();
      const xPos = i === 0 ? -0.4 : 0.4;
      slot.position.set(xPos, rackH, 0);

      // Hook + triangular wooden hanger
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 14, Math.PI * 1.35), chromeMat);
      hook.position.set(0, 0.01, 0);
      const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.022, 0.02), woodMat);
      shoulderL.position.set(-0.12, -0.09, 0);
      shoulderL.rotation.z = 0.32;
      const shoulderR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.022, 0.02), woodMat);
      shoulderR.position.set(0.12, -0.09, 0);
      shoulderR.rotation.z = -0.32;
      const hangerBar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.018, 0.018), woodMat);
      hangerBar.position.set(0, -0.15, 0);

      // Realistic crew-neck T-shirt hanging cleanly from hanger (rebuilt per order color)
      const shirtPrint = new THREE.Mesh(
        new THREE.PlaneGeometry(0.54, 0.62),
        new THREE.MeshStandardMaterial({ map: this.garmentTexture, roughness: 0.88 })
      );
      shirtPrint.position.set(0, -0.5, 0.014);
      const hangerTrim = new THREE.Group();
      hangerTrim.position.set(0, -0.49, 0);
      hangerTrim.rotation.x = Math.PI / 2;
      slot.userData.hangerTrim = hangerTrim;

      slot.add(hook, shoulderL, shoulderR, hangerBar, hangerTrim, shirtPrint);
      slot.visible = false;
      this.hangerStationGroup.add(slot);
      this.hungGarmentSlots.push(slot);
    }

    // Waiting folded garment on a small bench below rack (clickable to hang next!)
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.7), woodMat);
    bench.position.set(0, 0.56, 0.28);
    const benchLegL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 0.6), darkSteel);
    benchLegL.position.set(-0.68, 0.28, 0.28);
    const benchLegR = benchLegL.clone();
    benchLegR.position.x = 0.68;
    this.hangerWaitingGarment = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.05, 0.62),
      new THREE.MeshStandardMaterial({ map: this.garmentTexture, roughness: 0.88 })
    );
    this.hangerWaitingGarment.position.set(0, 0.63, 0.28);
    this.hangerWaitingGarment.userData.packTarget = "hanger";
    this.hangerStationGroup.add(bench, benchLegL, benchLegR, this.hangerWaitingGarment);
    this.hangerStationGroup.visible = false;
    group.add(this.hangerStationGroup);

    // --- 2) BAG & CARDBOARD BOX PACKING SUBGROUP (OPP袋詰め → 納品用段ボール梱包) ---
    this.boxStationGroup = new THREE.Group();

    // Packing table
    const pTableTop = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 1.25), woodMat);
    pTableTop.position.set(0, 0.96, 0);
    pTableTop.receiveShadow = true;
    this.boxStationGroup.add(pTableTop);
    for (const [lx, lz] of [[-1.05, -0.52], [1.05, -0.52], [-1.05, 0.52], [1.05, 0.52]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.96, 0.07), darkSteel);
      leg.position.set(lx, 0.48, lz);
      this.boxStationGroup.add(leg);
    }

    // 1) Separate Clear Glossy OPP Poly Bag on the left of the table (x=-0.82) — opens mouth toward +X!
    // Built with subdivided parametric cloth-like film meshes so edges heat-seal smoothly (no rigid sandwich plates!)
    this.packOppBagGroup = new THREE.Group();
    this.packOppBagGroup.position.set(-0.82, 1.02, 0.08);
    const oppMat = new THREE.MeshPhysicalMaterial({
      color: 0xe8f6ff,
      transparent: true,
      opacity: 0.34,
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const oppRimMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.82 });

    const bagW = 0.54;
    const bagD = 0.58;
    const oppBottomGeo = new THREE.PlaneGeometry(bagW, bagD, 16, 16);
    if (oppBottomGeo.rotateX) oppBottomGeo.rotateX(-Math.PI / 2);
    const oppBottom = new THREE.Mesh(oppBottomGeo, oppMat);
    oppBottom.position.y = 0.008;

    const oppTopGeo = new THREE.PlaneGeometry(bagW, bagD, 24, 24);
    if (oppTopGeo.rotateX) oppTopGeo.rotateX(-Math.PI / 2);
    const oppTop = new THREE.Mesh(oppTopGeo, oppMat);
    oppTop.position.y = 0.008;
    this.oppTopSheet = oppTop;
    this.oppBagDims = { w: bagW, d: bagD };
    this.oppBagDeform = { openAmt: -1, fillAmt: -1 };
    this._updateOppBagMesh(0, 0);

    // Thin glossy cyan opening mouth indicator along the +X lip
    this.oppMouthRim = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.008, bagD * 0.98), oppRimMat);
    this.oppMouthRim.position.set(bagW * 0.5, 0.016, 0);

    // 3D Hand gripping the cyan opening mouth rim (+X side, matching Image 1 red box!) to pull the bag open
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.65 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
    this.oppBagHand = new THREE.Group();
    const oppPalm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.13), skinMat);
    const oppThumb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, 0.045), skinMat);
    oppThumb.position.set(-0.035, -0.025, 0.055);
    const oppWrist = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.16, 10), sleeveMat);
    oppWrist.rotation.z = Math.PI / 2;
    oppWrist.position.set(0.12, 0.02, 0);
    this.oppBagHand.add(oppPalm, oppThumb, oppWrist);
    this.oppBagHand.position.set(0.25, 0.14, 0.02);
    this.oppBagHand.visible = false;

    [oppBottom, oppTop, this.oppMouthRim, oppPalm, oppThumb, oppWrist].forEach((m) => {
      m.userData.packTarget = "open_bag";
    });
    this.packOppBagGroup.add(oppBottom, oppTop, this.oppMouthRim, this.oppBagHand);
    this.boxStationGroup.add(this.packOppBagGroup);

    // 2) Finished printed item with articulated hinged Left / Right / Bottom folding flaps (design always visible on top!)
    this.packItemGroup = new THREE.Group();
    this.packItemGroup.position.set(-0.16, 1.03, 0.08);
    this.packFabricBaseMat = new THREE.MeshStandardMaterial({ color: 0xefe9dc, roughness: 0.88 });
    const fabricBaseMat = this.packFabricBaseMat;
    const printedTopMat = new THREE.MeshStandardMaterial({ map: this.garmentTexture, roughness: 0.88 });

    // Center printed body (remains face-up with design clearly visible before & after folding!)
    const centerBody = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.032, 0.44), fabricBaseMat);
    centerBody.userData.packTarget = "item";
    const centerPrint = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.42), printedTopMat);
    centerPrint.rotation.x = -Math.PI / 2;
    centerPrint.position.y = 0.018;
    centerPrint.userData.packTarget = "item";
    this.packItemGroup.add(centerBody, centerPrint);

    // Articulated Left Flap (hinges inward underneath/over on fold!)
    this.foldFlapL = new THREE.Group();
    this.foldFlapL.position.set(-0.2, 0, 0);
    const flL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.026, 0.44), fabricBaseMat);
    flL.position.x = -0.09;
    flL.userData.packTarget = "item";
    this.foldFlapL.add(flL);
    this.packItemGroup.add(this.foldFlapL);

    // Articulated Right Flap
    this.foldFlapR = new THREE.Group();
    this.foldFlapR.position.set(0.2, 0, 0);
    const flR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.026, 0.44), fabricBaseMat);
    flR.position.x = 0.09;
    flR.userData.packTarget = "item";
    this.foldFlapR.add(flR);
    this.packItemGroup.add(this.foldFlapR);

    // Articulated Bottom Flap
    this.foldFlapB = new THREE.Group();
    this.foldFlapB.position.set(0, 0, 0.22);
    const flB = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.026, 0.18), fabricBaseMat);
    flB.position.z = 0.09;
    flB.userData.packTarget = "item";
    this.foldFlapB.add(flB);
    this.packItemGroup.add(this.foldFlapB);

    // 3D Carrying Hand that holds the folded garment when putting into OPP bag & lifting over cardboard box!
    this.packCarryHand = new THREE.Group();
    const cPalm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, 0.15), skinMat);
    cPalm.position.set(0, 0.06, 0.06);
    const cArm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.36, 12), sleeveMat);
    cArm.rotation.x = Math.PI / 2.6;
    cArm.position.set(0.02, 0.15, 0.25);
    this.packCarryHand.add(cPalm, cArm);
    this.packCarryHand.visible = false;
    this.packItemGroup.add(this.packCarryHand);
    this.boxStationGroup.add(this.packItemGroup);

    // Smooth animation targets & realistic mouth-entry + high-arc box drop trajectory state
    this.packAnimTargets = {
      itemPos: new THREE.Vector3(-0.16, 1.03, 0.08),
      bagPos: new THREE.Vector3(-0.82, 1.02, 0.08),
      bagOpenTarget: 0,
      bagOpenCur: 0,
      bagFillTarget: 0,
      bagFillCur: 0,
      foldTarget: 0,
      foldProgress: 0,
      slideArc: null, // { t, from, entry, to }
      boxArc: null,   // { t, fromItem, toItem, fromBag, toBag, peakY }
    };

    // Right on table: Realistic Kraft Cardboard Shipping Box with foldable top flaps + label
    this.cardboardBoxGroup = new THREE.Group();
    this.cardboardBoxGroup.position.set(0.64, 1.0, 0.04);

    const bw = 0.88;
    const bh = 0.52;
    const bd = 0.84;
    const wallT = 0.03;

    const boxBottom = new THREE.Mesh(new THREE.BoxGeometry(bw, wallT, bd), kraftInner);
    boxBottom.position.y = wallT / 2;
    const boxFront = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, wallT), kraftMat);
    boxFront.position.set(0, bh / 2, bd / 2);
    const boxBack = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, wallT), kraftMat);
    boxBack.position.set(0, bh / 2, -bd / 2);
    const boxLeft = new THREE.Mesh(new THREE.BoxGeometry(wallT, bh, bd), kraftMat);
    boxLeft.position.set(-bw / 2, bh / 2, 0);
    const boxRight = new THREE.Mesh(new THREE.BoxGeometry(wallT, bh, bd), kraftMat);
    boxRight.position.set(bw / 2, bh / 2, 0);

    // Crisp Japanese "納品用 / 取扱注意" shipping label on the front of the box
    const lblCan = document.createElement("canvas");
    lblCan.width = 256;
    lblCan.height = 128;
    const lctx = lblCan.getContext("2d");
    lctx.fillStyle = "#f8fafc";
    lctx.fillRect(0, 0, 256, 128);
    lctx.strokeStyle = "#dc2626";
    lctx.lineWidth = 6;
    lctx.strokeRect(8, 8, 240, 112);
    lctx.fillStyle = "#dc2626";
    lctx.font = "bold 30px 'Noto Sans JP', sans-serif";
    lctx.textAlign = "center";
    lctx.fillText("納品用・取扱注意", 128, 56);
    lctx.fillStyle = "#1e293b";
    lctx.font = "bold 22px sans-serif";
    lctx.fillText("SILKSCREEN STUDIO", 128, 96);
    const lblTex = new THREE.CanvasTexture(lblCan);
    lblTex.colorSpace = THREE.SRGBColorSpace;
    const boxLabel = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.21),
      new THREE.MeshBasicMaterial({ map: lblTex })
    );
    boxLabel.position.set(0, bh * 0.52, bd / 2 + 0.018);

    // Foldable left & right cardboard flaps (hinged at top edges)
    this.boxFlapL = new THREE.Group();
    this.boxFlapL.position.set(-bw / 2, bh, 0);
    const flapLMesh = new THREE.Mesh(new THREE.BoxGeometry(bw / 2, 0.024, bd - 0.02), kraftMat);
    flapLMesh.position.x = bw / 4;
    this.boxFlapL.add(flapLMesh);

    this.boxFlapR = new THREE.Group();
    this.boxFlapR.position.set(bw / 2, bh, 0);
    const flapRMesh = new THREE.Mesh(new THREE.BoxGeometry(bw / 2, 0.024, bd - 0.02), kraftMat);
    flapRMesh.position.x = -bw / 4;
    this.boxFlapR.add(flapRMesh);

    // Craft tape sealing the closed top flaps
    this.boxTapeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.012, bd + 0.04), tapeMat);
    this.boxTapeStrip.position.set(0, bh + 0.02, 0);
    this.boxTapeStrip.visible = false;

    [boxBottom, boxFront, boxBack, boxLeft, boxRight, flapLMesh, flapRMesh, boxLabel].forEach((m) => {
      m.userData.packTarget = "box";
    });
    this.cardboardBoxGroup.add(
      boxBottom,
      boxFront,
      boxBack,
      boxLeft,
      boxRight,
      boxLabel,
      this.boxFlapL,
      this.boxFlapR,
      this.boxTapeStrip
    );
    this.boxStationGroup.add(this.cardboardBoxGroup);
    this.boxStationGroup.visible = false;
    group.add(this.boxStationGroup);

    this.packingGroup = group;
    this.scene.add(group);
  }

  /**
   * Mathematically deform the top OPP poly bag film so it looks like real flexible glossy plastic:
   * - Heat-sealed edges (-X, -Z, +Z) meet the bottom sheet smoothly (zero rigid sandwich gap!)
   * - When filled (fillAmt): C∞ superellipse pillow dome hugs the folded garment + subtle cellophane crinkle
   * - When opened (openAmt): right mouth (+X) arches smoothly upward with a natural tent curve
   */
  _updateOppBagMesh(openAmt = 0, fillAmt = 0) {
    if (!this.oppTopSheet || !this.oppBagDims) return;
    if (
      this.oppBagDeform &&
      Math.abs(this.oppBagDeform.openAmt - openAmt) < 0.004 &&
      Math.abs(this.oppBagDeform.fillAmt - fillAmt) < 0.004
    ) {
      return;
    }
    this.oppBagDeform = { openAmt, fillAmt };

    const geo = this.oppTopSheet.geometry;
    if (!geo || !geo.attributes || !geo.attributes.position || typeof geo.attributes.position.setXYZ !== "function") {
      return;
    }
    const pos = geo.attributes.position;
    const halfW = this.oppBagDims.w * 0.5;
    const halfD = this.oppBagDims.d * 0.5;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const nx = Math.max(-1, Math.min(1, x / halfW));
      const nz = Math.max(-1, Math.min(1, z / halfD));

      const envX = Math.max(0, 1 - Math.pow(Math.abs(nx), 4.2));
      const envZ = Math.max(0, 1 - Math.pow(Math.abs(nz), 4.2));
      const pillow = Math.pow(envX * envZ, 0.42);
      const fillH = fillAmt * (0.068 * pillow + 0.008 * Math.max(0, envZ));

      const uMouth = (nx + 1) * 0.5;
      const archTent = 1 + 0.24 * (1 - nz * nz);
      const openH = openAmt * Math.pow(uMouth, 1.55) * 0.21 * archTent;

      const crinkle =
        (fillAmt * 0.0024 + openAmt * 0.003) *
        Math.sin(nx * 9.0 + nz * 6.5) *
        Math.max(0, 1 - Math.abs(nz) * 0.85);

      const y = 0.003 + Math.max(fillH, openH) + crinkle;
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    if (typeof geo.computeVertexNormals === "function") {
      geo.computeVertexNormals();
    }
  }

  setPackingState({
    mode = "pack",
    hungCount = 0,
    bagOpened = false,
    folded = false,
    slidIn = false,
    boxed = false,
    taped = false,
  }) {
    if (!this.hangerStationGroup || !this.boxStationGroup) return;
    const isHanger = mode === "hanger";
    this.hangerStationGroup.visible = isHanger;
    this.boxStationGroup.visible = !isHanger;

    if (isHanger) {
      this.hungGarmentSlots.forEach((slot, idx) => {
        slot.visible = idx < hungCount;
      });
      this.hangerWaitingGarment.visible = hungCount < this.hungGarmentSlots.length;
    } else if (this.packAnimTargets) {
      const prevSlid = Boolean(this._prevPackSlid);
      const prevBoxed = Boolean(this._prevPackBoxed);
      this._prevPackSlid = slidIn;
      this._prevPackBoxed = boxed;

      // 1) OPP bag mouth opened by 3D hand gripping the cyan mouth rim (+X side)
      if (this.oppBagHand) this.oppBagHand.visible = bagOpened && !slidIn && !boxed;
      this.packAnimTargets.foldTarget = folded ? 1 : 0;

      if (boxed) {
        this.packAnimTargets.bagOpenTarget = 0;
        this.packAnimTargets.bagFillTarget = 1;
        this.packAnimTargets.slideArc = null;
        if (!prevBoxed) {
          // High parabolic lift-and-drop arc OVER the open cardboard box rim (Image 4!)
          this.packAnimTargets.boxArc = {
            t: 0,
            fromItem: this.packItemGroup.position.clone(),
            toItem: new THREE.Vector3(0.64, 1.12, 0.04),
            fromBag: this.packOppBagGroup.position.clone(),
            toBag: new THREE.Vector3(0.64, 1.09, 0.04),
            peakY: 2.02,
          };
        }
        this.packAnimTargets.bagPos.set(0.64, 1.09, 0.04);
        this.packAnimTargets.itemPos.set(0.64, 1.12, 0.04);
      } else if (slidIn) {
        this.packAnimTargets.boxArc = null;
        this.packAnimTargets.bagPos.set(-0.78, 1.02, 0.08);
        this.packAnimTargets.bagOpenTarget = 0;
        this.packAnimTargets.bagFillTarget = 1;
        if (!prevSlid) {
          // 2-phase mouth insertion: align at open +X mouth -> slide horizontally INSIDE the bag!
          this.packAnimTargets.slideArc = {
            t: 0,
            from: this.packItemGroup.position.clone(),
            entry: new THREE.Vector3(-0.26, 1.062, 0.08),
            to: new THREE.Vector3(-0.78, 1.048, 0.08),
          };
        }
        this.packAnimTargets.itemPos.set(-0.78, 1.048, 0.08);
      } else if (bagOpened) {
        this.packAnimTargets.slideArc = null;
        this.packAnimTargets.boxArc = null;
        this.packAnimTargets.bagPos.set(-0.82, 1.02, 0.08);
        this.packAnimTargets.bagOpenTarget = 1;
        this.packAnimTargets.bagFillTarget = 0;
        this.packAnimTargets.itemPos.set(-0.16, 1.03, 0.08);
      } else {
        this.packAnimTargets.slideArc = null;
        this.packAnimTargets.boxArc = null;
        this.packAnimTargets.foldProgress = 0;
        this.packAnimTargets.bagPos.set(-0.82, 1.02, 0.08);
        this.packAnimTargets.bagOpenTarget = 0;
        this.packAnimTargets.bagFillTarget = 0;
        this.packAnimTargets.itemPos.set(-0.16, 1.03, 0.08);
        this.packItemGroup.position.set(-0.16, 1.03, 0.08);
        this.packOppBagGroup.position.set(-0.82, 1.02, 0.08);
        if (this.packCarryHand) this.packCarryHand.visible = false;
      }

      // 3) Cardboard box flaps & craft tape
      this.boxFlapL.rotation.z = taped ? 0 : 2.15;
      this.boxFlapR.rotation.z = taped ? 0 : -2.15;
      this.boxTapeStrip.visible = taped;
    }
  }

  raycastPackingTarget(clientX, clientY) {
    if (!this.packingGroup) return null;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const activeGroup = this.hangerStationGroup.visible ? this.hangerStationGroup : this.boxStationGroup;
    const hits = this.raycaster.intersectObjects(activeGroup.children, true);
    for (const h of hits) {
      if (h.object.userData?.packTarget) return h.object.userData.packTarget;
    }
    return null;
  }

  /**
   * Composite clean white platen + clamped subtle damp spray-adhesive sheen + black center line
   */
  _compositePlatenCanvas() {
    const ctx = this.platenCanvas.getContext("2d");
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#f8f9fa";
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

    // Light-gray damp adhesive mist layer — clearly visible against white platen, clamped via globalAlpha
    if (this.platenGlueBuffer) {
      ctx.save();
      ctx.globalAlpha = 0.48;
      ctx.drawImage(this.platenGlueBuffer, 0, 0);
      ctx.restore();
    }

    // Prominent BLACK VERTICAL CENTER LINE (for aligning stencil tombo!)
    ctx.fillStyle = "#111111";
    ctx.fillRect(TEX_SIZE / 2 - 4, 0, 8, TEX_SIZE);

    // Subtle horizontal collar guide tick near top
    ctx.fillStyle = "rgba(17, 17, 17, 0.35)";
    ctx.fillRect(TEX_SIZE / 2 - 36, 42, 72, 3);

    this.platenTexture.needsUpdate = true;
  }

  /**
   * Draw white platen surface with prominent BLACK VERTICAL CENTER LINE + subtle damp adhesive sheen
   */
  resetPlatenTexture(gluePct = 0) {
    if (this.platenGlueBuffer) {
      const gctx = this.platenGlueBuffer.getContext("2d");
      gctx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
      if (gluePct > 0) {
        gctx.fillStyle = `rgba(148, 168, 188, ${(gluePct / 100) * 0.75})`;
        gctx.fillRect(28, 28, TEX_SIZE - 56, TEX_SIZE - 56);
      }
    }
    this._compositePlatenCanvas();
  }

  /**
   * Toggle 3D screen appearance between:
   * - "front" (おもて面・印刷面): recessed mesh inside raised wooden frame edges (Image 1)
   * - "back"  (うら面・製版フラット面): completely flush mesh with zero step + flat border (Image 2)
   */
  setScreenFace(face = "front") {
    if (!this.screenMeshPlane) return;
    const depth = this.screenFrameDepth || 0.088;
    const isBack = face === "back";
    this.screenMeshPlane.position.z = isBack ? depth / 2 + 0.001 : -depth / 2 + 0.006;
    if (this.screenInnerWalls) this.screenInnerWalls.visible = !isBack;
    if (this.screenFlatBorder) this.screenFlatBorder.visible = isBack;
  }

  setStation(station) {
    this.state.station = station;
    // Automatically orient screen face: BACK (flat, no step) for film marking & taping; FRONT (recessed) for exposure/washout/printing/cleanup
    this.setScreenFace(station === "film_mark" || station === "film_tape" ? "back" : "front");
    this.showcaseGroup.visible = station === "showcase";
    this.markerPen.visible = station === "film_mark";
    if (station !== "film_tape" && station !== "exposure" && station !== "exposure_weights" && station !== "exposure_active") {
      this.mountFilmGroup.visible = false;
    }
    if (station !== "exposure" && station !== "exposure_weights" && station !== "exposure_active") {
      this.setExposureWeights({ sponge: false, ironPlate: false, waterTank: false }, true);
    }
    this.wetRag.visible = station === "washout" || station === "cleanup_wash";
    if (station !== "washout_dry") {
      if (this.plateTouchHand) this.plateTouchHand.visible = false;
      if (this.plateDryer) this.plateDryer.visible = false;
      if (this.plateDryerWind) this.plateDryerWind.visible = false;
    }
    this.squeegee.visible = station === "press_print";
    this.spatula.visible =
      station === "cleanup_scrape" || station === "press_ink" || station === "press_ink_stir";
    if (station !== "press_ink" && station !== "press_ink_stir") {
      this.spatulaInkBlob.visible = false;
      this.inkBeadSegmentsGroup.visible = false;
    } else {
      this.inkBeadSegmentsGroup.visible = station === "press_ink";
    }
    this.sprayCan.visible = station === "press_glue";
    this.carpenterSquare.visible = station === "press_fabric";
    if (this.fabricHands && station !== "press_fabric") {
      this.fabricHands.visible = false;
    }
    if (this.dressedTeeHands && station !== "press_dress") {
      this.dressedTeeHands.visible = false;
    }
    this.handDryer.visible = station === "dry_hairdryer";
    if (this.heatGun) this.heatGun.visible = station === "dry_heatgun";
    if (station !== "dry_hairdryer" && this.dryerWindCone) {
      this.dryerWindCone.visible = false;
    }
    if (station !== "dry_heatgun" && this.heatGunWindCone) {
      this.heatGunWindCone.visible = false;
    }
    if (station !== "dry_hairdryer" && station !== "dry_heatgun" && this.dryerHeatLight) {
      this.dryerHeatLight.intensity = 0;
    }
    if (station !== "dry_conveyor" && station !== "dry_conveyor_exit") {
      this.conveyorGarment.visible = false;
      this.setConveyorSwitches({ power: false, belt: false, heat: false });
    }
    if (station !== "dry_flash") {
      this.state.flashOverPlaten = false;
    }
    // Keep Stand Flash Dryer & Heat Press out of unrelated close-up views so equipment never blocks cameras
    if (this.standFlashGroup) {
      this.standFlashGroup.visible =
        station === "dry_flash" || station === "overview" || station === "showcase";
    }
    if (this.heatPressGroup) {
      this.heatPressGroup.visible =
        station === "dry_heatpress" || station === "overview" || station === "showcase";
    }

    const isPressStation =
      station === "press_glue" ||
      station === "press_dress" ||
      station === "press_fabric" ||
      station === "press_reg" ||
      station === "press_ink" ||
      station === "press_ink_stir" ||
      station === "press_print" ||
      station === "press_inspect_screen" ||
      station === "cleanup_scrape" ||
      station === "dry_hairdryer" ||
      station === "dry_heatgun";

    this.inkBead.visible = false;

    const presets = {
      overview: { pos: [1.4, 4.7, 9.2], target: [1.4, 1.4, 0.6] },
      desk: { pos: [-5.4, 2.05, 0.55], target: [-5.4, 1.85, -1.75] },
      film_mark: { pos: [0.3, 3.45, -0.55], target: [0.3, 1.16, -1.35] },
      film_tape: { pos: [0.3, 3.45, -0.55], target: [0.3, 1.16, -1.35] },
      exposure_weights: { pos: [-2.55, 2.35, 2.75], target: [-2.55, 0.92, -0.95] },
      exposure: { pos: [-2.42, 3.15, 1.95], target: [-2.42, 1.42, -1.25] },
      exposure_active: { pos: [-2.42, 3.25, 1.75], target: [-2.42, 1.46, -1.28] },
      washout: { pos: [0.3, 3.35, 0.15], target: [0.3, 1.15, -1.35] },
      washout_dry: { pos: [0.3, 3.35, 0.05], target: [0.3, 1.16, -1.35] },
      washout_mask: { pos: [0.3, 3.45, -0.55], target: [0.3, 1.16, -1.35] },
      press_glue: { pos: [2.4, 3.6, 4.1], target: [2.4, 1.3, 2.4] },
      press_dress: { pos: [3.68, 2.38, 4.45], target: [2.4, 1.32, 2.35] },
      press_fabric: { pos: [2.4, 3.65, 3.95], target: [2.4, 1.32, 2.4] },
      press_reg: { pos: [2.4, 3.65, 3.6], target: [2.4, 1.35, 2.4] },
      press_ink: { pos: [2.05, 3.35, 3.95], target: [2.1, 1.38, 2.2] },
      press_ink_stir: { pos: [2.4 + INK_JAR_LOCAL.x, 2.22, 1.25 + INK_JAR_LOCAL.z + 0.68], target: [2.4 + INK_JAR_LOCAL.x, 1.34, 1.25 + INK_JAR_LOCAL.z] },
      press_print: { pos: [2.4, 3.5, 4.1], target: [2.4, 1.35, 2.4] },
      press_inspect_screen: { pos: [2.4, 3.32, 3.65], target: [2.4, 1.4, 2.38] },
      dry_hairdryer: { pos: [2.4, 3.2, 4.6], target: [2.4, 1.45, 2.4] },
      dry_heatgun: { pos: [2.4, 3.2, 4.6], target: [2.4, 1.45, 2.4] },
      dry_conveyor: { pos: [9.15, 2.25, 2.55], target: [6.65, 1.32, 0.25] },
      dry_conveyor_exit: { pos: [9.15, 2.25, -2.15], target: [6.6, 1.25, -0.75] },
      dry_flash: { pos: [3.45, 2.85, 5.85], target: [3.35, 1.45, 2.4] },
      dry_heatpress: { pos: [3.65, 2.35, 6.95], target: [5.6, 1.32, 5.15] },
      packing: { pos: [-4.8, 2.35, 5.85], target: [-4.8, 1.25, 2.8] },
      cleanup_scrape: { pos: [2.4, 3.45, 4.05], target: [2.4, 1.35, 2.4] },
      cleanup_wash: { pos: [0.3, 3.35, 0.15], target: [0.3, 1.15, -1.35] },
      cleanup_tidy: { pos: [4.6, 2.55, 2.45], target: [4.6, 1.52, -2.0] },
      showcase: { pos: [-1.5, 2.15, 8.4], target: [-1.5, 1.85, 5.2] },
    };

    const p = presets[station] || presets.overview;
    this.desiredCamPos.set(...p.pos);
    this.desiredCamTarget.set(...p.target);

    // Mount or position activeScreen appropriately
    if (isPressStation) {
      if (this.activeScreen.parent !== this.screenDock) {
        this.screenDock.add(this.activeScreen);
      }
      this.activeScreen.position.set(this.state.screenOffsetX * 0.25, 0.02, this.state.screenOffsetY * 0.25);
      this.activeScreen.rotation.set(-Math.PI / 2, 0, 0);
    } else {
      if (this.activeScreen.parent !== this.scene) {
        this.scene.add(this.activeScreen);
      }
      if (station === "film_mark" || station === "film_tape") {
        // Lying flat on workbench so user can mark 22.5cm on top/bottom edges & align film tombo
        this.activeScreen.position.set(0.3, 1.16, -1.35);
        this.activeScreen.rotation.set(-Math.PI / 2, 0, 0);
      } else if (station === "exposure" || station === "exposure_weights" || station === "exposure_active") {
        this.activeScreen.position.set(-2.6, 1.48, -1.35);
        this.activeScreen.rotation.set(-Math.PI / 2, 0, 0);
      } else if (
        station === "washout" ||
        station === "washout_dry" ||
        station === "washout_mask" ||
        station === "cleanup_wash"
      ) {
        // Lying flat on the rubber mat so user rubs it with wet rag!
        this.activeScreen.position.set(0.3, 1.16, -1.35);
        this.activeScreen.rotation.set(-Math.PI / 2, 0, 0);
      } else if (station === "cleanup_tidy" && this.state.screenOnRack) {
        this.activeScreen.position.set(4.6, 1.525, -2.1);
        this.activeScreen.rotation.set(-Math.PI / 2, 0, 0);
      } else if (station === "cleanup_tidy" && !this.state.screenOnRack) {
        // Held in both hands in front of the drying rack, ready to drag into the highlighted shelf!
        this.activeScreen.position.set(4.6, 0.96, 0.45);
        this.activeScreen.rotation.set(-Math.PI / 2 + 0.36, 0, 0);
      } else {
        this.activeScreen.position.set(0.3, 2.2, -1.35);
        this.activeScreen.rotation.set(0, 0, 0);
      }
    }
    this._syncTidyVisuals();
  }

  setOrderItem(garmentType, garmentColor, inkColor) {
    this.state.garmentType = garmentType;
    this.state.garmentColor = garmentColor;
    this.state.inkColor = inkColor;

    this.activeInkJarBody.material.color.set(inkColor);
    this.inkBead.material.color.set(inkColor);
    if (this.showcaseDisplay) {
      while (this.showcaseDisplay.children.length) {
        const oldSc = this.showcaseDisplay.children[0];
        this.showcaseDisplay.remove(oldSc);
        disposeObject3D(oldSc);
      }
      this.showcaseDisplay.add(
        createShowcaseGarmentGroup({
          garmentType,
          color: garmentColor,
          printTexture: this.garmentTexture,
        })
      );
    }
    if (this.packFabricBaseMat) this.packFabricBaseMat.color.set(garmentColor);
    if (this.hangerSleeveMat) this.hangerSleeveMat.color.set(garmentColor);

    while (this.garmentTrimGroup.children.length) {
      const oldChild = this.garmentTrimGroup.children[0];
      this.garmentTrimGroup.remove(oldChild);
      disposeObject3D(oldChild);
    }
    const fabricMat = new THREE.MeshStandardMaterial({ color: garmentColor, roughness: 0.9 });

    if (garmentType === "tote") {
      for (const sx of [-0.34, 0.34]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.38), fabricMat);
        strap.position.set(sx, 0.01, -0.84);
        this.garmentTrimGroup.add(strap);
      }
    } else if (garmentType === "tshirt") {
      const dressedTee = createDressedTeeGroup(THREE, garmentColor);
      this.dressedTeeHands = dressedTee.userData.dressHands || null;
      this.garmentTrimGroup.add(dressedTee);
    } else if (garmentType === "apron") {
      this.dressedTeeHands = null;
      const neck = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.032, 8, 20, Math.PI), fabricMat);
      neck.rotation.x = Math.PI / 2;
      neck.position.set(0, 0.014, -0.74);
      this.garmentTrimGroup.add(neck);
    } else {
      this.dressedTeeHands = null;
    }

    // Sync realistic T-shirt silhouette on Conveyor, Heat Press, and Hanger stations
    const syncStationTee = (container, scale) => {
      if (!container) return;
      while (container.children.length) {
        const c = container.children[0];
        container.remove(c);
        disposeObject3D(c);
      }
      if (garmentType === "tshirt") {
        container.add(
          createFlatTShirtGroup({
            color: garmentColor,
            halfBodyW: 0.72,
            topY: 0.86,
            bottomY: -0.78,
            depth: 0.018,
            scale,
          })
        );
      }
    };
    syncStationTee(this.conveyorTrimGroup, 0.66);
    if (this.heatPressGarment?.userData?.trimGroup) {
      syncStationTee(this.heatPressGarment.userData.trimGroup, 0.52);
    }
    if (this.hungGarmentSlots) {
      for (const slot of this.hungGarmentSlots) {
        syncStationTee(slot.userData.hangerTrim, 0.42);
      }
    }

    this.resetGarmentTexture(garmentColor);
  }

  setGarmentOnPlaten(visible) {
    this.state.garmentOnPlaten = visible;
    this.garmentGroup.visible = visible;
  }

  setGarmentOffset(dx, dy) {
    this.state.garmentOffsetX = dx;
    this.state.garmentOffsetY = dy;
    this.garmentGroup.position.x = dx * 0.28;
    this.garmentGroup.position.y = 1.32;
    this.garmentGroup.position.z = 1.15 + dy * 0.28;
    this.garmentGroup.scale.set(1, 1, 1);
  }

  /**
   * Animate threading tubular apparel (T-shirt / Hoodie / Workwear) ONTO the platen like dressing a torso:
   * progress = 0 (held open at front edge of platen) -> 1 (fully slipped onto platen, sleeves & back draped)
   */
  setGarmentDressProgress(progress, dressing = false) {
    const t = Math.max(0, Math.min(1, progress));
    if (this.dressedTeeHands) {
      this.dressedTeeHands.visible = Boolean(dressing && t < 0.99);
    }
    if (!dressing) {
      this.garmentGroup.scale.set(1, 1, 1);
      this.setGarmentOffset(this.state.garmentOffsetX, this.state.garmentOffsetY);
      return;
    }
    const zPos = THREE.MathUtils.lerp(2.05, 1.15 + this.state.garmentOffsetY * 0.28, t);
    const xPos = THREE.MathUtils.lerp(0, this.state.garmentOffsetX * 0.28, t);
    const scaleZ = THREE.MathUtils.lerp(0.68, 1.0, t);
    this.garmentGroup.position.set(xPos, 1.32, zPos);
    this.garmentGroup.scale.set(1, 1, scaleZ);
  }

  setScreenRegOffset(dx, dy) {
    this.state.screenOffsetX = dx;
    this.state.screenOffsetY = dy;
    if (this.activeScreen.parent === this.screenDock) {
      this.activeScreen.position.x = dx * 0.28;
      this.activeScreen.position.z = dy * 0.28;
    }
  }

  setScreenArmDown(down) {
    this.state.armDown = down;
    if (this.squeegee) {
      this.squeegee.visible = down && this.state.station === "press_print";
    }
  }

  updateFilmCanvas(sourceCanvas, solidWhiteBg = true) {
    const ctx = this.filmCanvas.getContext("2d");
    ctx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
    ctx.fillStyle = solidWhiteBg ? "#ffffff" : "rgba(255, 255, 255, 0.16)";
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    ctx.drawImage(sourceCanvas, 0, 0, TEX_SIZE, TEX_SIZE);
    this.filmTexture.needsUpdate = true;
  }

  resetMeshTexture(mode = "raw") {
    const ctx = this.meshCanvas.getContext("2d");
    ctx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
    ctx.fillStyle = "rgba(244, 244, 240, 0.58)";
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    ctx.strokeStyle = "rgba(180, 185, 195, 0.25)";
    ctx.lineWidth = 1;
    for (let i = 0; i < TEX_SIZE; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, TEX_SIZE);
      ctx.moveTo(0, i);
      ctx.lineTo(TEX_SIZE, i);
      ctx.stroke();
    }
    if (mode === "coated") {
      // Aqua / Emerald-green diazo photo emulsion (matching Image 3!)
      ctx.fillStyle = "rgba(14, 152, 165, 0.90)";
      ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    }
    this.meshTexture.needsUpdate = true;
  }

  refreshMeshTexture() {
    this.meshTexture.needsUpdate = true;
  }

  resetGarmentTexture(color) {
    const ctx = this.garmentCanvas.getContext("2d");
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    ctx.fillStyle = "rgba(0,0,0,0.03)";
    for (let y = 0; y < TEX_SIZE; y += 8) {
      ctx.fillRect(0, y, TEX_SIZE, 2);
    }
    this.garmentTexture.needsUpdate = true;
  }

  refreshGarmentTexture() {
    this.garmentTexture.needsUpdate = true;
  }

  setSqueegeeProgress(normY) {
    this.squeegee.position.z = 0.62 + normY * 1.06;
    this.squeegee.position.y = 1.48;
  }

  /**
   * Animate tilting the 3D squeegee forward toward the user and returning upright
   * to coat/flood ink into the mesh before pulling the print stroke.
   */
  animateSqueegeeFloodTilt() {
    this.state.squeegeeTiltAnim = 1.0;
  }

  _redrawInkSwirl(hex) {
    if (!this.inkSwirlCanvas) return;
    const ctx = this.inkSwirlCanvas.getContext("2d");
    const s = 256;
    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, s, s);

    // Glossy thick paste spiral highlights (like real silkscreen ink!)
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.26)";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    for (let arm = 0; arm < 3; arm++) {
      ctx.beginPath();
      for (let t = 0.2; t < 5.2; t += 0.15) {
        const ang = t + (arm * Math.PI * 2) / 3;
        const rad = t * 20;
        const x = Math.cos(ang) * rad;
        const y = Math.sin(ang) * rad;
        if (t === 0.2) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
    this.inkSwirlTexture.needsUpdate = true;
  }

  setActiveInkColor(hex) {
    this.state.inkColor = hex;
    this.activeInkJarBody.material.color.set(hex);
    this.inkBead.material.color.set(hex);
    if (this.rackInkBody) this.rackInkBody.material.color.set(hex);
    if (this.spatulaInkBlob) this.spatulaInkBlob.material.color.set(hex);
    if (this.inkSegmentMat) this.inkSegmentMat.color.set(hex);
    this._redrawInkSwirl(hex);
  }

  setSpatulaStir(angle) {
    // Keep spatula strictly vertical (upright handle pointing straight up) while orbiting in a circle inside the ink!
    this.spatula.visible = true;
    this.spatulaInkBlob.visible = true;
    this.spatulaInkBlob.position.y = -0.032; // Leading (pushing) face during clockwise stirring!
    const r = 0.082;
    this.spatula.position.set(
      INK_JAR_LOCAL.x + Math.cos(angle) * r,
      1.38,
      INK_JAR_LOCAL.z + Math.sin(angle) * r
    );
    // Use YXZ order with -Math.PI/2 around X so the orange handle (+Z) points straight UP (+Y) and blade dips into the ink!
    this.spatula.rotation.order = "YXZ";
    this.spatula.rotation.set(-Math.PI / 2, -angle, 0);
    if (this.inkSurfaceMesh) {
      this.inkSurfaceMesh.rotation.z = -angle;
    }
  }

  setSpatulaInkEdge(u, hasInk = true) {
    // Flip the ink-laden face of the spatula DOWNWARD onto the screen and glide left/right to deposit ink!
    this.spatula.visible = true;
    this.spatulaInkBlob.visible = hasInk;
    this.spatulaInkBlob.position.y = -0.032; // Underside (face-down) touching the screen!
    this.spatula.position.set((u - 0.5) * 1.12, 1.49, 0.66);
    this.spatula.rotation.order = "XYZ";
    this.spatula.rotation.set(0.28, 0, 0);
  }

  setInkBeadSegments(levels) {
    if (!this.inkBeadSegments) return;
    this.inkBeadSegmentsGroup.visible = true;
    for (let i = 0; i < this.inkBeadSegments.length; i++) {
      const lv = levels[i] || 0;
      const seg = this.inkBeadSegments[i];
      seg.visible = lv > 0.05;
      const s = 0.5 + lv * 0.75;
      seg.scale.set(1.25 * s, 0.68 * s, 0.95 * s);
    }
  }

  setSpatulaUV(u, v) {
    this.spatula.rotation.set(0, 0, 0);
    this.spatula.position.set((u - 0.5) * 1.25, 1.48, 1.15 + (v - 0.5) * 1.25);
  }

  setCoaterV(normV) {
    this.scoopCoater.position.y = (0.5 - normV) * 1.28;
  }

  setPlateDryTool(mode, u = 0.5, v = 0.5, active = false) {
    if (!this.plateTouchHand || !this.plateDryer) return;
    const lx = (u - 0.5) * 1.38;
    const lz = (v - 0.5) * 1.38;
    if (mode === "touch") {
      this.plateTouchHand.visible = true;
      this.plateDryer.visible = false;
      this.plateTouchHand.position.set(lx, active ? 0.13 : 0.2, lz + 0.12);
    } else if (mode === "dryer") {
      this.plateTouchHand.visible = false;
      this.plateDryer.visible = true;
      this.plateDryer.position.set(lx + 0.36, 0.46, lz - 0.04);
      if (this.plateDryerWind) this.plateDryerWind.visible = active;
    } else {
      this.plateTouchHand.visible = false;
      this.plateDryer.visible = false;
      if (this.plateDryerWind) this.plateDryerWind.visible = false;
    }
  }

  setRagUV(u, v, active) {
    this.state.ragRubbing = active;
    this.wetRag.position.set((u - 0.5) * 1.35, 0.14, (v - 0.5) * 1.35);
  }

  /**
   * Paint subtle damp spray-adhesive mist directly at (u, v) on the white platen,
   * clamped via offscreen buffer so it looks lightly damp rather than opaque yellow.
   */
  paintPlatenGlueAt(u, v) {
    if (!this.platenGlueBuffer) return;
    const gctx = this.platenGlueBuffer.getContext("2d");
    const cx = u * TEX_SIZE;
    const cy = v * TEX_SIZE;
    const r = 68;
    const grad = gctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    grad.addColorStop(0, "rgba(115, 122, 132, 0.48)");
    grad.addColorStop(0.58, "rgba(134, 142, 152, 0.28)");
    grad.addColorStop(1, "rgba(134, 142, 152, 0)");
    gctx.fillStyle = grad;
    gctx.beginPath();
    gctx.arc(cx, cy, r, 0, Math.PI * 2);
    gctx.fill();

    // Fine neutral-gray aerosol micro-mist speckles for realistic damp tacky coverage
    for (let i = 0; i < 10; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.random() * r * 0.82;
      const sx = cx + Math.cos(ang) * dist;
      const sy = cy + Math.sin(ang) * dist;
      gctx.fillStyle = i % 3 === 0 ? "rgba(96, 104, 114, 0.34)" : "rgba(148, 156, 166, 0.26)";
      gctx.beginPath();
      gctx.arc(sx, sy, 1.3 + Math.random() * 1.9, 0, Math.PI * 2);
      gctx.fill();
    }

    this._compositePlatenCanvas();
  }

  setSprayCanUV(u, v, spraying = false) {
    this.sprayCan.position.set((u - 0.5) * 1.28 + 0.12, 1.74, 1.15 + (v - 0.5) * 1.38 + 0.08);
    this.state.sprayMistActive = spraying;
    this.sprayMistGroup.visible = spraying;
  }

  setSprayMist(active) {
    this.state.sprayMistActive = active;
    if (this.sprayMistGroup) this.sprayMistGroup.visible = active;
  }

  setInkBead(visible, scale = 1) {
    this.state.showInkBead = false;
    this.state.inkBeadAmount = scale;
    this.inkBead.visible = false;
  }

  setHandDryerUV(u, v, blowing = false) {
    const lx = (u - 0.5) * 1.25;
    const lz = 1.15 + (v - 0.5) * 1.25;
    if (this.handDryer) {
      this.handDryer.position.set(lx + 0.38, 1.76, lz - 0.04);
      if (this.dryerWindCone) this.dryerWindCone.visible = blowing && this.handDryer.visible;
    }
    if (this.heatGun) {
      this.heatGun.position.set(lx + 0.38, 1.76, lz - 0.04);
      if (this.heatGunWindCone) this.heatGunWindCone.visible = blowing && this.heatGun.visible;
    }
    this.dryerHeatLight.color.set(this.state.station === "dry_heatgun" ? 0xff5a1f : 0xffb347);
    this.dryerHeatLight.position.set(2.4 + lx, 1.8, 1.25 + lz);
    this.dryerHeatLight.intensity = blowing ? (this.state.station === "dry_heatgun" ? 5.2 : 4.2) : 0;
  }

  setHeatPressState({ garmentPlaced, closed, pressing, steam } = {}) {
    if (!this.heatPressState) return;
    if (garmentPlaced !== undefined) {
      if (this.heatPressGarment) this.heatPressGarment.visible = Boolean(garmentPlaced);
      if (this.heatPressPaper) this.heatPressPaper.visible = Boolean(garmentPlaced);
    }
    if (closed !== undefined) this.heatPressState.closed = Boolean(closed);
    if (pressing !== undefined) this.heatPressState.pressing = Boolean(pressing);
    if (steam !== undefined) {
      this.heatPressState.steam = Boolean(steam);
      if (this.heatPressSteam) this.heatPressSteam.visible = Boolean(steam);
    }
    if (this.heatPressLight) {
      this.heatPressLight.intensity = this.heatPressState.pressing ? 4.0 : 0;
    }
  }

  raycastHeatPress(clientX, clientY) {
    if (!this.heatPressGroup || !this.heatPressGroup.visible) return false;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.heatPressGroup.children, true);
    return hits.length > 0;
  }

  setDryerAnimation(mode, progress = 0) {
    this.state.dryerMode = mode;
    this.state.dryerProgress = progress;
  }

  _ensureTidyHoldHands() {
    if (this.tidyHoldHands || !this.activeScreen) return;
    const hands = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.58 });
    const skinShadeMat = new THREE.MeshStandardMaterial({ color: 0xe2ad84, roughness: 0.65 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x3b4963, roughness: 0.8 });
    const cuffMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });

    for (const sx of [-1, 1]) {
      const h = new THREE.Group();
      h.position.set(sx * 0.84, -0.04, 0.02);

      // Sculpted rounded palm gripping the outer wooden frame rail
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.082, 16, 14), skinMat);
      palm.scale.set(0.75, 1.15, 0.58);
      palm.position.set(sx * 0.035, 0, 0.02);
      h.add(palm);

      // Thumb resting naturally across the top wooden edge of the frame
      const thumbBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.06, 8, 12), skinMat);
      thumbBase.rotation.z = sx * 1.15;
      thumbBase.rotation.x = 0.25;
      thumbBase.position.set(-sx * 0.02, 0.045, 0.055);
      h.add(thumbBase);

      // 4 sculpted fingers wrapping around the side & underside of the frame
      const fingerY = [0.055, 0.018, -0.018, -0.052];
      const fingerLen = [0.058, 0.068, 0.064, 0.05];
      for (let i = 0; i < 4; i++) {
        const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, fingerLen[i], 8, 10), i % 2 === 0 ? skinMat : skinShadeMat);
        f.rotation.z = sx * 1.48;
        f.rotation.y = -sx * 0.25;
        f.position.set(-sx * 0.015, fingerY[i], -0.028);
        h.add(f);
      }

      // Smooth tapered wrist + sleeve cuff + forearm
      const wrist = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.11, 8, 14), skinMat);
      wrist.position.set(sx * 0.06, -0.11, 0.04);
      wrist.rotation.z = sx * 0.22;
      wrist.rotation.x = 0.28;
      h.add(wrist);

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.058, 0.055, 16), cuffMat);
      cuff.position.set(sx * 0.085, -0.18, 0.065);
      cuff.rotation.z = sx * 0.22;
      cuff.rotation.x = 0.28;
      h.add(cuff);

      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.36, 8, 16), sleeveMat);
      arm.position.set(sx * 0.135, -0.36, 0.125);
      arm.rotation.z = sx * 0.22;
      arm.rotation.x = 0.28;
      h.add(arm);

      hands.add(h);
    }
    hands.visible = false;
    this.tidyHoldHands = hands;
    this.activeScreen.add(hands);
  }

  _syncTidyVisuals() {
    this._ensureTidyHoldHands();
    const inTidy = this.state.station === "cleanup_tidy";
    if (this.tidyHoldHands) {
      this.tidyHoldHands.visible = inTidy && !this.state.screenOnRack;
    }
    if (this.rackTargetShelfHighlight) {
      this.rackTargetShelfHighlight.visible = inTidy && !this.state.screenOnRack;
    }
    if (this.rackOpenInkHighlight) {
      this.rackOpenInkHighlight.visible = inTidy && !this.state.jarClosed;
    }
    if (this.rackClosedInkBadge) {
      this.rackClosedInkBadge.visible = inTidy && this.state.jarClosed;
    }
  }

  setTidyScreenDrag(nx, ny) {
    if (this.state.station !== "cleanup_tidy" || this.state.screenOnRack || !this.activeScreen) return;
    const t = Math.max(0, Math.min(1, ny));
    const x = 4.6 + Math.max(-0.55, Math.min(0.55, nx * 0.75));
    const y = THREE.MathUtils.lerp(0.96, 1.525, t);
    const z = THREE.MathUtils.lerp(0.45, -2.1, t);
    const rx = THREE.MathUtils.lerp(-Math.PI / 2 + 0.36, -Math.PI / 2, t);
    this.activeScreen.position.set(x, y, z);
    this.activeScreen.rotation.set(rx, 0, 0);
  }

  setTidyState({ screenOnRack, jarClosed }) {
    if (screenOnRack !== undefined) {
      this.state.screenOnRack = screenOnRack;
      if (screenOnRack) {
        if (this.activeScreen.parent !== this.scene) {
          this.scene.add(this.activeScreen);
        }
        // Rest cleanly ON TOP of the i=2 shelf (top surface y=1.47) with zero Z-fighting!
        this.activeScreen.position.set(4.6, 1.525, -2.1);
        this.activeScreen.rotation.set(-Math.PI / 2, 0, 0);
      } else if (this.state.station === "cleanup_tidy") {
        this.activeScreen.position.set(4.6, 0.96, 0.45);
        this.activeScreen.rotation.set(-Math.PI / 2 + 0.36, 0, 0);
      }
    }
    if (jarClosed !== undefined) {
      this.state.jarClosed = jarClosed;
      if (this.rackLidAnim) {
        this.rackLidAnim.targetClosed = Boolean(jarClosed);
      }
      if (jarClosed) {
        this.activeInkJarLid.position.set(0, 0.21, 0);
        this.activeInkJarLid.rotation.set(0, 0, 0);
      } else {
        this.activeInkJarLid.position.set(0.29, -0.02, 0.06);
        this.activeInkJarLid.rotation.set(0, 0, -1.18);
      }
    }
    this._syncTidyVisuals();
  }

  raycastRackInkJar(clientX, clientY) {
    if (!this.rackInkJarGroup) return false;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.rackInkJarGroup.children, true);
    return hits.length > 0;
  }

  raycastScreen(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.screenMeshPlane, false);
    if (hits.length > 0 && hits[0].uv) {
      const uv = hits[0].uv;
      return { u: uv.x, v: 1 - uv.y, point: hits[0].point };
    }
    return null;
  }

  raycastPC(clientX, clientY) {
    if (!this.pcScreenMesh) return null;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.pcScreenMesh, false);
    if (hits.length > 0 && hits[0].uv) {
      return { u: hits[0].uv.x, v: 1 - hits[0].uv.y };
    }
    return null;
  }

  raycastSquare(clientX, clientY) {
    if (!this.carpenterSquare || !this.carpenterSquare.visible) return false;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.carpenterSquare, true);
    return hits.length > 0;
  }

  raycastGarment(clientX, clientY) {
    if (!this.garmentGroup || !this.garmentGroup.visible) return false;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.garmentPrintPlane, false);
    return hits.length > 0;
  }

  raycastGarmentUV(clientX, clientY) {
    if (!this.garmentGroup || !this.garmentGroup.visible) return null;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.garmentPrintPlane, false);
    if (!hits.length || !hits[0].uv) return null;
    return { u: hits[0].uv.x, v: 1 - hits[0].uv.y };
  }

  raycastSqueegee(clientX, clientY) {
    if (!this.squeegee || !this.squeegee.visible) return false;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.squeegee, true);
    return hits.length > 0;
  }

  /**
   * Intersect pointer with an infinite horizontal plane at platen height (y = 1.35)
   * and return normalized coordinates relative to the front platen center (2.4, 1.35, 2.4).
   * Allows dragging the carpenter's square smoothly all the way to/past the bottom edge!
   */
  raycastPlatenPlane(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.35);
    const pt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(plane, pt)) {
      // Front platen world center is (2.4, 1.35, 2.4)
      const normX = Math.max(-1.05, Math.min(1.05, (pt.x - 2.4) / 0.82));
      const normY = Math.max(-1.05, Math.min(1.05, (pt.z - 2.4) / 0.92));
      return { normX, normY };
    }
    return null;
  }

  raycastPlaten(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.frontPlatenMesh, false);
    if (hits.length > 0 && hits[0].uv) {
      const uv = hits[0].uv;
      return { u: uv.x, v: 1 - uv.y, point: hits[0].point };
    }
    return null;
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    // Smooth camera lerp
    this.camera.position.lerp(this.desiredCamPos, 1 - Math.exp(-5.5 * dt));
    this.camTarget.lerp(this.desiredCamTarget, 1 - Math.exp(-5.5 * dt));
    this.camera.lookAt(this.camTarget);

    // Rotary press screen clamp arm animation (down = 0 flat contact, up = -0.82 raised)
    const targetArm = this.state.armDown ? 0 : -0.82;
    this.screenArmPivot.rotation.x += (targetArm - this.screenArmPivot.rotation.x) * Math.min(1, dt * 7);

    // UV exposure lid & glow
    const targetLidRot = this.state.lidClosed ? 0 : -1.52;
    this.exposureLidPivot.rotation.x += (targetLidRot - this.exposureLidPivot.rotation.x) * Math.min(1, dt * 7);
    this.uvLight.intensity += (this.state.uvIntensity * 6.8 - this.uvLight.intensity) * Math.min(1, dt * 8);
    this.uvGlassMat.emissiveIntensity = 0.12 + this.state.uvIntensity * 2.4;
    if (this.uvRaysGroup) {
      this.uvRaysGroup.visible = this.state.uvIntensity > 0.05;
      if (this.uvRaysGroup.visible && this.uvRayMat) {
        this.uvRayMat.opacity = 0.28 + Math.sin(t * 10) * 0.12;
      }
    }
    if (this.uvSwitchHaloMat && this.uvSwitchBtnMat) {
      const readySwitch = this.state.station === "exposure" && this.state.uvIntensity < 0.05;
      this.uvSwitchHaloMat.opacity = readySwitch ? 0.5 + Math.sin(t * 6.5) * 0.42 : 0;
      this.uvSwitchBtnMat.emissiveIntensity = this.state.uvIntensity > 0.05 ? 2.2 : 0.7;
    }

    // Smoothly pull exposure weights out from under the desk & arc onto the silkscreen!
    if (this.expWeightConfigs) {
      for (const cfg of Object.values(this.expWeightConfigs)) {
        const targetP = cfg.placed ? 1 : 0;
        if (Math.abs(cfg.progress - targetP) > 0.001) {
          cfg.progress += (targetP - cfg.progress) * Math.min(1, dt * 6.5);
          const p = cfg.progress;
          // Smooth arc out in +Z and up in +Y so it visibly clears the desk edge!
          cfg.obj.position.lerpVectors(cfg.under, cfg.top, p);
          cfg.obj.position.z += Math.sin(p * Math.PI) * 0.85;
          cfg.obj.position.y += Math.sin(p * Math.PI) * 0.45;
        }
      }
    }

    // Smooth squeegee forward-tilt & return animation (インク馴染ませ: 手前に倒して戻す)
    if (this.state.squeegeeTiltAnim > 0) {
      this.state.squeegeeTiltAnim = Math.max(0, this.state.squeegeeTiltAnim - dt * 2.2);
      const wave = Math.sin(this.state.squeegeeTiltAnim * Math.PI); // 0 -> 1 -> 0
      this.squeegee.rotation.x = 0.25 + wave * 0.68;
      this.squeegee.position.z = 0.62 + wave * 0.14;
    }

    // Wet rag gentle scrubbing motion
    if (this.state.ragRubbing) {
      this.wetRag.rotation.y = Math.sin(t * 18) * 0.18;
    }

    // Animated realistic spray adhesive mist (smooth fade-out + nozzle/index-finger press + 120 particles)
    const mistTarget = this.state.sprayMistActive ? 1 : 0;
    this.sprayMistFade = (this.sprayMistFade || 0) + (mistTarget - (this.sprayMistFade || 0)) * Math.min(1, dt * (mistTarget ? 18 : 6.5));
    if (this.sprayNozzleBtn) {
      this.sprayNozzleBtn.position.y = 0.285 - this.sprayMistFade * 0.013;
    }
    if (this.sprayIndexFinger) {
      this.sprayIndexFinger.position.y = 0.148 - this.sprayMistFade * 0.013;
    }
    if (this.sprayMistGroup) {
      this.sprayMistGroup.visible = this.sprayMistFade > 0.02;
      if (this.sprayMistGroup.visible) {
        if (this.sprayMistCones) {
          for (let i = 0; i < this.sprayMistCones.length; i++) {
            const c = this.sprayMistCones[i];
            const shimmer = 0.88 + Math.sin(t * 22 + i * 2.1) * 0.12;
            c.material.opacity = (c.material.userData.baseOpacity || 0.2) * this.sprayMistFade * shimmer;
            c.rotation.y += dt * (1.8 + i * 0.9);
          }
        }
        if (this.sprayMistPoints) {
          this.sprayMistPoints.material.opacity = 0.72 * this.sprayMistFade;
          const pos = this.sprayMistPoints.geometry.attributes.position.array;
          for (let i = 0; i < pos.length; i += 3) {
            pos[i + 1] -= dt * 2.35;
            if (pos[i + 1] < -0.56) {
              const angle = Math.random() * Math.PI * 2;
              const rad = Math.random() * 0.018;
              pos[i] = Math.cos(angle) * rad;
              pos[i + 1] = -Math.random() * 0.04;
              pos[i + 2] = Math.sin(angle) * rad;
            } else {
              pos[i] *= 1 + dt * 3.1;
              pos[i + 2] *= 1 + dt * 3.1;
            }
          }
          this.sprayMistPoints.geometry.attributes.position.needsUpdate = true;
        }
      }
    }

    // Dryer animations (streaming wavy wind ribbons from nozzle tip)
    const animateWindGroup = (wg) => {
      if (!wg || !wg.visible || !wg.userData?.layers) return;
      for (const layer of wg.userData.layers) {
        const cycle = (t * 2.1 + layer.userData.phase) % 1;
        layer.position.x = -cycle * 0.26;
        layer.position.y = Math.sin(t * 14 + layer.userData.phase * Math.PI * 2) * 0.015;
        const s = 0.72 + cycle * 0.52;
        layer.scale.set(0.85 + cycle * 0.35, s, s);
        // Smooth fade-in right at nozzle tip and fade-out at end of gust
        layer.userData.mat.opacity = Math.sin(cycle * Math.PI) * 0.95;
      }
    };
    animateWindGroup(this.plateDryerWind);
    if (
      this.state.dryerMode === "hairdryer" ||
      this.state.station === "dry_hairdryer" ||
      this.state.dryerMode === "heatgun" ||
      this.state.station === "dry_heatgun"
    ) {
      animateWindGroup(this.dryerWindCone);
      animateWindGroup(this.heatGunWindCone);
    } else {
      this.dryerHeatLight.intensity = 0;
      if (this.dryerWindCone) this.dryerWindCone.visible = false;
      if (this.heatGunWindCone) this.heatGunWindCone.visible = false;
    }

    // Scroll black mesh conveyor belt into the tunnel (-Z, matching garment flow direction!)
    if (this.state.conveyorRunning && this.conveyorBeltTex) {
      this.conveyorBeltTex.offset.y -= dt * 0.85;
    }

    // Pulse luminous guide halo around whichever conveyor switch should be pressed next!
    if (this.conveyorSwitchMeshes && this.conveyorSwitchState) {
      const { power, belt, heat } = this.conveyorSwitchState;
      const inConv = this.state.station === "dry_conveyor";
      const pulse = 0.55 + Math.sin(t * 6.5) * 0.4;
      for (const [key, item] of Object.entries(this.conveyorSwitchMeshes)) {
        const isNext =
          inConv && ((key === "power" && !power) || (key === "belt" && power && !belt) || (key === "heat" && power && !heat));
        if (item.haloMat) {
          item.haloMat.opacity = isNext ? pulse : 0;
        }
        if (isNext) {
          item.mat.emissiveIntensity = 0.45 + Math.sin(t * 6.5) * 0.35;
        }
      }
    }

    if (this.state.dryerMode === "conveyor") {
      this.conveyorGarment.visible = true;
      // Glide garment slowly from front entry (+1.45) into tunnel & out rear exit (-1.55)
      this.conveyorGarment.position.z = 1.45 - this.state.dryerProgress * 3.0;
    }
    if (this.conveyorGlowMat) {
      this.conveyorGlowMat.opacity = this.state.conveyorHeating || this.state.dryerMode === "conveyor" ? 0.58 : 0.12;
    }

    // Smoothly roll the Stand Flash Dryer on its casters over the rotary press platen or park safely clear
    if (this.standFlashGroup) {
      const targetX = this.state.flashOverPlaten ? FLASH_DRYER_ACTIVE_X : FLASH_DRYER_PARK_X;
      this.standFlashGroup.position.x += (targetX - this.standFlashGroup.position.x) * Math.min(1, dt * 6);
    }
    if (this.flashMoveArrow) {
      const showArr = this.state.station === "dry_flash" && !this.state.flashOverPlaten;
      this.flashMoveArrow.visible = showArr;
      if (showArr) {
        this.flashMoveArrow.position.x = 3.55 - Math.abs(Math.sin(t * 3.4)) * 0.24;
      }
    }

    if (this.state.dryerMode === "flash") {
      this.flashHeatLight.intensity = 5.5;
      this.flashHeaterCoilMat.emissiveIntensity = 1.6 + Math.sin(t * 8) * 0.25;
    } else {
      this.flashHeatLight.intensity = 0;
      this.flashHeaterCoilMat.emissiveIntensity = 0.05;
    }

    // Gently pulse all unmasked guide slots so targets stand out against teal emulsion;
    // highlight hovered or 10s-idle-hinted slot extra brightly
    if (this.maskingSlots) {
      for (const [key, m] of Object.entries(this.maskingSlots)) {
        if (!m.visible || m.userData.applied) continue;
        if (this.maskingHintKey && key === this.maskingHintKey) {
          m.material.color.set(0xffffff);
          m.material.opacity = 0.68 + Math.sin(t * 9.0) * 0.28;
        } else {
          m.material.color.set(0xfde047);
          m.material.opacity = 0.46 + Math.sin(t * 4.2) * 0.18;
        }
      }
    }

    // Smooth packing animations: articulated folding flaps + hand carrying into OPP bag + high-arc drop into cardboard box!
    if (this.boxStationGroup && this.boxStationGroup.visible && this.packAnimTargets) {
      const k = Math.min(1, dt * 8);
      const pt = this.packAnimTargets;

      // 1) Articulated garment folding flaps (left & right fold underneath first, then bottom flap tucks underneath!)
      pt.foldProgress += (pt.foldTarget - pt.foldProgress) * Math.min(1, dt * 7);
      const fp = pt.foldProgress;
      const sideFold = Math.min(1, fp * 1.45);
      const botFold = Math.max(0, Math.min(1, (fp - 0.35) * 1.6));
      if (this.foldFlapL) this.foldFlapL.rotation.z = sideFold * (Math.PI * 0.96);
      if (this.foldFlapR) this.foldFlapR.rotation.z = -sideFold * (Math.PI * 0.96);
      if (this.foldFlapB) this.foldFlapB.rotation.x = botFold * (Math.PI * 0.96);

      // 2) High-arc hand lift into cardboard box OR hand carry into OPP bag
      if (pt.boxArc) {
        pt.boxArc.t = Math.min(1, pt.boxArc.t + dt * 1.45);
        const u = pt.boxArc.t;
        const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        const arcLift = Math.sin(u * Math.PI) * (pt.boxArc.peakY - 1.1);
        this.packItemGroup.position.lerpVectors(pt.boxArc.fromItem, pt.boxArc.toItem, ease);
        this.packItemGroup.position.y += arcLift;
        this.packOppBagGroup.position.lerpVectors(pt.boxArc.fromBag, pt.boxArc.toBag, ease);
        this.packOppBagGroup.position.y += arcLift;
        if (this.packCarryHand) this.packCarryHand.visible = u < 0.96;
        if (u >= 1) pt.boxArc = null;
      } else if (pt.slideArc) {
        // Horizontal insertion THROUGH the open +X mouth of the OPP bag:
        // Phase 1 (0..0.28): align item at open mouth while bag mouth stays wide open
        // Phase 2 (0.28..0.82): slide straight horizontally INTO the open bag
        // Phase 3 (0.82..1.00): top film smoothly settles & hugs the garment
        pt.slideArc.t = Math.min(1, pt.slideArc.t + dt * 1.15);
        const u = pt.slideArc.t;
        if (u < 0.28) {
          const p = u / 0.28;
          const ease = 1 - Math.pow(1 - p, 2);
          this.packItemGroup.position.lerpVectors(pt.slideArc.from, pt.slideArc.entry, ease);
        } else if (u < 0.82) {
          const p = (u - 0.28) / 0.54;
          const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          this.packItemGroup.position.lerpVectors(pt.slideArc.entry, pt.slideArc.to, ease);
        } else {
          this.packItemGroup.position.copy(pt.slideArc.to);
        }
        this.packOppBagGroup.position.lerp(pt.bagPos, k);
        if (this.packCarryHand) this.packCarryHand.visible = u < 0.88;
        if (u >= 1) pt.slideArc = null;
      } else {
        this.packItemGroup.position.lerp(pt.itemPos, k);
        this.packOppBagGroup.position.lerp(pt.bagPos, k);
        if (this.packCarryHand) this.packCarryHand.visible = false;
      }

      // Compute dynamic OPP bag open & pillow-wrap amounts (stays wide open while item slides through mouth!)
      let effOpen = pt.bagOpenTarget;
      let effFill = pt.bagFillTarget;
      if (pt.slideArc) {
        const u = pt.slideArc.t;
        if (u < 0.72) {
          effOpen = 1;
          effFill = Math.max(0, (u - 0.35) / 0.37) * 0.45;
        } else {
          const closeP = (u - 0.72) / 0.28;
          effOpen = 1 - closeP;
          effFill = 0.45 + closeP * 0.55;
        }
      }
      pt.bagOpenCur += (effOpen - pt.bagOpenCur) * Math.min(1, dt * 10);
      pt.bagFillCur += (effFill - pt.bagFillCur) * Math.min(1, dt * 10);
      this._updateOppBagMesh(pt.bagOpenCur, pt.bagFillCur);

      const mouthY = 0.012 + pt.bagOpenCur * 0.22 + pt.bagFillCur * 0.012;
      if (this.oppMouthRim) {
        this.oppMouthRim.position.y = mouthY;
      }
      if (this.oppBagHand && this.oppBagHand.visible) {
        this.oppBagHand.position.y = mouthY + 0.02;
      }
    }

    // Smooth cap-closing animation on the drying rack upper-shelf ink jar (lift -> center -> screw shut!)
    if (this.rackInkLid && this.rackLidAnim) {
      const target = this.rackLidAnim.targetClosed ? 1 : 0;
      if (Math.abs(this.rackLidAnim.progress - target) > 0.001) {
        this.rackLidAnim.progress += (target - this.rackLidAnim.progress) * Math.min(1, dt * 6.5);
        const p = this.rackLidAnim.progress;
        // Phase 1 (0..0.6): lift & glide horizontally over jar mouth; Phase 2 (0.6..1): screw down tightly!
        if (p < 0.6) {
          const u = p / 0.6;
          this.rackInkLid.position.set(
            0.32 * (1 - u),
            -0.115 + u * 0.38 + Math.sin(u * Math.PI) * 0.14,
            0.08 * (1 - u)
          );
          this.rackInkLid.rotation.set(0, 0, -0.25 * (1 - u));
        } else {
          const u = (p - 0.6) / 0.4;
          this.rackInkLid.position.set(0, 0.265 - u * 0.095, 0);
          this.rackInkLid.rotation.set(0, u * Math.PI * 2.5, 0);
        }
      }
    }

    if (this.showcaseGroup.visible) {
      this.showcaseDisplay.rotation.y += dt * 0.7;
    }

    if (this.heatPressPivot && this.heatPressState) {
      const targetRot = this.heatPressState.closed ? 0 : -0.86;
      this.heatPressPivot.rotation.x += (targetRot - this.heatPressPivot.rotation.x) * Math.min(1, dt * 8);
    }
    if (this.heatPressSteam && this.heatPressSteam.visible && this.heatPressSteamPuffs) {
      for (const p of this.heatPressSteamPuffs) {
        const cyc = (t * 0.9 + p.userData.phase) % 1;
        p.position.y = 0.04 + cyc * 0.48;
        p.scale.setScalar(0.7 + cyc * 0.9);
        p.material.opacity = Math.sin(cyc * Math.PI) * 0.52;
      }
    }

    if (this.rackTargetShelfHighlight && this.rackTargetShelfHighlight.visible && this.rackShelfGlowMat) {
      this.rackShelfGlowMat.opacity = 0.16 + Math.sin(t * 4.2) * 0.12;
    }
    if (this.rackOpenInkHighlight && this.rackOpenInkHighlight.visible && this.rackOpenInkRingMat) {
      this.rackOpenInkRingMat.opacity = 0.55 + Math.sin(t * 6.0) * 0.4;
      this.rackOpenInkHighlight.children[1].position.y = 0.34 + Math.sin(t * 4.5) * 0.025;
    }

    this.renderer.render(this.scene, this.camera);
  }
}
