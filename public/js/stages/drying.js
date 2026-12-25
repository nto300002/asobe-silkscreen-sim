/**
 * STEP 6-6: Drying & Curing Stage Controller (extracted from app.js)
 * Handles Hair Dryer, Heat Gun, Conveyor (2-speed), Stand Flash Dryer, and Clamshell Heat Press.
 */
import {
  DRYER_TYPES,
  OIL_THICKNESS_OPTIONS,
  getAvailableDryers,
  getRecommendedOilThickness,
  getActiveCuringStep,
  hasNextCuringStepInPass,
  getRecommendedDryerIds,
  getRecommendedDryerReason,
  evaluateCuringResult,
  isHandheldDryer,
} from "../curingRules.js";
import {
  startDryerLoopSfx,
  stopDryerLoopSfx,
  playConveyorSwitchSfx,
  syncConveyorMachineSfx,
  playHeatPressClampSfx,
  playHeatPressReleaseSfx,
} from "../audio.js";

export function renderDryingStage(deps) {
  const {
    game,
    studio,
    panel,
    ART_SIZE,
    devTestActive,
    getInkDensityProfile,
    getCoatPassTag,
    getTotalCoatPasses,
    setHint,
    stopDryerTimer,
    clearStageReady,
    notifyStageReady,
    playReadyPing,
    playStepClearEffect,
    updateToolSwitchBar,
    updateMiniStatus,
    resetSqueegeeGarmentState,
    drawPrintSubstep,
    setHandlers,
  } = deps;
  const o = game.order;
  studio.setScreenArmDown(false);
  const allowTryAll = devTestActive || game.tutorialMode;
  const inkProf = getInkDensityProfile();
  const allowedDryers = getAvailableDryers(o);
  const curPass = game.printCoatPass || 1;
  const curStepIdx = game.curingStepIndex || 0;
  const activeCuringStep = getActiveCuringStep(o, curPass, curStepIdx);
  const hasNextStepInPass = hasNextCuringStepInPass(o, curPass, curStepIdx);
  const oilThickOpt =
    OIL_THICKNESS_OPTIONS.find((x) => x.id === game.oilInkThickness) || getRecommendedOilThickness(o);
  const optimalDryerIds = getRecommendedDryerIds(o, game.oilInkThickness, curPass, curStepIdx);
  setHint("乾燥機をクリックするとカメラが移動します！仕様に合う機材を選んで乾燥しよう");

  const validIds = new Set(allowedDryers.map((d) => d.id));
  const autoRemembered = Boolean(
    !game.selectedDryerId &&
      game.lastUsedDryerId &&
      validIds.has(game.lastUsedDryerId) &&
      curPass >= 2 &&
      curStepIdx === 0
  );
  if (!game.selectedDryerId || !validIds.has(game.selectedDryerId)) {
    game.selectedDryerId =
      autoRemembered
        ? game.lastUsedDryerId
        : curStepIdx > 0 && validIds.has(optimalDryerIds[0])
          ? optimalDryerIds[0]
          : allowedDryers[0].id;
  }
  const rememberedDryerObj = autoRemembered ? allowedDryers.find((d) => d.id === game.selectedDryerId) : null;

  let flashPositioned = false;
  let flashTimerSec = inkProf.recommendedSec === 10 ? 15 : 10;
  let convPower = false;
  let convBelt = false;
  let convHeat = false;
  let hpPlaced = false;
  let running = false;
  game.dryRunning = false;

  studio.setStation(`dry_${game.selectedDryerId}`);
  studio.setFlashOverPlaten(false);
  studio.setConveyorSwitches({ power: false, belt: false, heat: false });
  studio.setHeatPressState({ garmentPlaced: false, closed: false, pressing: false, steam: false });

  const coatTag = getCoatPassTag();
  const hasNextCoatPass = curPass < getTotalCoatPasses();
  const shortDryerMeta = {
    hairdryer: { title: "ドライヤー", tag: "水性専用" },
    heatgun: { title: "ヒートガン", tag: "薄塗り・スポット" },
    conveyor: { title: "コンベア乾燥機", tag: "標準・本乾燥" },
    flash: { title: "フラッシュ乾燥機", tag: "厚塗り・仮乾燥" },
    heatpress: { title: "ヒートプレス機", tag: "熱圧着仕上げ" },
  };
  const recNames = optimalDryerIds
    .map((id) => shortDryerMeta[id]?.title || DRYER_TYPES.find((d) => d.id === id)?.name || id)
    .join(" / ");
  const recReason = getRecommendedDryerReason({
    order: o,
    oilThicknessId: game.oilInkThickness,
    pass: curPass,
    stepIndex: curStepIdx,
  });
  const showDryerRec = !game.artisanMode;
  const goalSummary = activeCuringStep?.label ? activeCuringStep.label : `推奨：${recNames}`;

  panel.innerHTML = `
    <div class="panel-eyebrow">STEP 6 / 8 • 印刷⑥ 乾燥 ${coatTag}</div>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
      <h2 style="margin:0;">乾燥機を選ぼう</h2>
      <button class="gm-help-btn" id="btn-dry-help" type="button" title="詳しい乾燥ガイドを表示" style="flex-shrink:0;">？</button>
    </div>

    <!-- Minimal at-a-glance summary strip -->
    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 10px;border-radius:10px;background:rgba(15,23,42,0.65);border:1px solid rgba(148,163,184,0.22);font-size:12px;">
      <span style="padding:2px 8px;border-radius:999px;background:rgba(56,189,248,0.16);color:#bae6fd;font-weight:700;">${o.inkTypeLabel}</span>
      <span style="padding:2px 8px;border-radius:999px;background:rgba(251,191,36,0.16);color:#fde68a;font-weight:700;">${o.inkType === "oil" ? oilThickOpt.label : o.thicknessLabel}</span>
      <span style="color:#86efac;font-weight:700;margin-left:auto;">🎯 ${goalSummary}</span>
      ${game.flashPreCured ? `<span style="width:100%;font-size:11px;color:#86efac;">✓ 仮乾燥済み（ヒートプレス仕上げ可）</span>` : ""}
      ${rememberedDryerObj ? `<span style="width:100%;font-size:11px;color:#86efac;">✓ 1回目と同じ「${shortDryerMeta[rememberedDryerObj.id]?.title || rememberedDryerObj.name}」を選択中</span>` : ""}
    </div>

    ${
      showDryerRec
        ? `
      <!-- Recommended Dryer & Reason Card (Hidden in Artisan Mode) -->
      <div style="padding:9px 11px;border-radius:10px;background:rgba(22,163,74,0.14);border:1px solid rgba(74,222,128,0.48);font-size:11.5px;line-height:1.5;">
        <div style="font-weight:800;color:#86efac;margin-bottom:2px;">💡 おすすめ乾燥機：${recNames}</div>
        <div style="color:#dcfce7;">${recReason}</div>
      </div>
    `
        : ""
    }

    <!-- Detailed guide hidden behind the '?' help button -->
    <div class="card-box hidden" id="dry-help-box" style="font-size:11.5px;line-height:1.55;color:#cbd5e1;border-color:rgba(251,191,36,0.5);">
      <div style="font-weight:800;color:#fde047;margin-bottom:4px;">📖 詳しい乾燥ガイド</div>
      <div>生地：<strong>${o.thicknessLabel}</strong> ／ インク：<strong>${o.inkTypeLabel}</strong></div>
      ${
        o.inkType === "oil"
          ? `<div style="margin-top:4px;">使い分け目安：薄塗り→<strong>ヒートガン</strong> ／ 標準・発泡本乾燥→<strong>コンベア</strong> ／ 厚塗り・仮乾燥→<strong>フラッシュ</strong> ／ 高耐久仕上げ→<strong>仮乾燥後にヒートプレス</strong></div>`
          : `<div style="margin-top:4px;color:#7dd3fc;">水性インクはドライヤーで乾燥させます。</div>`
      }
      <div style="margin-top:6px;display:flex;flex-direction:column;gap:3px;color:#94a3b8;">
        ${allowedDryers.map((d) => `<div>・<strong style="color:#e2e8f0;">${d.name}</strong>：${d.desc}</div>`).join("")}
      </div>
      ${hasNextStepInPass ? `<div style="margin-top:5px;color:#fde68a;">※ 仮乾燥の完了後、続けてヒートプレス本仕上げへ進みます。</div>` : ""}
      ${!hasNextStepInPass && hasNextCoatPass ? `<div style="margin-top:5px;color:#fde68a;">※ 1回目の仮乾燥が完了したら、2回目の重ね刷りへ進みます。</div>` : ""}
      ${allowTryAll ? `<div style="margin-top:5px;color:#c4b5fd;">🧪 テスト/チュートリアル中：全機種の挙動を自由に確認できます。</div>` : ""}
    </div>

    <div class="card-box" id="dryer-choices" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 8px;padding:${showDryerRec ? "22px 8px 8px" : "8px"};"></div>

    <!-- Conveyor 3-Switch + 2-Speed Preset Panel -->
    <div class="card-box hidden" id="conv-switch-box">
      <div class="meter-label"><span>ベルト速度・温度プリセット</span><strong id="conv-speed-lbl">${game.conveyorSpeed === "slow" ? "低速・高熱 165℃" : "標準 160℃"}</strong></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;">
        <button class="btn ${game.conveyorSpeed !== "slow" ? "btn-uv" : "btn-ghost"} btn-sm" id="btn-conv-spd-std" type="button">標準 160℃（通常向け）</button>
        <button class="btn ${game.conveyorSpeed === "slow" ? "btn-uv" : "btn-ghost"} btn-sm" id="btn-conv-spd-slow" type="button">低速 165℃（厚塗り・発泡）</button>
      </div>
      <div class="meter-label"><span>側面スイッチ（①中央の主電源 → ②両脇を順不同）</span></div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
        <button class="btn btn-ghost btn-sm" id="btn-sw-belt" type="button" disabled>左: コンベア</button>
        <button class="btn btn-primary btn-sm" id="btn-sw-power" type="button">中: 主電源</button>
        <button class="btn btn-ghost btn-sm" id="btn-sw-heat" type="button" disabled>右: 乾燥</button>
      </div>
    </div>

    <!-- Heat Press Place Garment + Release Paper Step -->
    <button class="btn btn-uv btn-full hidden" id="btn-hp-place">① 赤シリコンパッド上に生地＆剥離紙をセットする</button>

    <button class="btn btn-uv btn-full hidden" id="btn-move-flash">① 金属ハンドルを引いてプラテンの真上へ移動する</button>

    <!-- Stand Flash Dryer Timer Setting Step (based on ink density!) -->
    <div class="card-box hidden" id="flash-timer-box">
      <div class="meter-label">
        <span>② インクの濃さに合わせてタイマー設定</span>
        <strong id="flash-timer-readout">${flashTimerSec}秒</strong>
      </div>
      <div style="display:flex;align-items:center;gap:8px;font-size:11px;color:#cbd5e1;margin-bottom:8px;">
        <span style="width:14px;height:14px;border-radius:50%;background:${inkProf.hex};border:1px solid #fff;display:inline-block;"></span>
        <span>インクの濃さ：<strong>${inkProf.label}</strong>（目安：薄め10秒 / 標準15秒 / 濃いめ20秒）</span>
      </div>
      <div style="display:flex;gap:6px;align-items:center;">
        <button class="btn btn-ghost btn-sm" id="btn-fl-m5" type="button">-5秒</button>
        <button class="btn btn-ghost btn-sm" id="btn-fl-m1" type="button">-1秒</button>
        <input type="range" id="flash-timer-slider" min="5" max="30" step="1" value="${flashTimerSec}" style="flex:1;accent-color:#f59e0b;" />
        <button class="btn btn-ghost btn-sm" id="btn-fl-p1" type="button">+1秒</button>
        <button class="btn btn-ghost btn-sm" id="btn-fl-p5" type="button">+5秒</button>
      </div>
    </div>

    <button class="btn btn-primary btn-full" id="btn-start-dryer">この乾燥機で乾燥をスタートする</button>

    <div class="card-box hidden" id="dryer-progress-box">
      <div class="meter-label"><span id="dryer-running-label">乾燥中...</span><strong id="dry-pct">0%</strong></div>
      <div class="meter-track"><div class="meter-fill" id="bar-dry"></div></div>
      <div id="dryer-feedback" style="font-size:12px;color:#fde68a;"></div>
    </div>

    <button class="btn btn-ghost btn-full hidden" id="btn-try-another-dryer">別の乾燥機の挙動も試す</button>
    <button class="btn btn-ok btn-full hidden" id="btn-to-cleanup">${
      hasNextStepInPass
        ? "仮乾燥完了！次のヒートプレス本仕上げへ"
        : hasNextCoatPass
          ? "1回目乾燥完了！2回目のインク準備（重ね刷り）へ"
          : "乾燥完了！納品仕上げ（梱包・ハンガー掛け）へ"
    }</button>
  `;

  const wrap = panel.querySelector("#dryer-choices");
  const convBox = panel.querySelector("#conv-switch-box");
  const btnConvSpdStd = panel.querySelector("#btn-conv-spd-std");
  const btnConvSpdSlow = panel.querySelector("#btn-conv-spd-slow");
  const convSpeedLbl = panel.querySelector("#conv-speed-lbl");
  const btnSwPower = panel.querySelector("#btn-sw-power");
  const btnSwBelt = panel.querySelector("#btn-sw-belt");
  const btnSwHeat = panel.querySelector("#btn-sw-heat");
  const btnHpPlace = panel.querySelector("#btn-hp-place");
  const btnMoveFlash = panel.querySelector("#btn-move-flash");
  const flashTimerBox = panel.querySelector("#flash-timer-box");
  const flashTimerReadout = panel.querySelector("#flash-timer-readout");
  const flashTimerSlider = panel.querySelector("#flash-timer-slider");
  const btnStart = panel.querySelector("#btn-start-dryer");
  const btnTryAnother = panel.querySelector("#btn-try-another-dryer");

  function toggleConveyorSwitch(key) {
    if (running || game.selectedDryerId !== "conveyor") return;
    if (key === "speed_std") {
      game.conveyorSpeed = "standard";
      playConveyorSwitchSfx("speed");
      syncConveyorMachineSfx({ power: convPower, belt: convBelt, heat: convHeat, speed: game.conveyorSpeed });
      updateDryerActionButtons();
      return;
    }
    if (key === "speed_slow") {
      game.conveyorSpeed = "slow";
      playConveyorSwitchSfx("speed");
      syncConveyorMachineSfx({ power: convPower, belt: convBelt, heat: convHeat, speed: game.conveyorSpeed });
      updateDryerActionButtons();
      return;
    }
    if (key === "power" && !convPower) {
      convPower = true;
    } else if (key === "belt" && convPower && !convBelt) {
      convBelt = true;
    } else if (key === "heat" && convPower && !convHeat) {
      convHeat = true;
    } else {
      return;
    }
    playConveyorSwitchSfx(key);
    syncConveyorMachineSfx({ power: convPower, belt: convBelt, heat: convHeat, speed: game.conveyorSpeed || "standard" });
    studio.setConveyorSwitches({ power: convPower, belt: convBelt, heat: convHeat });
    updateDryerActionButtons();
  }

  setHandlers({ onConveyorSwitch: toggleConveyorSwitch });

  function updateDryerActionButtons() {
    const sel = DRYER_TYPES.find((x) => x.id === game.selectedDryerId);
    if (game.selectedDryerId === "conveyor") {
      convBox.classList.remove("hidden");
      btnMoveFlash.classList.add("hidden");
      if (btnHpPlace) btnHpPlace.classList.add("hidden");
      flashTimerBox.classList.add("hidden");

      if (convSpeedLbl) {
        convSpeedLbl.textContent = game.conveyorSpeed === "slow" ? "低速・高熱 165℃" : "標準 160℃";
      }
      if (btnConvSpdStd) {
        btnConvSpdStd.className = `btn btn-sm ${game.conveyorSpeed !== "slow" ? "btn-uv" : "btn-ghost"}`;
        btnConvSpdStd.disabled = running;
      }
      if (btnConvSpdSlow) {
        btnConvSpdSlow.className = `btn btn-sm ${game.conveyorSpeed === "slow" ? "btn-uv" : "btn-ghost"}`;
        btnConvSpdSlow.disabled = running;
      }

      btnSwPower.className = `btn btn-sm ${convPower ? "btn-ok" : "btn-primary"}`;
      btnSwPower.textContent = convPower ? "✓ 主電源ON" : "中: 主電源";
      btnSwPower.disabled = convPower || running;

      btnSwBelt.className = `btn btn-sm ${convBelt ? "btn-ok" : convPower ? "btn-uv" : "btn-ghost"}`;
      btnSwBelt.textContent = convBelt ? "✓ コンベアON" : "左: コンベア";
      btnSwBelt.disabled = !convPower || convBelt || running;

      btnSwHeat.className = `btn btn-sm ${convHeat ? "btn-ok" : convPower ? "btn-uv" : "btn-ghost"}`;
      btnSwHeat.textContent = convHeat ? "✓ 乾燥ON" : "右: 乾燥";
      btnSwHeat.disabled = !convPower || convHeat || running;

      game.convSw = { power: convPower, belt: convBelt, heat: convHeat };
      const ready = convPower && convBelt && convHeat;
      btnStart.disabled = !ready || running;
      btnStart.textContent = ready
        ? "生地をコンベアに置いて流す"
        : !convPower
          ? "まず中央の「主電源」をONにしてください"
          : "両脇の「コンベア」と「加熱」を両方ONにしてください";
      updateToolSwitchBar();
      if (ready && !running) {
        notifyStageReady("準備完了！生地をコンベアに置いて流そう", () => btnStart.click(), "生地を流す (Enter)", "prep");
      }
    } else if (game.selectedDryerId === "heatpress") {
      convBox.classList.add("hidden");
      btnMoveFlash.classList.add("hidden");
      flashTimerBox.classList.add("hidden");
      if (btnHpPlace) {
        btnHpPlace.classList.remove("hidden");
        btnHpPlace.disabled = hpPlaced || running;
        btnHpPlace.className = `btn ${hpPlaced ? "btn-ok" : "btn-uv"} btn-full`;
        btnHpPlace.textContent = hpPlaced
          ? "✓ ① 赤シリコンパッド上に生地＆剥離紙セット済み"
          : "① 赤シリコンパッド上に生地＆剥離紙をセットする";
      }
      btnStart.disabled = !hpPlaced || running;
      btnStart.textContent = hpPlaced
        ? "② レバーを閉じてヒートプレス圧着（165℃・12秒）を発動！"
        : "まず生地と剥離紙をセットしてください";
      game.heatPressUi = { placed: hpPlaced, running, remSec: game.heatPressUi?.remSec ?? 12 };
      if (!running) {
        studio.setHeatPressState({
          garmentPlaced: hpPlaced,
          closed: false,
          pressing: false,
          carryProgress: hpPlaced ? null : 0,
          leverProgress: null,
        });
      }
      updateToolSwitchBar();
      if (!hpPlaced && !running) {
        notifyStageReady(
          "手に持った生地をプレス機（赤パッド）の上へスライドして置こう！",
          null,
          "",
          "prep"
        );
      } else if (hpPlaced && !running) {
        notifyStageReady(
          "生地セット完了！上部レバーを持って下までスライドしきると熱圧着スタート",
          () => btnStart.click(),
          "熱プレス発動 (Enter)",
          "prep"
        );
      }
    } else if (game.selectedDryerId === "flash") {
      convBox.classList.add("hidden");
      if (btnHpPlace) btnHpPlace.classList.add("hidden");
      btnMoveFlash.classList.remove("hidden");
      btnMoveFlash.disabled = flashPositioned || running;
      btnMoveFlash.className = `btn ${flashPositioned ? "btn-ok" : "btn-uv"} btn-full`;
      btnMoveFlash.textContent = flashPositioned
        ? "✓ ① プラテンの真上へ移動済み"
        : "① フラッシュドライヤーをプラテンまでドラッグして移動";

      flashTimerBox.classList.toggle("hidden", !flashPositioned || running);
      if (flashTimerReadout) flashTimerReadout.textContent = `${flashTimerSec}秒`;
      if (flashTimerSlider) flashTimerSlider.value = String(flashTimerSec);

      btnStart.disabled = !flashPositioned || running;
      btnStart.textContent = flashPositioned
        ? `③ タイマー（${flashTimerSec}秒）をかけてフラッシュ乾燥を発動！`
        : "まずプラテンの上へ移動してください";
      game.flashUi = {
        positioned: flashPositioned,
        running,
        timerSec: flashTimerSec,
        remSec: game.flashUi?.remSec ?? flashTimerSec,
        densityLabel: inkProf.label,
        recSec: inkProf.recommendedSec,
        hex: inkProf.hex,
      };
      updateToolSwitchBar();
      if (flashPositioned && !running) {
        notifyStageReady(
          `乾燥準備OK！設定:${flashTimerSec}秒（${inkProf.label}の目安 ${inkProf.recommendedSec}秒）`,
          () => btnStart.click(),
          `${flashTimerSec}秒で発動 (Enter)`,
          "prep"
        );
      }
    } else {
      convBox.classList.add("hidden");
      btnMoveFlash.classList.add("hidden");
      if (btnHpPlace) btnHpPlace.classList.add("hidden");
      flashTimerBox.classList.add("hidden");
      btnStart.disabled = running;
      btnStart.textContent = `「${sel.name}」で乾燥をスタートする`;
      updateToolSwitchBar();
    }
  }

  function selectDryerById(dryerId) {
    if (running) return;
    clearStageReady();
    stopDryerLoopSfx();
    game.selectedDryerId = dryerId;
    game.hairDryActive = false;
    game.hairDryFinishFn = null;
    game.hpDragMode = null;
    game.heatPressUi = { placed: false, running: false, remSec: 12, pct: 0 };
    hpPlaced = false;
    flashPositioned = false;
    convPower = false;
    convBelt = false;
    convHeat = false;
    studio.setFlashOverPlaten(false);
    studio.setConveyorSwitches({ power: false, belt: false, heat: false });
    studio.setStation(`dry_${dryerId}`);
    studio.setHeatPressState({ garmentPlaced: false, closed: false, pressing: false, steam: false });
    studio.setDryerAnimation(null, 0);
    if (isHandheldDryer(dryerId)) {
      studio.setHandDryerUV(0.5, 0.5, false);
    }
    panel.querySelector("#dryer-progress-box").classList.add("hidden");
    btnTryAnother.classList.add("hidden");
    renderDryerCards();
  }

  setHandlers({ onSelectDryer: selectDryerById });
  setHandlers({ onStartDryer: () => {
    if (!running && !btnStart.disabled) btnStart.click();
  } });

  const btnDryHelp = panel.querySelector("#btn-dry-help");
  const dryHelpBox = panel.querySelector("#dry-help-box");
  if (btnDryHelp && dryHelpBox) {
    btnDryHelp.addEventListener("click", () => {
      dryHelpBox.classList.toggle("hidden");
    });
  }

  function renderDryerCards() {
    wrap.innerHTML = "";
    allowedDryers.forEach((d) => {
      const meta = shortDryerMeta[d.id] || { title: d.name, tag: "" };
      const isRec = showDryerRec && optimalDryerIds.includes(d.id);
      const cell = document.createElement("div");
      cell.className = "dry-rec-wrap";
      cell.style.width = "100%";
      if (isRec) {
        const bubble = document.createElement("span");
        bubble.className = "dry-rec-bubble";
        bubble.textContent = "おすすめ！";
        cell.appendChild(bubble);
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "choice-btn" +
        (game.selectedDryerId === d.id ? " selected" : "") +
        (isRec ? " dry-rec-btn" : "");
      btn.style.padding = "8px 10px";
      btn.style.width = "100%";
      btn.disabled = running;
      btn.innerHTML = `
        <strong style="font-size:12.5px;">${meta.title}</strong><br />
        <span style="color:${isRec && game.selectedDryerId === d.id ? "#052e16" : "#9ca3af"};font-size:10.5px;font-weight:${isRec ? "700" : "400"};">${meta.tag}</span>
      `;
      btn.addEventListener("click", () => selectDryerById(d.id));
      cell.appendChild(btn);
      wrap.appendChild(cell);
    });
    updateDryerActionButtons();
  }

  renderDryerCards();

  btnConvSpdStd?.addEventListener("click", () => toggleConveyorSwitch("speed_std"));
  btnConvSpdSlow?.addEventListener("click", () => toggleConveyorSwitch("speed_slow"));
  btnSwPower.addEventListener("click", () => toggleConveyorSwitch("power"));
  btnSwBelt.addEventListener("click", () => toggleConveyorSwitch("belt"));
  btnSwHeat.addEventListener("click", () => toggleConveyorSwitch("heat"));

  btnHpPlace?.addEventListener("click", () => {
    if (running) return;
    hpPlaced = true;
    studio.setHeatPressState({ garmentPlaced: true, closed: false, pressing: false, steam: false });
    playReadyPing();
    updateDryerActionButtons();
  });

  setHandlers({ onHeatPressAction: (action) => {
    if (running || game.selectedDryerId !== "heatpress") return;
    if (action === "place" && !hpPlaced) {
      btnHpPlace?.click();
    } else if (action === "start" && hpPlaced) {
      btnStart.click();
    } else if (action === "click3d") {
      if (!hpPlaced) btnHpPlace?.click();
      else btnStart.click();
    }
  } });

  btnMoveFlash.addEventListener("click", () => {
    flashPositioned = true;
    studio.setFlashOverPlaten(true);
    updateDryerActionButtons();
  });

  function adjustFlashTimer(delta) {
    if (running || !flashPositioned) return;
    flashTimerSec = Math.max(5, Math.min(30, flashTimerSec + delta));
    updateDryerActionButtons();
  }

  panel.querySelector("#btn-fl-m5").addEventListener("click", () => adjustFlashTimer(-5));
  panel.querySelector("#btn-fl-m1").addEventListener("click", () => adjustFlashTimer(-1));
  panel.querySelector("#btn-fl-p1").addEventListener("click", () => adjustFlashTimer(1));
  panel.querySelector("#btn-fl-p5").addEventListener("click", () => adjustFlashTimer(5));
  flashTimerSlider.addEventListener("input", () => {
    if (running || !flashPositioned) return;
    flashTimerSec = Math.max(5, Math.min(30, Number(flashTimerSlider.value) || 15));
    updateDryerActionButtons();
  });

  setHandlers({ onFlashAction: (action, delta = 0) => {
    if (running || game.selectedDryerId !== "flash") return;
    if (action === "move" && !flashPositioned) {
      btnMoveFlash.click();
    } else if (action === "adj" && flashPositioned) {
      adjustFlashTimer(delta);
    } else if (action === "set" && flashPositioned) {
      flashTimerSec = Math.max(5, Math.min(30, Math.round(Number(delta) || 15)));
      updateDryerActionButtons();
    } else if (action === "start" && flashPositioned) {
      btnStart.click();
    } else if (action === "click3d") {
      if (!flashPositioned) btnMoveFlash.click();
      else btnStart.click();
    }
  } });

  btnTryAnother.addEventListener("click", () => {
    stopDryerTimer();
    stopDryerLoopSfx();
    running = false;
    game.dryRunning = false;
    game.hpDragMode = null;
    game.heatPressUi = { placed: false, running: false, remSec: 12, pct: 0 };
    hpPlaced = false;
    flashPositioned = false;
    convPower = false;
    convBelt = false;
    convHeat = false;
    studio.setFlashOverPlaten(false);
    studio.setConveyorSwitches({ power: false, belt: false, heat: false });
    studio.setStation(`dry_${game.selectedDryerId}`);
    studio.setHeatPressState({ garmentPlaced: false, closed: false, pressing: false, steam: false });
    panel.querySelector("#dryer-progress-box").classList.add("hidden");
    btnTryAnother.classList.add("hidden");
    renderDryerCards();
  });

  btnStart.addEventListener("click", () => {
    const dryer = allowedDryers.find((x) => x.id === game.selectedDryerId) || allowedDryers[0];
    if (curStepIdx === 0) game.lastUsedDryerId = dryer.id;
    running = true;
    game.dryRunning = true;
    renderDryerCards();
    const flashTimerOk =
      dryer.id !== "flash" || (flashTimerSec >= inkProf.minOk && flashTimerSec <= inkProf.maxOk);
    const evalRes = evaluateCuringResult({
      order: o,
      dryerId: dryer.id,
      oilThicknessId: game.oilInkThickness,
      pass: curPass,
      stepIndex: curStepIdx,
      flashPreCured: Boolean(game.flashPreCured),
      conveyorSpeed: game.conveyorSpeed || "standard",
      flashTimerOk,
    });
    game.dryerBonus = Math.max(-10, Math.min(20, evalRes.bonus));
    clearStageReady();

    studio.setStation(`dry_${dryer.id}`);
    if (dryer.id === "flash") {
      studio.setFlashOverPlaten(true);
      startDryerLoopSfx("flash");
    }
    if (dryer.id === "conveyor") {
      studio.setConveyorSwitches({ power: true, belt: true, heat: true });
      syncConveyorMachineSfx({ power: true, belt: true, heat: true, speed: game.conveyorSpeed || "standard" });
    }
    if (dryer.id === "heatpress") {
      studio.setHeatPressState({ garmentPlaced: true, closed: true, pressing: true, steam: false });
      playHeatPressClampSfx();
      game.heatPressUi = { placed: true, running: true, remSec: 12, pct: 0 };
      updateToolSwitchBar();
    }

    const progBox = panel.querySelector("#dryer-progress-box");
    const labelEl = panel.querySelector("#dryer-running-label");
    const pctEl = panel.querySelector("#dry-pct");
    const barEl = panel.querySelector("#bar-dry");
    const fbEl = panel.querySelector("#dryer-feedback");
    progBox.classList.remove("hidden");
    labelEl.textContent =
      dryer.id === "heatpress"
        ? "ヒートプレス機で熱圧着中（165℃・レバー閉）..."
        : dryer.id === "flash"
          ? "フラッシュ乾燥タイマー作動中..."
          : dryer.id === "conveyor"
            ? `コンベア奥へ搬送中（${game.conveyorSpeed === "slow" ? "低速165℃" : "標準160℃"}）...`
            : `${dryer.name}で乾燥中...`;

    let progress = 0;
    let switchedToExit = false;
    const stepDelta =
      dryer.id === "conveyor"
        ? game.conveyorSpeed === "slow"
          ? 0.014
          : 0.022
        : dryer.id === "heatpress"
          ? 0.032
          : dryer.id === "flash"
            ? Math.max(0.018, 0.52 / flashTimerSec)
            : 0.04;
    studio.setDryerAnimation(dryer.id, 0);

    function completeDrying() {
      stopDryerTimer();
      stopDryerLoopSfx();
      running = false;
      game.dryRunning = false;
      if (dryer.id === "flash") {
        studio.setFlashOverPlaten(false);
        game.flashPreCured = true;
      }
      if (dryer.id === "heatgun") {
        game.flashPreCured = true;
      }
      if (dryer.id === "heatpress") {
        // Automatically swing clamshell open (Right reference image) with rising steam!
        studio.setHeatPressState({ garmentPlaced: true, closed: false, pressing: false, steam: true });
        playHeatPressReleaseSfx();
        game.heatPressUi = { placed: true, running: false, remSec: 0, pct: 100 };
        updateToolSwitchBar();
      }
      const rightNames = evalRes.recommendedIds
        .map((id) => DRYER_TYPES.find((x) => x.id === id)?.name || id)
        .join(" / ");
      let timerFeedback = "";
      if (dryer.id === "flash") {
        if (flashTimerOk) {
          timerFeedback = ` タイマー設定（${flashTimerSec}秒）も「${inkProf.label}」にドンピシャ！（+5点）`;
        } else {
          timerFeedback = ` ※タイマー目安は${inkProf.recommendedSec}秒前後です。`;
        }
      }
      const warnText = evalRes.warnings.length ? ` ${evalRes.warnings.join(" ")}` : "";
      const thickNote = o.inkType === "oil" ? `・厚塗り度「${oilThickOpt.label}」` : "";
      fbEl.textContent =
        (evalRes.isRightDryer && evalRes.warnings.length === 0
          ? `大正解！${o.inkTypeLabel}${thickNote}に最適な「${dryer.name}」で完璧に定着しました！（+${evalRes.bonus}点）`
          : evalRes.warnings.length > 0
            ? warnText.trim()
            : `乾燥は完了しましたが、この工程には「${rightNames}」が最適です。`) +
        timerFeedback;

      const avgPull =
        game.printQualityList.reduce((a, b) => a + b, 0) / Math.max(1, game.printQualityList.length);
      game.lastDryingSummary = {
        isRightDryer: Boolean(evalRes.isRightDryer && evalRes.warnings.length === 0),
        dryerName: shortDryerMeta[dryer.id]?.title || dryer.name,
        recommendedNames: rightNames,
        warnings: evalRes.warnings.slice(),
      };
      game.scores.print = Math.min(
        100,
        Math.round(
          avgPull * 0.4 +
            game.screenRegScore * 0.2 +
            game.garmentAlignScore * 0.15 +
            (game.inkMatchBonus || 0) +
            game.dryerBonus
        )
      );
      if (allowTryAll) {
        btnTryAnother.classList.remove("hidden");
        renderDryerCards();
      }
      function proceedAfterDrying() {
        if (hasNextStepInPass) {
          playStepClearEffect("仮乾燥完了！ヒートプレス本仕上げへ", () => {
            game.curingStepIndex = (game.curingStepIndex || 0) + 1;
            game.selectedDryerId = null;
            studio.setDryerAnimation(null, 0);
            studio.setFlashOverPlaten(false);
            renderDryingStage(deps);
          });
        } else if (hasNextCoatPass) {
          playStepClearEffect("1回目乾燥完了！2回目の重ね刷りへ", () => {
            game.printCoatPass = (game.printCoatPass || 1) + 1;
            game.curingStepIndex = 0;
            game.flashPreCured = false;
            game.inkPhase = "apply";
            game.inkStirPct = 100;
            if (!game.selectedInkId) {
              game.activeInkHex = game.order.inkColor;
            } else {
              game.activeInkHex = game.activeInkHex || game.order.inkColor;
            }
            studio.setActiveInkColor?.(game.activeInkHex);
            game.inkEdgeSegments.fill(0);
            game.inkEdgePct = 0;
            game.printedCount = 0;
            game.selectedDryerId = null;
            resetSqueegeeGarmentState();
            studio.setDryerAnimation(null, 0);
            studio.setFlashOverPlaten(false);
            studio.setGarmentOnPlaten(true);
            studio.setScreenArmDown(true);
            game.printSubstep = "ink";
            drawPrintSubstep();
          });
        } else {
          playStepClearEffect("乾燥・熱定着完了！", () => {
            game.printSubstep = game.lotSize >= 10 && !game.massProductionDone ? "mass_production" : "pack";
            drawPrintSubstep();
          });
        }
      }

      panel.querySelector("#btn-to-cleanup").classList.remove("hidden");
      notifyStageReady(
        hasNextStepInPass
          ? "仮乾燥 達成！次はヒートプレス本仕上げへ"
          : hasNextCoatPass
            ? "1回目乾燥 達成！2回目のインク〜乾燥へ"
            : "乾燥・熱定着 達成！",
        proceedAfterDrying,
        hasNextStepInPass ? "プレス仕上げへ (Enter)" : hasNextCoatPass ? "2回目へ進む (Enter)" : "次へ進む (Enter)"
      );
    }

    // Interactive Hand-Held Hair Dryer / Industrial Heat Gun: hold in hand and drag along the printed design to dry!
    if (isHandheldDryer(dryer.id)) {
      const isHeatGun = dryer.id === "heatgun";
      labelEl.textContent = isHeatGun
        ? "ヒートガンを手に持ってデザインに沿ってドラッグしよう！"
        : "ドライヤーを手に持ってデザインに沿ってドラッグしよう！";
      setHint(
        isHeatGun
          ? "手に持ったヒートガンをドラッグで動かし、油性プリント全体を高温熱風で定着させよう！"
          : "手に持ったドライヤーをドラッグで動かし、プリントされたデザイン全体を乾かそう！"
      );
      const G = 12;
      game.hairDryMask = new Uint8Array(G * G);
      game.hairDryTotal = 0;
      game.hairDryCleared = 0;
      if (game.printableStencil && typeof game.printableStencil.getContext === "function") {
        const sctx = game.printableStencil.getContext("2d", { willReadFrequently: true });
        const img = sctx.getImageData(0, 0, ART_SIZE, ART_SIZE).data;
        const cellPx = ART_SIZE / G;
        for (let gy = 0; gy < G; gy++) {
          for (let gx = 0; gx < G; gx++) {
            let hasInk = false;
            for (let py = 0; py < cellPx && !hasInk; py += 4) {
              for (let px = 0; px < cellPx; px += 4) {
                const x = Math.floor(gx * cellPx + px);
                const y = Math.floor(gy * cellPx + py);
                if (img[(y * ART_SIZE + x) * 4 + 3] > 80) {
                  hasInk = true;
                  break;
                }
              }
            }
            if (hasInk) {
              game.hairDryMask[gy * G + gx] = 1;
              game.hairDryTotal++;
            }
          }
        }
      }
      // Fallback centered print area if stencil buffer was empty (e.g., DEV jump directly to drying)
      if (game.hairDryTotal === 0) {
        for (let gy = 3; gy <= 8; gy++) {
          for (let gx = 3; gx <= 8; gx++) {
            game.hairDryMask[gy * G + gx] = 1;
            game.hairDryTotal++;
          }
        }
      }
      game.hairDryActive = true;
      game.hairDryFinishFn = completeDrying;
      studio.setHandDryerUV(0.5, 0.5, false);
      updateMiniStatus();
      return;
    }

    game.dryerAnimId = setInterval(() => {
      progress += stepDelta * (!game.artisanMode && game.autoFlashEnabled ? 1.43 : 1.0);
      const clamped = Math.min(1, progress);
      const pct = Math.round(clamped * 100);
      studio.setDryerAnimation(dryer.id, clamped);

      // When garment completely disappears into the conveyor tunnel, swing camera to the opposite exit side!
      if (dryer.id === "conveyor" && !switchedToExit && clamped >= 0.52) {
        switchedToExit = true;
        studio.setStation("dry_conveyor_exit");
        studio.setConveyorSwitches({ power: true, belt: true, heat: true });
        labelEl.textContent = "反対側（出口）へカメラ切替 → 乾燥完了品が出てきます！";
      }

      pctEl.textContent =
        dryer.id === "flash" ? `残り ${((1 - clamped) * flashTimerSec).toFixed(1)} 秒` : `${pct}%`;
      barEl.style.width = `${pct}%`;
      if (dryer.id === "flash") {
        const rem = Math.max(0, Math.ceil((1 - clamped) * flashTimerSec));
        if (!game.flashUi || game.flashUi.remSec !== rem) {
          game.flashUi = {
            positioned: true,
            running: true,
            timerSec: flashTimerSec,
            remSec: rem,
            densityLabel: inkProf.label,
            recSec: inkProf.recommendedSec,
            hex: inkProf.hex,
          };
          updateToolSwitchBar();
        }
      }

      if (dryer.id === "heatpress") {
        const rem = Math.max(0, Math.ceil((1 - clamped) * 12));
        game.heatPressUi = { placed: true, running: true, remSec: rem, pct };
        updateToolSwitchBar();
      }

      if (progress >= 1) {
        completeDrying();
      }
    }, 80);
  });

  panel.querySelector("#btn-to-cleanup").addEventListener("click", () => {
    if (hasNextStepInPass) {
      playStepClearEffect("仮乾燥完了！ヒートプレス本仕上げへ", () => {
        game.curingStepIndex = (game.curingStepIndex || 0) + 1;
        game.selectedDryerId = null;
        studio.setDryerAnimation(null, 0);
        studio.setFlashOverPlaten(false);
        renderDryingStage(deps);
      });
    } else if (hasNextCoatPass) {
      playStepClearEffect("1回目乾燥完了！2回目の重ね刷りへ", () => {
        game.printCoatPass = (game.printCoatPass || 1) + 1;
        game.curingStepIndex = 0;
        game.flashPreCured = false;
        game.inkPhase = "apply";
        game.inkStirPct = 100;
        if (!game.selectedInkId) {
          game.activeInkHex = game.order.inkColor;
        } else {
          game.activeInkHex = game.activeInkHex || game.order.inkColor;
        }
        studio.setActiveInkColor?.(game.activeInkHex);
        game.inkEdgeSegments.fill(0);
        game.inkEdgePct = 0;
        game.printedCount = 0;
        game.selectedDryerId = null;
        resetSqueegeeGarmentState();
        studio.setDryerAnimation(null, 0);
        studio.setFlashOverPlaten(false);
        studio.setGarmentOnPlaten(true);
        studio.setScreenArmDown(true);
        game.printSubstep = "ink";
        drawPrintSubstep();
      });
    } else {
      playStepClearEffect("乾燥・熱定着完了！", () => {
        game.printSubstep = game.lotSize >= 10 && !game.massProductionDone ? "mass_production" : "pack";
        drawPrintSubstep();
      });
    }
  });
}
