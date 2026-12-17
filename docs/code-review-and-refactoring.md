# SILKSCREEN STUDIO 3D — 潜在バグ・リファクタリング観点レポート

作成日: 2026-12-16  
対象リポジトリ: `asobe-silkscreen-sim`（総コード量 約 12,027 行）

| ファイル | 行数 | 役割 |
| --- | ---: | --- |
| `public/js/app.js` | 5,289 | ゲーム状態管理・全8工程UI・イベント・DEVモード |
| `public/js/scene.js` | 3,386 | Three.js 3D工房・機材モデル・レイキャスト・アニメーション |
| `public/styles.css` | 2,081 | 全体UI・Photoshop風エディタ・フローティングHUD |
| `public/index.html` | 372 | DOM構造・モーダル・オーバーレイ |
| `public/js/artwork.js` | 285 | プロシージャルデザイン生成・トンボ・2値化 |
| `public/js/orders.js` | 265 | 4案件データ・見積もり評価ロジック |
| `src/worker.js` | 257 | Cloudflare Worker + D1 スコアAPI・静的配信 |
| `public/js/api.js` | 92 | APIクライアント + `localStorage` フォールバック |

---

## 1. バグが発生しやすい箇所（リスク別）

### 🔴 高リスク（進行不能・状態破損・リークにつながる）

#### 1-1. 画面遷移・タイトル復帰時のモーダル／HUD／状態リセット漏れ
- **該当箇所**:
  - `public/js/app.js` `goToStep()` (L949-968)
  - `public/js/app.js` `showTitleOverlay()` (L4950-4964)
  - `public/js/app.js` `jumpToDevStage()` (L4990-5100)
- **問題**:
  - `showTitleOverlay()` で `pcQuoteModal`・`uvLiveHud`・`uvTimerPill`・`squeegeeHud`・`toolSwitchBar`・`screenFaceBadge` が明示的に閉じられないケースがある（特にPC見積もりモーダルを開いたままヘッダーの「案件一覧」を押した場合、`pcQuoteModal` が残存する）。
  - `goToStep()` で `psModal` が閉じられないため、モーダル表示中に DEV ジャンプや遷移が走ると背後に残る。
  - 7つのモジュールグローバルコールバック変数（`openPcQuoteAppFn`, `openPsEditorFn`, `handleExposureWeightClickFn`, `handleUVSwitchToggleFn`, `handleConveyorSwitchClickFn`, `handleFlashActionFn`, `handlePackActionFn`）が工程離脱時に `null` クリアされないため、意図しないタイミングで古いクロージャ（前案件の `order` やローカル変数）が呼ばれるリスクがある。
- **対策**:
  - `cleanupActiveStage()` を新設し、全タイマー停止・全モーダル非表示・全フローティングHUD非表示・全コールバック `null` クリアを一元化して `goToStep()` / `showTitleOverlay()` / `jumpToDevStage()` の先頭で必ず呼ぶ。

#### 1-2. `openPsEditor()` 内で `window` イベントリスナーが毎回リークする
- **該当箇所**: `public/js/app.js` `openPsEditor()` 内 (L1518)
- **問題**:
  - `openPsEditor()` を開くたびに `window.addEventListener("pointerup", () => { psDragging = false; })` が新規登録され、`removeEventListener` されない。
  - エディタを何度も開閉するとリスナーが蓄積し、GCされず古いクロージャ（512×512 キャンバス複数枚を含む）がメモリに残り続ける。
- **対策**:
  - `psCanvas.setPointerCapture(e.pointerId)` + `psCanvas.onpointerup` を使うか、`window` 側の既存 `pointerup` リスナーに統合する。

#### 1-3. スキージ自動復帰アニメーション中の工程切替競合
- **該当箇所**: `public/js/app.js` `handleSqueegeeDrag()` 内の `requestAnimationFrame(animateReturn)`
- **問題**:
  - 1回目ストローク完了後の自動復帰（260ms）中に、ユーザーが「案件一覧」へ戻る・DEVジャンプする・チュートリアルを開く等の操作をすると、260ms 後にコールバックが完了して `game.strokeNum = 2; renderSqueegeeStageUI();` が別工程の画面に上書き描画してしまう。
  - また `game.sqReturning` / `game.sqWaitRelease` がリセットされないと、次回印刷時にスキージが操作不能になる。
- **対策**:
  - 復帰アニメーションの `requestAnimationFrame` ID を保持し、`cleanupActiveStage()` で `cancelAnimationFrame` すると同時に、コールバック先頭で `if (game.step !== "print" || game.printSubstep !== "squeegee") return;` をガードする。

#### 1-4. ESモジュール構文エラーの見逃しリスク（今回発生した障害の再発防止）
- **該当箇所**: `public/js/app.js`（5,289行の単一ファイル）
- **問題**:
  - `package.json` に `"type": "module"` がない環境で `node --check` を走らせても、`import` を含むファイルの後半の構文エラー（`} else { ... } else if {`）を検出し損ねた事例が発生した。
  - 単一ファイルが 5,000 行を超えると、`edit_file` での部分置換時に複数箇所ヒットや `if/else` 構造崩れが起きやすい。
- **対策**:
  - 今回追加した `npm test`（`vm.Script` による構文検証＋起動シミュレーション）を編集後の必須チェックにする。
  - 長期的には工程別ファイルへ分割する（セクション2参照）。

---

### 🟡 中リスク（UX破綻・パフォーマンス低下・境界値バグ）

#### 1-5. ドラッグ中の毎フレーム 512×512 `canvas` 再生成（GCスパイク）
- **該当箇所**: `public/js/app.js` `handleSqueegeeDrag()` (L3744)
- **問題**:
  - スキージをドラッグするたび（最大60fps）に `document.createElement("canvas")`（512×512 = 約1MB）を新規生成してステンシルを着色している。低スペック端末や長時間のプレイでフレーム落ち・GCスパイクの原因になる。
- **対策**:
  - 着色済みステンシル用オフスクリーンキャンバスを1枚キャッシュし、インク色（`activeInkHex`）が変わったときだけ再描画する。

#### 1-6. `setTimeout` の未キャンセルによる遅延遷移競合
- **該当箇所**:
  - `public/js/app.js` `playStepClearEffect()` (L481)
  - `public/js/app.js` `placeWeight()` 内の 600ms 遅延 `studio.setStation("exposure")` (L1785)
- **問題**:
  - 600ms 待ちの間に別工程へ移動しても `setTimeout` が発火し、カメラが強制的に `exposure` へ引き戻される可能性がある。
  - `playStepClearEffect()` の `clearFxLocked` が例外発生時に解除されないと、以降の工程クリアボタンがすべて無反応になる。
- **対策**:
  - `try / finally` で `clearFxLocked = false` を保証し、タイマーIDは `cleanupActiveStage()` で一括クリアする。

#### 1-7. `innerHTML` による文字列埋め込み（XSS / エスケープ耐性）
- **該当箇所**: `public/js/app.js` `openLeaderboard()` (L4980付近)
- **問題**:
  - ランキング表示で `row.studio_name` や `row.order_title` をテンプレートリテラルで `el.innerHTML` に直接挿入している。API経由（D1）で任意の文字列が保存された場合、HTMLタグやスクリプトが解釈されるリスクがある。
- **対策**:
  - ユーザー入力由来の文字列は必ず `textContent` で代入するか、HTMLエスケープ関数を通す。

#### 1-8. Cloudflare Worker の毎リクエスト `ensureSchema()` と入力制限
- **該当箇所**: `src/worker.js` (L34, L65, L137, L197, L217)
- **問題**:
  - `GET /api/scores`, `POST /api/scores`, `GET /api/stats` の毎回 `CREATE TABLE IF NOT EXISTS` を実行しており、本番負荷時に無駄なD1クエリが増える。
  - `POST /api/scores` にレート制限やスコア上限の整合性検証が緩いと、不正な超高スコアがランキングを汚染できる。
  - 本番用 `wrangler.jsonc` の `database_id` がプレースホルダのままの場合、本番デプロイ時に失敗する。
- **対策**:
  - Worker インスタンス内で `let schemaReady = false` フラグを持ち、初回のみ `ensureSchema()` を実行する（本番は `wrangler d1 migrations apply --remote` を前提にする）。
  - `POST /api/scores` で `total_score` (`0..100`)・`stars` (`1..5`)・`studio_name`（制御文字除去・最大24文字）を厳格にバリデーションする。

#### 1-9. Three.js リソース（`CanvasTexture` / `Material` / `Geometry`）の破棄とリサイズ
- **該当箇所**: `public/js/scene.js`
- **問題**:
  - 現在はシングルトン運用なので実害は小さいが、`window.addEventListener("resize", ...)` や `requestAnimationFrame` ループに `dispose()` 経路がない。
  - `setInterval` と `requestAnimationFrame` が混在しており、タブがバックグラウンドに行くと `setInterval`（露光タイマーや乾燥タイマー）がスロットリングされて進行速度が不均一になる。
- **対策**:
  - 露光タイマー・乾燥タイマーは `50ms` 加算ではなく `performance.now()` の実経過時間差分（`dt`）で計算するように変更すると、タブ切替やフレームレート差に影響されず正確な秒数になる。

---

## 2. リファクタリング候補（優先度順）

### 🥇 P0: `public/js/app.js`（5,289行）のモジュール分割
現在1ファイルに全工程・UI・イベント・チュートリアル・DEVツールが集中しており、変更時の影響範囲が大きくバグの温床になっている。バニラJS（ES Modules、ビルド不要）のまま以下のように分割するのが最も効果的。

```text
public/js/
├── main.js               # エントリポイント（起動シーケンス・イベント束ね）
├── state.js              # game 状態オブジェクト・初期値・cleanupActiveStage()
├── ui/
│   ├── hud.js            # ガイド開閉・フローティングバー・版の向きバッジ・達成バナー
│   ├── tutorial.js       # TUTORIAL_GUIDES・チュートリアルアニメーション
│   └── devTools.js       # ローカル限定DEVテストバー（IS_LOCAL_DEV）
├── stages/
│   ├── quote.js          # STEP 1: PCメール＆見積もり
│   ├── vector.js         # STEP 2: Photoshop風ベクターエディタ
│   ├── filmMount.js      # STEP 3: 22.5cm印＆フィルム貼り
│   ├── exposure.js       # STEP 4 & 5-4: UV露光（1回目・2回目を共通コンポーネント化！）
│   ├── washout.js        # STEP 5: 濡れ雑巾現像・版ドライヤー・マスキング
│   ├── press.js          # STEP 6-1〜6-5: 回転台・糊・曲尺・インク・スキージ
│   ├── drying.js         # STEP 6-6: 3種乾燥機（ドライヤー・コンベア・フラッシュ）
│   ├── packing.js        # STEP 6-7: ハンガー掛け／OPP袋＆段ボール梱包
│   ├── cleanup.js        # STEP 7: 余剰インク回収・版洗い・乾燥収納
│   └── result.js         # STEP 8: 納品・スコア送信・ランキング
└── scene.js              # 3Dシーン（将来的に stations/*.js へ分割可能）
```

### 🥇 P0: UV露光ロジック（1回目 STEP 4 と 2回目 STEP 5-4）の共通化
- **現状**: `renderExposureStep()` と `renderPostExposureSubstep()` にほぼ同一のタイマー・ゲージ更新・`#uv-live-hud` / `#uv-timer-pill` / `studio.updateUVTimerDisplay()` 制御コードが約150行重複している。
- **改善**: `createUvExposureController({ requireWeights, onComplete })` のような共通関数にまとめ、1回目は `requireWeights: true`、2回目は `requireWeights: false` で呼び出すだけにする。

### 🥈 P1: `public/js/scene.js`（3,386行）のステーション単位分割＋レイアウト定数化
- **現状**:
  - 9つのステーション構築（`_buildDeskStation`, `_buildExposureStation`, `_buildRagWashStation`, `_buildRotaryPressStation`, `_buildConveyorDryer`, `_buildStandFlashDryer`, `_buildDryingRack`, `_buildPackingStation`, `_buildShowcase`）が1クラスに同居している。
  - 一部座標は `INK_JAR_LOCAL` / `FLASH_DRYER_PARK_X` で定数化済みだが、他ステーションの座標やカメラプリセットはマジックナンバーが散在している。
- **改善**:
  - `STUDIO_LAYOUT` 設定オブジェクトに全ステーションの原点座標・占有バウンディングボックス・カメラプリセットを集約する。
  - 各ステーションのビルダーを `public/js/scene/stations/*.js` に分離し、`scene.js` はオーケストレーション（シーン構築・カメラ補間・レイキャスト窓口・`_animate()`）に専念させる。

### 🥈 P1: 「ガイド非表示時HUD」と「キーボード操作」の宣言的統一
- **現状**:
  - `keydown` ハンドラ（L4636-4840）と `pointerdown` ハンドラ（L4399-4500）が巨大な `if / else if` チェーンになっており、新工程を追加するたびに複数箇所へ分岐を足し忘れるリスクがある。
  - `#tool-switch-bar`・`#screen-face-badge`・`#squeegee-hud`・`#uv-live-hud`・`#uv-timer-pill` の表示条件が `updateToolSwitchBar()` と各工程関数に分散している。
- **改善**:
  - 各工程が `{ onPointerDown, onPointerMove, onKeyDown, getFloatingActions, screenFace }` を返す **Stage Controller インターフェース** に統一する。
  - これにより、`app.js` のグローバルイベントハンドラは「現在のアクティブステージのハンドラに委譲するだけ」になり、コールバックの消し忘れバグが構造的に消滅する。

### 🥉 P2: キャンバス描画ヘルパーの共通化と `styles.css` の整理
- **現状**:
  - `public/js/scene.js` 内に `document.createElement("canvas")` → `CanvasTexture` → `SRGBColorSpace` 設定の定型コードが10箇所以上ある。
  - `public/styles.css`（2,081行）に重複・未使用に近いボタンスタイルやレスポンシブルールが混在している。
- **改善**:
  - `createCanvasTexture(w, h, drawFn)` ユーティリティ関数にまとめる。
  - `styles.css` を CSS Variables（カラー・z-index レイヤー階層）で整理し、`z-index` の競合（モーダル・HUD・バナー・DEVバー）を一元管理する。

---

## 3. テスト・Spec-DSL 拡張ロードマップ

現在 `specs/title-entry.spec.json` と `tests/title-entry.test.mjs`（`npm test`）でタイトル画面・構文・DOM整合性を保護済み。次に追加すると費用対効果が高いテスト／DSLは以下の通り。

1. **全工程遷移スモークテスト（P0）**
   - `DEV_STAGES` の全19ステージへ順に `jumpToDevStage()` を実行し、どの工程でも例外が出ないこと・モーダルやタイマーが残留しないことを自動検証する。
2. **スコア計算＆見積もり評価の Spec-DSL 化（P1）**
   - `evaluateQuote()`（予算超過・赤字・適正価格の境界値）と総合スコア／星評価（1〜5）を `specs/scoring.spec.json` として定義し、境界値テストを追加する。
3. **コンベアドライヤー＆フラッシュタイマーの状態遷移テスト（P1）**
   - 主電源ON前にコンベア／加熱がONにならないこと、フラッシュタイマーのインク濃さ別適正範囲（薄め10秒 / 標準15秒 / 濃いめ20秒 ±2秒）の判定を自動テスト化する。
4. **Worker API テスト（P2）**
   - `src/worker.js` の `/api/scores` バリデーション・本番での `/test` 404 ブロックをテスト化する。


---

## 4. 追補（2026-12-17）：油性インク厚塗り度＆ヒートガン乾燥機 修正案・リファクタリング計画

対象機能：
- 油性インク案件では乾燥選択肢から「ドライヤー」を自動除外し、代わりに「ヒートガン」を含める（`heatgun` / `conveyor` / `flash`）
- 水性インク案件では「ドライヤー（`hairdryer`）」以外の選択肢を出さない
- 油性インクに「厚塗り度（`thin` / `standard` / `thick`）」を設定し、生地材質に応じた厚塗り度に合わせて最適な乾燥機で乾燥させる

### 4-1. 発見された潜在バグと具体的な修正案

#### ① `selectedDryerId` 初期値＆案件またぎ持ち越しバグ（高）
- **原因**: `game.selectedDryerId = game.lastUsedDryerId || DRYER_TYPES[0].id;` が常に `"hairdryer"` をデフォルトにしており、油性案件への切替時にも前案件の `lastUsedDryerId` が持ち越される。
- **修正案**:
  1. `startOrder()` で `game.lastUsedDryerId = null; game.selectedDryerId = null; game.oilThicknessId = null;` を必ずリセットする。
  2. `renderDrySubstep()` 先頭で許可リスト `const allowed = getAvailableDryers(o);` を取得し、`allowed.some((d) => d.id === game.selectedDryerId)` が `false` なら **`game.selectedDryerId = allowed[0].id`** へ強制補正する。

#### ② 厚塗り度未設定クラッシュ＆判定源の二重化（高）
- **原因**: 正解判定が `dryer.id === o.recommendedDryer` のままだと、プレイヤーが設定した厚塗り度（`game.oilThicknessId`）が反映されず、また DEV 直接ジャンプ（`6-6.乾燥機`）時に `oilThicknessId` が `undefined` になりやすい。さらにオリジナルデザイン制作（`btnStartCustomCraft`）で `thin`＋油性が `"conveyor"` になっておりルールが不一致。
- **修正案**:
  1. `getRecommendedDryer(order, oilThicknessId)` を唯一の判定源（Single Source of Truth）にし、`renderDrySubstep()` の正解判定・フィードバック文言・カスタムデザイン制作・DEVジャンプすべてをこの関数へ統一する。
  2. `oilThicknessId` が未設定の場合は、関数内で `order.thickness` からデフォルト厚塗り度を安全に補完する（`undefined` クラッシュを構造的に防止）。

#### ③ `heatgun` の手持ちドラッグ操作・ガイド非表示HUD分岐漏れ（中）
- **原因**: `dryer.id === "hairdryer"` にのみ手持ちドラッグ乾燥（`game.hairDryActive = true`）や `pointermove` 処理・フローティングバーが紐付いていると、ヒートガン選択時に自動タイマー進行になったり3Dヒートガンが操作不能になる。
- **修正案**:
  1. 判定ヘルパー `const isHandheldDryer = (id) => id === "hairdryer" || id === "heatgun";` を導入し、ドラッグ乾燥起動・`pointermove`・ガイド非表示HUDすべてを `isHandheldDryer(dryer.id)` に統一する。
  2. テスト／チュートリアル中（`allowTryAll`）でも「インク種別フィルタ（油性3択／水性1択）」を原則維持するか、全4種お試しを明示トグルにするかを仕様確定する。

#### ④ 2度刷り（黒T＋白インク）時の状態引き継ぎ＆3Dエフェクト残留（中）
- **修正案**:
  1. 2度刷りの1回目→2回目遷移では `game.oilThicknessId` と `game.lastUsedDryerId` を保持し、新規案件開始（`startOrder`）時のみクリアする。
  2. `scene.js` の `setStation()` および `stopDryerTimer()` で `heatGunWindCone.visible = false`・`dryerWindCone.visible = false`・`dryerHeatLight.intensity = 0` を確実にリセットする。

---

### 4-2. リファクタリング設計（純粋関数化 → 工程ファイル分離）

#### Step A（P0・最優先）：乾燥＆厚塗り度ルールを純粋関数として一元化
`public/js/orders.js`（または `public/js/dryingRules.js`）に以下3関数を定義し、`app.js` 内の分散した条件分岐をすべて置き換える。

```js
// 1. 案件のインク種別に応じて選択可能な乾燥機リストを返す
export function getAvailableDryers(order) {
  if (!order || order.inkType === "water") {
    return DRYER_TYPES.filter((d) => d.id === "hairdryer");
  }
  // 油性インク：ドライヤーを自動除外し、ヒートガン・コンベア・フラッシュの3択
  return DRYER_TYPES.filter((d) => d.id !== "hairdryer");
}

// 2. 生地の厚みから推奨される油性インク厚塗り度を返す
export function getRecommendedOilThickness(order) {
  const t = order?.thickness || "standard";
  return OIL_THICKNESS_OPTIONS.find((opt) => opt.recommendedFabric === t) || OIL_THICKNESS_OPTIONS[1];
}

// 3. インク種別と（油性時の）厚塗り度から最適乾燥機IDを返す
export function getRecommendedDryerId(order, oilThicknessId = null) {
  if (!order || order.inkType === "water") return "hairdryer";
  const opt =
    OIL_THICKNESS_OPTIONS.find((x) => x.id === oilThicknessId) ||
    getRecommendedOilThickness(order);
  return opt.recommendedDryer; // thin->heatgun, standard->conveyor, thick->flash
}
```

#### Step B（P0）：組み合わせ網羅テストの追加（`tests/drying-rules.test.mjs`）
`npm test` に以下を自動検証するテストを追加する：
1. 油性案件（`inkType === "oil"`）では `getAvailableDryers(order)` に `"hairdryer"` が含まれず、`"heatgun"`, `"conveyor"`, `"flash"` の3種のみ返ること。
2. 水性案件（`inkType === "water"`）では `getAvailableDryers(order)` が `["hairdryer"]` の1種のみ返ること。
3. 油性案件で厚塗り度 `thin` / `standard` / `thick` を渡したとき、`getRecommendedDryerId()` がそれぞれ `"heatgun"` / `"conveyor"` / `"flash"` を返すこと。
4. `oilThicknessId` が `null` / `undefined`（DEV直接ジャンプ時）でも例外を投げず、`order.thickness` に応じた推奨乾燥機IDを返すこと。

#### Step C（P1）：`public/js/app.js`（7,000行超）から乾燥工程を `public/js/stages/drying.js` へ分離
今回の機能追加完了後、分岐が最も集中している乾燥工程（`renderDrySubstep`・`getInkDensityProfile`・ガイド非表示HUD連携・3D乾燥機クリック連携）を `public/js/stages/drying.js` として最初にモジュール分割する。
