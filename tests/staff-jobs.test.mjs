import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {
  computeSecPerSheet,
  computeTwoStrokeSqueegeeNormY,
  resolvePhaseFromSheetRatio,
  delegateLotToStaffLine,
  advanceStaffPrintJob,
  createActiveStaffJob,
  tickActiveStaffJob,
  getBusyStaffMap,
} from "../public/js/staffJobs.js";
import { createDefaultEconomy, STAFF_ROLES, getStaffDisplayName } from "../public/js/economy.js";

test("Spec-DSL delegateLotToStaffLine: Lv.1 = 300s/sheet, frees player for parallel order, rejects busy/incomplete", () => {
  const ok = delegateLotToStaffLine({
    orderId: "order-coffee",
    lotSize: 30,
    masterCopiesDone: 2,
    targetStudioId: "B",
    staffId: "pack_staff",
    staffLevel: 1,
    studioBusy: false,
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.delegated, true);
  assert.equal(ok.playerCanAcceptAnotherOrder, true);
  assert.equal(ok.secPerSheet, 300);
  assert.equal(ok.initialPhase, "SET_GARMENT");

  const busy = delegateLotToStaffLine({
    orderId: "order-band",
    lotSize: 30,
    masterCopiesDone: 2,
    targetStudioId: "B",
    staffLevel: 2,
    studioBusy: true,
  });
  assert.equal(busy.ok, false);
  assert.equal(busy.error, "STAFF_LINE_BUSY");

  const inc = delegateLotToStaffLine({ masterCopiesDone: 1, studioBusy: false });
  assert.equal(inc.ok, false);
  assert.equal(inc.error, "MASTER_COPIES_INCOMPLETE");
});

test("Spec-DSL advanceStaffPrintJob: steps through all 6 physical phases including SQUEEGEE_PULL (0->1) and DRY_CURE", () => {
  const secPerSheet = computeSecPerSheet(3); // 75s
  assert.ok(secPerSheet >= 60 && secPerSheet <= 90);

  const phArmDown = resolvePhaseFromSheetRatio(0.17);
  assert.equal(phArmDown.phase, "ARM_DOWN");
  assert.equal(phArmDown.armDown, true);
  assert.equal(phArmDown.inkPlaced, false);

  const phInk = resolvePhaseFromSheetRatio(0.25);
  assert.equal(phInk.phase, "PLACE_INK");
  assert.equal(phInk.armDown, true);
  assert.equal(phInk.inkPlaced, true);

  const phSq1 = resolvePhaseFromSheetRatio(0.38); // 1st stroke mid-pull
  assert.equal(phSq1.phase, "SQUEEGEE_PULL");
  assert.equal(phSq1.armDown, true);
  assert.ok(phSq1.squeegeeNormY > 0.3 && phSq1.squeegeeNormY < 0.8);
  assert.ok(computeTwoStrokeSqueegeeNormY(0.19) > 0.45); // 1st stroke
  assert.ok(computeTwoStrokeSqueegeeNormY(0.45) < 0.6); // quick return to top
  assert.ok(computeTwoStrokeSqueegeeNormY(0.71) > 0.45); // 2nd stroke

  const phDry = resolvePhaseFromSheetRatio(0.8);
  assert.equal(phDry.phase, "DRY_CURE");
  assert.equal(phDry.flashDryerActive, true);

  const adv = advanceStaffPrintJob({
    staffLevel: 3,
    secPerSheet: 60,
    completedSheets: 2,
    totalSheets: 10,
    phase: "SET_GARMENT",
    phaseElapsedSec: 0,
    deltaSec: 60 * 8,
    lineState: "AUTO_RUNNING",
  });
  assert.equal(adv.ok, true);
  assert.equal(adv.completedSheets, 10);
  assert.equal(adv.lineState, "COMPLETED");
});

test("Offline browser-closed progression: Lv.1 halts at trouble checkpoint, Lv.3 completes full lot offline", () => {
  const ecoLv1 = createDefaultEconomy();
  ecoLv1.scaleLevel = 2;
  ecoLv1.staff[0] = { ...ecoLv1.staff[0], hired: true, level: 1 };
  const t0 = 1_700_000_000_000;
  const jobLv1 = createActiveStaffJob({
    order: { id: "order-coffee", title: "テスト", budget: 32000 },
    lotSize: 30,
    studioId: "B",
    eco: ecoLv1,
    nowMs: t0,
  });
  // Simulate closing browser for 3 hours (10,800s) -> Lv.1 must halt at troubleSheet!
  const afterOfflineLv1 = tickActiveStaffJob(jobLv1, t0 + 10_800 * 1000, { rng: () => 0.1 });
  assert.equal(afterOfflineLv1.lineState, "HALTED_TROUBLE");
  assert.equal(afterOfflineLv1.completedSheets, jobLv1.troubleSheet);

  // Now simulate Lv.3 Ace closing browser for 2 hours -> auto-recovers and finishes 30/30!
  const ecoLv3 = createDefaultEconomy();
  ecoLv3.scaleLevel = 2;
  ecoLv3.staff[0] = { ...ecoLv3.staff[0], hired: true, level: 3 };
  const jobLv3 = createActiveStaffJob({
    order: { id: "order-coffee", title: "テスト", budget: 32000 },
    lotSize: 30,
    studioId: "B",
    eco: ecoLv3,
    nowMs: t0,
  });
  const afterOfflineLv3 = tickActiveStaffJob(jobLv3, t0 + 7_200 * 1000, { rng: () => 0.9 });
  assert.equal(afterOfflineLv3.lineState, "COMPLETED");
  assert.equal(afterOfflineLv3.completedSheets, 30);
});

test("Assigned staff count (1..3) scales print speed and persists on ActiveStaffJob", () => {
  const s1 = computeSecPerSheet(2, { assignedStaffCount: 1 });
  const s2 = computeSecPerSheet(2, { assignedStaffCount: 2 });
  const s3 = computeSecPerSheet(2, { assignedStaffCount: 3 });
  assert.ok(s2 < s1, `2 staff (${s2}s) should be faster than 1 staff (${s1}s)`);
  assert.ok(s3 < s2, `3 staff (${s3}s) should be faster than 2 staff (${s2}s)`);

  const eco = createDefaultEconomy();
  eco.scaleLevel = 3;
  eco.staff[0] = { ...eco.staff[0], hired: true, level: 2 };
  eco.staff[1] = { ...eco.staff[1], hired: true, level: 2 };
  const job = createActiveStaffJob({
    order: { id: "order-coffee", title: "テスト", budget: 32000 },
    lotSize: 30,
    studioId: "B",
    assignedStaffCount: 2,
    eco,
  });
  assert.equal(job.assignedStaffCount, 2);
  assert.equal(job.secPerSheet, s2);
});

test("Individual staff names and busy-staff exclusivity prevent double assignment", () => {
  for (const role of STAFF_ROLES) {
    assert.ok(role.personName && role.personName.length >= 2, `Missing personName for ${role.id}`);
    assert.equal(getStaffDisplayName(role.id), role.personName);
  }

  const eco = createDefaultEconomy();
  eco.scaleLevel = 3;
  eco.staff[0] = { ...eco.staff[0], hired: true, level: 2 };
  eco.staff[1] = { ...eco.staff[1], hired: true, level: 1 };

  const job1 = createActiveStaffJob({
    order: { id: "order-coffee", title: "案件A", budget: 32000 },
    lotSize: 30,
    studioId: "B",
    assignedStaffCount: 1,
    eco,
  });
  assert.deepEqual(job1.assignedStaffIds, ["pack_staff"]);

  const busyMap = getBusyStaffMap([job1]);
  assert.equal(busyMap.has("pack_staff"), true);
  assert.equal(busyMap.has("plate_staff"), false);

  // Second job must NOT assign pack_staff (busy); it assigns idle plate_staff!
  const job2 = createActiveStaffJob({
    order: { id: "order-band", title: "案件B", budget: 45000 },
    lotSize: 30,
    studioId: "C",
    assignedStaffCount: 1,
    busyStaffIds: Array.from(busyMap.keys()),
    eco,
  });
  assert.deepEqual(job2.assignedStaffIds, ["plate_staff"]);
  assert.equal(job2.staffId, "plate_staff");
});

test("Studio staff roaming & spectate poses never penetrate platens or studio obstacles", () => {
  const staffSrc = fs.readFileSync(
    path.resolve("public/js/scene/studioStaff.js"),
    "utf8"
  );
  const stripped = staffSrc
    .replace(/^\s*import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "")
    .replace(/\bexport\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/g, "");

  class Vec3 {
    constructor(x = 0, y = 0, z = 0) {
      this.x = x;
      this.y = y;
      this.z = z;
    }
    set(x, y, z) {
      this.x = x;
      this.y = y;
      this.z = z;
      return this;
    }
    copy(v) {
      this.x = v.x;
      this.y = v.y;
      this.z = v.z;
      return this;
    }
  }
  class Obj3D {
    constructor() {
      this.position = new Vec3();
      this.rotation = { x: 0, y: 0, z: 0, order: "XYZ", set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
      this.scale = new Vec3(1, 1, 1);
      this.children = [];
      this.visible = true;
      this.userData = {};
    }
    add(...items) {
      this.children.push(...items);
      return this;
    }
    clone() {
      return new Obj3D();
    }
  }
  const THREE = {
    Group: Obj3D,
    Mesh: class extends Obj3D {
      constructor(g, m) {
        super();
        this.geometry = g;
        this.material = m;
      }
    },
    MeshStandardMaterial: class {
      constructor(opts = {}) {
        Object.assign(this, opts);
      }
    },
    MeshBasicMaterial: class {
      constructor(opts = {}) {
        Object.assign(this, opts);
      }
    },
    BoxGeometry: class {},
    CylinderGeometry: class {},
    SphereGeometry: class {},
    CapsuleGeometry: class {},
    ConeGeometry: class {},
    TorusGeometry: class {},
    RingGeometry: class {},
    PlaneGeometry: class {},
    Vector2: class { constructor(x = 0, y = 0) { this.x = x; this.y = y; } },
    LatheGeometry: class {},
    DoubleSide: 2,
  };

  const sandbox = { THREE, Math, Object, Array, Number, Boolean, String, console };
  vm.runInNewContext(
    stripped +
      "\nthis.__exports = { STUDIO_OBSTACLES, STAFF_BODY_RADIUS, resolveStaffObstacleCollision, buildStudioStaffAvatars, applyStudioStaffVisibility, updateStudioStaffAnimation, applyStaffSpectatePose };",
    sandbox
  );
  const {
    STUDIO_OBSTACLES,
    STAFF_BODY_RADIUS,
    resolveStaffObstacleCollision,
    buildStudioStaffAvatars,
    applyStudioStaffVisibility,
    updateStudioStaffAnimation,
    applyStaffSpectatePose,
  } = sandbox.__exports;

  // 1) Direct collision push-out from inside the front platen
  const pushed = resolveStaffObstacleCollision(2.4, 2.4, STAFF_BODY_RADIUS);
  assert.equal(pushed.collided, true);
  const stillInside = resolveStaffObstacleCollision(pushed.x, pushed.z, STAFF_BODY_RADIUS - 0.005);
  assert.equal(stillInside.collided, false);

  // 2) Build all 3 staff avatars and simulate 200 seconds of roaming
  const fakeScene = new Obj3D();
  const rig = buildStudioStaffAvatars(fakeScene);
  applyStudioStaffVisibility(
    rig,
    [
      { id: "pack_staff", hired: true, level: 1 },
      { id: "plate_staff", hired: true, level: 2 },
      { id: "print_assist", hired: true, level: 3 },
    ],
    []
  );

  for (let step = 0; step <= 2000; step++) {
    const t = step * 0.1;
    updateStudioStaffAnimation(rig, t);
    for (const [id, av] of Object.entries(rig.avatars)) {
      for (const obs of STUDIO_OBSTACLES) {
        const cx = Math.max(obs.minX, Math.min(av.root.position.x, obs.maxX));
        const cz = Math.max(obs.minZ, Math.min(av.root.position.z, obs.maxZ));
        const dist = Math.hypot(av.root.position.x - cx, av.root.position.z - cz);
        assert.ok(
          dist >= STAFF_BODY_RADIUS - 0.02,
          `Staff ${id} clipped obstacle ${obs.id} at t=${t.toFixed(1)}s: pos=(${av.root.position.x.toFixed(2)}, ${av.root.position.z.toFixed(2)}), dist=${dist.toFixed(3)}`
        );
      }
    }
  }

  // 3) Verify spectate working poses stay clear of front platen & ink table across all phases
  const phases = ["SET_GARMENT", "PLACE_INK", "ARM_DOWN", "SQUEEGEE_PULL", "ARM_UP", "DRY_CURE"];
  const pressObstacles = STUDIO_OBSTACLES.filter(
    (o) => o.id === "press_front_platen" || o.id === "press_lr_platens" || o.id === "ink_side_table"
  );
  for (const phase of phases) {
    for (let i = 0; i <= 20; i++) {
      const p = i / 20;
      applyStaffSpectatePose(rig, { staffId: "pack_staff", phase, phaseProgress: p, squeegeeNormY: p });
      const av = rig.avatars.pack_staff;
      for (const obs of pressObstacles) {
        const cx = Math.max(obs.minX, Math.min(av.root.position.x, obs.maxX));
        const cz = Math.max(obs.minZ, Math.min(av.root.position.z, obs.maxZ));
        const dist = Math.hypot(av.root.position.x - cx, av.root.position.z - cz);
        assert.ok(
          dist >= 0.28,
          `Spectate staff clipped ${obs.id} in ${phase} p=${p}: pos=(${av.root.position.x.toFixed(2)}, ${av.root.position.z.toFixed(2)}), dist=${dist.toFixed(3)}`
        );
      }
    }
  }
});
