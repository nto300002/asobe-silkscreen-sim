# Studio 3D Polish & UX 受け入れ要件（Acceptance Criteria）

対象 Spec-DSL: [title-entry.spec.json](../../specs/title-entry.spec.json)（`status: "locked"`）

## 自動テスト・仕様受け入れ
- [x] `npm test`（39件のユニット・スモーク・Worker API テスト）がすべてパスする
- [x] `specs/title-entry.spec.json` の全10案件とボディ別絞り込みが正しく描画される
- [x] 油性インク案件でドライヤーが除外され、ヒートガン／コンベア／フラッシュ／ヒートプレスが動作する
- [x] 水性インク案件でドライヤーのみが選択でき、ドラッグで乾燥が完了する
- [x] 3D モデリング改修（アルミ版枠・4色回転台・木柄ステンレスヘラ・連続粘性インク・立体ハンド・曲尺コントラスト・雑巾）が WebGL / `StudioScene` で例外なく初期化・動作する
- [x] ブラウザ実画面チェック（`http://localhost:8787`）でコンソールエラー 0 件・4xx/5xx ネットワークエラー 0 件
- [x] `wrangler deploy --dry-run` および `security-scan.mjs`（0 errors）が通過する
