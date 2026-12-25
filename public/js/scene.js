import * as THREE from "three";
import { createHeatPressStation } from "./scene/stations/heatPress.js";
import { createFlatTShirtGroup, createShowcaseGarmentGroup, disposeObject3D } from "./scene/garments/tshirtMesh.js";
import { createDressedTeeGroup } from "./scene/garmentDress.js";
import { createTShapedHairDryer, createIndustrialHeatGun } from "./scene/props/dryers.js";
import { createWetRagAssembly, createFoldedRagStack } from "./scene/props/rag.js";
import { createRealisticSpatula, updateViscousInkBeadGeometry } from "./scene/props/spatulaAndInk.js";
import {
  createFabricGripHands,
  createCarpenterSquareHand,
  createScreenCarryHands,
} from "./scene/props/sprayHand.js";
import { buildRotaryPressStation } from "./scene/stations/rotaryPress.js";
import { buildConveyorDryer, redrawConveyorSwitchPanel } from "./scene/stations/conveyorDryer.js";
import { buildPackingStation, updateOppBagMesh } from "./scene/stations/packing.js";
import { createDtfLineStation, redrawDtfHmiCanvas, drawDtfNozzleCheckCanvas } from "./scene/stations/dtfLine.js";
import { createTouchCheckHand, createPeelPinchHand } from "./scene/props/touchHand.js";
import { buildStudioThemeAndDecor, applyStudioAppearance } from "./scene/studioTheme.js";
import { buildStudioStaffAvatars, applyStudioStaffVisibility, updateStudioStaffAnimation, applyStaffSpectatePose } from "./scene/studioStaff.js";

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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this._lastShadowUpdate = -1;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this._tmpBox = new THREE.Box3();
    this._tmpSize = new THREE.Vector3();
    this._tmpCenter = new THREE.Vector3();
    this._paused = false;
    this._hasRenderedInitialFrame = false;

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
    buildStudioThemeAndDecor.call(this);
    this._buildDeskStation();
    this._buildExposureStation();
    this._buildRagWashStation();
    this._buildRotaryPressStation();
    this._buildConveyorDryer();
    this._buildStandFlashDryer();
    this._buildDryingRack();
    this._buildActiveScreen();
    // Heavy off-screen stations (Heat Press, Packing, DTF Line, Showcase, Staff Avatars)
    // are constructed lazily on demand so the initial title menu & studio view load ~2.5x faster!
    this.studioStaffRig = null;
    this._pendingStaffCfg = null;
    this._staffBuildScheduled = false;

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
    const hemi = new THREE.HemisphereLight(0xffffff, 0x8a95a5, 1.28);
    this.roomHemiLight = hemi;
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfffaf2, 1.4);
    this.roomKeyLight = key;
    key.position.set(5, 11, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 28;
    key.shadow.camera.left = -11;
    key.shadow.camera.right = 11;
    key.shadow.camera.top = 9;
    key.shadow.camera.bottom = -9;
    this.scene.add(key);

    // Overhead cool-white studio softbox fill so aluminum frames & flat work surfaces stay bright and crisp
    const overheadFill = new THREE.DirectionalLight(0xf4f8ff, 0.75);
    overheadFill.position.set(-2.5, 12.5, 4.5);
    this.scene.add(overheadFill);

    // Stronger cool rim / back-edge light so black & dark-metal equipment gets crisp silhouettes
    const rim = new THREE.DirectionalLight(0xd0e4ff, 0.9);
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
    this.uvLight.visible = false;
    this.scene.add(this.uvLight);

    this.flashHeatLight = new THREE.PointLight(0xff5a1f, 0, 6, 1.5);
    this.flashHeatLight.position.set(2.4, 1.82, 2.4);
    this.flashHeatLight.visible = false;
    this.scene.add(this.flashHeatLight);

    this.dryerHeatLight = new THREE.PointLight(0xff8c42, 0, 5, 1.6);
    this.dryerHeatLight.position.set(2.4, 2.2, 2.35);
    this.dryerHeatLight.visible = false;
    this.scene.add(this.dryerHeatLight);

    this.showcaseLight = new THREE.PointLight(0xfff0d4, 1.3, 8, 1.4);
    this.showcaseLight.position.set(-1.5, 4.2, 5.5);
    this.showcaseLight.visible = false;
    this.scene.add(this.showcaseLight);
  }

  _buildRoom() {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 28),
      new THREE.MeshStandardMaterial({ color: 0x2e3443, roughness: 0.88, metalness: 0.05 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.roomFloor = floor;
    this.scene.add(floor);

    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 12),
      new THREE.MeshStandardMaterial({ color: 0x3b4354, roughness: 0.92 })
    );
    wall.position.set(1, 6, -3.6);
    wall.receiveShadow = true;
    this.roomWall = wall;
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
    // 3D Pro Creator PC Workstation + Lightbox at x = -5.4, z = -1.35
    const group = new THREE.Group();
    group.position.set(-5.4, 1.08, -1.35);

    const chassisMat = new THREE.MeshStandardMaterial({ color: 0x12161f, roughness: 0.42, metalness: 0.48 });
    const aluminumMat = new THREE.MeshStandardMaterial({ color: 0x9aa5b4, roughness: 0.26, metalness: 0.84 });
    const darkAluminumMat = new THREE.MeshStandardMaterial({ color: 0x3b4454, roughness: 0.34, metalness: 0.72 });
    const keycapMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.58, metalness: 0.12 });
    const deskMatMat = new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.92, metalness: 0.04 });

    // Wide dark felt desk mat underneath workstation
    const deskMat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.008, 0.95), deskMatMat);
    deskMat.position.set(0.06, 0.004, 0.02);
    deskMat.receiveShadow = true;
    group.add(deskMat);

    // Ergonomic brushed-aluminum monitor stand (weighted slim base + angled neck + cable grommet + VESA hinge)
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.024, 0.42), aluminumMat);
    basePlate.position.set(0, 0.016, -0.44);
    basePlate.castShadow = true;
    const basePad = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.008, 0.38), chassisMat);
    basePad.position.set(0, 0.004, -0.44);

    const standNeck = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.52, 0.042), aluminumMat);
    standNeck.position.set(0, 0.27, -0.52);
    standNeck.rotation.x = -0.14;
    standNeck.castShadow = true;
    // Cable pass-through oval hole detail on neck
    const cableSlot = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.048), chassisMat);
    cableSlot.position.set(0, 0.19, -0.51);
    cableSlot.rotation.x = -0.14;
    // Rear VESA tilt hinge block
    const vesaHub = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.07), darkAluminumMat);
    vesaHub.position.set(0, 0.84, -0.51);
    group.add(basePlate, basePad, standNeck, cableSlot, vesaHub);

    // Pro 27" Widescreen Monitor Body (slim aluminum outer rim + rear stepped housing + thin 3-side micro-bezel)
    const outerRim = new THREE.Mesh(new THREE.BoxGeometry(2.02, 1.28, 0.045), aluminumMat);
    outerRim.position.set(0, 0.89, -0.435);
    outerRim.castShadow = true;
    const rearHousing = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.96, 0.045), chassisMat);
    rearHousing.position.set(0, 0.89, -0.47);
    const frontBezel = new THREE.Mesh(new THREE.BoxGeometry(1.98, 1.24, 0.02), chassisMat);
    frontBezel.position.set(0, 0.89, -0.405);
    // Brushed aluminum bottom chin bar + subtle power status LED + bottom OSD micro-buttons
    const bottomChin = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.075, 0.024), darkAluminumMat);
    bottomChin.position.set(0, 0.305, -0.403);
    const brandBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.014, 0.008), aluminumMat);
    brandBar.position.set(0, 0.305, -0.388);
    const powerLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.009, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    powerLed.position.set(0.86, 0.305, -0.388);
    // Top-center webcam lens + dual mic pinholes
    const webcamRing = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.008, 14), darkAluminumMat);
    webcamRing.rotation.x = Math.PI / 2;
    webcamRing.position.set(0, 1.482, -0.392);
    const webcamLens = new THREE.Mesh(
      new THREE.CircleGeometry(0.009, 12),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9 })
    );
    webcamLens.position.set(0, 1.482, -0.387);
    group.add(outerRim, rearHousing, frontBezel, bottomChin, brandBar, powerLed, webcamRing, webcamLens);

    // High-resolution Pro Creative Workspace OS Backdrop Texture (menu bar, left tool dock, right layer panel, bottom dock)
    const osCan = document.createElement("canvas");
    osCan.width = 512;
    osCan.height = 304;
    const octx = osCan.getContext?.("2d");
    if (octx) {
      octx.fillStyle = "#161a23";
      octx.fillRect(0, 0, 512, 304);
      // Top OS & app menu bar
      octx.fillStyle = "#0f131b";
      octx.fillRect(0, 0, 512, 18);
      octx.fillStyle = "#ef4444";
      octx.beginPath();
      octx.arc(10, 9, 3.2, 0, Math.PI * 2);
      octx.fill();
      octx.fillStyle = "#f59e0b";
      octx.beginPath();
      octx.arc(21, 9, 3.2, 0, Math.PI * 2);
      octx.fill();
      octx.fillStyle = "#22c55e";
      octx.beginPath();
      octx.arc(32, 9, 3.2, 0, Math.PI * 2);
      octx.fill();
      octx.fillStyle = "#cbd5e1";
      octx.font = "700 9px sans-serif";
      octx.fillText("StudioVector Pro  •  ファイル  編集  レイヤー  書式  表示", 46, 12);
      octx.fillStyle = "#94a3b8";
      octx.fillText("100%  CMYK  11:34", 422, 12);

      // Left vertical tool palette
      octx.fillStyle = "#1e2431";
      octx.fillRect(4, 22, 26, 256);
      octx.strokeStyle = "rgba(148,163,184,0.2)";
      octx.strokeRect(4, 22, 26, 256);
      for (let i = 0; i < 9; i++) {
        octx.fillStyle = i === 1 ? "#0284c7" : "#334155";
        octx.fillRect(9, 29 + i * 26, 16, 18);
      }

      // Right inspector / layer panel
      octx.fillStyle = "#1e2431";
      octx.fillRect(418, 22, 90, 256);
      octx.strokeStyle = "rgba(148,163,184,0.2)";
      octx.strokeRect(418, 22, 90, 256);
      octx.fillStyle = "#94a3b8";
      octx.font = "700 8px sans-serif";
      octx.fillText("LAYERS", 425, 35);
      for (let i = 0; i < 5; i++) {
        octx.fillStyle = i === 0 ? "rgba(56,189,248,0.25)" : "#0f172a";
        octx.fillRect(424, 42 + i * 24, 78, 19);
        octx.fillStyle = i === 0 ? "#7dd3fc" : "#64748b";
        octx.fillRect(429, 48 + i * 24, 46, 6);
      }
      octx.fillStyle = "#94a3b8";
      octx.fillText("SWATCHES", 425, 178);
      const swCols = ["#38bdf8", "#f97316", "#facc15", "#22c55e", "#e879f9", "#ffffff"];
      swCols.forEach((c, idx) => {
        octx.fillStyle = c;
        octx.fillRect(424 + (idx % 3) * 26, 186 + Math.floor(idx / 3) * 20, 20, 14);
      });

      // Bottom status & dock bar
      octx.fillStyle = "#0f131b";
      octx.fillRect(0, 284, 512, 20);
      for (let i = 0; i < 6; i++) {
        octx.fillStyle = i === 2 ? "#38bdf8" : "#334155";
        octx.fillRect(196 + i * 20, 288, 14, 12);
      }
    }
    const osTex = new THREE.CanvasTexture(osCan);
    osTex.colorSpace = THREE.SRGBColorSpace;
    const monitorBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.1),
      new THREE.MeshBasicMaterial({ map: osTex })
    );
    monitorBg.position.set(0, 0.92, -0.391);
    group.add(monitorBg);

    // Clickable design artboard displayed cleanly inside the 3D PC workspace!
    this.pcScreenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.92),
      new THREE.MeshBasicMaterial({
        map: this.filmTexture,
        color: 0xffffff,
      })
    );
    this.pcScreenMesh.position.set(-0.08, 0.92, -0.386);
    group.add(this.pcScreenMesh);

    // Low-profile Aluminum Creator Keyboard with sculpted key clusters
    const kbGroup = new THREE.Group();
    kbGroup.position.set(-0.08, 0.02, 0.22);
    kbGroup.rotation.x = 0.06;
    const kbChassis = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.022, 0.32), aluminumMat);
    kbChassis.castShadow = true;
    kbGroup.add(kbChassis);
    for (let row = 0; row < 4; row++) {
      const keyRow = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.014, 0.048), keycapMat);
      keyRow.position.set(0, 0.015, -0.1 + row * 0.064);
      kbGroup.add(keyRow);
    }
    const spaceBar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.014, 0.044), keycapMat);
    spaceBar.position.set(-0.04, 0.015, 0.12);
    kbGroup.add(spaceBar);
    group.add(kbGroup);

    // Sculpted Wireless Ergonomic Mouse + Metallic Scroll Wheel
    const mouseGroup = new THREE.Group();
    mouseGroup.position.set(0.64, 0.022, 0.24);
    const mouseBody = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), chassisMat);
    mouseBody.scale.set(0.78, 0.36, 1.25);
    const mouseWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 12), aluminumMat);
    mouseWheel.rotation.z = Math.PI / 2;
    mouseWheel.position.set(0, 0.028, -0.045);
    mouseGroup.add(mouseBody, mouseWheel);
    group.add(mouseGroup);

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

    const chassisMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.44, metalness: 0.52 });
    const brushedSteel = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.82 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.88 });

    // 4 anti-vibration rubber feet
    for (const [fx, fz] of [[-0.98, -0.8], [0.98, -0.8], [-0.98, 0.8], [0.98, 0.8]]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.04, 14), rubberMat);
      foot.position.set(fx, 0.02, fz);
      group.add(foot);
    }

    // Main powder-coated steel chassis
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.32, 1.88), chassisMat);
    base.position.y = 0.19;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Side ventilation louvers (cooling slits for UV lamp ballast)
    for (const sx of [-1.125, 1.125]) {
      for (let i = -3; i <= 3; i++) {
        const slit = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.016, 0.14), rubberMat);
        slit.position.set(sx, 0.18 + (i % 2) * 0.04, i * 0.18);
        group.add(slit);
      }
    }

    // Brushed stainless top bezel frame around tempered UV glass + 4 corner fasteners
    for (const [bx, bz, bw, bd] of [
      [0, -0.82, 2.22, 0.18],
      [0, 0.82, 2.22, 0.18],
      [-1.02, 0, 0.18, 1.48],
      [1.02, 0, 0.18, 1.48],
    ]) {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.024, bd), brushedSteel);
      rim.position.set(bx, 0.36, bz);
      group.add(rim);
    }
    for (const [cx, cz] of [[-1.03, -0.84], [1.03, -0.84], [-1.03, 0.84], [1.03, 0.84]]) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 10), rubberMat);
      screw.position.set(cx, 0.376, cz);
      group.add(screw);
    }

    // 6 parallel UV-LED / chemical fluorescent tubes visible beneath frosted tempered glass
    const uvTubeMat = new THREE.MeshStandardMaterial({
      color: 0xede9fe,
      emissive: 0x8b5cf6,
      emissiveIntensity: 0.45,
      roughness: 0.22,
    });
    for (let i = 0; i < 6; i++) {
      const tz = -0.6 + i * 0.24;
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.78, 12), uvTubeMat);
      tube.rotation.z = Math.PI / 2;
      tube.position.set(0, 0.315, tz);
      group.add(tube);
    }

    this.uvGlassMat = new THREE.MeshStandardMaterial({
      color: 0x4c1d95,
      emissive: 0x7c3aed,
      emissiveIntensity: 0.14,
      roughness: 0.12,
      transparent: true,
      opacity: 0.78,
    });
    const uvGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 1.48), this.uvGlassMat);
    uvGlass.rotation.x = -Math.PI / 2;
    uvGlass.position.y = 0.356;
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

    // Integrated Angled Front Control Console (Real-world layout: Digital 92s Timer + Illuminated UV Switch side-by-side!)
    const consoleBody = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.24, 0.16), chassisMat);
    consoleBody.position.set(0.5, 0.22, 0.99);
    consoleBody.rotation.x = -0.42;
    const consoleTrim = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.022, 0.17), brushedSteel);
    consoleTrim.position.set(0.5, 0.33, 0.94);
    consoleTrim.rotation.x = -0.42;
    group.add(consoleBody, consoleTrim);

    // Front-Right Integrated 92-Second Digital Timer (left side of front console)
    this.uvTimerCanvas = document.createElement("canvas");
    this.uvTimerCanvas.width = 256;
    this.uvTimerCanvas.height = 108;
    this.uvTimerTex = new THREE.CanvasTexture(this.uvTimerCanvas);
    this.uvTimerTex.colorSpace = THREE.SRGBColorSpace;
    const timerGroup = new THREE.Group();
    timerGroup.position.set(0.24, 0.24, 1.045);
    timerGroup.rotation.x = -0.42;
    const timerBox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.2, 0.045), rubberMat);
    const timerFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 0.18),
      new THREE.MeshBasicMaterial({ map: this.uvTimerTex })
    );
    timerFace.position.z = 0.025;
    timerGroup.add(timerBox, timerFace);
    group.add(timerGroup);
    this.updateUVTimerDisplay(88.0, false);

    // Front-Right Integrated 3D UV Exposure Switch (right side of front console — real-world ergonomic placement!)
    this.uvSwitchGroup = new THREE.Group();
    this.uvSwitchGroup.position.set(0.84, 0.24, 1.045);
    this.uvSwitchGroup.rotation.x = -0.42;
    const swHousing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.05), rubberMat);
    swHousing.userData.uvSwitch = true;
    const swCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.082, 0.03, 20), brushedSteel);
    swCollar.rotation.x = Math.PI / 2;
    swCollar.position.set(0, -0.02, 0.032);
    swCollar.userData.uvSwitch = true;
    this.uvSwitchBtnMat = new THREE.MeshStandardMaterial({
      color: 0x7c3aed,
      emissive: 0xa855f7,
      emissiveIntensity: 0.75,
      roughness: 0.22,
    });
    this.uvSwitchBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.048, 20), this.uvSwitchBtnMat);
    this.uvSwitchBtn.rotation.x = Math.PI / 2;
    this.uvSwitchBtn.position.set(0, -0.02, 0.056);
    this.uvSwitchBtn.userData.uvSwitch = true;

    // Self-lit "⚡ UV露光SW" badge mounted right above the push switch
    const uvLblCan = document.createElement("canvas");
    uvLblCan.width = 240;
    uvLblCan.height = 72;
    const ulCtx = uvLblCan.getContext("2d");
    ulCtx.fillStyle = "#1e1b4b";
    ulCtx.fillRect(0, 0, 240, 72);
    ulCtx.strokeStyle = "#c084fc";
    ulCtx.lineWidth = 6;
    ulCtx.strokeRect(4, 4, 232, 64);
    ulCtx.fillStyle = "#ffffff";
    ulCtx.font = "bold 28px 'Noto Sans JP', sans-serif";
    ulCtx.textAlign = "center";
    ulCtx.textBaseline = "middle";
    ulCtx.fillText("⚡ UV露光SW", 120, 38);
    const uvLblTex = new THREE.CanvasTexture(uvLblCan);
    uvLblTex.colorSpace = THREE.SRGBColorSpace;
    const uvLblPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.4, 0.12),
      new THREE.MeshBasicMaterial({ map: uvLblTex })
    );
    uvLblPlate.position.set(0, 0.165, 0.035);
    uvLblPlate.userData.uvSwitch = true;

    this.uvSwitchHaloMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const uvSwitchHalo = new THREE.Mesh(new THREE.RingGeometry(0.082, 0.112, 24), this.uvSwitchHaloMat);
    uvSwitchHalo.position.set(0, -0.02, 0.048);
    this.uvSwitchGroup.add(swHousing, swCollar, this.uvSwitchBtn, uvLblPlate, uvSwitchHalo);
    group.add(this.uvSwitchGroup);

    this.exposureLidPivot = new THREE.Group();
    this.exposureLidPivot.position.set(0, 0.36, -0.92);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.075, 1.88), chassisMat);
    lid.position.set(0, 0.038, 0.92);
    const lidHandle = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.028, 0.045), brushedSteel);
    lidHandle.position.set(0, 0.085, 1.82);
    this.exposureLidPivot.add(lid, lidHandle);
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

    // Helper: crisp visible border frame around sponge & iron plate (color-coded default -> green on hover!)
    const makePadOutline = (weightKey, defaultColor = 0xffffff) => {
      const outlineGroup = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: defaultColor });
      const w = 1.29;
      const d = 1.29;
      const t = 0.028;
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
      return { group: outlineGroup, mat, defaultColor };
    };

    // Helper: floating high-contrast text + downward arrow callout sprite so sponge vs weights are unmistakable
    const makeWeightCallout = (label, accentHex, weightKey) => {
      const can = document.createElement("canvas");
      can.width = 512;
      can.height = 220;
      const ctx = can.getContext("2d");

      // Rounded pill badge
      const rx = 20;
      const ry = 18;
      const rw = 472;
      const rh = 112;
      const r = 24;
      ctx.beginPath();
      ctx.moveTo(rx + r, ry);
      ctx.lineTo(rx + rw - r, ry);
      ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + r);
      ctx.lineTo(rx + rw, ry + rh - r);
      ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - r, ry + rh);
      ctx.lineTo(rx + r, ry + rh);
      ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - r);
      ctx.lineTo(rx, ry + r);
      ctx.quadraticCurveTo(rx, ry, rx + r, ry);
      ctx.closePath();
      ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = accentHex;
      ctx.stroke();

      // Label text
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 44px 'Noto Sans JP', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, 256, ry + rh / 2 + 2);

      // Bold downward pointer arrow beneath pill
      ctx.beginPath();
      ctx.moveTo(256, 206);
      ctx.lineTo(212, 146);
      ctx.lineTo(240, 146);
      ctx.lineTo(240, 130);
      ctx.lineTo(272, 130);
      ctx.lineTo(272, 146);
      ctx.lineTo(300, 146);
      ctx.closePath();
      ctx.fillStyle = accentHex;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#0f172a";
      ctx.stroke();

      const tex = new THREE.CanvasTexture(can);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
      const sprite = new THREE.Sprite(mat);
      sprite.renderOrder = 25;
      sprite.userData.weightKey = weightKey;
      sprite.visible = false;
      return sprite;
    };

    // 1) Black Foam Sponge Pad (スポンジ) — identical dimensions to iron weight plate, porous foam texture
    this.expSponge = new THREE.Mesh(
      padGeo,
      new THREE.MeshStandardMaterial({ map: spongeTex, roughness: 0.96, metalness: 0.02 })
    );
    this.expSponge.castShadow = true;
    this.expSponge.userData.weightKey = "sponge";
    const spongeOutline = makePadOutline("sponge", 0xfbbf24);
    this.expSponge.add(spongeOutline.group);
    const spongeCallout = makeWeightCallout("① スポンジ", "#fbbf24", "sponge");
    spongeCallout.position.set(-0.18, 0.34, 0.15);
    spongeCallout.scale.set(0.95, 0.41, 1);
    this.expSponge.add(spongeCallout);
    group.add(this.expSponge);

    // 2) Heavy Iron Weight Plate (おもりの鉄板) — identical dimensions to sponge, brushed metal texture
    this.expIronPlate = new THREE.Mesh(
      padGeo,
      new THREE.MeshStandardMaterial({ map: ironTex, roughness: 0.32, metalness: 0.84 })
    );
    this.expIronPlate.castShadow = true;
    this.expIronPlate.userData.weightKey = "ironPlate";
    const ironOutline = makePadOutline("ironPlate", 0x38bdf8);
    this.expIronPlate.add(ironOutline.group);
    const ironCallout = makeWeightCallout("② おもり（鉄板）", "#38bdf8", "ironPlate");
    ironCallout.position.set(0.08, 0.34, 0.18);
    ironCallout.scale.set(1.02, 0.44, 1);
    this.expIronPlate.add(ironCallout);
    group.add(this.expIronPlate);

    this.expWeightOutlines = {
      sponge: spongeOutline,
      ironPlate: ironOutline,
    };

    // 3) Realistic Molded HDPE Water-filled Poly Tank (20L 工業用ポリタンク) — stored under the desk
    this.expWaterTank = new THREE.Group();
    const hdpeMat = new THREE.MeshPhysicalMaterial({
      color: 0xf1f5f9,
      transparent: true,
      opacity: 0.74,
      roughness: 0.32,
      clearcoat: 0.38,
    });
    const hdpeSolidMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.38 });
    const tankShell = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.52, 0.42), hdpeMat);
    tankShell.position.y = -0.02;
    tankShell.castShadow = true;

    // Molded tapered top shoulder
    const tankShoulder = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.36), hdpeMat);
    tankShoulder.position.y = 0.27;

    // 3 horizontal structural molding ribs (classic Japanese poly tank silhouette)
    for (const ry of [-0.16, 0.0, 0.15]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.675, 0.024, 0.435), hdpeSolidMat);
      rib.position.y = ry;
      rib.userData.weightKey = "waterTank";
      this.expWaterTank.add(rib);
    }

    // Translucent interior water volume + bright meniscus top surface (~75% full)
    const tankWater = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.41, 0.36),
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.62,
        roughness: 0.12,
        clearcoat: 0.6,
      })
    );
    tankWater.position.y = -0.06;
    const waterMeniscus = new THREE.Mesh(
      new THREE.PlaneGeometry(0.59, 0.35),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    waterMeniscus.rotation.x = -Math.PI / 2;
    waterMeniscus.position.y = 0.146;

    // Front liter graduation scale (5L / 10L / 15L)
    const scaleCan = document.createElement("canvas");
    scaleCan.width = 128;
    scaleCan.height = 192;
    const sctx = scaleCan.getContext?.("2d");
    if (sctx) {
      sctx.clearRect(0, 0, 128, 192);
      sctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      sctx.font = "800 18px sans-serif";
      for (const [label, sy] of [["15L", 40], ["10L", 96], ["5L", 152]]) {
        sctx.fillRect(10, sy - 2, 34, 4);
        sctx.fillText(label, 52, sy + 6);
      }
    }
    const scaleTex = new THREE.CanvasTexture(scaleCan);
    const scalePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.36),
      new THREE.MeshBasicMaterial({ map: scaleTex, transparent: true })
    );
    scalePlane.position.set(-0.18, -0.02, 0.214);

    // Molded hollow arch carry handle on top-left
    const handlePostL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.07), hdpeSolidMat);
    handlePostL.position.set(-0.22, 0.34, 0);
    const handlePostR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.07), hdpeSolidMat);
    handlePostR.position.set(-0.02, 0.34, 0);
    const handleGrip = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.045, 0.075), hdpeSolidMat);
    handleGrip.position.set(-0.12, 0.38, 0);

    // Threaded filler neck + ridged blue screw cap + secondary air-vent cap
    const fillerNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.05, 18), hdpeSolidMat);
    fillerNeck.position.set(0.18, 0.325, 0);
    const tankCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.066, 0.068, 0.058, 18),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.35 })
    );
    tankCap.position.set(0.18, 0.365, 0);
    const ventCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.032, 0.035, 14),
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.35 })
    );
    ventCap.position.set(0.06, 0.325, -0.1);

    const tankCallout = makeWeightCallout("③ おもり（水タンク）", "#a78bfa", "waterTank");
    tankCallout.position.set(0, 0.66, 0.08);
    tankCallout.scale.set(1.06, 0.45, 1);

    const tankParts = [
      tankShell,
      tankShoulder,
      tankWater,
      waterMeniscus,
      scalePlane,
      handlePostL,
      handlePostR,
      handleGrip,
      fillerNeck,
      tankCap,
      ventCap,
      tankCallout,
    ];
    for (const part of tankParts) {
      part.userData.weightKey = "waterTank";
      this.expWaterTank.add(part);
    }
    group.add(this.expWaterTank);

    this.expWeightCallouts = {
      sponge: { sprite: spongeCallout, baseY: 0.34, baseScaleX: 0.95, baseScaleY: 0.41 },
      ironPlate: { sprite: ironCallout, baseY: 0.34, baseScaleX: 1.02, baseScaleY: 0.44 },
      waterTank: { sprite: tankCallout, baseY: 0.62, baseScaleX: 1.06, baseScaleY: 0.45 },
    };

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
      item.mat.color.set(k === key && !placed ? 0x22c55e : item.defaultColor ?? 0xffffff);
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

    // 3D Folded Wet Rag (雑巾) with smooth mathematical cloth deformation & layered terry folds!
    this.wetRag = createWetRagAssembly();
    this.wetRag.position.set(0, 0.2, 0);
    this.wetRag.visible = false;
    group.add(this.wetRag);

    // Reserve stack of folded cotton terry rags beside the water bucket
    const ragStack = createFoldedRagStack(6);
    ragStack.position.set(1.36, 0.04, 0.28);
    ragStack.rotation.y = -0.18;
    group.add(ragStack);

    // 3D Anatomically Sculpted Touch Hand for feeling damp spots on the developed plate (手で触れて湿り確認)
    this.plateTouchHand = createTouchCheckHand(THREE);
    this.plateTouchHand.position.set(0, 0.16, 0);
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

  _createTShapedHairDryer(opts = {}) {
    return createTShapedHairDryer.call(this, opts);
  }

  /**
   * Builds the industrial Yellow & Black Heat Gun modeled from Image 2:
   * - Yellow cylindrical motor housing + rear ribbed black intake cap + dark side spec plate
   * - Angled yellow pistol-grip handle with black I/O/II rocker switch + gripping 3D hand
   * - Thick matte-black ribbed barrel guard + polished chrome metal nozzle + glowing red coil
   * - Orange-red shimmering hot-air jet emitted from nozzle tip (-X)
   */
  _createIndustrialHeatGun() {
    return createIndustrialHeatGun.call(this);
  }

  _buildRotaryPressStation() {
    return buildRotaryPressStation.call(this, INK_JAR_LOCAL);
  }

  _buildCarpenterSquare() {
    // 曲尺（さしがね）L-shaped brushed stainless steel ruler with markings (supports translucent ghost afterimage!)
    const sq = new THREE.Group();
    this.squareSteelMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      emissive: 0xdbe4ee,
      emissiveIntensity: 0.14,
      metalness: 0.3,
      roughness: 0.22,
      transparent: true,
      opacity: 1,
    });

    const longArm = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.01, 0.84), this.squareSteelMat);
    longArm.position.set(0, 0, 0.42);
    const shortArm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.01, 0.052), this.squareSteelMat);
    shortArm.position.set(0.23, 0, 0.026);
    sq.add(longArm, shortArm);

    // Black tick lines along the arms
    this.squareTickMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 1,
    });
    for (let i = 1; i <= 8; i++) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.012, 0.007), this.squareTickMat);
      tick.position.set(0.013, 0.002, i * 0.095);
      sq.add(tick);
    }
    for (let i = 1; i <= 4; i++) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.012, 0.022), this.squareTickMat);
      tick.position.set(i * 0.095, 0.002, 0.038);
      sq.add(tick);
    }
    // Anatomically sculpted 3D Hand & Forearm holding the carpenter's square (曲尺を手で持つ)
    const hand = createCarpenterSquareHand();
    this.squareHand = hand;
    sq.add(hand);

    return sq;
  }

  _buildFabricHands() {
    // Anatomically sculpted Left & Right Hands gripping the garment edges (生地を手で持って動かす)
    return createFabricGripHands();
  }

  setSquareOffset(normX, normY) {
    // Span the 0.7x platen & neck tab area (x: -0.58..+0.58, z: 0.51..1.79)
    this.carpenterSquare.position.set(normX * 0.58, 1.355, 1.15 + normY * 0.64);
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
      if (this.squareSteelMat) this.squareSteelMat.opacity = 0.42;
      if (this.squareTickMat) this.squareTickMat.opacity = 0.48;
      this.fabricHands.visible = true;
    } else {
      this.carpenterSquare.visible = false;
      this.fabricHands.visible = false;
    }
  }

  _buildConveyorDryer() {
    return buildConveyorDryer.call(this);
  }

  _redrawConveyorSwitchPanel() {
    return redrawConveyorSwitchPanel.call(this);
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
    arrCan.width = 540;
    arrCan.height = 160;
    const actx = arrCan.getContext("2d");
    actx.clearRect(0, 0, 540, 160);
    // Clean speech-bubble callout pointing down-right directly at the flash dryer head
    const bx = 18;
    const by = 14;
    const bw = 504;
    const bh = 86;
    const br = 22;
    const tailTipX = 418;
    const tailTipY = 144;
    actx.fillStyle = "rgba(15, 23, 42, 0.94)";
    actx.strokeStyle = "#facc15";
    actx.lineWidth = 5;
    actx.beginPath();
    actx.moveTo(bx + br, by);
    actx.lineTo(bx + bw - br, by);
    actx.quadraticCurveTo(bx + bw, by, bx + bw, by + br);
    actx.lineTo(bx + bw, by + bh - br);
    actx.quadraticCurveTo(bx + bw, by + bh, bx + bw - br, by + bh);
    actx.lineTo(tailTipX + 18, by + bh);
    actx.lineTo(tailTipX, tailTipY);
    actx.lineTo(tailTipX - 24, by + bh);
    actx.lineTo(bx + br, by + bh);
    actx.quadraticCurveTo(bx, by + bh, bx, by + bh - br);
    actx.lineTo(bx, by + br);
    actx.quadraticCurveTo(bx, by, bx + br, by);
    actx.closePath();
    actx.fill();
    actx.stroke();

    // Small glowing target dot at the pointer tip
    actx.fillStyle = "#facc15";
    actx.beginPath();
    actx.arc(tailTipX, tailTipY + 4, 6, 0, Math.PI * 2);
    actx.fill();

    actx.fillStyle = "#f8fafc";
    actx.font = "bold 28px 'Noto Sans JP', sans-serif";
    actx.textAlign = "center";
    actx.textBaseline = "middle";
    actx.fillText("プラテンまでドラッグして移動", bx + bw / 2, by + bh / 2 + 1);

    const arrTex = new THREE.CanvasTexture(arrCan);
    arrTex.colorSpace = THREE.SRGBColorSpace;
    this.flashMoveArrow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.54, 0.46),
      new THREE.MeshBasicMaterial({ map: arrTex, transparent: true, side: THREE.DoubleSide })
    );
    this.flashMoveArrow.position.set(4.18, 2.38, 2.52);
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
    this.state.flashDragProgress = this.state.flashOverPlaten ? 1 : 0;
    this.state.flashDragging = false;
    if (this.flashHeadOutline) {
      this.flashHeadOutline.visible = !this.state.flashOverPlaten;
    }
    if (this.flashMoveArrow) {
      this.flashMoveArrow.visible = this.state.station === "dry_flash" && !this.state.flashOverPlaten;
    }
  }

  setFlashDragProgress(progress, dragging = false) {
    this.state.flashDragProgress = Math.max(0, Math.min(1, Number(progress) || 0));
    this.state.flashDragging = Boolean(dragging);
    if (this.flashMoveArrow) {
      this.flashMoveArrow.visible =
        this.state.station === "dry_flash" && !this.state.flashOverPlaten && !this.state.flashDragging;
    }
  }

  setHoveredFlashDryer(hovered) {
    if (!this.flashHeadOutlineMat) return;
    const canMove = this.state.station === "dry_flash" && !this.state.flashOverPlaten;
    this.flashHeadOutlineMat.color.set(hovered && canMove ? 0x22c55e : 0xffffff);
    this.canvas.style.cursor = hovered && canMove ? "grab" : "";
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
    this.heatPressPeelHandle = hp.heatPressPeelHandle;
    this.heatPressPeelArrow = hp.heatPressPeelArrow;
    this.heatPressPeelHand = createPeelPinchHand(THREE);
    this.heatPressPeelHand.position.set(-0.34, 1.21, 0.42);
    this.heatPressPeelHand.visible = false;
    this.heatPressGroup.add(this.heatPressPeelHand);
    this.heatPressPivot = hp.heatPressPivot;
    this.heatPressCarryGroup = hp.heatPressCarryGroup;
    this.heatPressLeverGlow = hp.heatPressLeverGlow;
    this.heatPressSteam = hp.heatPressSteam;
    this.heatPressSteamPuffs = hp.heatPressSteamPuffs;
    this.heatPressLight = hp.heatPressLight;
    this.heatPressState = hp.heatPressState;
    this.scene.add(this.heatPressGroup);
  }

  _buildDtfLineStation() {
    this.dtfFilmCanvas = this._makeRectCanvas(256, 256);
    const fctx = this.dtfFilmCanvas.getContext("2d");
    fctx.fillStyle = "#e2e8f0";
    fctx.fillRect(0, 0, 256, 256);
    this.dtfFilmTexture = new THREE.CanvasTexture(this.dtfFilmCanvas);
    this.dtfFilmTexture.colorSpace = THREE.SRGBColorSpace;
    const dtf = createDtfLineStation(this.dtfFilmTexture);
    this.dtfLineGroup = dtf.group;
    this.dtfCarriage = dtf.dtfCarriage;
    this.dtfWhiteStirLed = dtf.dtfWhiteStirLed;
    this.dtfWhiteBottle = dtf.dtfWhiteBottle;
    this.dtfBottleFluidUpper = dtf.dtfBottleFluidUpper;
    this.dtfFilmSheet = dtf.dtfFilmSheet;
    this.dtfShakerFilm = dtf.dtfShakerFilm;
    this.dtfHopperBody = dtf.dtfHopperBody;
    this.dtfOvenWindow = dtf.dtfOvenWindow;
    this.dtfHmiScreen = dtf.dtfHmiScreen;
    this.dtfPowderCoatMesh = dtf.dtfPowderCoatMesh;
    this.dtfPowderGroup = dtf.dtfPowderGroup;
    this.dtfPowderPuffs = dtf.dtfPowderPuffs;
    this.dtfShakerBar = dtf.shakerBar;
    this.dtfIrTubes = dtf.dtfIrTubes;
    this.dtfCureLight = dtf.dtfCureLight;
    this.dtfCureSteamGroup = dtf.dtfCureSteamGroup;
    this.dtfCureSteamPuffs = dtf.dtfCureSteamPuffs;
    this.dtfCoolingFans = dtf.dtfCoolingFans;
    this.dtfTakeUpRoll = dtf.dtfTakeUpRoll;
    this.dtfHmiCanvas = dtf.dtfHmiCanvas;
    this.dtfHmiTexture = dtf.dtfHmiTexture;
    this.dtfLineState = {
      printing: false,
      whiteStirred: false,
      whiteStirPct: 0,
      whiteBottleVisible: false,
      bottleShakeTimer: 0,
      cleaningHead: false,
      nozzleSweepTimer: 0,
      powderActive: false,
      shaking: false,
      curing: false,
      cureTemp: 130,
      cureSec: 75,
    };
    this.scene.add(dtf.group);
  }

  _ensureHeatPressStation() {
    if (!this.heatPressGroup) {
      this._buildHeatPressStation();
    }
  }

  _ensurePackingStation() {
    if (!this.boxStationGroup) {
      this._buildPackingStation();
      if (this.packFabricBaseMat) this.packFabricBaseMat.color.set(this.state.garmentColor);
      if (this.hangerSleeveMat) this.hangerSleeveMat.color.set(this.state.garmentColor);
    }
  }

  _ensureDtfLineStation() {
    if (!this.dtfLineGroup) {
      this._buildDtfLineStation();
    }
  }

  _ensureShowcase() {
    if (!this.showcaseGroup) {
      this._buildShowcase();
      if (this.showcaseDisplay) {
        while (this.showcaseDisplay.children.length) {
          const oldSc = this.showcaseDisplay.children[0];
          this.showcaseDisplay.remove(oldSc);
          disposeObject3D(oldSc);
        }
        this.showcaseDisplay.add(
          createShowcaseGarmentGroup({
            garmentType: this.state.garmentType || "tshirt",
            color: this.state.garmentColor || "#f3efe6",
            printTexture: this.garmentTexture,
          })
        );
      }
    }
  }

  _ensureStudioStaffRig() {
    if (!this.studioStaffRig) {
      this.studioStaffRig = buildStudioStaffAvatars(this.scene);
      if (this._pendingStaffCfg) {
        applyStudioStaffVisibility(
          this.studioStaffRig,
          this._pendingStaffCfg.staff,
          this._pendingStaffCfg.busyStaffIds || []
        );
      }
    }
  }

  setDtfLineState({
    printing,
    whiteStirred,
    whiteStirPct,
    whiteBottleVisible,
    shakeBottlePulse,
    nozzleCheckMode,
    cleaningHead,
    powderActive,
    powderPct,
    shaking,
    shakeCleaned,
    curing,
    cureTemp,
    cureSec,
    filmCanvas,
  } = {}) {
    this._ensureDtfLineStation();
    if (!this.dtfLineState) return;
    if (printing !== undefined) this.dtfLineState.printing = Boolean(printing);
    if (whiteStirred !== undefined) this.dtfLineState.whiteStirred = Boolean(whiteStirred);
    if (typeof whiteStirPct === "number") this.dtfLineState.whiteStirPct = whiteStirPct;
    if (whiteBottleVisible !== undefined) this.dtfLineState.whiteBottleVisible = Boolean(whiteBottleVisible);
    if (shakeBottlePulse) this.dtfLineState.bottleShakeTimer = 0.65;
    if (cleaningHead !== undefined) this.dtfLineState.cleaningHead = Boolean(cleaningHead);
    if (powderActive !== undefined) this.dtfLineState.powderActive = Boolean(powderActive);
    if (shaking !== undefined) this.dtfLineState.shaking = Boolean(shaking);
    if (curing !== undefined) this.dtfLineState.curing = Boolean(curing);
    if (typeof cureTemp === "number") this.dtfLineState.cureTemp = cureTemp;
    if (typeof cureSec === "number") this.dtfLineState.cureSec = cureSec;

    if (this.dtfWhiteStirLed) {
      this.dtfWhiteStirLed.material.color.set(this.dtfLineState.whiteStirred ? 0x4ade80 : 0xfacc15);
    }
    if (this.dtfWhiteBottle) {
      this.dtfWhiteBottle.visible = this.dtfLineState.whiteBottleVisible;
      if (this.dtfBottleFluidUpper) {
        const mix = Math.max(0, Math.min(1, (this.dtfLineState.whiteStirPct || 0) / 100));
        // Transitions from settled pale translucent gray (#cbd5e1) to rich uniform opaque white (#ffffff)
        const cVal = Math.round(203 + mix * 52);
        this.dtfBottleFluidUpper.material.color.setRGB(cVal / 255, Math.min(255, cVal + 4) / 255, Math.min(255, cVal + 10) / 255);
      }
    }
    if (this.dtfPowderGroup) {
      this.dtfPowderGroup.visible = this.dtfLineState.powderActive || this.dtfLineState.shaking;
    }
    if (this.dtfPowderCoatMesh && (typeof powderPct === "number" || shakeCleaned !== undefined)) {
      const pRatio = typeof powderPct === "number" ? Math.max(0, Math.min(1, powderPct / 100)) : 0;
      this.dtfPowderCoatMesh.material.opacity = shakeCleaned ? pRatio * 0.24 : pRatio * 0.62;
    }
    if (this.dtfIrTubes) {
      const heatRatio = Math.max(0.2, Math.min(1.6, ((this.dtfLineState.cureTemp || 130) - 90) / 55));
      const intensity = this.dtfLineState.curing ? 1.55 * heatRatio : 0.38;
      for (const tube of this.dtfIrTubes) {
        tube.material.emissiveIntensity = intensity;
      }
    }
    if (this.dtfHmiCanvas && this.dtfHmiTexture) {
      redrawDtfHmiCanvas(this.dtfHmiCanvas, {
        cureTemp: this.dtfLineState.cureTemp,
        cureSec: this.dtfLineState.cureSec,
        curing: this.dtfLineState.curing,
        shaking: this.dtfLineState.shaking,
      });
      this.dtfHmiTexture.needsUpdate = true;
    }
    if (nozzleCheckMode === "ok" || nozzleCheckMode === "clogged") {
      this.dtfLineState.nozzleSweepTimer = 0.85;
      drawDtfNozzleCheckCanvas(this.dtfFilmCanvas, { clogged: nozzleCheckMode === "clogged" });
      this.dtfFilmTexture.needsUpdate = true;
    } else if (filmCanvas && this.dtfFilmCanvas) {
      const ctx = this.dtfFilmCanvas.getContext("2d");
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(0, 0, 256, 256);
      ctx.drawImage(filmCanvas, 16, 16, 224, 224);
      this.dtfFilmTexture.needsUpdate = true;
    }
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
      const { group: sp } = createRealisticSpatula({ withInkBlob: false });
      sp.scale.set(0.68, 0.68, 0.68);
      sp.position.set(-0.64 + s * 0.14, 1.965, 0.36);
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

    // Brushed anodized aluminum texture for realistic metallic silkscreen frame
    const alumCan = this._makeRectCanvas(256, 256);
    const actx = alumCan.getContext("2d");
    const aGrad = actx.createLinearGradient(0, 0, 256, 256);
    aGrad.addColorStop(0, "#f8fafc");
    aGrad.addColorStop(0.28, "#e6ecf3");
    aGrad.addColorStop(0.54, "#ffffff");
    aGrad.addColorStop(0.8, "#dde4ee");
    aGrad.addColorStop(1, "#f2f6fa");
    actx.fillStyle = aGrad;
    actx.fillRect(0, 0, 256, 256);
    // Subtle satin brushed extrusion lines characteristic of real anodized aluminum frames
    for (let y = 0; y < 256; y += 2) {
      const a = 0.03 + ((y * 19) % 11) * 0.004;
      actx.fillStyle = y % 4 === 0 ? `rgba(255,255,255,${a * 1.4})` : `rgba(100,116,139,${a * 0.55})`;
      actx.fillRect(0, y, 256, 1);
    }
    const alumTex = new THREE.CanvasTexture(alumCan);
    alumTex.colorSpace = THREE.SRGBColorSpace;
    alumTex.wrapS = THREE.RepeatWrapping;
    alumTex.wrapT = THREE.RepeatWrapping;

    const alumFrameMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      map: alumTex,
      emissive: 0xdce4ee,
      emissiveIntensity: 0.14,
      metalness: 0.24,
      roughness: 0.24,
      clearcoat: 0.85,
      clearcoatRoughness: 0.16,
      reflectivity: 0.95,
    });

    const frameW = 1.62;
    const frameH = 1.62;
    const bar = 0.12;
    const depth = 0.088;
    this.screenFrameDepth = depth;

    const top = new THREE.Mesh(new THREE.BoxGeometry(frameW, bar, depth), alumFrameMat);
    top.position.y = frameH / 2 - bar / 2;
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(frameW, bar, depth), alumFrameMat);
    bottom.position.y = -frameH / 2 + bar / 2;
    const left = new THREE.Mesh(new THREE.BoxGeometry(bar, frameH - bar * 2, depth), alumFrameMat);
    left.position.x = -frameW / 2 + bar / 2;
    const right = new THREE.Mesh(new THREE.BoxGeometry(bar, frameH - bar * 2, depth), alumFrameMat);
    right.position.x = frameW / 2 - bar / 2;
    group.add(top, bottom, left, right);

    // Subtle crisp metallic chamfer trim & 45-degree miter corner seams
    const rimHighlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xeff4fa,
      emissiveIntensity: 0.22,
      metalness: 0.18,
      roughness: 0.14,
    });
    const innerRimSpan = frameW - bar * 2;
    const rimT = 0.008;
    const rimZ = depth / 2 + 0.0012;
    for (const [rx, ry, rw, rh] of [
      [0, innerRimSpan / 2 + rimT / 2, innerRimSpan + rimT * 2, rimT],
      [0, -innerRimSpan / 2 - rimT / 2, innerRimSpan + rimT * 2, rimT],
      [-innerRimSpan / 2 - rimT / 2, 0, rimT, innerRimSpan],
      [innerRimSpan / 2 + rimT / 2, 0, rimT, innerRimSpan],
    ]) {
      const trim = new THREE.Mesh(new THREE.PlaneGeometry(rw, rh), rimHighlightMat);
      trim.position.set(rx, ry, rimZ);
      group.add(trim);
    }

    // Subtle brushed-aluminum inner recess walls visible when FRONT (おもて・凹みあり) faces UP!
    this.screenInnerWalls = new THREE.Group();
    const innerMat = new THREE.MeshStandardMaterial({
      color: 0xd6dfe8,
      emissive: 0xcbd5e1,
      emissiveIntensity: 0.08,
      metalness: 0.24,
      roughness: 0.3,
    });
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

    // Flat flush silver aluminum border overlay visible when BACK (うら・凹凸なしフラット面) faces UP!
    this.screenFlatBorder = new THREE.Group();
    const flatBorderMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      map: alumTex,
      emissive: 0xdce4ee,
      emissiveIntensity: 0.14,
      metalness: 0.24,
      roughness: 0.24,
      clearcoat: 0.85,
      clearcoatRoughness: 0.16,
      reflectivity: 0.95,
    });
    const fbZ = depth / 2 + 0.0005;
    const fbLeft = new THREE.Mesh(new THREE.PlaneGeometry(bar, frameH - bar * 2), flatBorderMat);
    fbLeft.position.set(-frameW / 2 + bar / 2, 0, fbZ);
    const fbRight = new THREE.Mesh(new THREE.PlaneGeometry(bar, frameH - bar * 2), flatBorderMat);
    fbRight.position.set(frameW / 2 - bar / 2, 0, fbZ);
    this.screenFlatBorder.add(fbLeft, fbRight);
    this.screenFlatBorder.visible = false;
    group.add(this.screenFlatBorder);

    // Interactive top & bottom aluminum edge surfaces (for 22.5cm ruler + black marker marks!)
    this.topEdgePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(frameW, bar),
      new THREE.MeshPhysicalMaterial({
        map: this.topEdgeTexture,
        emissive: 0xdce4ee,
        emissiveIntensity: 0.12,
        metalness: 0.22,
        roughness: 0.24,
        clearcoat: 0.82,
        clearcoatRoughness: 0.16,
      })
    );
    this.topEdgePlane.position.set(0, frameH / 2 - bar / 2, depth / 2 + 0.002);
    this.topEdgePlane.userData.edge = "top";
    group.add(this.topEdgePlane);

    this.bottomEdgePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(frameW, bar),
      new THREE.MeshPhysicalMaterial({
        map: this.bottomEdgeTexture,
        emissive: 0xdce4ee,
        emissiveIntensity: 0.12,
        metalness: 0.22,
        roughness: 0.24,
        clearcoat: 0.82,
        clearcoatRoughness: 0.16,
      })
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
    // Subdivided 28x16 PET sheet mesh so flipping & sliding produce realistic elastic arch & wind-flutter physics!
    const filmW = frameW - bar * 2;
    const filmH = frameH - bar * 2;
    this.mountFilmW = filmW;
    this.mountFilmH = filmH;

    this.mountFilmGroup = new THREE.Group();
    this.mountFilmGroup.position.set(0, 0, depth / 2 + 0.014);
    this.mountFilmGroup.visible = false;

    this.mountFilmFlipPivot = new THREE.Group();
    this.mountFilmGroup.add(this.mountFilmFlipPivot);

    const filmGeo = new THREE.PlaneGeometry(filmW, filmH, 28, 16);
    const filmPosAttr = filmGeo.attributes?.position;
    if (filmPosAttr && typeof filmPosAttr.count === "number") {
      this.mountFilmBaseXY = new Float32Array(filmPosAttr.count * 2);
      for (let i = 0; i < filmPosAttr.count; i++) {
        this.mountFilmBaseXY[i * 2] = filmPosAttr.getX(i);
        this.mountFilmBaseXY[i * 2 + 1] = filmPosAttr.getY(i);
      }
    }
    this.mountFilmSheetGeo = filmGeo;
    this.mountFilmSheetMat = new THREE.MeshStandardMaterial({
      map: this.mountFilmTexture,
      transparent: true,
      opacity: 0.98,
      roughness: 0.24,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });
    const filmSheet = new THREE.Mesh(filmGeo, this.mountFilmSheetMat);
    this.mountFilmFlipPivot.add(filmSheet);

    // Subtle milky film-base backing visible when flipped upside-down (deforms identically with filmSheet!)
    const veilGeo = new THREE.PlaneGeometry(filmW, filmH, 28, 16);
    this.mountFilmBackVeilGeo = veilGeo;
    this.mountFilmBackVeil = new THREE.Mesh(
      veilGeo,
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.34,
        roughness: 0.32,
        metalness: 0.04,
        side: THREE.BackSide,
        depthWrite: false,
      })
    );
    this.mountFilmBackVeil.position.z = -0.002;
    this.mountFilmFlipPivot.add(this.mountFilmBackVeil);

    // Subtle glossy film border (shown when settled flat; hidden during mid-flip bend)
    const borderGeo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(filmW, filmH));
    this.mountFilmBorderLine = new THREE.LineSegments(
      borderGeo,
      new THREE.LineBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.65 })
    );
    this.mountFilmFlipPivot.add(this.mountFilmBorderLine);

    this.mountFilmState = {
      flipTarget: 1,
      flipSmooth: 1,
      flipVel: 0,
      prevOffsetX: 0,
      prevOffsetY: 0,
      moveVelX: 0,
      moveVelY: 0,
      showFlipHand: false,
    };

    // Glowing YELLOW right-edge circular grab handle (click & slide left to flip the film)
    this.mountFilmFlipHandle = new THREE.Group();
    this.mountFilmFlipHandle.position.set(filmW * 0.48, 0, 0.028);
    this.mountFilmFlipHandle.visible = false;

    const flipOuterRing = new THREE.Mesh(
      new THREE.RingGeometry(0.068, 0.112, 32),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.96, side: THREE.DoubleSide })
    );
    const flipInnerDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.052, 28),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.95, side: THREE.DoubleSide })
    );
    flipInnerDot.position.z = 0.002;
    const flipGlowHalo = new THREE.Mesh(
      new THREE.CircleGeometry(0.15, 32),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false })
    );
    flipGlowHalo.position.z = -0.002;
    this.mountFilmFlipHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })
    );
    this.mountFilmFlipHandle.add(flipGlowHalo, flipOuterRing, flipInnerDot, this.mountFilmFlipHitMesh);
    this.mountFilmGroup.add(this.mountFilmFlipHandle);

    // Anatomically sculpted 3D pinching hand holding the right edge while flipping the film
    this.mountFilmFlipHand = createPeelPinchHand(THREE);
    this.mountFilmFlipHand.scale.set(1.38, 1.38, 1.38);
    this.mountFilmFlipHand.rotation.set(Math.PI / 2, 0, 0.12);
    this.mountFilmFlipHand.visible = false;
    this.mountFilmGroup.add(this.mountFilmFlipHand);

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
      // Bright whitish brushed silver aluminum background matching the extruded aluminum frame
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#f8fafc");
      grad.addColorStop(0.32, "#e5ebf2");
      grad.addColorStop(0.58, "#ffffff");
      grad.addColorStop(1, "#dfe6ef");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 2) {
        ctx.fillStyle = y % 4 === 0 ? "rgba(255,255,255,0.28)" : "rgba(100,116,139,0.05)";
        ctx.fillRect(0, y, w, 1);
      }
      // Subtle diagonal 45-degree miter corner weld seams at both ends
      ctx.strokeStyle = "rgba(71, 85, 105, 0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (isTop) {
        ctx.moveTo(0, 0);
        ctx.lineTo(38, h);
        ctx.moveTo(w, 0);
        ctx.lineTo(w - 38, h);
      } else {
        ctx.moveTo(0, h);
        ctx.lineTo(38, 0);
        ctx.moveTo(w, h);
        ctx.lineTo(w - 38, 0);
      }
      ctx.stroke();

      if (showRuler) {
        ctx.strokeStyle = "rgba(15, 23, 42, 0.72)";
        ctx.fillStyle = "#0f172a";
        ctx.font = "bold 15px system-ui, sans-serif";
        ctx.textAlign = "center";

        // 0cm to 45cm ruler ticks (center is 22.5cm!)
        for (let cm = 0; cm <= 45; cm += 0.5) {
          const x = (cm / 45) * w;
          const isMajor = cm % 5 === 0;
          const isCenter = Math.abs(cm - 22.5) < 0.01;
          const tickLen = isCenter ? 26 : isMajor ? 18 : 10;

          if (isCenter) {
            // High-contrast white halo + vivid red center tick
            ctx.lineWidth = 7;
            ctx.strokeStyle = "rgba(255, 255, 255, 0.94)";
            ctx.beginPath();
            if (isTop) {
              ctx.moveTo(x, h);
              ctx.lineTo(x, h - tickLen);
            } else {
              ctx.moveTo(x, 0);
              ctx.lineTo(x, tickLen);
            }
            ctx.stroke();

            ctx.lineWidth = 4;
            ctx.strokeStyle = "#ef4444";
            ctx.beginPath();
            if (isTop) {
              ctx.moveTo(x, h);
              ctx.lineTo(x, h - tickLen);
            } else {
              ctx.moveTo(x, 0);
              ctx.lineTo(x, tickLen);
            }
            ctx.stroke();

            // Crisp high-contrast white pill badge with red border & bold red 22.5cm text
            const pillW = 78;
            const pillH = 22;
            const pillX = x - pillW / 2;
            const pillY = isTop ? 5 : h - pillH - 5;
            const r = 6;
            ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
            ctx.beginPath();
            ctx.moveTo(pillX + r, pillY);
            ctx.lineTo(pillX + pillW - r, pillY);
            ctx.quadraticCurveTo(pillX + pillW, pillY, pillX + pillW, pillY + r);
            ctx.lineTo(pillX + pillW, pillY + pillH - r);
            ctx.quadraticCurveTo(pillX + pillW, pillY + pillH, pillX + pillW - r, pillY + pillH);
            ctx.lineTo(pillX + r, pillY + pillH);
            ctx.quadraticCurveTo(pillX, pillY + pillH, pillX, pillY + pillH - r);
            ctx.lineTo(pillX, pillY + r);
            ctx.quadraticCurveTo(pillX, pillY, pillX + r, pillY);
            ctx.closePath();
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = "#ef4444";
            ctx.stroke();

            ctx.font = "900 15px system-ui, sans-serif";
            ctx.fillStyle = "#dc2626";
            ctx.fillText("22.5cm", x, pillY + 16);
          } else {
            ctx.lineWidth = isMajor ? 2 : 1;
            ctx.strokeStyle = "rgba(15, 23, 42, 0.65)";
            ctx.beginPath();
            if (isTop) {
              ctx.moveTo(x, h);
              ctx.lineTo(x, h - tickLen);
            } else {
              ctx.moveTo(x, 0);
              ctx.lineTo(x, tickLen);
            }
            ctx.stroke();

            if (cm === 10 || cm === 35) {
              ctx.font = "bold 14px system-ui, sans-serif";
              ctx.fillStyle = "#0f172a";
              ctx.fillText(`${cm}`, x, isTop ? 20 : h - 10);
            }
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

  _updateMountFilmClothDeformation(t = 0, dt = 0.016) {
    if (!this.mountFilmGroup?.visible || !this.mountFilmState) return;
    const st = this.mountFilmState;
    const safeDt = Math.max(0.004, Math.min(0.05, dt));

    // Smoothly track flip progress & derive air-resistance velocity for lingering wind flutter
    const prevFp = st.flipSmooth;
    const nextFp = prevFp + (st.flipTarget - prevFp) * Math.min(1, safeDt * 18);
    const instVel = (nextFp - prevFp) / safeDt;
    st.flipVel = st.flipVel * Math.exp(-safeDt * 6.5) + instVel * 0.35;
    st.flipSmooth = Math.abs(st.flipTarget - nextFp) < 0.0005 ? st.flipTarget : nextFp;
    st.moveVelX *= Math.exp(-safeDt * 7.5);
    st.moveVelY *= Math.exp(-safeDt * 7.5);

    const fp = Math.max(0, Math.min(1, st.flipSmooth));
    if (this.mountFilmSheetMat) {
      this.mountFilmSheetMat.opacity = fp > 0.5 ? 0.54 : 0.98;
    }
    if (this.mountFilmBorderLine) {
      this.mountFilmBorderLine.visible = fp < 0.02 || fp > 0.98;
    }

    const posAttr = this.mountFilmSheetGeo?.attributes?.position;
    const veilPosAttr = this.mountFilmBackVeilGeo?.attributes?.position;
    const baseXY = this.mountFilmBaseXY;
    const filmW = this.mountFilmW || 1.4;
    const filmH = this.mountFilmH || 1.24;
    const halfH = filmH * 0.5 || 0.62;

    if (posAttr && baseXY && typeof posAttr.setXYZ === "function") {
      const midArc = Math.sin(fp * Math.PI);
      const moveSpeed = Math.hypot(st.moveVelX, st.moveVelY);
      const speedAmp = Math.min(1.15, Math.abs(st.flipVel) * 0.45 + moveSpeed * 0.95);
      const flutterEnv = midArc * 0.95 + speedAmp * 0.65;
      const count = posAttr.count;

      let handX = filmW * 0.48;
      let handZ = 0.03;

      for (let i = 0; i < count; i++) {
        const x0 = baseXY[i * 2];
        const y0 = baseXY[i * 2 + 1];
        const u = Math.max(0, Math.min(1, x0 / filmW + 0.5)); // 0 = left edge, 1 = right edge
        const v = Math.max(-1, Math.min(1, y0 / halfH));

        // Progressive elastic rolling bend: right edge (u=1) leads, left edge (u=0) peels smoothly behind
        const lag = (1 - u) * 0.36;
        const localFp = Math.max(0, Math.min(1, fp * 1.36 - lag));
        const localAng = localFp * Math.PI;

        let x = x0 * Math.cos(localAng);
        let y = y0;
        let z = Math.sin(localAng) * (filmW * 0.32 + u * 0.22) + midArc * 0.12 * (0.35 + 0.65 * u);

        // Wind-flutter billow & trailing corner drape (stronger near free top/bottom edges)
        if (flutterEnv > 0.002) {
          const edgeFactor = 0.22 + 0.78 * Math.pow(Math.abs(v), 1.3);
          const wave =
            Math.sin(u * 5.6 - t * 10.5 + v * 1.8) * 0.052 +
            Math.cos(v * 4.0 - t * 7.2 + u * 2.1) * 0.024;
          const cornerDrape = -Math.pow(Math.abs(v), 2.0) * midArc * 0.062;
          // Gentle aerodynamic lift when sliding horizontally/vertically during alignment
          const slideWave =
            Math.sin((u * 4.5 + v * 2.2) - t * 11.0) * Math.min(0.055, moveSpeed * 0.065) * (0.3 + 0.7 * Math.abs(v));
          z += (wave * edgeFactor + cornerDrape) * flutterEnv + slideWave;
          x += Math.sin(v * 3.4 - t * 7.5) * 0.016 * flutterEnv;
          y += Math.sin(u * 4.2 - t * 8.0) * 0.008 * flutterEnv;
        }

        // Prevent dipping below the screen mesh surface
        if (z < 0.001) z = 0.001;

        posAttr.setXYZ(i, x, y, z);
        if (veilPosAttr && typeof veilPosAttr.setXYZ === "function") {
          veilPosAttr.setXYZ(i, x, y, Math.max(0, z - 0.0025));
        }

        // Track the right-center pinch edge (u≈1, v≈0) for locking the 3D hand onto the fluttering edge
        if (u > 0.96 && Math.abs(v) < 0.08) {
          handX = x;
          handZ = z;
        }
      }
      posAttr.needsUpdate = true;
      this.mountFilmSheetGeo.computeVertexNormals?.();
      if (veilPosAttr) {
        veilPosAttr.needsUpdate = true;
        this.mountFilmBackVeilGeo.computeVertexNormals?.();
      }

      if (this.mountFilmFlipHand) {
        this.mountFilmFlipHand.visible = Boolean(st.showFlipHand);
        if (this.mountFilmFlipHand.visible) {
          const ang = fp * Math.PI;
          this.mountFilmFlipHand.position.set(handX, 0, handZ + 0.018);
          this.mountFilmFlipHand.rotation.set(Math.PI / 2, -ang * 0.45, 0.14 - fp * 0.28);
        }
      }
    }
  }

  setMountFilmState({
    visible,
    offsetX = 0,
    offsetY = 0,
    taped = false,
    flipProgress = 1,
    showFlipHandle = false,
    showFlipHand = false,
  }) {
    this.mountFilmGroup.visible = visible;
    this.mountFilmGroup.position.x = offsetX * 0.28;
    this.mountFilmGroup.position.y = -offsetY * 0.28;
    this.filmTapeGroup.visible = taped;

    const fp = Math.max(0, Math.min(1, Number(flipProgress ?? 1)));
    if (this.mountFilmState) {
      const dx = offsetX - (this.mountFilmState.prevOffsetX || 0);
      const dy = offsetY - (this.mountFilmState.prevOffsetY || 0);
      this.mountFilmState.prevOffsetX = offsetX;
      this.mountFilmState.prevOffsetY = offsetY;
      if (Math.abs(dx) > 0.0001 || Math.abs(dy) > 0.0001) {
        this.mountFilmState.moveVelX = Math.max(-2.5, Math.min(2.5, this.mountFilmState.moveVelX + dx * 10));
        this.mountFilmState.moveVelY = Math.max(-2.5, Math.min(2.5, this.mountFilmState.moveVelY + dy * 10));
      }
      const bigJump = Math.abs(fp - this.mountFilmState.flipTarget) > 0.5 && !showFlipHand;
      this.mountFilmState.flipTarget = fp;
      if (bigJump) {
        this.mountFilmState.flipSmooth = fp;
        this.mountFilmState.flipVel = 0;
      }
      this.mountFilmState.showFlipHand = Boolean(visible && showFlipHand);
    }
    if (this.mountFilmFlipHandle) {
      this.mountFilmFlipHandle.visible = Boolean(visible && showFlipHandle);
    }
    this._updateMountFilmClothDeformation(this._lastAnimSec || 0, 0.016);
  }

  raycastMountFilmFlipHandle(clientX, clientY) {
    if (!this.mountFilmGroup?.visible || !this.mountFilmFlipHandle?.visible || !this.mountFilmFlipHitMesh) {
      return false;
    }
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects([this.mountFilmFlipHitMesh], false);
    return hits.length > 0;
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
    return buildPackingStation.call(this);
  }

  /**
   * Mathematically deform the top OPP poly bag film so it looks like real flexible glossy plastic:
   * - Heat-sealed edges (-X, -Z, +Z) meet the bottom sheet smoothly (zero rigid sandwich gap!)
   * - When filled (fillAmt): C∞ superellipse pillow dome hugs the folded garment + subtle cellophane crinkle
   * - When opened (openAmt): right mouth (+X) arches smoothly upward with a natural tent curve
   */
  _updateOppBagMesh(openAmt = 0, fillAmt = 0) {
    return updateOppBagMesh.call(this, openAmt, fillAmt);
  }

  setPackingBoxDrag(progress) {
    this._ensurePackingStation();
    if (!this.packAnimTargets || !this.packItemGroup || !this.packOppBagGroup) return;
    if (typeof progress === "number" && Number.isFinite(progress)) {
      const p = Math.max(0, Math.min(1, progress));
      // Parabolic lift-and-drop arc from table (-0.82, 1.04, 0.08) over box rim into open mouth (0.64, 1.12, 0.04)
      const x = -0.82 + (0.64 - -0.82) * p;
      const z = 0.08 + (0.04 - 0.08) * p;
      const baseY = 1.04 + (1.12 - 1.04) * p;
      const y = baseY + Math.sin(p * Math.PI) * 0.94;
      this.packAnimTargets.boxArc = null;
      this.packAnimTargets.slideArc = null;
      this.packAnimTargets.itemPos.set(x, y, z);
      this.packAnimTargets.bagPos.set(x, y - 0.02, z);
      this.packItemGroup.position.set(x, y, z);
      this.packOppBagGroup.position.set(x, y - 0.02, z);
      if (this.packCarryHand) this.packCarryHand.visible = p > 0.02 && p < 0.96;
    } else {
      this.packAnimTargets.itemPos.set(-0.82, 1.04, 0.08);
      this.packAnimTargets.bagPos.set(-0.82, 1.02, 0.08);
      if (this.packCarryHand) this.packCarryHand.visible = false;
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
    this._ensurePackingStation();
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
          // If the user already dragged the item over the box rim (via setPackingBoxDrag),
          // settle smoothly straight down into the box instead of bouncing back up to peakY!
          const distToBox = Math.hypot(
            this.packItemGroup.position.x - 0.64,
            this.packItemGroup.position.z - 0.04
          );
          if (distToBox >= 0.45) {
            // High parabolic lift-and-drop arc OVER the open cardboard box rim (button/Enter click from table)
            this.packAnimTargets.boxArc = {
              t: 0,
              fromItem: this.packItemGroup.position.clone(),
              toItem: new THREE.Vector3(0.64, 1.12, 0.04),
              fromBag: this.packOppBagGroup.position.clone(),
              toBag: new THREE.Vector3(0.64, 1.09, 0.04),
              peakY: 2.02,
            };
          } else {
            this.packAnimTargets.boxArc = null;
            if (this.packCarryHand) this.packCarryHand.visible = false;
          }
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

      // 3) Cardboard box 4-flap lid closing & craft tape sealing animation target
      this.packAnimTargets.boxSealTarget = taped ? 1 : 0;
      if (!taped) {
        this.packAnimTargets.boxSealProgress = 0;
        if (this.boxFlapB) this.boxFlapB.rotation.x = -2.05;
        if (this.boxFlapF) this.boxFlapF.rotation.x = 2.05;
        if (this.boxFlapL) this.boxFlapL.rotation.z = 2.15;
        if (this.boxFlapR) this.boxFlapR.rotation.z = -2.15;
        if (this.boxTapeStrip) {
          this.boxTapeStrip.visible = false;
          this.boxTapeStrip.scale.z = 0.001;
        }
        if (this.boxTapeTabB) this.boxTapeTabB.visible = false;
        if (this.boxTapeTabF) this.boxTapeTabF.visible = false;
        if (this.boxTapeRoll) this.boxTapeRoll.visible = false;
      }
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
    if (station === "dry_heatpress") this._ensureHeatPressStation();
    else if (station === "packing") this._ensurePackingStation();
    else if (station === "showcase") this._ensureShowcase();
    else if (station === "staff_spectate") this._ensureStudioStaffRig();
    else if (typeof station === "string" && station.startsWith("dtf_")) this._ensureDtfLineStation();
    // Automatically orient screen face: BACK (flat, no step) for film marking & taping; FRONT (recessed) for exposure/washout/printing/cleanup
    const isFilmEdgeStation = station === "film_mark" || station === "film_tape";
    this.setScreenFace(isFilmEdgeStation ? "back" : "front");
    // Always clear 22.5cm ruler & marker ticks outside film_mark / film_tape so they never leak into exposure/printing/cleanup!
    if (!isFilmEdgeStation) {
      this.drawFrameEdgeMarks({ showRuler: false, topCm: null, bottomCm: null });
    }
    if (station !== "press_ink") {
      this._lastSpatulaU = null;
      if (this._inkWave) this._inkWave.energy = 0;
    }
    if (station !== "dry_heatpress") {
      if (this.heatPressCarryGroup) this.heatPressCarryGroup.visible = false;
      if (this.heatPressLeverGlow) this.heatPressLeverGlow.visible = false;
      if (this.heatPressSteam) this.heatPressSteam.visible = false;
    }
    if (this.showcaseGroup) this.showcaseGroup.visible = station === "showcase";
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
    this.squeegee.visible = station === "press_print" || station === "staff_spectate";
    this.spatula.visible =
      station === "cleanup_scrape" || station === "press_ink" || station === "press_ink_stir";
    if (station !== "press_ink" && station !== "press_ink_stir") {
      this.spatulaInkBlob.visible = false;
      this.inkBeadSegmentsGroup.visible = false;
    } else {
      this.inkBeadSegmentsGroup.visible = station === "press_ink";
    }
    this.sprayCan.visible = station === "press_glue";
    if (this.screenArmPivot) {
      this.screenArmPivot.visible = station !== "press_glue";
    }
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
    if (station !== "dry_flash" && station !== "staff_spectate") {
      this.state.flashOverPlaten = false;
    }
    // Keep Stand Flash Dryer & Heat Press out of unrelated close-up views so equipment never blocks cameras
    if (this.standFlashGroup) {
      this.standFlashGroup.visible =
        station === "dry_flash" || station === "staff_spectate" || station === "overview" || station === "showcase";
    }
    if (this.heatPressGroup) {
      this.heatPressGroup.visible =
        station === "dry_heatpress" || station === "overview" || station === "showcase";
    }
    if (this.showcaseLight) {
      this.showcaseLight.visible = station === "showcase";
    }
    if (this.renderer?.shadowMap) {
      this.renderer.shadowMap.needsUpdate = true;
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
      station === "staff_spectate" ||
      station === "cleanup_scrape" ||
      station === "dry_hairdryer" ||
      station === "dry_heatgun";

    this.inkBead.visible = false;

    const presets = {
      overview: { pos: [1.4, 4.7, 9.2], target: [1.4, 1.4, 0.6] },
      customize: { pos: [-1.4, 4.2, 10.8], target: [0.4, 2.05, -1.2] },
      desk: { pos: [-5.4, 2.05, 0.55], target: [-5.4, 1.85, -1.75] },
      film_mark: { pos: [0.3, 3.45, -0.55], target: [0.3, 1.16, -1.35] },
      film_tape: { pos: [0.3, 3.45, -0.55], target: [0.3, 1.16, -1.35] },
      exposure_weights: { pos: [-2.55, 2.35, 2.75], target: [-2.55, 0.92, -0.95] },
      exposure: { pos: [-2.42, 3.15, 1.95], target: [-2.42, 1.42, -1.25] },
      exposure_active: { pos: [-2.42, 3.25, 1.75], target: [-2.42, 1.46, -1.28] },
      washout: { pos: [0.3, 3.35, 0.15], target: [0.3, 1.15, -1.35] },
      washout_dry: { pos: [0.3, 3.35, 0.05], target: [0.3, 1.16, -1.35] },
      washout_mask: { pos: [0.3, 3.45, -0.55], target: [0.3, 1.16, -1.35] },
      press_glue: { pos: [2.4, 3.65, 2.54], target: [2.4, 1.3, 2.4] },
      press_dress: { pos: [3.68, 2.38, 4.45], target: [2.4, 1.32, 2.35] },
      press_fabric: { pos: [2.4, 3.65, 3.95], target: [2.4, 1.32, 2.4] },
      press_reg: { pos: [2.4, 3.65, 3.6], target: [2.4, 1.35, 2.4] },
      press_ink: { pos: [2.05, 3.35, 3.95], target: [2.1, 1.38, 2.2] },
      press_ink_stir: { pos: [2.4 + INK_JAR_LOCAL.x, 2.22, 1.25 + INK_JAR_LOCAL.z + 0.68], target: [2.4 + INK_JAR_LOCAL.x, 1.34, 1.25 + INK_JAR_LOCAL.z] },
      press_print: { pos: [2.4, 3.5, 4.1], target: [2.4, 1.35, 2.4] },
      staff_spectate: { pos: [2.35, 3.18, 6.25], target: [2.65, 1.38, 2.35] },
      press_inspect_screen: { pos: [2.4, 3.32, 3.65], target: [2.4, 1.4, 2.38] },
      dry_hairdryer: { pos: [2.4, 3.2, 4.6], target: [2.4, 1.45, 2.4] },
      dry_heatgun: { pos: [2.4, 3.2, 4.6], target: [2.4, 1.45, 2.4] },
      dry_conveyor: { pos: [9.15, 2.25, 2.55], target: [6.65, 1.32, 0.25] },
      dry_conveyor_exit: { pos: [9.15, 2.25, -2.15], target: [6.6, 1.25, -0.75] },
      dry_flash: { pos: [3.45, 2.85, 5.85], target: [3.35, 1.45, 2.4] },
      dry_heatpress: { pos: [3.65, 2.35, 6.95], target: [5.6, 1.32, 5.15] },
      dtf_print: { pos: [-8.65, 2.3, 4.15], target: [-8.65, 1.22, 1.85] },
      dtf_powder: { pos: [-5.55, 2.28, 0.72], target: [-6.88, 1.12, 1.68] },
      dtf_cure: { pos: [-5.15, 2.18, 2.55], target: [-6.86, 1.24, 2.24] },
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
      // Tote bag handles positioned on the FRONT (+Z, toward the operator) of the platen
      for (const sx of [-0.34, 0.34]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.022, 0.42), fabricMat);
        strap.position.set(sx, 0.012, 0.86);
        this.garmentTrimGroup.add(strap);
      }
      const handleBridge = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.036, 8, 22, Math.PI), fabricMat);
      handleBridge.rotation.x = Math.PI / 2;
      handleBridge.position.set(0, 0.012, 1.05);
      this.garmentTrimGroup.add(handleBridge);
    } else if (garmentType === "tshirt") {
      const dressedTee = createDressedTeeGroup(THREE, garmentColor);
      this.dressedTeeHands = dressedTee.userData.dressHands || null;
      this.garmentTrimGroup.add(dressedTee);
    } else if (garmentType === "apron") {
      this.dressedTeeHands = null;
      // Apron neck strap positioned on the FRONT (+Z, toward the operator) of the platen
      const neck = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.032, 8, 20, Math.PI), fabricMat);
      neck.rotation.x = Math.PI / 2;
      neck.position.set(0, 0.014, 0.74);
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
    this.garmentGroup.position.x = dx * 0.2;
    this.garmentGroup.position.y = 1.315;
    this.garmentGroup.position.z = 1.15 + dy * 0.2;
    this.garmentGroup.scale.set(0.7, 0.7, 0.7);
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
      this.garmentGroup.scale.set(0.7, 0.7, 0.7);
      this.setGarmentOffset(this.state.garmentOffsetX, this.state.garmentOffsetY);
      return;
    }
    const zPos = THREE.MathUtils.lerp(1.82, 1.15 + this.state.garmentOffsetY * 0.2, t);
    const xPos = THREE.MathUtils.lerp(0, this.state.garmentOffsetX * 0.2, t);
    const scaleZ = THREE.MathUtils.lerp(0.68, 1.0, t);
    this.garmentGroup.position.set(xPos, 1.315, zPos);
    this.garmentGroup.scale.set(0.7, 0.7, 0.7 * scaleZ);
  }

  setScreenRegOffset(dx, dy) {
    this.state.screenOffsetX = dx;
    this.state.screenOffsetY = dy;
    if (this.activeScreen.parent === this.screenDock) {
      // 0.25 * screenDock scale (0.8) = 0.20 world units, matching setGarmentOffset 1:1
      this.activeScreen.position.x = dx * 0.25;
      this.activeScreen.position.z = dy * 0.25;
    }
  }

  setScreenInverted180(inverted) {
    // Keep the physical screen mesh unrotated so UVs, squeegee painting, and spatula
    // raycasts remain 1:1 aligned with screen space; the stencil artwork itself is rotated 180deg on meshCanvas.
    this.state.screenInverted180 = Boolean(inverted);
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

  _updateSquareContrast(garmentHex) {
    if (!this.squareSteelMat || !this.squareTickMat) return;
    const raw = String(garmentHex || "#f3efe6").replace("#", "");
    const hex = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw.padEnd(6, "f").slice(0, 6);
    const r = parseInt(hex.slice(0, 2), 16) || 0;
    const g = parseInt(hex.slice(2, 4), 16) || 0;
    const b = parseInt(hex.slice(4, 6), 16) || 0;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    if (lum >= 0.52) {
      // Light fabric (white/ivory/beige) -> dark anodized gunmetal square (曲尺黒) with crisp white ticks!
      this.squareSteelMat.color.set(0x2d3748);
      if (this.squareSteelMat.emissive) this.squareSteelMat.emissive.set(0x1e293b);
      this.squareSteelMat.emissiveIntensity = 0.12;
      this.squareTickMat.color.set(0xf8fafc);
    } else {
      // Dark fabric (black/navy/charcoal) -> bright brushed silver square with crisp black ticks!
      this.squareSteelMat.color.set(0xe2e8f0);
      if (this.squareSteelMat.emissive) this.squareSteelMat.emissive.set(0xcbd5e1);
      this.squareSteelMat.emissiveIntensity = 0.18;
      this.squareTickMat.color.set(0x0f172a);
    }
  }

  resetGarmentTexture(color) {
    this._updateSquareContrast(color);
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
    this.squeegee.position.z = 0.73 + normY * 0.84;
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

    // Subtle radial depth shading (slightly deeper near jar wall, glossy bright center)
    const rg = ctx.createRadialGradient(s * 0.44, s * 0.44, 10, s / 2, s / 2, s * 0.52);
    rg.addColorStop(0, "rgba(255, 255, 255, 0.24)");
    rg.addColorStop(0.65, "rgba(255, 255, 255, 0.0)");
    rg.addColorStop(1, "rgba(0, 0, 0, 0.28)");
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, s, s);

    // Thick creamy plastisol spiral ridges (shadow groove + glossy specular crest!)
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.lineCap = "round";
    for (let arm = 0; arm < 3; arm++) {
      // Dark underside groove of the stirred paste ridge
      ctx.strokeStyle = "rgba(0, 0, 0, 0.18)";
      ctx.lineWidth = 14;
      ctx.beginPath();
      for (let t = 0.15; t < 5.6; t += 0.12) {
        const ang = t + (arm * Math.PI * 2) / 3;
        const rad = t * 20.5;
        const x = Math.cos(ang) * rad + 2;
        const y = Math.sin(ang) * rad + 2;
        if (t === 0.15) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Bright wet specular highlight along the crest of the spiral
      ctx.strokeStyle = "rgba(255, 255, 255, 0.36)";
      ctx.lineWidth = 7;
      ctx.beginPath();
      for (let t = 0.15; t < 5.6; t += 0.12) {
        const ang = t + (arm * Math.PI * 2) / 3;
        const rad = t * 20.5;
        const x = Math.cos(ang) * rad - 1.5;
        const y = Math.sin(ang) * rad - 1.5;
        if (t === 0.15) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Crisp wet-gloss crescent specular reflection
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.beginPath();
    ctx.ellipse(-28, -32, 34, 14, -0.6, 0, Math.PI * 2);
    ctx.fill();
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
    // Flip the ink-laden face of the spatula DOWNWARD onto the screen and glide left/right to deposit & spread ink!
    const prevU = typeof this._lastSpatulaU === "number" ? this._lastSpatulaU : u;
    const du = u - prevU;
    this._lastSpatulaU = u;
    const dir = Math.abs(du) > 0.002 ? Math.sign(du) : (this._inkWave?.dir || 0);
    if (!this._inkWave) this._inkWave = { u, dir: 0, energy: 0 };
    this._inkWave.u = u;
    this._inkWave.dir = dir;
    this._inkWave.energy = Math.min(1.0, this._inkWave.energy * 0.72 + Math.min(0.65, Math.abs(du) * 16 + 0.28));

    this.spatula.visible = true;
    this.spatulaInkBlob.visible = hasInk;
    this.spatulaInkBlob.position.y = -0.026; // Underside (face-down) touching the screen!
    this.spatula.position.set((u - 0.5) * 0.9, 1.465, 0.77);
    this.spatula.rotation.order = "XYZ";
    // Subtle dynamic tilt toward the spreading direction like a real artisan spreading ink
    this.spatula.rotation.set(0.32, dir * 0.14, -dir * 0.12);
  }

  setInkBeadSegments(levels) {
    if (!this.inkBeadRibbonGeo || !this.inkBeadRibbonMesh) return;
    this.inkBeadSegmentsGroup.visible = true;
    if (!this._inkTargetLevels) this._inkTargetLevels = new Array(10).fill(0);
    if (!this._inkDisplayLevels) this._inkDisplayLevels = new Array(10).fill(0);
    let anyNonZero = false;
    for (let i = 0; i < 10; i++) {
      const lv = levels[i] || 0;
      this._inkTargetLevels[i] = lv;
      if (lv > 0.005) anyNonZero = true;
    }
    if (!anyNonZero) {
      this._inkDisplayLevels.fill(0);
      if (this._inkWave) this._inkWave.energy = 0;
      this.inkBeadRibbonMesh.visible = false;
      updateViscousInkBeadGeometry(this.inkBeadRibbonGeo, this._inkDisplayLevels, this._inkWave);
      return;
    }
    // Immediate partial response + smooth viscous oozing relaxation in _animate()
    for (let i = 0; i < 10; i++) {
      this._inkDisplayLevels[i] += (this._inkTargetLevels[i] - this._inkDisplayLevels[i]) * 0.45;
    }
    const visible = updateViscousInkBeadGeometry(this.inkBeadRibbonGeo, this._inkDisplayLevels, this._inkWave);
    this.inkBeadRibbonMesh.visible = visible;
  }

  setSpatulaUV(u, v) {
    this.spatula.rotation.set(0, 0, 0);
    this.spatula.position.set((u - 0.5) * 1.0, 1.48, 1.15 + (v - 0.5) * 1.0);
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
      this.plateTouchHand.position.set(lx + 0.06, active ? 0.085 : 0.155, lz + 0.16);
      this.plateTouchHand.rotation.x = active ? 0.08 : -0.04;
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
    // Platen surface local coords: width 1.0 (-0.5..0.5), depth 1.1 (1.15 ± 0.55), top y = 1.3075
    const targetX = (u - 0.5) * 1.0;
    const targetZ = 1.15 + (v - 0.5) * 1.1;
    // Place can to top-right so nozzle orifice (-0.265, +0.115, -0.025) + mist ray (-0.465, -0.875, +0.135) lands directly on (targetX, 1.3075, targetZ)
    this.sprayCan.position.set(targetX + 0.5, 1.64, targetZ - 0.044);
    this.state.sprayMistActive = spraying;
    this.sprayMistGroup.visible = spraying;
    return {
      u: Math.max(0, Math.min(1, u)),
      v: Math.max(0, Math.min(1, v)),
    };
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
    // Match 0.7x rotary platen sweep (0.90 x 0.96)
    const lx = (u - 0.5) * 0.9;
    const lz = 1.15 + (v - 0.5) * 0.96;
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

  setHeatPressState({ garmentPlaced, closed, pressing, steam, carryProgress, leverProgress, peelProgress, peelReady, peelCoolReady } = {}) {
    this._ensureHeatPressStation();
    if (!this.heatPressState) return;
    if (garmentPlaced !== undefined) {
      const placed = Boolean(garmentPlaced);
      if (this.heatPressGarment) this.heatPressGarment.visible = placed;
      if (this.heatPressPaper) {
        this.heatPressPaper.visible = placed && !(typeof peelProgress === "number" && peelProgress >= 0.98);
      }
      if (this.heatPressCarryGroup) {
        const showCarry = !placed && this.state.station === "dry_heatpress";
        this.heatPressCarryGroup.visible = showCarry;
        if (showCarry && carryProgress === undefined) {
          this.heatPressCarryGroup.position.set(-0.76, 1.38, 0.74);
        }
      }
      if (this.heatPressLeverGlow) {
        this.heatPressLeverGlow.visible = placed && !closed && !pressing;
      }
    }
    if (peelReady !== undefined) {
      this.heatPressState.peelReady = Boolean(peelReady);
    }
    if (peelCoolReady !== undefined && this.heatPressPeelHandle?.userData) {
      const { ringMat, coreMat } = this.heatPressPeelHandle.userData;
      if (ringMat) ringMat.color.set(peelCoolReady ? 0x4ade80 : 0xfacc15);
      if (coreMat) coreMat.color.set(peelCoolReady ? 0xbbf7d0 : 0xfef08a);
    }
    if (peelProgress !== undefined && this.heatPressPaper) {
      if (typeof peelProgress === "number" && Number.isFinite(peelProgress)) {
        const p = Math.max(0, Math.min(1, peelProgress));
        this.heatPressState.peelProgress = p;
        // Pull film smoothly toward the player camera (-X, +Y, +Z) from the front-left corner
        this.heatPressPaper.visible = p < 0.98;
        this.heatPressPaper.position.set(-p * 0.58, 1.196 + p * 0.34, 0.08 + p * 0.54);
        this.heatPressPaper.rotation.set(-Math.PI / 2 - p * 0.38, p * 0.22, p * 0.34);
        if (this.heatPressPaper.material) this.heatPressPaper.material.opacity = 0.38 * (1 - p * 0.7);
        if (this.heatPressPeelHand) {
          this.heatPressPeelHand.visible = p > 0.01 && p < 0.98;
          this.heatPressPeelHand.position.set(-0.34 - p * 0.58, 1.21 + p * 0.36, 0.42 + p * 0.54);
        }
      } else {
        this.heatPressState.peelProgress = 0;
        this.heatPressPaper.position.set(0, 1.196, 0.08);
        this.heatPressPaper.rotation.set(-Math.PI / 2, 0, 0);
        if (this.heatPressPaper.material) this.heatPressPaper.material.opacity = 0.34;
        if (this.heatPressPeelHand) this.heatPressPeelHand.visible = false;
      }
    }
    if (this.heatPressPeelHandle) {
      const pNow = this.heatPressState.peelProgress || 0;
      this.heatPressPeelHandle.visible = Boolean(this.heatPressState.peelReady) && pNow < 0.05;
      if (this.heatPressPeelArrow) {
        this.heatPressPeelArrow.visible = Boolean(this.heatPressState.peelReady) && pNow < 0.4;
      }
    }
    if (carryProgress !== undefined) {
      this.heatPressState.carryProgress = carryProgress;
      if (this.heatPressCarryGroup && carryProgress !== null) {
        const p = Math.max(0, Math.min(1, Number(carryProgress) || 0));
        this.heatPressCarryGroup.visible = true;
        // Smooth parabolic slide from front-left hands onto the red silicone pad (0, 1.195, 0.08)
        const x = -0.76 * (1 - p);
        const z = 0.74 + (0.08 - 0.74) * p;
        const y = 1.38 + (1.195 - 1.38) * p + Math.sin(p * Math.PI) * 0.14;
        this.heatPressCarryGroup.position.set(x, y, z);
      }
    }
    if (leverProgress !== undefined) {
      this.heatPressState.leverProgress = leverProgress;
    }
    if (closed !== undefined) {
      this.heatPressState.closed = Boolean(closed);
      if (this.heatPressLeverGlow) {
        this.heatPressLeverGlow.visible = Boolean(this.heatPressGarment?.visible) && !this.heatPressState.closed && !this.heatPressState.pressing;
      }
    }
    if (pressing !== undefined) {
      this.heatPressState.pressing = Boolean(pressing);
      if (this.heatPressLeverGlow) {
        this.heatPressLeverGlow.visible = Boolean(this.heatPressGarment?.visible) && !this.heatPressState.closed && !this.heatPressState.pressing;
      }
    }
    if (steam !== undefined) {
      this.heatPressState.steam = Boolean(steam);
      if (this.heatPressSteam) this.heatPressSteam.visible = Boolean(steam);
    }
    if (this.heatPressLight) {
      this.heatPressLight.intensity = this.heatPressState.pressing ? 4.0 : 0;
    }
  }

  raycastHeatPressPart(clientX, clientY) {
    if (!this.heatPressGroup || !this.heatPressGroup.visible) return null;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.heatPressGroup.children, true);
    for (const h of hits) {
      if (h.object.userData?.heatPressPart) return h.object.userData.heatPressPart;
    }
    return hits.length > 0 ? "body" : null;
  }

  raycastHeatPress(clientX, clientY) {
    return Boolean(this.raycastHeatPressPart(clientX, clientY));
  }

  raycastHeatPressPeelHandle(clientX, clientY) {
    if (!this.heatPressPeelHandle || !this.heatPressPeelHandle.visible) return false;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObjects(this.heatPressPeelHandle.children, true).length > 0;
  }

  setDryerAnimation(mode, progress = 0) {
    this.state.dryerMode = mode;
    this.state.dryerProgress = progress;
  }

  _ensureTidyHoldHands() {
    if (this.tidyHoldHands || !this.activeScreen) return;
    const hands = createScreenCarryHands();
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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  setStudioAppearance(cfg) {
    applyStudioAppearance.call(this, cfg);
    if (cfg && Array.isArray(cfg.staff)) {
      this._pendingStaffCfg = { staff: cfg.staff, busyStaffIds: cfg.busyStaffIds || [] };
      const hasHired = cfg.staff.some((s) => s && s.hired);
      if (this.studioStaffRig) {
        applyStudioStaffVisibility(this.studioStaffRig, cfg.staff, cfg.busyStaffIds || []);
      } else if (hasHired && !this._staffBuildScheduled) {
        this._staffBuildScheduled = true;
        setTimeout(() => {
          this._staffBuildScheduled = false;
          this._ensureStudioStaffRig();
        }, 60);
      }
    }
  }

  setStaffSpectateJobState(jobState) {
    if (!jobState) {
      this.state.staffArmAngle = null;
      if (this.studioStaffRig) applyStaffSpectatePose(this.studioStaffRig, null, null);
      this.setFlashOverPlaten?.(false);
      this.setDryerAnimation?.(null, 0);
      if (this.spatula) this.spatula.visible = false;
      if (this.spatulaInkBlob) this.spatulaInkBlob.visible = false;
      return;
    }
    this._ensureStudioStaffRig();
    this.setGarmentOnPlaten?.(true);
    const ph = jobState.phase || "SET_GARMENT";
    const p = Math.max(0, Math.min(1, Number(jobState.phaseProgress) || 0));

    // Synchronize screen arm angle 1:1 with phaseProgress during ARM_DOWN & ARM_UP so hands and frame move together!
    let armAngle = -0.82;
    if (ph === "PLACE_INK" || ph === "SQUEEGEE_PULL") armAngle = 0;
    else if (ph === "ARM_DOWN") armAngle = -0.82 * (1 - p);
    else if (ph === "ARM_UP") armAngle = -0.82 * p;
    this.state.staffArmAngle = armAngle;
    if (this.screenArmPivot) this.screenArmPivot.rotation.x = armAngle;

    if (ph === "PLACE_INK") {
      this.setScreenArmDown?.(true);
      if (p < 0.45) {
        this.setSpatulaStir?.((p / 0.45) * Math.PI * 10);
        this.setInkBead?.(false, 0);
      } else if (p < 0.72) {
        const cp = (p - 0.45) / 0.27;
        if (this.spatula) {
          this.spatula.visible = true;
          this.spatula.position.set(
            INK_JAR_LOCAL.x + (0.0 - INK_JAR_LOCAL.x) * cp,
            1.42 + Math.sin(cp * Math.PI) * 0.34,
            INK_JAR_LOCAL.z + (0.76 - INK_JAR_LOCAL.z) * cp
          );
          this.spatula.rotation.set(-Math.PI * 0.35, 0, 0);
        }
        if (this.spatulaInkBlob) this.spatulaInkBlob.visible = true;
        this.setInkBead?.(false, 0);
      } else {
        const dp = (p - 0.72) / 0.28;
        this.setSpatulaInkEdge?.(0.15 + dp * 0.7, true);
        this.setInkBead?.(true, dp);
      }
    } else {
      if (this.spatula) this.spatula.visible = false;
      if (this.spatulaInkBlob) this.spatulaInkBlob.visible = false;
      this.setInkBead?.(Boolean(jobState.inkPlaced), 1.0);
      this.setScreenArmDown?.(armAngle > -0.1);
    }

    if (ph === "SQUEEGEE_PULL") {
      if (this.squeegee) this.squeegee.visible = true;
      this.setSqueegeeProgress?.(jobState.squeegeeNormY || 0);
    } else if (this.squeegee) {
      this.squeegee.visible = false;
    }

    if (jobState.flashDryerActive) {
      this.setScreenArmDown?.(false);
      this.setFlashOverPlaten?.(true);
      this.setDryerAnimation?.("flash", p);
    } else {
      this.setFlashOverPlaten?.(false);
      this.setDryerAnimation?.(null, 0);
    }

    // Compute exact world grip coordinates for IK hand locking! (rotaryGroup is at x=2.4, z=1.25)
    const toolTargets = {};
    if (ph === "PLACE_INK" && this.spatula) {
      const handleOffsetY = p < 0.45 ? 0.16 : 0.08;
      toolTargets.spatulaGrip = {
        x: 2.4 + (this.spatula.position?.x || 0),
        y: (this.spatula.position?.y || 1.45) + handleOffsetY,
        z: 1.25 + (this.spatula.position?.z || 0.95),
      };
    }
    if (ph === "SQUEEGEE_PULL" && this.squeegee) {
      const sqZ = 1.25 + (this.squeegee.position?.z ?? 0.73);
      const sqY = (this.squeegee.position?.y ?? 1.48) + 0.07;
      toolTargets.squeegeeLeft = { x: 2.08, y: sqY, z: sqZ };
      toolTargets.squeegeeRight = { x: 2.72, y: sqY, z: sqZ };
    }
    if (ph === "ARM_DOWN" || ph === "ARM_UP") {
      // Exact world position of front frame side-handles rotating around screenArmPivot (2.4, 1.38, 1.53), radius 1.42
      const lift = -armAngle;
      const fY = 1.38 + Math.sin(lift) * 1.42;
      const fZ = 1.53 + Math.cos(lift) * 1.42;
      toolTargets.frameLeft = { x: 1.88, y: fY, z: fZ };
      toolTargets.frameRight = { x: 2.92, y: fY, z: fZ };
    }
    applyStaffSpectatePose(this.studioStaffRig, jobState, toolTargets);
  }

  setCustomizeOrbit(yawRad = 0) {
    const clamped = Math.max(-0.85, Math.min(0.85, Number(yawRad) || 0));
    const radius = 12.2;
    const cx = 0.4;
    const cz = -1.2;
    this.desiredCamPos.set(cx + Math.sin(clamped) * radius, 4.2, cz + Math.cos(clamped) * radius);
    this.desiredCamTarget.set(cx, 2.05, cz);
  }

  setPaused(paused) {
    const next = Boolean(paused);
    if (this._paused === next) return;
    this._paused = next;
    if (!next) {
      this.clock.getDelta();
    }
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    if (typeof document !== "undefined" && document.hidden) return;
    if (this._paused && this._hasRenderedInitialFrame) return;
    this._hasRenderedInitialFrame = true;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    // Smooth camera lerp
    this.camera.position.lerp(this.desiredCamPos, 1 - Math.exp(-5.5 * dt));
    this.camTarget.lerp(this.desiredCamTarget, 1 - Math.exp(-5.5 * dt));
    this.camera.lookAt(this.camTarget);
    updateStudioStaffAnimation(this.studioStaffRig, t, {
      station: this.state.station,
      camPos: this.camera.position,
      camTarget: this.camTarget,
    });

    // Rotary press screen clamp arm animation (down = 0 flat contact, up = -0.82 raised; 1:1 locked during staff spectate)
    if (typeof this.state.staffArmAngle === "number") {
      this.screenArmPivot.rotation.x = this.state.staffArmAngle;
    } else {
      const targetArm = this.state.armDown ? 0 : -0.82;
      this.screenArmPivot.rotation.x += (targetArm - this.screenArmPivot.rotation.x) * Math.min(1, dt * 7);
    }

    // UV exposure lid & glow
    const targetLidRot = this.state.lidClosed ? 0 : -1.52;
    this.exposureLidPivot.rotation.x += (targetLidRot - this.exposureLidPivot.rotation.x) * Math.min(1, dt * 7);
    this.uvLight.intensity += (this.state.uvIntensity * 6.8 - this.uvLight.intensity) * Math.min(1, dt * 8);
    this.uvLight.visible = this.uvLight.intensity > 0.02;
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
      if (this.expWeightCallouts) {
        const showCallouts = this.state.station === "exposure_weights";
        const orderKeys = ["sponge", "ironPlate", "waterTank"];
        const nextKey = orderKeys.find((k) => !this.expWeightConfigs[k]?.placed) || null;
        for (const k of orderKeys) {
          const c = this.expWeightCallouts[k];
          const placed = Boolean(this.expWeightConfigs[k]?.placed);
          if (!c) continue;
          c.sprite.visible = showCallouts && !placed;
          if (c.sprite.visible) {
            const isNext = k === nextKey;
            const bob = isNext ? Math.sin(t * 5.2) * 0.065 : Math.sin(t * 2.4 + (k === "ironPlate" ? 1 : 2)) * 0.02;
            const sc = isNext ? 1.08 : 0.92;
            c.sprite.position.y = c.baseY + bob;
            c.sprite.scale.set(c.baseScaleX * sc, c.baseScaleY * sc, 1);
          }
        }
      }
    }

    // Smooth squeegee forward-tilt & return animation (インク馴染ませ: 手前に倒して戻す)
    if (this.state.squeegeeTiltAnim > 0) {
      this.state.squeegeeTiltAnim = Math.max(0, this.state.squeegeeTiltAnim - dt * 2.2);
      const wave = Math.sin(this.state.squeegeeTiltAnim * Math.PI); // 0 -> 1 -> 0
      this.squeegee.rotation.x = 0.25 + wave * 0.68;
      this.squeegee.position.z = 0.73 + wave * 0.12;
    }

    // Wet rag gentle scrubbing motion (soft cloth compression & tilt)
    if (this.state.ragRubbing) {
      this.wetRag.rotation.y = Math.sin(t * 16) * 0.16;
      this.wetRag.rotation.x = Math.sin(t * 10.5) * 0.045;
      this.wetRag.rotation.z = Math.cos(t * 12.2) * 0.045;
      const squish = 1 - Math.abs(Math.sin(t * 13)) * 0.09;
      this.wetRag.scale.set(1 + (1 - squish) * 0.35, squish, 1 + (1 - squish) * 0.35);
    } else if (this.wetRag) {
      this.wetRag.rotation.x *= 0.85;
      this.wetRag.rotation.z *= 0.85;
      this.wetRag.scale.set(1, 1, 1);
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
      if (this.dryerHeatLight) this.dryerHeatLight.visible = this.dryerHeatLight.intensity > 0.02;
    } else {
      this.dryerHeatLight.intensity = 0;
      this.dryerHeatLight.visible = false;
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

    // Smoothly roll the Stand Flash Dryer on its casters over the rotary press platen or follow drag
    if (this.standFlashGroup) {
      const p = this.state.flashOverPlaten ? 1 : this.state.flashDragProgress || 0;
      const targetX = FLASH_DRYER_PARK_X + (FLASH_DRYER_ACTIVE_X - FLASH_DRYER_PARK_X) * p;
      const lerpSpeed = this.state.flashDragging ? 18 : 6;
      this.standFlashGroup.position.x += (targetX - this.standFlashGroup.position.x) * Math.min(1, dt * lerpSpeed);
    }
    if (this.flashMoveArrow) {
      const showArr = this.state.station === "dry_flash" && !this.state.flashOverPlaten && !this.state.flashDragging;
      this.flashMoveArrow.visible = showArr;
      if (showArr) {
        this.flashMoveArrow.position.x = 4.18;
        this.flashMoveArrow.position.y = 2.38 + Math.sin(t * 3.6) * 0.05;
      }
    }

    if (this.state.dryerMode === "flash") {
      this.flashHeatLight.intensity = 5.5;
      this.flashHeatLight.visible = true;
      this.flashHeaterCoilMat.emissiveIntensity = 1.6 + Math.sin(t * 8) * 0.25;
    } else {
      this.flashHeatLight.intensity = 0;
      this.flashHeatLight.visible = false;
      this.flashHeaterCoilMat.emissiveIntensity = 0.05;
    }

    // Gently pulse all unmasked guide slots so targets stand out against teal emulsion;
    // highlight hovered or 10s-idle-hinted slot extra brightly
    if (this.maskingSlots && this.state.station === "washout_mask") {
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

      // 3) 4-phase Cardboard Box Lid Closing & Kraft Tape Sealing Animation!
      //    Waits cleanly until the garment finishes dropping into the box (pt.boxArc == null), then:
      //    Phase 1 (0.00..0.28): Front & Back inner dust flaps fold inward flat
      //    Phase 2 (0.24..0.56): Left & Right outer flaps fold shut smoothly (L slightly leading R)
      //    Phase 3 (0.56..0.90): 3D kraft tape roll glides back-to-front unrolling the center seam tape
      //    Phase 4 (0.90..1.00): Front/back tape tabs press down & tape dispenser lifts cleanly away
      if (pt.boxSealTarget > 0 && !pt.boxArc && pt.boxSealProgress < 1) {
        pt.boxSealProgress = Math.min(1, pt.boxSealProgress + dt * 0.68);
        const s = pt.boxSealProgress;
        const easeOutCubic = (v) => 1 - Math.pow(1 - Math.max(0, Math.min(1, v)), 3);
        const easeInOut = (v) => {
          const c = Math.max(0, Math.min(1, v));
          return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
        };

        // Phase 1: Inner dust flaps (front & back)
        const pDust = easeOutCubic(s / 0.28);
        if (this.boxFlapB) this.boxFlapB.rotation.x = -2.05 * (1 - pDust);
        if (this.boxFlapF) this.boxFlapF.rotation.x = 2.05 * (1 - pDust);

        // Phase 2: Main outer flaps (left slightly ahead of right for natural hand folding)
        const pFlapL = easeOutCubic((s - 0.24) / 0.28);
        const pFlapR = easeOutCubic((s - 0.30) / 0.28);
        if (this.boxFlapL) this.boxFlapL.rotation.z = 2.15 * (1 - pFlapL);
        if (this.boxFlapR) this.boxFlapR.rotation.z = -2.15 * (1 - pFlapR);

        // Phase 3 & 4: Kraft tape unroll & dispenser glide along center seam
        const bh = this._boxDims?.bh || 0.52;
        const bd = this._boxDims?.bd || 0.84;
        if (s >= 0.56) {
          const pTape = easeInOut((s - 0.56) / 0.34);
          if (this.boxTapeStrip) {
            this.boxTapeStrip.visible = true;
            this.boxTapeStrip.scale.z = Math.max(0.01, pTape);
          }
          if (this.boxTapeTabB) {
            this.boxTapeTabB.visible = true;
            const pBackTab = easeOutCubic((s - 0.56) / 0.12);
            this.boxTapeTabB.scale.y = Math.max(0.05, pBackTab);
          }
          if (this.boxTapeTabF) {
            const showF = s >= 0.88;
            this.boxTapeTabF.visible = showF;
            if (showF) {
              const pFrontTab = easeOutCubic((s - 0.88) / 0.12);
              this.boxTapeTabF.scale.y = Math.max(0.05, pFrontTab);
            }
          }
          if (this.boxTapeRoll) {
            if (s < 0.99) {
              this.boxTapeRoll.visible = true;
              const lift = s > 0.90 ? easeOutCubic((s - 0.90) / 0.10) * 0.32 : 0;
              this.boxTapeRoll.position.set(0, bh + 0.115 + lift, -bd / 2 + pTape * bd);
              if (this.boxTapeRoll.userData.wheel) {
                this.boxTapeRoll.userData.wheel.rotation.x = pTape * Math.PI * 3.2;
              }
            } else {
              this.boxTapeRoll.visible = false;
            }
          }
        }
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

    if (this.showcaseGroup?.visible) {
      this.showcaseDisplay.rotation.y += dt * 0.7;
    }

    // Live 60cm DTF Printer + Powder Shaker & IR Curing Oven animations
    if (this.dtfLineState) {
      if (this.dtfLineState.nozzleSweepTimer > 0) {
        this.dtfLineState.nozzleSweepTimer = Math.max(0, this.dtfLineState.nozzleSweepTimer - dt);
      }
      if (this.dtfCarriage) {
        if (this.dtfLineState.printing || this.dtfLineState.nozzleSweepTimer > 0) {
          this.dtfCarriage.position.x = Math.sin(t * 6.5) * 0.36;
          this.dtfCarriage.position.y = 1.3;
        } else if (this.dtfLineState.cleaningHead) {
          // Park directly over the right-side Capping Station & gently pulse wiper
          this.dtfCarriage.position.x += (0.42 - this.dtfCarriage.position.x) * Math.min(1, dt * 8);
          this.dtfCarriage.position.y = 1.28 + Math.sin(t * 14) * 0.008;
        } else {
          this.dtfCarriage.position.x += (-0.28 - this.dtfCarriage.position.x) * Math.min(1, dt * 6);
          this.dtfCarriage.position.y = 1.3;
        }
      }
      if (this.dtfWhiteBottle && this.dtfWhiteBottle.visible) {
        if (this.dtfLineState.bottleShakeTimer > 0) {
          this.dtfLineState.bottleShakeTimer = Math.max(0, this.dtfLineState.bottleShakeTimer - dt);
          const s = this.dtfLineState.bottleShakeTimer / 0.65;
          this.dtfWhiteBottle.position.y = 1.56 + Math.sin(t * 36) * 0.095 * s;
          this.dtfWhiteBottle.rotation.z = Math.sin(t * 28) * 0.48 * s;
          this.dtfWhiteBottle.rotation.x = Math.cos(t * 24) * 0.22 * s;
        } else {
          this.dtfWhiteBottle.position.y += (1.56 - this.dtfWhiteBottle.position.y) * Math.min(1, dt * 10);
          this.dtfWhiteBottle.rotation.z *= Math.max(0, 1 - dt * 10);
          this.dtfWhiteBottle.rotation.x *= Math.max(0, 1 - dt * 10);
        }
      }
      if (this.dtfPowderGroup && this.dtfPowderGroup.visible && this.dtfPowderPuffs) {
        const isShaking = Boolean(this.dtfLineState.shaking);
        for (const p of this.dtfPowderPuffs) {
          const cyc = (t * (isShaking ? 3.2 : 1.7) + p.userData.phase) % 1;
          p.position.y = 0.25 - cyc * 0.28;
          p.position.x = p.userData.baseX + (isShaking ? Math.sin(t * 34 + p.userData.phase * 14) * 0.05 : Math.sin(t * 4 + p.userData.phase * 8) * 0.01);
          p.position.z = (p.userData.baseZ || 0) + (isShaking ? Math.cos(t * 30 + p.userData.phase * 11) * 0.04 : 0);
          p.material.opacity = Math.sin(cyc * Math.PI) * (isShaking ? 0.95 : 0.85);
        }
      }
      if (this.dtfShakerBar) {
        this.dtfShakerBar.position.y = 0.95 + (this.dtfLineState.shaking ? Math.sin(t * 42) * 0.018 : 0);
      }
      if (this.dtfShakerFilm) {
        const vibY = this.dtfLineState.shaking ? Math.sin(t * 46) * 0.012 : 0;
        const vibX = this.dtfLineState.shaking ? Math.cos(t * 38) * 0.008 : 0;
        this.dtfShakerFilm.position.y = 1.032 + vibY;
        this.dtfShakerFilm.position.x = vibX;
        if (this.dtfPowderCoatMesh) {
          this.dtfPowderCoatMesh.position.y = 1.038 + vibY;
          this.dtfPowderCoatMesh.position.x = vibX;
        }
      }
      if (this.dtfIrTubes) {
        const curing = Boolean(this.dtfLineState.curing);
        const glow = curing ? 2.2 + Math.sin(t * 7.5) * 0.45 : 0.35;
        for (const tube of this.dtfIrTubes) {
          if (tube.material) tube.material.emissiveIntensity = glow;
        }
      }
      if (this.dtfCureLight) {
        const targetInt = this.dtfLineState.curing ? 2.4 + Math.sin(t * 6.5) * 0.35 : 0;
        this.dtfCureLight.intensity += (targetInt - this.dtfCureLight.intensity) * Math.min(1, dt * 8);
      }
      if (this.dtfCureSteamGroup && this.dtfCureSteamPuffs) {
        this.dtfCureSteamGroup.visible = Boolean(this.dtfLineState.curing);
        if (this.dtfCureSteamGroup.visible) {
          for (const puff of this.dtfCureSteamPuffs) {
            const cyc = (t * 0.75 + puff.userData.phase) % 1;
            puff.position.y = cyc * 0.55;
            puff.position.x = (puff.userData.offX || 0) + Math.sin(t * 2.5 + puff.userData.phase * 6) * 0.03;
            puff.scale.setScalar(0.65 + cyc * 1.15);
            puff.material.opacity = Math.sin(cyc * Math.PI) * 0.32;
          }
        }
      }
      if (this.dtfCoolingFans && this.dtfLineState.curing) {
        for (const fan of this.dtfCoolingFans) {
          fan.rotation.z += dt * 14;
        }
      }
      if (this.dtfTakeUpRoll && (this.dtfLineState.curing || this.dtfLineState.printing)) {
        this.dtfTakeUpRoll.rotation.x += dt * 1.4;
      }
    }

    // Real-time viscous ink spreading & settling animation ahead of the spatula
    if (this.inkBeadRibbonGeo && this.inkBeadRibbonMesh && this.inkBeadSegmentsGroup?.visible && this._inkTargetLevels) {
      let dirty = false;
      const k = Math.min(1, dt * 8.5);
      for (let i = 0; i < 10; i++) {
        const diff = this._inkTargetLevels[i] - this._inkDisplayLevels[i];
        if (Math.abs(diff) > 0.002) {
          this._inkDisplayLevels[i] += diff * k;
          dirty = true;
        }
      }
      if (this._inkWave && this._inkWave.energy > 0.008) {
        this._inkWave.energy *= Math.exp(-dt * 4.2);
        dirty = true;
      }
      if (dirty) {
        const visible = updateViscousInkBeadGeometry(this.inkBeadRibbonGeo, this._inkDisplayLevels, this._inkWave);
        this.inkBeadRibbonMesh.visible = visible;
      }
    }

    if (this.heatPressPivot && this.heatPressState) {
      const lp = this.heatPressState.leverProgress;
      const targetRot =
        typeof lp === "number" && Number.isFinite(lp)
          ? -0.86 * (1 - Math.max(0, Math.min(1, lp)))
          : this.heatPressState.closed
            ? 0
            : -0.86;
      const lerpSpeed = typeof lp === "number" ? 18 : 8;
      this.heatPressPivot.rotation.x += (targetRot - this.heatPressPivot.rotation.x) * Math.min(1, dt * lerpSpeed);
      if (this.heatPressPeelHandle && this.heatPressPeelHandle.visible) {
        const pulse = 1 + Math.sin(t * 6.5) * 0.16;
        this.heatPressPeelHandle.scale.set(pulse, 1, pulse);
      }
      if (this.mountFilmFlipHandle && this.mountFilmFlipHandle.visible) {
        const pulse = 1 + Math.sin(t * 5.2) * 0.12;
        this.mountFilmFlipHandle.scale.set(pulse, pulse, 1);
      }
      this._lastAnimSec = t;
      if (this.mountFilmGroup && this.mountFilmGroup.visible) {
        this._updateMountFilmClothDeformation(t, dt);
      }
      if (this.heatPressPeelArrow && this.heatPressPeelArrow.visible) {
        const slide = (Math.sin(t * 4.5) * 0.5 + 0.5) * 0.12;
        const { baseX, baseY, baseZ } = this.heatPressPeelArrow.userData || { baseX: -0.5, baseY: 1.225, baseZ: 0.57 };
        this.heatPressPeelArrow.position.set(baseX - slide * 0.72, baseY, baseZ + slide * 0.68);
      }
    }
    if (this.heatPressLeverGlow && this.heatPressLeverGlow.visible) {
      this.heatPressLeverGlow.material.opacity = 0.45 + Math.sin(t * 5.0) * 0.3;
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

    // Pulse luminous white outline & glow shell around active tutorial target object
    if (this._tutHighlightObj && this._tutOutlineBox && this._tutGlowBox) {
      this._tmpBox.setFromObject(this._tutHighlightObj);
      if (!this._tmpBox.isEmpty()) {
        this._tmpBox.getSize(this._tmpSize);
        this._tmpBox.getCenter(this._tmpCenter);
        const pad = 1.06;
        const sx = Math.max(0.08, this._tmpSize.x * pad);
        const sy = Math.max(0.08, this._tmpSize.y * pad);
        const sz = Math.max(0.08, this._tmpSize.z * pad);
        this._tutOutlineBox.position.copy(this._tmpCenter);
        this._tutOutlineBox.scale.set(sx, sy, sz);
        this._tutGlowBox.position.copy(this._tmpCenter);
        this._tutGlowBox.scale.set(sx * 1.02, sy * 1.02, sz * 1.02);
        const pulse = 0.55 + Math.sin(t * 6.0) * 0.45;
        this._tutOutlineBox.material.opacity = 0.72 + pulse * 0.28;
        this._tutGlowBox.material.opacity = 0.03 + pulse * 0.05;
        this._tutOutlineBox.visible = true;
        this._tutGlowBox.visible = true;
      }
    }

    // Throttle shadow-map pass to ~15Hz (75% fewer shadow draw calls while keeping motion shadows crisp)
    if (this.renderer.shadowMap && t - (this._lastShadowUpdate || 0) >= 0.066) {
      this._lastShadowUpdate = t;
      this.renderer.shadowMap.needsUpdate = true;
    }

    this.renderer.render(this.scene, this.camera);
  }

  _resolveTutorialTarget(targetKey) {
    if (!targetKey) return null;
    const map = {
      pc: this.pcScreenMesh,
      screen: this.activeScreen,
      sponge: this.expSponge,
      plate: this.expIronPlate,
      tank: this.expWaterTank,
      uv_switch: this.uvSwitchGroup,
      plate_dryer: this.plateDryer,
      platen: this.frontPlatenMesh,
      garment: this.garmentGroup,
      square: this.carpenterSquare,
      heatgun: this.heatGun,
      hairdryer: this.handDryer,
      flash: this.standFlashGroup,
      conveyor: this.conveyorSwitchMeshes?.power?.mesh || this.conveyorGarment,
      heatpress: this.heatPressGroup,
      opp_bag: this.packOppBagGroup,
      pack_item: this.packItemGroup,
      hanger: this.hangerWaitingGarment || this.hangerStationGroup,
      rack: this.dryingRack,
      ink_jar: this.rackInkJarGroup,
      showcase: this.showcaseGroup,
      dtf_bottle: this.dtfWhiteBottle,
      dtf_printer: this.dtfCarriage || this.dtfFilmSheet,
      dtf_hopper: this.dtfHopperBody || this.dtfShakerFilm,
      dtf_shaker: this.dtfShakerFilm || this.dtfShakerBar,
      dtf_oven: this.dtfOvenWindow || this.dtfHmiScreen,
    };
    return map[targetKey] || null;
  }

  hitTestDtfObject(clientX, clientY) {
    if (!this.renderer?.domElement || !this.camera) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    this.pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const targets = [
      { key: "bottle", obj: this.dtfWhiteBottle?.visible ? this.dtfWhiteBottle : null },
      { key: "printer", obj: this.dtfCarriage },
      { key: "printer", obj: this.dtfFilmSheet },
      { key: "hopper", obj: this.dtfHopperBody },
      { key: "shaker", obj: this.dtfShakerFilm },
      { key: "shaker", obj: this.dtfShakerBar },
      { key: "oven", obj: this.dtfOvenWindow },
      { key: "oven", obj: this.dtfHmiScreen },
      { key: "heatpress", obj: this.heatPressGroup },
    ].filter((t) => t.obj);

    let bestKey = null;
    let bestDist = Infinity;
    for (const t of targets) {
      const hits = this.raycaster.intersectObject(t.obj, true);
      if (hits.length > 0 && hits[0].distance < bestDist) {
        bestDist = hits[0].distance;
        bestKey = t.key;
      }
    }
    return bestKey;
  }

  setTutorialHighlight(targetKey) {
    this._tutHighlightKey = targetKey || null;
    this._tutHighlightObj = this._resolveTutorialTarget(targetKey);

    if (!this._tutHighlightObj) {
      if (this._tutOutlineBox) this._tutOutlineBox.visible = false;
      if (this._tutGlowBox) this._tutGlowBox.visible = false;
      return;
    }

    if (!this._tutOutlineBox) {
      const unitBox = new THREE.BoxGeometry(1, 1, 1);
      const edges = new THREE.EdgesGeometry(unitBox);
      this._tutOutlineBox = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthTest: false })
      );
      this._tutOutlineBox.renderOrder = 999;
      this._tutGlowBox = new THREE.Mesh(
        unitBox,
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.08,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      this._tutGlowBox.renderOrder = 998;
      this.scene.add(this._tutGlowBox, this._tutOutlineBox);
    }
  }

  getTutorialTargetScreenPos(targetKey = this._tutHighlightKey) {
    const obj = this._resolveTutorialTarget(targetKey);
    if (!obj || !this.camera || !this.renderer?.domElement) return null;
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return null;
    const center = new THREE.Vector3();
    box.getCenter(center);
    center.project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    const x = rect.left + ((center.x + 1) / 2) * rect.width;
    const y = rect.top + ((-center.y + 1) / 2) * rect.height;
    return {
      x: Math.max(48, Math.min(window.innerWidth - 48, x)),
      y: Math.max(64, Math.min(window.innerHeight - 140, y)),
      visible: center.z >= -1 && center.z <= 1,
    };
  }
}
