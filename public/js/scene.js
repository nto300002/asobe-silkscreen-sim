import * as THREE from "three";

const TEX_SIZE = 512;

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
    this.scene.background = new THREE.Color(0x16181e);
    this.scene.fog = new THREE.Fog(0x16181e, 16, 38);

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
    this._buildDryingRack();
    this._buildActiveScreen();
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
    const hemi = new THREE.HemisphereLight(0xfff5e4, 0x262a36, 0.9);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1dc, 1.35);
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

    const rim = new THREE.DirectionalLight(0x90b4ff, 0.45);
    rim.position.set(-7, 5, -5);
    this.scene.add(rim);

    this.uvLight = new THREE.PointLight(0x8b5cf6, 0, 7, 1.5);
    this.uvLight.position.set(-2.6, 1.6, -1.3);
    this.scene.add(this.uvLight);

    this.flashHeatLight = new THREE.PointLight(0xff5a1f, 0, 6, 1.5);
    this.flashHeatLight.position.set(5.1, 1.85, 2.75);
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
      new THREE.MeshStandardMaterial({ color: 0x232630, roughness: 0.9, metalness: 0.05 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 12),
      new THREE.MeshStandardMaterial({ color: 0x2d313d, roughness: 0.95 })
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

    this.exposureLidPivot = new THREE.Group();
    this.exposureLidPivot.position.set(0, 0.35, -0.9);
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.08, 1.85),
      new THREE.MeshStandardMaterial({ color: 0x1b1e28, roughness: 0.6, metalness: 0.3 })
    );
    lid.position.set(0, 0.04, 0.9);
    this.exposureLidPivot.add(lid);
    this.exposureLidPivot.rotation.x = -1.35;
    group.add(this.exposureLidPivot);

    // 1) Black Foam Sponge Pad (スポンジ) — stored under the desk, moves onto screen
    this.expSponge = new THREE.Mesh(
      new THREE.BoxGeometry(1.32, 0.14, 1.32),
      new THREE.MeshStandardMaterial({ color: 0x1f242c, roughness: 0.98, metalness: 0.02 })
    );
    this.expSponge.castShadow = true;
    this.expSponge.userData.weightKey = "sponge";
    group.add(this.expSponge);

    // 2) Heavy Iron Weight Plate (おもりの鉄板) — stored under the desk
    this.expIronPlate = new THREE.Mesh(
      new THREE.BoxGeometry(1.24, 0.045, 1.24),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.82 })
    );
    this.expIronPlate.castShadow = true;
    this.expIronPlate.userData.weightKey = "ironPlate";
    group.add(this.expIronPlate);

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
        top: new THREE.Vector3(0, 0.51, 0),
        placed: false,
        progress: 0,
      },
      ironPlate: {
        obj: this.expIronPlate,
        under: new THREE.Vector3(0.0, -1.02, 0.72),
        top: new THREE.Vector3(0, 0.605, 0),
        placed: false,
        progress: 0,
      },
      waterTank: {
        obj: this.expWaterTank,
        under: new THREE.Vector3(0.85, -0.78, 0.68),
        top: new THREE.Vector3(0, 0.92, 0),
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

    this.ragStationGroup = group;
    this.scene.add(group);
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

    // 3D Spray Glue Can held at an angle by a 3D Hand & Forearm (腕と手で斜めに持つスプレー糊)
    this.sprayCan = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.72 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });

    // Tilted can assembly (~42 deg angled toward platen)
    const canTilt = new THREE.Group();
    canTilt.rotation.set(0.52, 0, 0.36);

    const canBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.38, 18),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.35 })
    );
    const canLabel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.087, 0.087, 0.16, 18),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 })
    );
    const canShoulder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.085, 0.07, 18),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.25 })
    );
    canShoulder.position.y = 0.22;

    const nozzleBtn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.03, 0.05, 14),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
    );
    nozzleBtn.position.y = 0.27;
    canTilt.add(canBody, canLabel, canShoulder, nozzleBtn);

    // 3D Hand gripping the can (palm + thumb + fingers + index finger on nozzle!)
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.17, 0.12), skinMat);
    palm.position.set(0.09, 0.02, 0.04);
    const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.06), skinMat);
    fingers.position.set(0.01, -0.01, -0.08);
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.12, 0.055), skinMat);
    thumb.position.set(-0.04, 0.06, 0.08);
    thumb.rotation.z = -0.35;
    const indexFinger = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.042, 0.045), skinMat);
    indexFinger.position.set(0.05, 0.28, 0.01);
    indexFinger.rotation.z = 0.28;
    canTilt.add(palm, fingers, thumb, indexFinger);

    // 3D Wrist & Forearm extending back-right with workshop sleeve
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.22, 12), skinMat);
    wrist.position.set(0.24, -0.02, 0.12);
    wrist.rotation.set(0.35, 0, -Math.PI / 2.2);
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.56, 14), sleeveMat);
    forearm.position.set(0.55, -0.05, 0.28);
    forearm.rotation.set(0.35, 0, -Math.PI / 2.2);
    canTilt.add(wrist, forearm);

    this.sprayCan.add(canTilt);

    // Translucent Spray Mist Cone + Particle Burst shooting down from nozzle!
    this.sprayMistGroup = new THREE.Group();
    this.sprayMistGroup.position.set(-0.1, -0.05, -0.06);
    const mistCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.44, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    mistCone.position.y = -0.18;
    this.sprayMistGroup.add(mistCone);

    const mistCount = 48;
    const mistPositions = new Float32Array(mistCount * 3);
    for (let i = 0; i < mistCount; i++) {
      const h = Math.random();
      const angle = Math.random() * Math.PI * 2;
      const rad = h * 0.24 * Math.random();
      mistPositions[i * 3] = Math.cos(angle) * rad;
      mistPositions[i * 3 + 1] = -h * 0.42;
      mistPositions[i * 3 + 2] = Math.sin(angle) * rad;
    }
    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute("position", new THREE.BufferAttribute(mistPositions, 3));
    this.sprayMistPoints = new THREE.Points(
      mistGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.045, transparent: true, opacity: 0.78 })
    );
    this.sprayMistGroup.add(this.sprayMistPoints);
    this.sprayMistGroup.visible = false;
    this.sprayCan.add(this.sprayMistGroup);

    this.sprayCan.position.set(0.35, 1.76, 1.25);
    this.sprayCan.visible = false;
    group.add(this.sprayCan);

    // 3D Hand Dryer (ドライヤー for water-based ink!)
    this.handDryer = new THREE.Group();
    const hdBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.11, 0.34, 16),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.4 })
    );
    hdBarrel.rotation.x = Math.PI / 2;
    const hdNozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.085, 0.09, 16),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
    );
    hdNozzle.rotation.x = Math.PI / 2;
    hdNozzle.position.z = 0.2;
    const hdHandle = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.24, 0.09),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
    );
    hdHandle.position.set(0, -0.14, -0.04);
    hdHandle.rotation.x = -0.2;
    this.handDryer.add(hdBarrel, hdNozzle, hdHandle);
    this.handDryer.position.set(0, 1.85, 1.05);
    this.handDryer.rotation.x = 0.72;
    this.handDryer.visible = false;
    group.add(this.handDryer);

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

    // Realistic Wide-Mouth Silkscreen Ink Jar (clear plastic bottle + white label + glossy swirling ink + detached black cap)
    this.activeInkJar = new THREE.Group();
    this.activeInkJar.position.set(1.22, 1.24, 0.95);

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
    // Image 2: Blue Tunnel Conveyor Belt Dryer at x = 6.5, z = 0.3
    const group = new THREE.Group();
    group.position.set(6.5, 0, 0.3);

    const blackMetal = new THREE.MeshStandardMaterial({ color: 0x181b22, roughness: 0.5, metalness: 0.55 });
    const blueHoodMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.32, metalness: 0.3 });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.85 });

    // Frame legs
    for (const lx of [-0.65, 0.65]) {
      for (const lz of [-1.4, 1.4]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 0.08), blackMetal);
        leg.position.set(lx, 0.5, lz);
        leg.castShadow = true;
        group.add(leg);
      }
    }

    // Conveyor bed
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.16, 3.1), blackMetal);
    bed.position.y = 1.04;
    group.add(bed);

    // Tan mesh conveyor belt
    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.04, 3.16), beltMat);
    belt.position.y = 1.13;
    group.add(belt);

    // Blue oven tunnel hood (covering the rear half)
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.62, 1.55), blueHoodMat);
    hood.position.set(0, 1.44, -0.45);
    hood.castShadow = true;
    group.add(hood);

    // Exhaust vent pipe on top of blue hood
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 16), blueHoodMat);
    vent.position.set(-0.35, 1.8, -0.8);
    group.add(vent);

    // Garment riding on the conveyor belt
    this.conveyorGarment = new THREE.Mesh(
      new THREE.PlaneGeometry(0.96, 0.96),
      new THREE.MeshStandardMaterial({ map: this.garmentTexture, roughness: 0.88 })
    );
    this.conveyorGarment.rotation.x = -Math.PI / 2;
    this.conveyorGarment.position.set(0, 1.165, 1.0);
    this.conveyorGarment.visible = false;
    group.add(this.conveyorGarment);

    this.conveyorGroup = group;
    this.scene.add(group);
  }

  _buildStandFlashDryer() {
    // Image 3: Black Stand Flash Dryer (360-deg adjustable head) at x = 5.1, z = 2.75
    const group = new THREE.Group();
    group.position.set(5.1, 0, 2.75);

    const blackMat = new THREE.MeshStandardMaterial({ color: 0x14171f, roughness: 0.45, metalness: 0.55 });

    // H-shaped wheeled base
    const barL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 1.15), blackMat);
    barL.position.set(-0.42, 0.1, 0);
    const barR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 1.15), blackMat);
    barR.position.set(0.42, 0.1, 0);
    const barMid = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 0.09), blackMat);
    barMid.position.set(0, 0.1, -0.25);
    group.add(barL, barR, barMid);

    // Vertical stand post
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.95, 0.1), blackMat);
    post.position.set(0, 1.08, -0.35);
    post.castShadow = true;
    group.add(post);

    // Adjustable horizontal arm + large black rectangular heater head
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.72), blackMat);
    arm.position.set(0, 2.02, -0.04);
    group.add(arm);

    const head = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.18, 0.92), blackMat);
    head.position.set(0, 2.0, 0.35);
    head.castShadow = true;
    group.add(head);

    this.flashHeaterCoilMat = new THREE.MeshStandardMaterial({
      color: 0x331100,
      emissive: 0xff4d00,
      emissiveIntensity: 0.05,
    });
    const heaterUnderside = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.8), this.flashHeaterCoilMat);
    heaterUnderside.rotation.x = Math.PI / 2;
    heaterUnderside.position.set(0, 1.905, 0.35);
    group.add(heaterUnderside);

    // Small drying table underneath the flash head with garment
    const table = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 0.06, 1.05),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 })
    );
    table.position.set(0, 1.15, 0.35);
    group.add(table);

    this.flashGarment = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.95),
      new THREE.MeshStandardMaterial({ map: this.garmentTexture, roughness: 0.88 })
    );
    this.flashGarment.rotation.x = -Math.PI / 2;
    this.flashGarment.position.set(0, 1.19, 0.35);
    this.flashGarment.visible = false;
    group.add(this.flashGarment);

    this.standFlashGroup = group;
    this.scene.add(group);
  }

  _buildDryingRack() {
    // Screen Drying Rack at x = 4.6, z = -2.1
    const group = new THREE.Group();
    group.position.set(4.6, 0, -2.1);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.55, roughness: 0.45 });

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

    this.dryingRack = group;
    this.scene.add(group);
  }

  _buildActiveScreen() {
    const group = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.7 });

    const frameW = 1.62;
    const frameH = 1.62;
    const bar = 0.12;
    const depth = 0.065;

    const top = new THREE.Mesh(new THREE.BoxGeometry(frameW, bar, depth), woodMat);
    top.position.y = frameH / 2 - bar / 2;
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(frameW, bar, depth), woodMat);
    bottom.position.y = -frameH / 2 + bar / 2;
    const left = new THREE.Mesh(new THREE.BoxGeometry(bar, frameH - bar * 2, depth), woodMat);
    left.position.x = -frameW / 2 + bar / 2;
    const right = new THREE.Mesh(new THREE.BoxGeometry(bar, frameH - bar * 2, depth), woodMat);
    right.position.x = frameW / 2 - bar / 2;
    group.add(top, bottom, left, right);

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

    // 3D Black Permanent Marker Pen (マジック)
    this.markerPen = new THREE.Group();
    const penBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.035, 0.36, 12),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.35 })
    );
    penBody.rotation.x = Math.PI / 2;
    penBody.position.z = 0.2;
    const penTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.022, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: 0x030712, roughness: 0.5 })
    );
    penTip.rotation.x = -Math.PI / 2;
    penTip.position.z = 0.02;
    this.markerPen.add(penBody, penTip);
    this.markerPen.position.set(0.4, 0.75, 0.14);
    this.markerPen.visible = false;
    group.add(this.markerPen);

    this.activeScreen = group;
    this.scene.add(group);
    this.drawFrameEdgeMarks({ showRuler: false, topCm: null, bottomCm: null });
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

    const card = new THREE.Mesh(
      new THREE.BoxGeometry(1.68, 1.68, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.85 })
    );
    this.showcaseDisplay.add(card);
    this.showcaseCard = card;

    const frontPrint = new THREE.Mesh(
      new THREE.PlaneGeometry(1.56, 1.56),
      new THREE.MeshStandardMaterial({ map: this.garmentTexture, roughness: 0.85 })
    );
    frontPrint.position.z = 0.045;
    this.showcaseDisplay.add(frontPrint);

    group.add(this.showcaseDisplay);
    this.showcaseGroup = group;
    this.scene.add(group);
  }

  /**
   * Draw white platen surface with prominent BLACK VERTICAL CENTER LINE + adhesive glue mist sheen
   */
  resetPlatenTexture(gluePct = 0) {
    const ctx = this.platenCanvas.getContext("2d");
    ctx.fillStyle = "#f8f9fa";
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

    // Prominent BLACK VERTICAL CENTER LINE (for aligning stencil tombo!)
    ctx.fillStyle = "#111111";
    ctx.fillRect(TEX_SIZE / 2 - 4, 0, 8, TEX_SIZE);

    // Subtle horizontal collar guide tick near top
    ctx.fillStyle = "rgba(17, 17, 17, 0.35)";
    ctx.fillRect(TEX_SIZE / 2 - 36, 42, 72, 3);

    // Spray adhesive glossy mist tint
    if (gluePct > 0) {
      ctx.fillStyle = `rgba(250, 204, 21, ${(gluePct / 100) * 0.24})`;
      ctx.fillRect(28, 28, TEX_SIZE - 56, TEX_SIZE - 56);
    }
    this.platenTexture.needsUpdate = true;
  }

  setStation(station) {
    this.state.station = station;
    this.showcaseGroup.visible = station === "showcase";
    this.markerPen.visible = station === "film_mark";
    if (station !== "film_tape" && station !== "exposure" && station !== "exposure_weights") {
      this.mountFilmGroup.visible = false;
    }
    if (station !== "exposure" && station !== "exposure_weights") {
      this.setExposureWeights({ sponge: false, ironPlate: false, waterTank: false }, true);
    }
    this.wetRag.visible = station === "washout" || station === "cleanup_wash";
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
    this.handDryer.visible = station === "dry_hairdryer";
    this.conveyorGarment.visible = station === "dry_conveyor";
    this.flashGarment.visible = station === "dry_flash";

    const isPressStation =
      station === "press_glue" ||
      station === "press_fabric" ||
      station === "press_reg" ||
      station === "press_ink" ||
      station === "press_ink_stir" ||
      station === "press_print" ||
      station === "cleanup_scrape" ||
      station === "dry_hairdryer";

    this.inkBead.visible =
      ((station === "press_print" || station === "press_ink") && this.state.showInkBead) ||
      station === "cleanup_scrape";

    const presets = {
      overview: { pos: [1.4, 4.7, 9.2], target: [1.4, 1.4, 0.6] },
      desk: { pos: [-5.4, 2.05, 0.55], target: [-5.4, 1.85, -1.75] },
      film_mark: { pos: [0.3, 3.45, -0.55], target: [0.3, 1.16, -1.35] },
      film_tape: { pos: [0.3, 3.45, -0.55], target: [0.3, 1.16, -1.35] },
      exposure_weights: { pos: [-2.6, 2.25, 2.55], target: [-2.6, 0.92, -0.95] },
      exposure: { pos: [-2.6, 3.05, 1.05], target: [-2.6, 1.55, -1.35] },
      washout: { pos: [0.3, 3.35, 0.15], target: [0.3, 1.15, -1.35] },
      press_glue: { pos: [2.4, 3.6, 4.1], target: [2.4, 1.3, 2.4] },
      press_fabric: { pos: [2.4, 3.65, 3.95], target: [2.4, 1.32, 2.4] },
      press_reg: { pos: [2.4, 3.65, 3.6], target: [2.4, 1.35, 2.4] },
      press_ink: { pos: [2.75, 3.35, 3.95], target: [2.7, 1.38, 2.2] },
      press_ink_stir: { pos: [3.62, 2.22, 2.88], target: [3.62, 1.34, 2.2] },
      press_print: { pos: [2.4, 3.5, 4.1], target: [2.4, 1.35, 2.4] },
      dry_hairdryer: { pos: [2.4, 3.2, 4.6], target: [2.4, 1.45, 2.4] },
      dry_conveyor: { pos: [8.4, 2.65, 3.1], target: [6.5, 1.25, 0.3] },
      dry_flash: { pos: [7.2, 2.55, 4.6], target: [5.1, 1.55, 3.0] },
      cleanup_scrape: { pos: [2.4, 3.45, 4.05], target: [2.4, 1.35, 2.4] },
      cleanup_wash: { pos: [0.3, 3.35, 0.15], target: [0.3, 1.15, -1.35] },
      cleanup_tidy: { pos: [4.6, 2.7, 1.8], target: [4.6, 1.4, -2.1] },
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
      } else if (station === "exposure" || station === "exposure_weights") {
        this.activeScreen.position.set(-2.6, 1.48, -1.35);
        this.activeScreen.rotation.set(-Math.PI / 2, 0, 0);
      } else if (station === "washout" || station === "cleanup_wash") {
        // Lying flat on the rubber mat so user rubs it with wet rag!
        this.activeScreen.position.set(0.3, 1.16, -1.35);
        this.activeScreen.rotation.set(-Math.PI / 2, 0, 0);
      } else if (station === "cleanup_tidy" && this.state.screenOnRack) {
        this.activeScreen.position.set(4.6, 1.5, -2.1);
        this.activeScreen.rotation.set(-Math.PI / 2, 0, 0);
      } else {
        this.activeScreen.position.set(0.3, 2.2, -1.35);
        this.activeScreen.rotation.set(0, 0, 0);
      }
    }
  }

  setOrderItem(garmentType, garmentColor, inkColor) {
    this.state.garmentType = garmentType;
    this.state.garmentColor = garmentColor;
    this.state.inkColor = inkColor;

    this.activeInkJarBody.material.color.set(inkColor);
    this.inkBead.material.color.set(inkColor);
    this.showcaseCard.material.color.set(garmentColor);

    while (this.garmentTrimGroup.children.length) {
      this.garmentTrimGroup.remove(this.garmentTrimGroup.children[0]);
    }
    const fabricMat = new THREE.MeshStandardMaterial({ color: garmentColor, roughness: 0.9 });

    if (garmentType === "tote") {
      for (const sx of [-0.34, 0.34]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.38), fabricMat);
        strap.position.set(sx, 0.01, -0.84);
        this.garmentTrimGroup.add(strap);
      }
    } else if (garmentType === "tshirt") {
      for (const sx of [-0.88, 0.88]) {
        const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.02, 0.5), fabricMat);
        sleeve.position.set(sx, 0.01, -0.32);
        sleeve.rotation.y = sx < 0 ? 0.25 : -0.25;
        this.garmentTrimGroup.add(sleeve);
      }
    } else if (garmentType === "apron") {
      const neck = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.032, 8, 20, Math.PI), fabricMat);
      neck.rotation.x = Math.PI / 2;
      neck.position.set(0, 0.014, -0.74);
      this.garmentTrimGroup.add(neck);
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
    this.garmentGroup.position.z = 1.15 + dy * 0.28;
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
    if (this.spatulaInkBlob) this.spatulaInkBlob.material.color.set(hex);
    if (this.inkSegmentMat) this.inkSegmentMat.color.set(hex);
    this._redrawInkSwirl(hex);
  }

  setSpatulaStir(angle) {
    // Keep spatula strictly vertical (upright handle pointing straight up) while orbiting in a circle inside the ink!
    this.spatula.visible = true;
    this.spatulaInkBlob.visible = true;
    const r = 0.082;
    this.spatula.position.set(1.22 + Math.cos(angle) * r, 1.38, 0.95 + Math.sin(angle) * r);
    // Use YXZ order with -Math.PI/2 around X so the orange handle (+Z) points straight UP (+Y) and blade dips into the ink!
    this.spatula.rotation.order = "YXZ";
    this.spatula.rotation.set(-Math.PI / 2, -angle, 0);
    if (this.inkSurfaceMesh) {
      this.inkSurfaceMesh.rotation.z = -angle;
    }
  }

  setSpatulaInkEdge(u, hasInk = true) {
    // Spread thick ink across the top edge of the lowered silkscreen design
    this.spatula.visible = true;
    this.spatulaInkBlob.visible = hasInk;
    this.spatula.position.set((u - 0.5) * 1.12, 1.49, 0.66);
    this.spatula.rotation.set(0.35, 0, 0);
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

  setRagUV(u, v, active) {
    this.state.ragRubbing = active;
    this.wetRag.position.set((u - 0.5) * 1.35, 0.14, (v - 0.5) * 1.35);
  }

  /**
   * Paint glossy spray-adhesive mist directly at (u, v) on the white platen,
   * preserving the crisp black vertical center line on top.
   */
  paintPlatenGlueAt(u, v) {
    const ctx = this.platenCanvas.getContext("2d");
    const cx = u * TEX_SIZE;
    const cy = v * TEX_SIZE;
    const r = 62;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    grad.addColorStop(0, "rgba(250, 204, 21, 0.28)");
    grad.addColorStop(0.65, "rgba(253, 224, 71, 0.14)");
    grad.addColorStop(1, "rgba(253, 224, 71, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Keep black vertical center line sharp on top
    ctx.fillStyle = "#111111";
    ctx.fillRect(TEX_SIZE / 2 - 4, 0, 8, TEX_SIZE);
    this.platenTexture.needsUpdate = true;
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
    this.state.showInkBead = visible;
    this.state.inkBeadAmount = scale;
    this.inkBead.visible = visible && scale > 0.04;
    this.inkBead.scale.set(Math.max(0.1, scale), Math.max(0.1, scale), Math.max(0.1, scale));
  }

  setDryerAnimation(mode, progress = 0) {
    this.state.dryerMode = mode;
    this.state.dryerProgress = progress;
  }

  setTidyState({ screenOnRack, jarClosed }) {
    if (screenOnRack !== undefined) {
      this.state.screenOnRack = screenOnRack;
      if (screenOnRack) {
        if (this.activeScreen.parent !== this.scene) {
          this.scene.add(this.activeScreen);
        }
        this.activeScreen.position.set(4.6, 1.5, -2.1);
        this.activeScreen.rotation.set(-Math.PI / 2, 0, 0);
      }
    }
    if (jarClosed !== undefined) {
      this.state.jarClosed = jarClosed;
      if (jarClosed) {
        this.activeInkJarLid.position.set(0, 0.21, 0);
        this.activeInkJarLid.rotation.set(0, 0, 0);
      } else {
        this.activeInkJarLid.position.set(0.29, -0.02, 0.06);
        this.activeInkJarLid.rotation.set(0, 0, -1.18);
      }
    }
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
    const targetLidRot = this.state.lidClosed ? 0 : -1.25;
    this.exposureLidPivot.rotation.x += (targetLidRot - this.exposureLidPivot.rotation.x) * Math.min(1, dt * 7);
    this.uvLight.intensity += (this.state.uvIntensity * 6.5 - this.uvLight.intensity) * Math.min(1, dt * 8);
    this.uvGlassMat.emissiveIntensity = 0.12 + this.state.uvIntensity * 2.1;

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

    // Wet rag gentle scrubbing motion
    if (this.state.ragRubbing) {
      this.wetRag.rotation.y = Math.sin(t * 18) * 0.18;
    }

    // Animated spray adhesive mist particles when spraying
    if (this.state.sprayMistActive && this.sprayMistPoints) {
      const pos = this.sprayMistPoints.geometry.attributes.position.array;
      for (let i = 0; i < pos.length; i += 3) {
        pos[i + 1] -= dt * 1.8;
        if (pos[i + 1] < -0.44) {
          const angle = Math.random() * Math.PI * 2;
          const rad = Math.random() * 0.03;
          pos[i] = Math.cos(angle) * rad;
          pos[i + 1] = -Math.random() * 0.05;
          pos[i + 2] = Math.sin(angle) * rad;
        } else {
          // Fan outward as mist drops toward platen
          pos[i] *= 1 + dt * 2.8;
          pos[i + 2] *= 1 + dt * 2.8;
        }
      }
      this.sprayMistPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Dryer animations
    if (this.state.dryerMode === "hairdryer") {
      this.handDryer.position.x = Math.sin(t * 5) * 0.35;
      this.dryerHeatLight.intensity = 3.5;
    } else {
      this.dryerHeatLight.intensity = 0;
    }

    if (this.state.dryerMode === "conveyor") {
      // Glide garment smoothly into the blue tunnel and out the other side
      this.conveyorGarment.position.z = 1.15 - this.state.dryerProgress * 2.35;
    }

    if (this.state.dryerMode === "flash") {
      this.flashHeatLight.intensity = 5.5;
      this.flashHeaterCoilMat.emissiveIntensity = 1.6 + Math.sin(t * 8) * 0.25;
    } else {
      this.flashHeatLight.intensity = 0;
      this.flashHeaterCoilMat.emissiveIntensity = 0.05;
    }

    if (this.showcaseGroup.visible) {
      this.showcaseDisplay.rotation.y += dt * 0.7;
    }

    this.renderer.render(this.scene, this.camera);
  }
}
