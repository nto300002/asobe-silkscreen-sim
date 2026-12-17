# セキュリティ監査 & アプリ全体リファクタリング調査レポート

- **対象プロジェクト**: SILKSCREEN STUDIO 3D (`asobe-silkscreen-sim`)
- **想定本番URL**: `https://asobe-silkscreen-sim.asobe.workers.dev`
- **監査対象ファイル**: `src/worker.js`（940行）、`public/js/api.js`（154行）、およびフロントエンド／3D／CSS全体（総計 18,846行）
- **前提テスト状況**: `npm test` 24/24 PASS（本ドキュメント作成時点）

---

## 第1部：Google認証・API保護 セキュリティ監査

### 1.1 すでに堅牢に実装されている防御（確認済み）

以下のコア防御は `src/worker.js` に正しく実装されており、重大な認証バイパスやIDOR（他人のデータ改ざん・閲覧）は発生しない設計となっている。

| 項目 | 実装箇所 | 評価 |
| --- | --- | --- |
| **OAuth 2.0 + PKCE (S256) + state 検証** | `src/worker.js` L421–484 | 32バイト乱数の `state` と `code_verifier` を生成し、コールバック時に定数時間比較 `timingSafeEqual()` で検証している。 |
| **セッショントークンのハッシュ保存 & Cookie属性** | `src/worker.js` L136–141, L346–353 | 生トークンはクライアントの Cookie のみに保持し、D1 `sessions` テーブルには `SHA-256` ハッシュを保存。Cookie は `HttpOnly; SameSite=Lax`（HTTPS時は `Secure` 付与）。 |
| **厳格な IDOR 対策** | `src/worker.js` L577, L598, L666, L769 | `GET/PATCH /api/me`、`GET /api/scores?scope=mine`、`POST /api/scores` の `user_id` はリクエストボディを一切信用せず、すべてサーバー側の `resolveSessionUser()` から解決している。 |
| **ローカルモック認証の二重ガード** | `src/worker.js` L152–154, L537–541 | `POST /api/auth/dev-login` は `isLocalHostname(request) && env?.AUTH_MODE === "mock"` の両方を満たさない限り `404` を返すため、本番ドメインでは有効化されない。 |
| **SQLインジェクション対策 & サーバー側スコア再計算** | `src/worker.js` 全体 | D1 クエリはすべて `.bind(...)` によるパラメータバインドを使用。スコア合計もクライアント送信値をそのまま信用せずサーバー側で再計算している。 |
| **スコア投稿のIPレート制限** | `src/worker.js` `POST /api/scores` | 1分あたり15リクエスト上限（超過時 `429`）を実装済み。 |

---

### 1.2 🔴 本番デプロイ前に修正すべき高優先度リスク（4件）

#### [SEC-1] 個人データAPIの `Cache-Control: no-store` 欠落 & ワイルドカード CORS
- **該当箇所**: `src/worker.js` L7–11, L35–44
- **現状の問題**:
  1. `jsonResponse()` に `Cache-Control: no-store` が設定されておらず、認証・個人情報レスポンス（`/api/auth/me`, `/api/me`, `/api/scores?scope=mine`）がプロキシやブラウザキャッシュに残留するリスクがある。
  2. `CORS_HEADERS` が `"Access-Control-Allow-Origin": "*"` となっている。同一オリジン構成（Workers が静的アセットと API を同一ドメインで配信）ではワイルドカード CORS は不要であり、攻撃面を広げるだけになる。
- **修正案**:
  - 同一オリジン運用を前提に `Access-Control-Allow-Origin: "*"` を削除する（別オリジンからのアクセスが必要な場合のみ `env.APP_ORIGIN` と完全一致検証する）。
  - `jsonResponse()` にオプション（デフォルトまたは認証系すべて）で `"Cache-Control": "no-store"` と `"Vary": "Cookie"` を付与する。

```js
// 例: src/worker.js
function jsonResponse(data, status = 200, extraCookies = [], { cacheControl = "no-store" } = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": cacheControl,
    "Vary": "Cookie",
  });
  for (const cookie of extraCookies) {
    headers.append("Set-Cookie", cookie);
  }
  return new Response(JSON.stringify(data), { status, headers });
}
```

#### [SEC-2] 状態変更エンドポイントの `Origin` / `Sec-Fetch-Site` 検証（CSRF多層防御）の欠落
- **該当箇所**: `POST /api/auth/logout`（L560）、`PATCH /api/me`（L594）、`POST /api/scores`、`POST /api/auth/dev-login`（L537）
- **現状の問題**:
  - セッション Cookie は `SameSite=Lax` で保護されているが、サブドメインやプロキシ経由のクロスサイトリクエストに対する明示的な `Origin` チェックがない。
- **修正案**:
  - すべての状態変更メソッド（`POST`, `PATCH`, `PUT`, `DELETE`）の入口で `verifySameOrigin(request, env)` を実行し、`Origin` ヘッダが存在する場合は期待オリジン（`getAppOrigin(request, env)`）と一致しないリクエストを `403 Forbidden` で拒否する。併せて `Sec-Fetch-Site` が `"cross-site"` の場合も拒否する。

```js
function verifySameOrigin(request, env) {
  const secFetchSite = request.headers.get("Sec-Fetch-Site");
  if (secFetchSite === "cross-site") return false;
  const origin = request.headers.get("Origin");
  if (!origin) return true; // 非ブラウザCLIや同一オリジンGET等（必要に応じて厳格化可）
  return origin === getAppOrigin(request, env);
}
```

#### [SEC-3] OAuth コールバックのエラー時 Cookie 残留・`avatar_url` スキーム未検証・`email_verified` 未確認
- **該当箇所**: `src/worker.js` L455–458, L516–530
- **現状の問題**:
  1. L455–458: Google から `?error=access_denied` 等で戻された際、`clearTxCookie` を付与せずリダイレクトしているため、一時トランザクション Cookie（`ss_oauth_tx`）が最大10分間残留する。
  2. L529: `profile.picture` を文字数制限のみでそのまま保存している。万一フロントエンド側で属性展開された際に危険なスキーム（`javascript:` 等）が混入しないよう `https://` 限定にすべき。
  3. L517: `profile.email_verified` を確認していない（Google アカウントのメールアドレスを識別・表示用途に使う場合、`email_verified === true` の確認、あるいは未検証時は `email: ""` とするのが安全）。
- **修正案**:
  - `clearTxCookie` の生成を L455 より前に移動し、`oauthError` 分岐でも `redirectResponse(..., [clearTxCookie])` とする。
  - `avatar_url` は `new URL(profile.picture)` でパースし `protocol === "https:"` の場合のみ採用、それ以外は `""` にする。
  - `email` は `profile.email_verified === true` の場合のみ保存する。

#### [SEC-4] `PATCH /api/me` の `preferences` 文字列切り詰めによる JSON 破損 & キー無制限・レート制限なし
- **該当箇所**: `src/worker.js` L620–636
- **現状の問題**:
  1. L625: `const prefsStr = JSON.stringify(nextPrefs).slice(0, 4000);` — 4000バイトを超えた場合、途中で切られた**壊れた JSON 文字列**が D1 に保存され、次回 `JSON.parse()` 時にユーザー設定が読み込めなくなる。
  2. `body.preferences` のキーをホワイトリスト制限していないため、任意キーの大量書き込みが可能。
  3. `PATCH /api/me` にはレート制限がかかっていない。
- **修正案**:
  - 許可キーのホワイトリスト（例：`ALLOWED_PREF_KEYS = new Set(["guideVisible", "soundEnabled", "lastOrderId", ...])`）を定義してフィルタリングする。
  - `JSON.stringify(nextPrefs).length > 4000` の場合は切り詰めず **`400 Bad Request`** を返す。
  - `PATCH /api/me` にもユーザー単位／IP単位のレート制限（例：30 req/min）を適用する。

---

### 1.3 🟡 中〜低優先度の運用改善（3件）

| ID | 対象 | 内容と改善策 |
| --- | --- | --- |
| **SEC-5** | `src/worker.js`（D1 `sessions` テーブル） | 期限切れセッション行が永続的に蓄積する。ログイン時（`upsertUserAndCreateSession`）または確率的（例：10%の確率）に `DELETE FROM sessions WHERE expires_at <= datetime('now')` を実行して自動掃除する。 |
| **SEC-6** | `public/js/api.js` L6, L145 | ログイン中であってもスコアが共通の `localStorage` キー（`silkscreen_studio_scores_v1`）に保存される。共有端末で別アカウントに切り替えた際にオフラインキャッシュが混在する恐れがあるため、認証中は `localStorage` へのスコア保存をスキップするか、キーに `user.id` を含める（例：`silkscreen_studio_scores_v1:${userId}`）。 |
| **SEC-7** | `src/worker.js`（`postRateBuckets`） | 現在のインメモリ `Map` によるレート制限は Worker Isolate ごとに独立しており、高負荷・複数リージョン分散時には厳密な上限にならない。本番公開時は Cloudflare Dashboard の **WAF Rate Limiting Rules**（例：`/api/scores`, `/api/me`, `/api/auth/*`）を併用する。 |

---

### 1.4 本番デプロイ前セキュリティチェックリスト

本番URL `https://asobe-silkscreen-sim.asobe.workers.dev` への初回デプロイ前に以下を確認する。

- [ ] **SEC-1 〜 SEC-4** の修正を適用し、`tests/worker-api.test.mjs` に回帰テストを追加して全件 PASS させる
- [ ] `wrangler.jsonc` に秘密情報（`GOOGLE_CLIENT_SECRET` 等）が含まれていないことを確認する
- [ ] 本番用 D1 データベースを作成し、`wrangler.jsonc` の `database_id` とスキーママイグレーションを適用する
- [ ] Cloudflare Workers の環境変数・Secrets を設定する：
  - Plaintext vars: `AUTH_MODE=google`, `APP_ORIGIN=https://asobe-silkscreen-sim.asobe.workers.dev`, `GOOGLE_CLIENT_ID=<本番ID>`
  - Secret (`wrangler secret put`): `GOOGLE_CLIENT_SECRET`
- [ ] Google Cloud Console の「承認済みのリダイレクト URI」に `https://asobe-silkscreen-sim.asobe.workers.dev/api/auth/callback` が登録されていることを確認する
- [ ] 本番デプロイ後、`POST https://asobe-silkscreen-sim.asobe.workers.dev/api/auth/dev-login` が **`404`** を返すことを確認する
- [ ] 本番デプロイ後、未ログインで `GET /api/me` が **`401`**、`Cache-Control: no-store` がレスポンスヘッダに付与されていることを確認する

---

## 第2部：アプリ全体リファクタリング・ロードマップ

### 2.1 コードベース規模の現状（総計 18,846行）

| ファイル | 行数 | 割合 | 課題・所見 |
| --- | ---: | ---: | --- |
| `public/js/app.js` | 7,011 | 37.2% | **最優先分割対象**。全工程ロジック・状態管理・UIイベント・認証UI・開発ツールが単一ファイルに集中。 |
| `public/js/scene.js` | 4,449 | 23.6% | **高優先分割対象**。全3D機材ビルダー・手のモデル・アニメーション・テクスチャ生成が単一クラスに集約。 |
| `public/styles.css` | 2,965 | 15.7% | `z-index` の階層管理が散在しており、モーダル・ガイド・HUDの重なり順バグを招きやすい。 |
| `tests/*.mjs` | 1,078 | 5.7% | 24テストが整備済み（リファクタリング時の安全網として活用可能）。 |
| `src/worker.js` | 940 | 5.0% | ルーティング・認証・D1アクセス・スコア計算が1ファイルに混在。 |
| `public/index.html` | 609 | 3.2% | 妥当な規模。 |
| `public/js/orders.js` | 547 | 2.9% | 9案件定義が整理済み。 |
| `public/js/artwork.js` | 422 | 2.2% | 妥当な規模。 |
| `public/js/collectionViewer.js` | 382 | 2.0% | 独立モジュールとして分離済み（良好）。 |
| `public/js/curingRules.js` | 192 | 1.0% | 純粋ロジックとして分離済み（良好）。 |
| `public/js/api.js` | 154 | 0.8% | 妥当な規模（SEC-6 のみ要調整）。 |
| `public/js/components/bottomProgressGauge.js` | 97 | 0.5% | 再利用UIコンポーネント化の好例。 |
| **合計** | **18,846** | **100%** | — |

---

### 2.2 優先度別リファクタリング計画

#### P0（最優先）：肥大化した中核2ファイルの責務分割

1. **`public/js/app.js`（7,011行）のモジュール分割**
   - すでに分離に成功している `curingRules.js` / `collectionViewer.js` / `bottomProgressGauge.js` のパターンに倣い、独立性の高い工程・UIから段階的に ES Module 化する。
   - **分割候補**:
     - `public/js/stages/exposure.js`: 1回目露光・2回目露光（現在約150行の重複ロジックが存在）を共通化。
     - `public/js/stages/drying.js`: ドライヤー・ヒートガン・フラッシュドライヤー・コンベアドライヤー・ヒートプレスの乾燥工程全体。
     - `public/js/stages/press.js`: 生地合わせ（曲尺）・インク練り・スキージ印刷工程。
     - `public/js/ui/authUi.js`: ログイン状態表示、Googleログイン／モック切替UI、工房名編集同期。
     - `public/js/ui/devTools.js`: テストモードのステージジャンプ・デバッグ補助UI。
   - **効果**: 1ファイルあたりの見通しを 500〜1,000行以内に収め、以前発生した `else if` 欠落や構文エラーの再発リスクを大幅に低減。

2. **`src/worker.js`（940行）の3層分割**
   - **分割構成**:
     - `src/auth.js`: OAuth 2.0 PKCE、セッション発行／検証、Cookie 生成、Origin CSRF 検証、モック認証ガード。
     - `src/db.js`: `ensureSchema()`、D1 クエリ群（users / sessions / user_settings / scores）、期限切れセッション掃除。
     - `src/worker.js`: HTTP ルーティング、レスポンスヘッダ制御、レート制限、静的アセットフォールバックのみ。
   - **効果**: セキュリティ監査・単体テスト（`tests/worker-api.test.mjs`）の保守性が飛躍的に向上。

#### P1（高優先）：3Dシーンの共通化と機材ビルダー分離

3. **`public/js/scene.js`（4,449行）の部品化**
   - **手のモデル共通化**: 糊付け・曲尺・ドライヤー・ヘラ・棚収納など約8箇所に類似の手／腕ジオメトリ生成処理が重複している。共通ビルダー `public/js/scene/buildArticulatedHand.js`（棚収納で導入した `CapsuleGeometry` ベースの造形を標準化）へ統合する。
   - **機材ステーション別分割**: 大型機材（`uvExposureUnit.js`, `conveyorDryer.js`, `flashDryer.js`, `heatPress.js`, `dryingRack.js`）を `public/js/scene/stations/` 配下へ分離し、`StudioScene` はステーションの統括とカメラ・ライティング制御に専念させる。
   - **CanvasTexture ヘルパー統一**: ラベル・バッジ・メモリ表示用の動的 `CanvasTexture` 生成を共通ユーティリティ化し、破棄漏れ（VRAMリーク）を防ぐ。

#### P2（中優先）：CSSレイヤー整理 & ツールチェイン改善

4. **`public/styles.css`（2,965行）の `z-index` 一元管理**
   - `:root` にレイヤー変数を定義し、数値の直書きを廃止する。
   ```css
   :root {
     --z-canvas: 1;
     --z-hud: 20;
     --z-guide: 40;
     --z-modal: 60;
     --z-toast: 80;
     --z-dev-overlay: 100;
   }
   ```
5. **`package.json` の ESM 警告解消**
   - `npm test` 実行時に出力される `MODULE_TYPELESS_PACKAGE_JSON` 警告について、`package.json` に `"type": "module"` を設定する（既存 `.mjs` テストおよび Cloudflare Workers バンドルへの影響を確認した上で適用）。

---

### 2.3 リファクタリング実施時の安全ガイドライン

1. **テストファーストでの分割**: 分割前に必ず `npm test`（現状 24/24 PASS）を実行し、1モジュール切り出すごとにテストとローカル `wrangler dev` でのスモーク確認を行う。
2. **セキュリティ修正（SEC-1〜SEC-4）を先行**: `src/worker.js` の分割と同時に、またはその直前に SEC-1〜SEC-4 を実装し、`tests/worker-api.test.mjs` に以下4ケースを追加する。
   - `Cache-Control: no-store` が `/api/auth/me`・`/api/me`・`/api/scores?scope=mine` に付くこと
   - 異オリジン `Origin` からの `POST /api/scores`・`PATCH /api/me`・`POST /api/auth/logout` が `403` で拒否されること
   - `/api/auth/callback?error=access_denied` で `ss_oauth_tx` がクリアされること
   - `PATCH /api/me` で 4000バイト超の `preferences` を送った場合に `400` となり既存設定が破損しないこと
3. **仕様ガードの維持**: タイトル画面の9案件・開発モード動線は `specs/title-entry.spec.json` と `tests/title-entry.test.mjs` で保護されているため、`app.js` 分割時もこれらの検証がすべて PASS する状態を維持する。
