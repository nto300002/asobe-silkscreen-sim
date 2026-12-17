import * as THREE from "three";

/**
 * 3D Collection Runway / Turntable Viewer
 * - Apparel (tshirt / apron): 3D human model wears the printed garment and rotates smoothly.
 * - Bag (tote): 3D human model stands holding the printed tote bag and rotates smoothly.
 */
export class CollectionModelViewer {
  constructor(canvas) {
    this.canvas = canvas;
    this.active = false;
    this.autoSpin = true;
    this.dragging = false;
    this.lastX = 0;
    this.rafId = null;
    this.lastTime = 0;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f1422);

    this.camera = new THREE.PerspectiveCamera(34, 16 / 10, 0.1, 30);
    this.zoomDist = 1.45;
    this.targetZoom = 1.45;
    this.minZoom = 0.85;
    this.maxZoom = 3.85;
    this.focusPos = new THREE.Vector3(0, 1.33, 0);
    this.fullBodyPos = new THREE.Vector3(0, 1.12, 0);
    this.camera.position.set(0, 1.36, this.zoomDist);
    this.camera.lookAt(this.focusPos);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    // Studio runway lighting
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.95);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.35);
    keyLight.position.set(2.4, 4.2, 3.2);
    keyLight.castShadow = true;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.75);
    rimLight.position.set(-2.6, 2.8, -2.4);
    this.scene.add(rimLight);

    const fillLight = new THREE.PointLight(0xfde68a, 0.65, 8);
    fillLight.position.set(-1.5, 1.6, 2.5);
    this.scene.add(fillLight);

    this.turntable = new THREE.Group();
    this.scene.add(this.turntable);

    this._buildPedestal();
    this._buildHumanAndOutfits();
    this._bindPointerDrag();
  }

  _buildPedestal() {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.05, 0.12, 48),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.5 })
    );
    base.position.y = 0.06;
    base.receiveShadow = true;
    this.turntable.add(base);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.96, 0.018, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.125;
    this.turntable.add(ring);
  }

  _buildHumanAndOutfits() {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.62 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1b24, roughness: 0.72 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.85 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
    const innerShirtMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });

    this.garmentBaseMat = new THREE.MeshStandardMaterial({ color: 0xf3ece0, roughness: 0.85 });
    this.printCanvas = document.createElement("canvas");
    this.printCanvas.width = 512;
    this.printCanvas.height = 512;
    this.printTexture = new THREE.CanvasTexture(this.printCanvas);
    this.printTexture.colorSpace = THREE.SRGBColorSpace;
    this.printMat = new THREE.MeshStandardMaterial({
      map: this.printTexture,
      roughness: 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    const human = new THREE.Group();
    human.position.y = 0.12;
    this.turntable.add(human);

    // Head + hair + neck
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 24, 20), skinMat);
    head.position.set(0, 1.72, 0);
    head.scale.set(0.92, 1.05, 0.96);
    human.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.152, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hair.position.set(0, 1.75, -0.015);
    hair.rotation.x = -0.18;
    human.add(hair);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.11, 16), skinMat);
    neck.position.set(0, 1.56, 0);
    human.add(neck);

    // Neutral torso core (visible under apron or when holding tote)
    this.innerTorso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.22), innerShirtMat);
    this.innerTorso.position.set(0, 1.24, 0);
    human.add(this.innerTorso);

    // Hips & Legs
    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.18, 0.22), pantsMat);
    hips.position.set(0, 0.89, 0);
    human.add(hips);

    for (const sx of [-0.11, 0.11]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.78, 16), pantsMat);
      leg.position.set(sx, 0.44, 0);
      human.add(leg);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.22), shoeMat);
      shoe.position.set(sx, 0.038, 0.04);
      human.add(shoe);
    }

    // Left Arm (relaxed standing pose)
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.27, 1.46, 0);
    const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.34, 14), skinMat);
    lUpper.position.set(-0.02, -0.17, 0);
    lUpper.rotation.z = -0.1;
    const lLower = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.3, 14), skinMat);
    lLower.position.set(-0.05, -0.45, 0.03);
    lLower.rotation.x = -0.12;
    const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), skinMat);
    lHand.position.set(-0.05, -0.61, 0.05);
    this.leftArm.add(lUpper, lLower, lHand);
    human.add(this.leftArm);

    // Right Arm (pivots slightly outward when holding tote bag!)
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.27, 1.46, 0);
    const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.34, 14), skinMat);
    rUpper.position.set(0.02, -0.17, 0);
    rUpper.rotation.z = 0.1;
    const rLower = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.3, 14), skinMat);
    rLower.position.set(0.05, -0.45, 0.04);
    rLower.rotation.x = -0.15;
    const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), skinMat);
    rHand.position.set(0.05, -0.61, 0.06);
    this.rightArm.add(rUpper, rLower, rHand);
    human.add(this.rightArm);

    // Inner casual sleeves (for apron & tote mode)
    this.innerSleevesGroup = new THREE.Group();
    for (const sx of [-0.27, 0.27]) {
      const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.058, 0.22, 14), innerShirtMat);
      sl.position.set(sx + (sx < 0 ? -0.01 : 0.01), 1.38, 0);
      sl.rotation.z = sx < 0 ? -0.15 : 0.15;
      this.innerSleevesGroup.add(sl);
    }
    human.add(this.innerSleevesGroup);

    // === 1) REALISTIC CREW-NECK T-SHIRT OUTFIT ===
    this.tshirtGroup = new THREE.Group();
    // Sculpted rounded torso (tapered chest-to-waist + smooth shoulder cap)
    const teeTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.215, 0.6, 24), this.garmentBaseMat);
    teeTorso.scale.set(1.06, 1, 0.58);
    teeTorso.position.set(0, 1.23, 0);
    const teeShoulderBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.34, 10, 16), this.garmentBaseMat);
    teeShoulderBar.rotation.z = Math.PI / 2;
    teeShoulderBar.scale.set(1, 1, 0.72);
    teeShoulderBar.position.set(0, 1.465, 0);
    const teeCollar = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.019, 12, 28), this.garmentBaseMat);
    teeCollar.rotation.x = Math.PI / 2 + 0.14;
    teeCollar.position.set(0, 1.545, 0.014);
    const teeInnerNeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.076, 0.04, 18),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.95 })
    );
    teeInnerNeck.position.set(0, 1.53, 0);
    const teeNeckTag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.036, 0.042),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    teeNeckTag.position.set(0, 1.522, -0.068);
    const teeSleeveL = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.072, 0.25, 18), this.garmentBaseMat);
    teeSleeveL.position.set(-0.295, 1.385, 0);
    teeSleeveL.rotation.z = -0.26;
    const teeSleeveR = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.072, 0.25, 18), this.garmentBaseMat);
    teeSleeveR.position.set(0.295, 1.385, 0);
    teeSleeveR.rotation.z = 0.26;
    const teeHemRing = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.01, 8, 28), this.garmentBaseMat);
    teeHemRing.rotation.x = Math.PI / 2;
    teeHemRing.scale.set(1.06, 0.58, 1);
    teeHemRing.position.set(0, 0.935, 0);
    const teePrint = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.36), this.printMat);
    teePrint.position.set(0, 1.24, 0.132);
    this.tshirtGroup.add(
      teeTorso,
      teeShoulderBar,
      teeCollar,
      teeInnerNeck,
      teeNeckTag,
      teeSleeveL,
      teeSleeveR,
      teeHemRing,
      teePrint
    );
    human.add(this.tshirtGroup);

    // === 2) APRON OUTFIT ===
    this.apronGroup = new THREE.Group();
    const apronBib = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.024), this.garmentBaseMat);
    apronBib.position.set(0, 1.22, 0.125);
    const apronSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.024), this.garmentBaseMat);
    apronSkirt.position.set(0, 0.81, 0.125);
    const apronNeck = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.012, 8, 22, Math.PI), this.garmentBaseMat);
    apronNeck.position.set(0, 1.43, 0.06);
    apronNeck.rotation.x = 0.55;
    const apronWaist = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 0.25), this.garmentBaseMat);
    apronWaist.position.set(0, 1.01, 0.01);
    const apronPrint = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.34), this.printMat);
    apronPrint.position.set(0, 1.2, 0.14);
    this.apronGroup.add(apronBib, apronSkirt, apronNeck, apronWaist, apronPrint);
    human.add(this.apronGroup);

    // === 3) TOTE BAG (HELD IN MODEL'S RIGHT HAND) ===
    this.toteGroup = new THREE.Group();
    this.toteGroup.position.set(0.42, 0.62, 0.12);
    const bagBody = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.13), this.garmentBaseMat);
    const bagPrintFront = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.34), this.printMat);
    bagPrintFront.position.set(0, -0.01, 0.068);
    const bagPrintBack = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.34), this.printMat);
    bagPrintBack.position.set(0, -0.01, -0.068);
    bagPrintBack.rotation.y = Math.PI;
    const handleF = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.014, 8, 20, Math.PI), this.garmentBaseMat);
    handleF.position.set(0, 0.21, 0.045);
    const handleB = handleF.clone();
    handleB.position.z = -0.045;
    this.toteGroup.add(bagBody, bagPrintFront, bagPrintBack, handleF, handleB);
    human.add(this.toteGroup);
  }

  _bindPointerDrag() {
    this._onPointerDown = (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      this.canvas.style.cursor = "grabbing";
    };
    this._onPointerMove = (e) => {
      if (!this.dragging || !this.active) return;
      const dx = e.clientX - this.lastX;
      this.lastX = e.clientX;
      this.turntable.rotation.y += dx * 0.012;
    };
    this._onPointerUp = () => {
      if (!this.dragging) return;
      this.dragging = false;
      this.canvas.style.cursor = "grab";
    };
    this._onWheel = (e) => {
      if (!this.active) return;
      e.preventDefault();
      this.adjustZoom(e.deltaY * 0.0028);
    };
    this.canvas.addEventListener("pointerdown", this._onPointerDown);
    window.addEventListener("pointermove", this._onPointerMove);
    window.addEventListener("pointerup", this._onPointerUp);
    this.canvas.addEventListener("wheel", this._onWheel, { passive: false });
  }

  dispose() {
    this.setActive(false);
    this.canvas.removeEventListener("pointerdown", this._onPointerDown);
    window.removeEventListener("pointermove", this._onPointerMove);
    window.removeEventListener("pointerup", this._onPointerUp);
    this.canvas.removeEventListener("wheel", this._onWheel);
    this.scene.traverse((obj) => {
      if (obj.geometry?.dispose) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m?.dispose?.());
      }
    });
    this.printTexture?.dispose?.();
    this.renderer?.dispose?.();
  }

  adjustZoom(delta) {
    this.targetZoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.targetZoom + delta));
  }

  setZoom(dist) {
    this.targetZoom = Math.max(this.minZoom, Math.min(this.maxZoom, dist));
  }

  _updateCameraZoom(dt) {
    this.zoomDist += (this.targetZoom - this.zoomDist) * Math.min(1, dt * 10);
    // Blend look target from close-up chest/bag focus to full-body center as user zooms out
    const tOut = Math.max(0, Math.min(1, (this.zoomDist - 1.45) / (this.maxZoom - 1.45)));
    const tx = THREE.MathUtils.lerp(this.focusPos.x, this.fullBodyPos.x, tOut);
    const ty = THREE.MathUtils.lerp(this.focusPos.y, this.fullBodyPos.y, tOut);
    const camY = ty + 0.05 + tOut * 0.22;
    this.camera.position.set(tx, camY, this.zoomDist);
    this.camera.lookAt(tx, ty, 0);
  }

  showItem(item) {
    if (!item) return;
    const bodyType = item.bodyType || "tshirt";
    const bodyColor = item.bodyColor || "#f3ece0";
    this.garmentBaseMat.color.set(bodyColor);

    this.tshirtGroup.visible = bodyType === "tshirt";
    this.apronGroup.visible = bodyType === "apron";
    this.toteGroup.visible = bodyType === "tote";
    this.innerTorso.visible = bodyType !== "tshirt";
    this.innerSleevesGroup.visible = bodyType !== "tshirt";

    // Adjust right arm pose naturally when holding the tote bag
    this.rightArm.rotation.z = bodyType === "tote" ? 0.16 : 0;
    this.rightArm.rotation.x = bodyType === "tote" ? -0.14 : 0;

    // Draw saved thumbnail onto the 3D print texture
    const ctx = this.printCanvas.getContext("2d");
    ctx.fillStyle = bodyColor;
    ctx.fillRect(0, 0, 512, 512);
    this.printTexture.needsUpdate = true;

    if (item.thumb) {
      const img = new Image();
      img.onload = () => {
        ctx.fillStyle = bodyColor;
        ctx.fillRect(0, 0, 512, 512);
        ctx.drawImage(img, 0, 0, 512, 512);
        this.printTexture.needsUpdate = true;
      };
      img.src = item.thumb;
    }

    this.turntable.rotation.y = bodyType === "tote" ? -0.25 : 0;
    // Default view: zoomed-in chest close-up for apparel, bag close-up for tote!
    if (bodyType === "tote") {
      this.focusPos.set(0.28, 0.78, 0);
      this.targetZoom = 1.48;
      this.zoomDist = 1.48;
    } else {
      this.focusPos.set(0, 1.34, 0);
      this.targetZoom = 1.42;
      this.zoomDist = 1.42;
    }
    this._updateCameraZoom(1);
    this._resize();
  }

  setAutoSpin(on) {
    this.autoSpin = Boolean(on);
  }

  _resize() {
    const w = Math.max(240, this.canvas.clientWidth || 560);
    const h = Math.max(220, this.canvas.clientHeight || 320);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setActive(active) {
    this.active = Boolean(active);
    if (this.active) {
      this._resize();
      this.lastTime = performance.now();
      if (!this.rafId) {
        const tick = (now) => {
          if (!this.active) {
            this.rafId = null;
            return;
          }
          const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
          this.lastTime = now;
          if (this.autoSpin && !this.dragging) {
            this.turntable.rotation.y += dt * 0.85;
          }
          this._updateCameraZoom(dt);
          this.renderer.render(this.scene, this.camera);
          this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
      }
    } else if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
