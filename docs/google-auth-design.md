# SILKSCREEN STUDIO 3D — Google認証＆アカウント別データ分離 設計書

作成日: 2026-12-17  
対象プロジェクト: `asobe-silkscreen-sim`（Cloudflare Workers + D1 + Vanilla JS）

---

## 1. 目的と基本方針

- **目的**: Google アカウントでログインし、**工房名・プレイ履歴・マイスコア・進捗設定をアカウント単位で安全に分離保存**できるようにする。
- **ローカル／本番の段階移行**:
  - **ローカル開発（`AUTH_MODE="mock"`）**: Google Cloud 側のOAuth設定なしで動作する**仮置き認証（複数テストアカウント切替）**を使い、アカウント別データ分離とUI導線を先に完成・検証する。
  - **本番運用（`AUTH_MODE="google"`）**: 環境変数とシークレットを差し替えるだけで、実 Google OAuth 2.0（Authorization Code + PKCE）へシームレスに移行する。
- **技術制約との整合**:
  - ビルドツール・外部重量級Authライブラリは増やさず、Cloudflare Workers 標準の **Web Crypto API + `fetch` + D1** のみで実装する。
  - 既存 `wrangler.jsonc` の `run_worker_first: ["/api/*"]` を活かし、すべての認証エンドポイントを **`/api/auth/*`** 配下に統一する。

---

## 2. 認証アーキテクチャとシーケンス

### 2-1. 本番（Google OAuth 2.0 + PKCE）

```mermaid
sequenceDiagram
  actor User as ユーザー (Browser)
  participant Worker as Cloudflare Worker (/api/auth/*)
  participant D1 as Cloudflare D1
  participant Google as Google OAuth 2.0

  User->>Worker: GET /api/auth/login
  Worker->>Worker: state & PKCE code_verifier 生成
  Worker-->>User: 302 Redirect (Google認可画面) + HttpOnly state/pkce Cookie
  User->>Google: Googleアカウントで同意
  Google-->>User: 302 Redirect /api/auth/callback?code=...&state=...
  User->>Worker: GET /api/auth/callback?code=...&state=...
  Worker->>Worker: state Cookie 照合 (CSRF検証)
  Worker->>Google: POST oauth2.googleapis.com/token (code + code_verifier)
  Google-->>Worker: access_token + id_token
  Worker->>Google: GET openidconnect.googleapis.com/v1/userinfo
  Google-->>Worker: sub, email, name, picture
  Worker->>D1: users UPSERT (google_sub) & sessions INSERT (SHA-256 token)
  Worker-->>User: 302 Redirect / + HttpOnly Secure SameSite=Lax Session Cookie
```

### 2-2. ローカル開発（仮置きモック認証）

```mermaid
sequenceDiagram
  actor Dev as 開発者 (localhost:8787)
  participant Worker as Local Wrangler Worker
  participant D1 as Local D1

  Dev->>Worker: POST /api/auth/dev-login { preset: "user_a" | "user_b" }
  Worker->>Worker: isLocal && AUTH_MODE==="mock" を厳格検証
  Worker->>D1: 仮ユーザー UPSERT (google_sub="mock:user_a") & sessions INSERT
  Worker-->>Dev: 200 OK + HttpOnly SameSite=Lax Session Cookie
  Dev->>Worker: GET /api/scores?scope=mine
  Worker->>D1: WHERE user_id = <session.user_id>
  Worker-->>Dev: user_a のデータのみ返却
```

---

## 3. D1 データベース設計（`migrations/0002_auth_and_user_data.sql`）

既存の `scores` テーブル（`migrations/0001_init.sql`）を後方互換のまま拡張し、`users`・`sessions`・`user_profiles` を追加する。

```sql
-- 1) ユーザーマスタ（Google sub で一意管理）
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,                        -- UUID v4 (crypto.randomUUID())
  google_sub TEXT NOT NULL UNIQUE,            -- 本番: Google "sub" / ローカル仮: "mock:user_a"
  email TEXT,                                 -- 表示用（任意）
  display_name TEXT NOT NULL,                 -- Google表示名
  avatar_url TEXT,                            -- プロフィール画像URL
  studio_name TEXT NOT NULL DEFAULT 'アソベ印刷工房', -- アカウント固有の工房名
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2) サーバー側セッション管理（強制ログアウト・有効期限管理）
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,                -- 生トークンの SHA-256 HEX（DB漏洩時も再利用不可）
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,                   -- ISO8601 (例: 14日間)
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions (expires_at);

-- 3) アカウント別セーブデータ／設定（チュートリアル完了状態・統計・設定JSON）
CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY,
  tutorial_completed INTEGER NOT NULL DEFAULT 0,
  preferences_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 4) 既存 scores テーブルへ user_id を追加（既存ゲスト記録は NULL で後方互換維持）
ALTER TABLE scores ADD COLUMN user_id TEXT;
CREATE INDEX IF NOT EXISTS idx_scores_user_created ON scores (user_id, created_at DESC);
```

### アカウント別データ分離ルール（認可ポリシー）
1. **サーバー側セッション解決が唯一の真実**:
   - リクエストの `user_id` ボディ／クエリ引数は**一切信用しない**。
   - 必ず `Cookie` のセッショントークン → SHA-256 → `sessions` テーブル（`expires_at > datetime('now')`）から `authUser.id` を解決する。
2. **スコア保存（`POST /api/scores`）**:
   - ログイン中：`user_id = authUser.id` で保存（そのユーザーのマイ記録に紐付く）。
   - 未ログイン（ゲスト）：プレイ体験を阻害しないため、`user_id = NULL`（またはフロント側 `localStorage` のみ）で保存可能とし、画面上で「ログインすると別端末にも記録を引き継げます」と案内する。
3. **スコア取得（`GET /api/scores`）**:
   - `?scope=mine`：未ログイン時は `401 Unauthorized`、ログイン時は **`WHERE user_id = ?`** のみ返却（他アカウントのデータは絶対に返さない）。
   - `?scope=global`（デフォルト）：全体ランキングを返却（個人情報 `email` は絶対に返さず、`studio_name`・スコア・粗利のみ）。
4. **プロフィール／設定（`GET/PATCH /api/me`）**:
   - 認証必須（未ログインは `401`）。`studio_name` や `tutorial_completed` を `authUser.id` スコープのみで読み書きする。

---

## 4. API エンドポイント設計

| エンドポイント | メソッド | 認証 | 役割 |
| --- | --- | --- | --- |
| `/api/auth/me` | `GET` | 任意 | 現在の認証状態（`{ authenticated, authMode, user }`）を返す |
| `/api/auth/login` | `GET` | 不要 | 本番: Google OAuth 認可画面へ 302 リダイレクト（モック時は 400） |
| `/api/auth/callback` | `GET` | 不要 | Google からのコールバック処理、ユーザーUPSERT＆セッションCookie発行 |
| `/api/auth/dev-login` | `POST` | **ローカル限定** | 仮置きアカウント（`user_a` / `user_b`）で即時ログイン。**本番では必ず 404** |
| `/api/auth/logout` | `POST` | 任意 | D1 の `sessions` レコードを削除し、Session Cookie を即時失効 |
| `/api/me` | `PATCH` | **必須(401)** | ログイン中ユーザーの `studio_name`・`tutorial_completed`・設定を更新 |
| `/api/scores?scope=mine` | `GET` | **必須(401)** | ログイン中アカウント自身の制作履歴・自己ベスト一覧を取得 |
| `/api/scores?scope=global` | `GET` | 不要 | 全体ランキングを取得（既存互換） |
| `/api/scores` | `POST` | 任意 | スコア保存（ログイン時は `user_id` 自動付与） |

---

## 5. ローカル仮置き認証 ⇄ 本番 Google 認証の切替設計

### 環境変数・シークレット構成

| 変数名 | 設定場所 | ローカル値（`.dev.vars`） | 本番値（`wrangler.jsonc` / `wrangler secret`） |
| --- | --- | --- | --- |
| `AUTH_MODE` | `vars` / `.dev.vars` | `"mock"` | `"google"` |
| `APP_ORIGIN` | `vars` / `.dev.vars` | `"http://localhost:8787"` | `"https://<本番ドメイン>"` |
| `GOOGLE_CLIENT_ID` | `wrangler secret` | （未設定でOK） | Google Cloud OAuth クライアントID |
| `GOOGLE_CLIENT_SECRET` | `wrangler secret` | （未設定でOK） | Google Cloud OAuth シークレット |

### 本番での仮置き認証誤動作防止（二重ガード）
```js
function isMockAuthAllowed(request, env) {
  const host = new URL(request.url).hostname;
  const isLocalHost = host === "localhost" || host === "127.0.0.1";
  return isLocalHost && env.AUTH_MODE === "mock";
}
```
- **ホスト名が `localhost` / `127.0.0.1` かつ `AUTH_MODE === "mock"` の両方**を満たさない限り、`/api/auth/dev-login` は常に `404 Not Found` を返す。
- `.dev.vars` は `.gitignore` に登録し、GitHub には絶対にコミットしない。

### ローカル仮置きテストアカウント（プリセット）
ローカル開発時にアカウント間のデータ分離を即座にテストできるよう、以下の2アカウントをワンクリック切替できるようにする：
- `user_a`: `アソベ印刷工房（テストA）`（`google_sub = "mock:user_a"`）
- `user_b`: `シモキタ版画室（テストB）`（`google_sub = "mock:user_b"`）

---

## 6. フロントエンド UI / UX 設計

1. **ヘッダー右上（`ランキング` ボタンの横）にアカウントボタンを配置**:
   - 未ログイン時：`ログイン` ボタン
   - ログイン時：アバター丸アイコン＋表示名（クリックで「マイ記録を見る」「工房名設定」「ログアウト」、ローカル時は「テストアカウント切替」メニューを表示）
2. **タイトル画面の工房名入力（`#studio-name-input`）との連動**:
   - ログイン時は D1 の `user.studio_name` を自動反映し、変更時にデバウンスして `PATCH /api/me` へ自動保存する。
   - ログアウト時／ゲスト時は従来どおり `localStorage` を使用する。
3. **ランキングモーダルにタブを追加**:
   - **`全体ランキング`**（`scope=global`）と **`マイ記録`**（`scope=mine`）を切り替え可能にする。
   - アカウントAで納品したスコアがアカウントBの「マイ記録」に一切出ないことをUI上で即確認できる。

---

## 7. セキュリティ要件チェックリスト

- [ ] **Cookie 属性**: `HttpOnly; Path=/; SameSite=Lax; Max-Age=1209600`（本番 HTTPS では必ず `; Secure` を付与）
- [ ] **CSRF 対策**: OAuth 開始時にランダム `state`（32byte）を `HttpOnly` Cookie へ保存し、コールバック時に定数時間比較で照合後に破棄
- [ ] **PKCE (S256)**: `code_verifier` を生成し `SHA-256(base64url)` の `code_challenge` を Google へ送信
- [ ] **トークン保護**: D1 の `sessions` には生トークンを保存せず `SHA-256(token)` のみ保存
- [ ] **ログ・レスポンス非露出**: `email` や `google_sub` は他ユーザーの閲覧API（`scope=global`）に含めない
- [ ] **本番モック遮断**: 本番ドメインでは `/api/auth/dev-login` が 404 を返すことを自動テストで保証

---

## 8. 段階的実装ロードマップ

| ステップ | 内容 | 完了条件 |
| --- | --- | --- |
| **Step 1: Spec-DSL 作成** | `specs/auth-session.spec.json` を作成し、状態遷移（`GUEST` / `AUTH_MOCK` / `AUTH_GOOGLE`）とデータ分離契約を `validate-spec.mjs` で検証 | `validate-spec.mjs` PASS |
| **Step 2: D1 マイグレーション＆ローカル仮認証実装** | `migrations/0002_auth_and_user_data.sql` と `src/worker.js` の `/api/auth/me`, `/api/auth/dev-login`, `/api/auth/logout`, `/api/me`, `scope=mine` を実装 | `user_a` と `user_b` で記録・工房名が完全分離される |
| **Step 3: フロントエンド連携＆自動テスト** | ヘッダーのアカウントUI・マイ記録タブ・テストアカウント切替モーダルを実装し、`tests/` に認可＆本番404ブロックテストを追加 | `npm test` 全PASS |
| **Step 4: 本番 Google OAuth 接続** | Google Cloud Console で OAuth クライアント作成 → `wrangler secret put`（`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`）→ `/api/auth/login` & `/api/auth/callback` 有効化 → `wrangler d1 migrations apply --remote` → デプロイ | 本番URLでGoogleログイン・データ分離・ログアウトが正常動作 |
