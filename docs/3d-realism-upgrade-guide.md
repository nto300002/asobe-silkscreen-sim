# SILKSCREEN STUDIO 3D — 3D質感・リアル化 実装手順書（改訂版）

作成日: 2026-12-16 / 改訂日: 2026-12-17  
対象プロジェクト: `asobe-silkscreen-sim`（Three.js `0.170.0` / バニラJS / Cloudflare Workers Static Assets）

この手順書は、現在のローポリ・フラット寄りの3D表現を、**ビルドツール不要・軽量なまま段階的にリアルな質感へ引き上げる**ための作業ガイドです。  
費用対効果の高い **Phase 1 → Phase 2 → Phase 3** の順に適用するだけでも見た目が劇的に変わります。

---

## Phase 0: 事前準備（Three.js アドオンの安全な有効化）

### 目的
`RoomEnvironment`・`RoundedBoxGeometry`・`GLTFLoader`・ポストプロセス等の Three.js 標準アドオンを、**Three.js 本体の2重ロードを起こさず**ビルドなしで `import` できるようにする。

> [!WARNING]
> `esm.sh` で `"three/addons/": "https://esm.sh/three@0.170.0/examples/jsm/"` を単純追加すると、アドオン内部の `import ... from 'three'` が別バンドルを解決し、Three.js が2重読み込みされるリスクがあります。**必ず `jsdelivr` の ESM パスに統一する**のが安全です。

### 手順
1. `public/index.html` の `importmap` を `jsdelivr` の公式 ESM パスへ統一する。

```html
<script type="importmap">
  {
    "imports": {
      "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
      "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
    }
  }
</script>
```

2. `http://localhost:8787` をリロードし、DevTools Console に `Multiple instances of Three.js being imported` や 404 が出ないことを確認する。

---

## Phase 1: 環境マップ（IBL）＋ライティング・接地影の刷新【最優先】

### 目的
金属・ガラス・光沢樹脂に「周囲の部屋の映り込み」を与え、ベタ塗りCG感を一気に解消する。

### 手順
1. `public/js/scene.js` の先頭で `RoomEnvironment` をインポートする。

```js
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
```

2. `StudioScene` のコンストラクタ（`this.renderer` 初期化直後、既存 L41–44 付近）を以下のように調整し、環境マップ（IBL）を設定する。

```js
this.renderer.shadowMap.enabled = true;
this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
// 既存 1.15 のまま IBL を足すと白プラテン・白Tシャツが白飛びするため 1.00 付近へ調整
this.renderer.toneMappingExposure = 1.0;

// 外部HDR不要のスタジオ環境反射（金属・ガラス・光沢プラに自然な反射が乗る）
const pmrem = new THREE.PMREMGenerator(this.renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
this.scene.environment = envRT.texture;
this.scene.environmentIntensity = 0.65; // 明るすぎれば 0.50〜0.65 の範囲で微調整
pmrem.dispose();
```

3. `_buildLights()` の既存ライトと影設定を調整する。
   - **白飛び防止**：`HemisphereLight` およびメイン `DirectionalLight` の `intensity` を現行値から **20〜30% 絞る**（IBL が間接光を補うため、既存ライトが強いままだと白プラテンの黒縦線や淡色Tシャツのコントラストが落ちる）。
   - **影品質**：メイン `DirectionalLight` に `shadow.mapSize.set(2048, 2048)`・`shadow.bias = -0.0004`・`shadow.normalBias = 0.02` を設定する。
   - ※ `PCFSoftShadowMap` では `shadow.radius` は無視されるため設定しない（影のぼかし幅を明示制御したい場合のみ `THREE.PCFShadowMap` に変更して `shadow.radius = 2.5` を指定する）。
4. 主要機材（回転台・コンベアドライヤー・フラッシュ乾燥機・作業台）の床接地面（`y = 0.004`）に、放射グラデーションの薄い黒い影プレーン（接地影: Contact Shadow）を敷く。

### 完了確認（比較対象 DEV ステージ: `6-2.スプレー糊`, `6-4.インク`, `6-6.乾燥機`）
- [ ] 白プラテンと白Tシャツが白飛びせず、黒縦線とデザイン輪郭がくっきり見える
- [ ] コンベアドライヤー（青金属）・フラッシュ乾燥機（黒金属）・鉄板・曲尺に自然な光のグラデーションと反射が出る
- [ ] 機材が床から浮いて見えない

---

## Phase 2: ポリゴン感の解消（面取り・丸み・分割数アップ）

### 目的
`BoxGeometry` の「90度の鋭利な角」をなくし、現実の物体のような微細なハイライトをエッジに乗せる。

### 手順
1. `public/js/scene.js` で `RoundedBoxGeometry` をインポートする。

```js
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
```

2. 目に留まりやすいオブジェクトの**本体箱のみ** `RoundedBoxGeometry(w, h, d, segments, radius)` へ差し替える（`segments` は `3` で軽量かつ十分滑らか）。

| 対象オブジェクト | 変更前 | 変更後（目安） | UV / レイキャスト上の注意点 |
| --- | --- | --- | --- |
| 版の木枠（4辺） | `BoxGeometry` | `RoundedBoxGeometry(..., 3, 0.008)` | 上下の 22.5cm 定規は既存の別 `PlaneGeometry`（`topEdgePlane` / `bottomEdgePlane`）を維持する |
| プラテン本体・作業台天板 | `BoxGeometry` | `RoundedBoxGeometry(..., 3, 0.012)` | プラテン上面の黒縦線・糊テクスチャは歪み防止のため別 `PlaneGeometry` に載せるか `BoxGeometry` を維持する |
| スキージ木製ハンドル | `BoxGeometry` | `RoundedBoxGeometry(..., 3, 0.014)` | そのまま置換可 |
| コンベアドライヤー筐体・スイッチ本体 | `BoxGeometry` | `RoundedBoxGeometry(..., 3, 0.01)` | スイッチ前面のアイコン `iconPlane`・パネル面 `swFace` は別 `PlaneGeometry` のまま維持する |
| フラッシュ乾燥機ヘッド | `BoxGeometry` | `RoundedBoxGeometry(..., 3, 0.012)` | `raycastFlashDryer` 対象の親子構造を維持する |

> [!IMPORTANT]
> `RoundedBoxGeometry` は角丸分だけ面の UV が伸縮するため、**目盛り・黒縦線・文字ラベルなど精度が重要なテクスチャを直貼りするメッシュには使わず**、本体のみを角丸にして表示面は既存の `PlaneGeometry` を重ねたまま維持してください。

3. **手・腕のモデリングを箱からカプセルへ変更する**（対象: スプレー糊を持つ手、曲尺を持つ手、生地を持つ両手、ドライヤーを持つ手、版を触る手）。
   - 前腕・手首: `CapsuleGeometry(radius, length, 8, 16)`
   - 手のひら: `RoundedBoxGeometry(0.10, 0.04, 0.11, 3, 0.015)`
   - 指（4〜5本）: 細い `CapsuleGeometry(0.012, 0.055, 6, 10)` を軽く曲げて並べる
4. **円筒・回転体の滑らかさ向上**:
   - インク瓶・スプレー缶・ドライヤーバレル・ポリタンクのキャップの分割数を `16` → `32〜40` に上げる。
   - 輪郭に丸みがある部品（ドライヤー本体・インク瓶の肩・スプレー缶のドーム）は `THREE.LatheGeometry(points, 36)` で一体成型する。

### 完了確認（比較対象 DEV ステージ: `5-2.版ドライヤー`, `6-2.スプレー糊`, `6-5.スキージ`）
- [ ] 画面アップで角張ったブロック感が消えている
- [ ] プラテン中央の黒縦線・22.5cm 定規・コンベアスイッチ文字に歪みやズレがない

---

## Phase 3: プロシージャル PBR マテリアル化（外部画像不要・別モジュール分離）

### 目的
単色のプラスチック感を消し、「布」「木」「濡れたインク」「乾いた乳剤」「塗装金属」の素材ごとの手触り差を出す。

### 手順
1. `public/js/scene.js` はすでに 3,300 行超のため、**テクスチャ生成ロジックは必ず `public/js/textures.js` に分離**して新設する（シングルトンキャッシュし、同じ素材で `CanvasTexture` を重複生成しない）。

```js
// public/js/textures.js
import * as THREE from "three";

export function createProceduralTexture(size, drawFn, { repeat = 1, isColor = false } = {}) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  drawFn(c.getContext("2d"), size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
```

2. 素材別の推奨 PBR パラメータを適用する。

| 素材 | マテリアル | 推奨設定 |
| --- | --- | --- |
| **生地（Tシャツ・トート・エプロン）** | `MeshPhysicalMaterial` | 細かい縦横織り目の `bumpMap`（`bumpScale: 0.008`）+ `roughness: 0.92` + **`sheen: 0.55` / `sheenRoughness: 0.75`**（布の起毛感） |
| **木材（版の木枠・作業台・スキージ）** | `MeshStandardMaterial` | 木目 `map` + 木目グレースケールの `bumpMap`（`bumpScale: 0.006`）+ `roughness: 0.68` |
| **濡れたインク・インク溜まり** | `MeshPhysicalMaterial` | `roughness: 0.18` + **`clearcoat: 0.9` / `clearcoatRoughness: 0.12`**（濡れた艶） |
| **乳剤（乾いた版面）** | `MeshStandardMaterial` | 細かいメッシュ織り目の `bumpMap`（`bumpScale: 0.004`）+ `roughness: 0.62` |
| **塗装金属（青コンベア・黒フラッシュ）** | `MeshStandardMaterial` | 微細な梨地ノイズの `bumpMap`（`bumpScale: 0.003`）+ `metalness: 0.65` + `roughness: 0.36` |
| **クリア樹脂（インク容器・OPP袋）** | `MeshPhysicalMaterial` | **`transparent: true, opacity: 0.30〜0.38` + `clearcoat: 1.0` + `roughness: 0.08`**（※下記注意参照） |

> [!CAUTION]
> クリア樹脂（インク容器・OPP袋）に **`transmission` は使用しないでください**。Three.js の `transmission` は毎フレーム追加のフルシーン描画パスが走り重くなるうえ、内部にある他の `transparent: true` メッシュ（インク表面・半透明エフェクト等）が透過描画されず消えてしまいます。

3. 既存の `this.garmentTexture`（印刷デザイン描画用Canvas）はそのまま `map` に使い、`textures.js` で生成した「布織り目 `bumpMap`」だけを `garmentMat.bumpMap` に追加することで、**印刷ロジックを一切壊さず布の質感だけリアル化**できる。
4. `tests/title-entry.test.mjs` の構文チェック対象に `public/js/textures.js` が自動で含まれる（`public/js/*.js` 走査）ことを `npm test` で確認する。

### 完了確認（比較対象 DEV ステージ: `3-2.フィルム貼`, `6-4.インク`, `6-7.納品梱包`）
- [ ] インクの「濡れた光沢」と生地の「マットな織り目」の対比がはっきり見える
- [ ] インク容器の中身（渦巻きインク・ヘラ）と OPP 袋の中身（プリント済み納品物）が正しく透けて見える

---

## Phase 4: 主役機材のみ `.glb`（Draco圧縮）モデルへ差し替える（任意・高品質化）

### 目的
プロシージャル造形では限界のある有機形状や工業機械のディテール（ボルト・ケーブル・通気ルーバー・人間の手）をフォトリアルにする。

### 優先的に差し替えると効果的な4モデル
1. **手・前腕（ポーズ別）**
2. **T字ドライヤー（Panasonic系シルエット＋吸気メッシュ）**
3. **SLK-CK1220 コンベアドライヤー**
4. **4ステーション回転台（PAT系プレス機）**

### 手順
1. **モデル準備（Blender）**:
   - スケールを **1 unit = 1m** に統一し、原点（Origin）を現在の `scene.js` の配置基準に合わせる。
   - マテリアルはすべて Principled BSDF（テクスチャ解像度は 1024×1024 以下、WebP / JPEG 圧縮）にする。
   - **glTF 2.0（`.glb`）** 形式で **Draco 圧縮 ON** にしてエクスポートする（目標サイズ: 1モデル 200〜500KB）。
   - `public/models/` に配置する（Cloudflare Workers の Static Assets から `/models/xxx.glb` でそのまま配信される）。
2. **読み込みコード（`public/js/scene.js`）**:

```js
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.7/");
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

// 既存グループの見た目だけ差し替え（アニメーション・レイキャスト用の親Groupは維持！）
gltfLoader.load("/models/hair_dryer.glb", (gltf) => {
  const model = gltf.scene;
  model.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  // 既存の plateDryer / handDryer 内の簡易メッシュを置き換える
});
```

3. **重要**: 移動・回転・レイキャスト判定を行う親 `THREE.Group` と `userData`（例: `userData.conveyorSwitch`, `userData.weightKey`, `userData.packTarget`）はそのまま維持し、**見た目の子メッシュだけ差し替える**ことでゲームロジックへの影響をゼロにできる。

---

## Phase 5: ポストプロセス＆工房ディテール仕上げ（任意）

### 目的
UV露光・フラッシュ乾燥機の熱感・工房全体の空気感を映画的に仕上げる。

### 手順
1. `EffectComposer` + `RenderPass` + `UnrealBloomPass` + `OutputPass` を導入する。
   - **ジャギー防止（必須）**：デフォルトの `EffectComposer` は MSAA が無効になりエッジがギザギザになるため、WebGL2 のマルチサンプル `WebGLRenderTarget` を渡す。

```js
const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
  samples: 4,
  type: THREE.HalfFloatType,
});
this.composer = new EffectComposer(this.renderer, rt);
```

   - **UIラベル滲み防止（必須）**：`UnrealBloomPass` の `threshold` を **`1.05〜1.15`**（HDR 領域のみ発光）に設定し、`strength: 0.30` / `radius: 0.35` と控えめにする。これにより白いプラテンや `MeshBasicMaterial` の自発光ラベル（コンベアスイッチ・UVタイマー液晶・段ボール「納品用」）は滲まず、**`emissiveIntensity > 1.2` のUVライト・フラッシュヒーター・ONランプだけ**がふわっと光る。
2. 工房の背景ディテールを追加する。
   - 床のコンクリートに微細な汚れ・クラックの `roughnessMap`
   - 天井の蛍光灯バー（`emissive` 付き）を追加して金属面に細長いハイライトを落とす
   - 壁際の幅木・電源コード・予備のインク缶・Tシャツの積み山を背景に配置
3. **負荷対策・切り戻し基準**:
   - `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))` を維持する。
   - モバイル端末や低FPS時（実測 45fps 未満）は `this.composer` を使わず直接 `this.renderer.render()` へフォールバックできる「画質切替（標準 / 高画質）」フラグを用意する。

---

## 検証・回帰確認チェックリスト（各Phase完了時に実施）

1. **自動テスト実行**:
   ```bash
   npm test
   ```
   - 全JS構文チェック・DOM整合性・タイトル4案件＆テストモード表示が **PASS** すること。
   - ※ `npm test` は Node 上の構文・起動テストのため、**WebGL レンダリングとアドオン読み込みは必ず実ブラウザの DevTools Console でエラー0件を確認する**。
2. **見た目・操作の目視確認（DEVテストバーで主要工程を巡回）**:
   - [ ] `3-2.フィルム貼`（うら面・フラット）と `6-5.スキージ`（おもて面・凹み）の質感・定規・黒縦線が明瞭か
   - [ ] `4.UV露光` の紫ライト発光・3D液晶タイマー文字の視認性・重し3種（スポンジの気泡 vs 鉄板の金属反射 vs ポリタンクの透け感）
   - [ ] `6-6.乾燥機` の3機種（T字ドライヤー・青コンベアのスイッチ文字視認性・黒フラッシュ）の金属＆発光表現
   - [ ] `6-7.納品梱包` のOPP袋の透け感（中身が見えること）と段ボール「納品用」ラベルの視認性
3. **定量パフォーマンス基準（DevTools Console / Performance）**:
   - `renderer.info.render.calls`（Draw Call 数）が **250 以下** に収まっていること
   - ドラッグ操作中（スキージ・雑巾・スプレー糊）に **55〜60fps** を維持できていること（45fps を下回る場合は Phase 5 の Bloom や高分割ジオメトリを優先的に間引く）
