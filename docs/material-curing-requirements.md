# 素材別案件拡張・乾燥工程ロジック・3Dヒートプレス機 要件定義書（確定版）

- **正本（Single Source of Truth）**: `docs/material-curing-requirements.md`（※本書を唯一の正本とし、別名コピーは作成・維持しない）
- **対象プロジェクト**: SILKSCREEN STUDIO 3D (`asobe-silkscreen-sim`)
- **最終更新**: 2026-12-17（設計レビュー7項目をすべて反映・確定）
- **目的**: シルクスクリーン現場の物理メカニズム（明度差・素材吸水性・特殊インク・洗濯堅牢度）をゲームルールと素材別案件へ体系的に落とし込み、案件ごとの最適な乾燥工程（仮乾燥・本乾燥・ヒートプレス仕上げ）および3Dヒートプレス機モデルを導入する。

---

## 1. インク厚塗り・重ね刷り判定の4パラメータ

| # | パラメータ | ゲーム内区分 | 現場ルール（厚塗り・重ね刷り要件） |
| :--- | :--- | :--- | :--- |
| 1 | **明度差（隠蔽力）** | `contrast`: `"low"` / `"high_light_on_dark"` | 濃色生地（黒・ネイビー等）× 淡色インク（白・黄等）は1回刷りだと透けるため**2回刷り**が必須。 |
| 2 | **生地の吸水性・織り目** | `absorption`: `"non_absorbent"` / `"standard"` / `"high_coarse"` | **非吸収素材**（ポリエステル）は厚塗りすると剥がれやすいため**薄塗り・1回刷り**が基本。<br>**粗繊維・高吸収素材**（帆布・裏起毛スウェット）は1層目が沈み込むため**厚塗り／2回刷り**が必要。 |
| 3 | **インク種別・特殊効果** | `inkEffect`: `"water_dye"` / `"oil_standard"` / `"rubber"` / `"puff_thick"` | 染み込み水性は薄塗り1回。ラバー・発泡（パフ）は物理膜・立体形成のため厚塗り＋コンベア低速本乾燥が必要。 |
| 4 | **洗濯堅牢度・耐久性要件** | `durability`: `"normal"` / `"high_workwear"` | 作業着・ユニフォーム等の高耐久要件では、仮乾燥後の**ヒートプレス仕上げ**による定着強度底上げ＆平滑化を推奨。 |

---

## 2. 素材別 案件ラインナップ（既存5件＋新規4件＝計9件）

### 2.1 全9案件サマリー

| ID | 案件名 | 生地・素材 | インク種別・色 | 推奨厚塗り度 | 必要パス数 | `curingPlan`（パス別・ステップ別推奨乾燥機） |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `order-coffee` *(既存)* | 自家焙煎カフェのオリジナルトート | 12oz厚手帆布（粗繊維） | 油性・ネイビー | 厚塗り | 1回 | Pass1 Step0: `["flash"]`（本乾燥） |
| `order-band` *(既存)* | インディーズバンドのツアーTシャツ | 5.6oz標準綿T | 油性・レッド | 標準塗り | 1回 | Pass1 Step0: `["conveyor"]`（本乾燥） |
| `order-bakery` *(既存)* | 町角ベーカリーのスタッフエプロン | 薄手コットンエプロン | 水性・グリーン | － | 1回 | Pass1 Step0: `["hairdryer"]`（水性専用） |
| `order-poster` *(既存)* | 夏のアートイベント限定Tシャツ | 4.5oz薄手綿T | 水性・オレンジ | － | 1回 | Pass1 Step0: `["hairdryer"]`（水性専用） |
| `order-street` *(既存)* | ストリートブランドの黒Tシャツ | 6.2oz黒ヘビー綿T（濃色） | 油性・白（2度刷り） | 厚塗り | **2回** | Pass1 Step0: `["flash"]`（仮乾燥）→ Pass2 Step0: `["conveyor", "flash"]`（本乾燥） |
| **`order-dryfit`** *(新規)* | **ランニングクラブのドライTシャツ** | **ポリエステル100%（非吸収）** | 油性・ブラック | **薄塗り** | 1回 | Pass1 Step0: `["heatgun"]`（薄塗りスポット定着） |
| **`order-hoodie`** *(新規)* | **スケートブランドの裏起毛パーカー** | **10oz裏起毛スウェット（超粗繊維）** | 油性ラバー・白 | **厚塗り** | **2回** | Pass1 Step0: `["flash"]`（仮乾燥）→ Pass2 Step0: `["conveyor", "flash"]`（本乾燥） |
| **`order-workwear`** *(新規)* | **整備工場のスタッフワークジャケット** | **T/Cツイル作業着（高耐久）** | 油性・オレンジ | 標準塗り | 1回 | Pass1 Step0: `["flash"]`（仮乾燥）→ **Pass1 Step1: `["heatpress"]`（プレス本仕上げ）** |
| **`order-puff`** *(新規)* | **ポップアップ限定・立体発泡ロゴT** | **6.0oz綿T（特殊：発泡インク）** | 油性発泡・オレンジ | **厚塗り** | 1回 | Pass1 Step0: `["conveyor"]`（**低速165℃・発泡本乾燥**） |

### 2.2 新規4案件の必須フィールド確定表（`undefined` バグ防止）

| 項目 | `order-dryfit` | `order-hoodie` | `order-workwear` | `order-puff` |
| :--- | :--- | :--- | :--- | :--- |
| `clientAvatar` | `🏃` | `🛹` | `🔧` | `🫧` |
| `designId` | `"dryfit"` | `"hoodie"` | `"workwear"` | `"puff"` |
| `garmentType` | `"tshirt"` | `"tshirt"` *(厚手ボディ表示)* | `"tshirt"` *(ジャケット用濃色表示)* | `"tshirt"` |
| `packingMethod` | `"hanger"` | `"pack"` *(かさばるため袋＆箱)* | `"hanger"` | `"hanger"` |
| `thickness` | `"thin"` | `"thick"` | `"standard"` | `"thick"` |
| `absorption` | `"non_absorbent"` | `"high_coarse"` | `"standard"` | `"standard"` |
| `inkEffect` | `"oil_standard"` | `"rubber"` | `"oil_standard"` | `"puff_thick"` |
| `durability` | `"normal"` | `"normal"` | `"high_workwear"` | `"normal"` |
| `garmentColor` | `"#e2e8f0"` *(クールグレー)* | `"#1e293b"` *(チャコール黒)* | `"#1f2937"` *(ダークワークグレー)* | `"#faf6ee"` *(生成り白)* |
| `inkId` / `inkColor` | `"charcoal"` / `#14161a` | `"white"` / `#f8fafc` | `"amber"` / `#e76f51` | `"amber"` / `#e76f51` |
| `requiredCoatPasses` | `1` | `2` | `1` | `1` |
| `quantity` / `interactiveBatch` | `40` / `2` | `25` / `2` | `30` / `2` | `35` / `2` |
| `budget` / `materialCost` / `idealQuote` | `46000` / `18000` / `40000` | `68000` / `32000` / `60000` | `58000` / `25000` / `52000` | `52000` / `21000` / `46000` |

---

## 3. 乾燥工程データ構造・状態管理・失敗ドラマ仕様（確定）

### 3.1 `curingPlan` スキーマ（配列統一）
- すべての案件は `curingPlan`（ステップ配列）を持ち、各ステップの **`recommended` は常に文字列配列 `string[]`** とする（単一推奨も `["conveyor"]` のように配列で統一）。
- 例（`order-workwear`）：
  ```js
  curingPlan: [
    { pass: 1, stepIndex: 0, role: "flash", recommended: ["flash"], label: "① 仮乾燥（表面定着）" },
    { pass: 1, stepIndex: 1, role: "press", recommended: ["heatpress"], label: "② ヒートプレス本仕上げ" },
  ]
  ```
- 例（`order-hoodie`）：
  ```js
  curingPlan: [
    { pass: 1, stepIndex: 0, role: "flash", recommended: ["flash"], label: "1回目 仮乾燥（フラッシュ）" },
    { pass: 2, stepIndex: 0, role: "final", recommended: ["conveyor", "flash"], label: "2回目 本乾燥" },
  ]
  ```

### 3.2 同一パス内2段階乾燥と状態管理（`curingStepIndex`）
- `game` 状態に以下2変数を追加し、`startOrder()` / `renderPrintStep()` で初期化、2度刷りパス切替時に `curingStepIndex = 0` へリセットする：
  - `game.curingStepIndex`（数値：`0` 始まり）
  - `game.flashPreCured`（真偽値：現在パスで仮乾燥が完了済みか）
- 乾燥完了時：
  1. 同一 `pass` に次の `stepIndex` が存在する（例：`order-workwear` の Step 0 → Step 1）場合は、`game.curingStepIndex++` して同パス内の次乾燥工程（ヒートプレス）へ連続遷移する。
  2. 同一 `pass` の全乾燥ステップが完了し、`game.printCoatPass < requiredCoatPasses` の場合は `game.printCoatPass++`, `game.curingStepIndex = 0`, `game.flashPreCured = false` として2回目インク工程へ戻る。
  3. 全パス・全ステップ完了で梱包工程（`pack`）へ進む。

### 3.3 乾燥機選択方式と失敗ドラマ（自由選択＋ペナルティあり）
- **方式確定**：**「自由選択＋失敗ドラマあり」** を採用する。
  - 水性案件：`["hairdryer"]` のみ選択可能。
  - 油性案件：`["heatgun", "conveyor", "flash", "heatpress"]` を自由に選択可能（仮乾燥前でも `heatpress` を選択できるため、失敗ルートに到達可能）。
- **コンベアドライヤーの速度プリセット（スコープ確定）**：
  - 複雑な温度入力UIは増やさず、コンベア起動前に **2択の速度プリセット** のみを配置する：
    - `標準モード（160℃・標準速度）`：標準塗り向け
    - `低速・高熱モード（165℃・じっくり）`：厚塗り・ラバー・発泡インク（`order-puff`）向け
- **失敗ペナルティ一覧（`public/js/curingRules.js` に純粋関数で実装）**：
  1. **仮乾燥なし直接ヒートプレス**：`!game.flashPreCured && dryerId === "heatpress"` → 「剥離紙へのインク移行＆デザイン潰れ」警告（乾燥ボーナス 0点・ペナルティ -10点）。仮乾燥後にプレスすれば +15点＆艶出し完了。
  2. **非吸収素材（ポリエステル）への厚塗り**：`order.absorption === "non_absorbent" && oilThicknessId === "thick"` → 「非吸収生地への厚塗りによる剥がれリスク」警告（-5点）。
  3. **厚塗り／発泡インクに対するコンベア速度過速**：`(oilThicknessId === "thick" || order.inkEffect === "puff_thick") && dryerId === "conveyor" && conveyorSpeed !== "slow"` → 「表面のみ乾燥・中が生乾き（発泡不足／洗濯落ちリスク）」警告（-8点）。

---

## 4. 3Dヒートプレス機モデリング＆配置仕様（干渉回避確定）

### 4.1 工房内配置＆視界干渉ガード（重要）
- **設置座標**：**`x = 5.6, y = 0, z = 5.2`**（既存の待機フラッシュ `x = 5.45, z = 2.4` やコンベアカメラ `[9.15, 2.25, 2.55] → [6.65, 1.32, 0.25]` から完全に独立した手前右側エリア）。
- **クローズアップ非表示ガード**：`scene.js` の `setStation(station)` 内で以下を必須適用する：
  ```js
  if (this.heatPressGroup) {
    this.heatPressGroup.visible =
      station === "dry_heatpress" || station === "overview" || station === "showcase";
  }
  ```
- **カメラ視点（`dry_heatpress`）**：`pos: [3.65, 2.35, 6.95], target: [5.6, 1.38, 5.15]`（左斜め前からクラムシェル開閉・赤シリコンパッド・黄色CAUTIONステッカー・青色デジタル温度表示が一望できるアングル）。

### 4.2 3Dパーツ構成（添付画像準拠：左＝閉 / 右＝開）
1. **黒スチール作業台＋ツインレールベース**（4隅シルバー固定ブラケット）
2. **下部プラテン**：アルミ台座 ＋ **赤色耐熱シリコンパッド** ＋ プリント済み生地（`garmentTexture`）＋ 半透明の**剥離紙（シリコンペーパー）**
3. **後部ヒンジ柱＆青色LEDデジタルコンソール**（`165℃ / 12s` 表示＋3操作ボタン）
4. **上部マットブラック・ヒートプラテン**（前面右側に黄色 `CAUTION` 警告ステッカー）
5. **クラムシェル開閉レバー（肉抜きツインアーム＋黒リブグリップ）**：
   - **開状態（右画像）**：ヒンジ角 **+50°** で大きく開口（生地＆剥離紙セット／仕上がり確認）
   - **閉状態（左画像）**：ヒンジ角 **0°** で上下プラテン完全密着・水平ロック（プレス中＋完了時に湯気エフェクト）

### 4.3 ヒートプレス操作フロー（ガイド非表示でも完結）
1. **① 生地＆剥離紙をセット**（3Dクリックまたは `1` キー）
2. **② レバーを閉じて熱プレス発動**（左画像の閉状態へアニメ → タイマーカウントダウン → 湯気エフェクト、3Dクリックまたは `2` / `Enter` キー）
3. **③ 自動オープン（右画像の開状態）** → 剥離紙オフ → 完了

---

## 5. UI・アーキテクチャ・テスト設計（保守性確保）

1. **タイトル画面9案件対応（`public/index.html` / `public/styles.css`）**：
   - `#order-grid` をデスクトップ **3列コンパクトグリッド** とし、上部に素材フィルタチップ（`すべて` / `綿・帆布` / `ポリ・作業着` / `2度刷り・特殊`）を配置して `#dev-entry-box` が過度に下へ押し出されないようにする。
2. **純粋関数モジュール分離（`public/js/curingRules.js`）**：
   - `app.js` へのロジック肥大化を防ぐため、`getAvailableDryers` / `getRecommendedOilThickness` / `getActiveCuringStep` / `evaluateCuringResult`（推奨判定＋3種失敗ペナルティ計算）を **`public/js/curingRules.js`** に切り出す。
3. **Spec-DSL＆自動テスト更新**：
   - `specs/title-entry.spec.json` と `tests/title-entry.test.mjs` を9案件対応へ更新。
   - `tests/drying-rules.test.mjs` に `curingRules.js` の全分岐（2段階乾燥進行・仮乾燥なしプレス失敗・非吸収厚塗り警告・発泡コンベア低速判定・`recommended` 配列判定）のユニットテストを追加。

---

## 6. 実装フェーズ計画

1. **Phase 1（ルール＆データ）**：`public/js/curingRules.js` 新設、`public/js/orders.js`（9案件＋`curingPlan`＋`heatpress`追加）、`public/js/artwork.js`（新4デザイン追加）
2. **Phase 2（3Dヒートプレス機）**：`public/js/scene.js` に `_buildHeatPressStation()`（`x=5.6, z=5.2`＋非表示ガード）、開閉アニメ、剥離紙・湯気、`dry_heatpress` カメラ＆レイキャスト実装
3. **Phase 3（工程統合＆タイトルUI）**：`public/js/app.js` に `curingStepIndex`・コンベア2択速度・ヒートプレス操作UI・失敗ペナルティ統合、タイトル3列＋素材フィルタ実装
4. **Phase 4（検証）**：`specs/title-entry.spec.json`・`tests/*.test.mjs` 更新、`npm test` 全パス確認
