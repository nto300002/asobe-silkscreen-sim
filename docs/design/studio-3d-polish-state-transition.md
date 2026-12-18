# Studio 3D Polish & UX 状態遷移表

| 現在状態 | トリガー | 次状態 | 主な副作用・クリーンアップ |
| --- | --- | --- | --- |
| `TITLE` | 案件カード選択 | `STEP1_QUOTE` | `startOrder()` で全スコア・3Dインク帯・ヒートプレス初期化 |
| `STEP1_QUOTE` | 見積書送信 (`Enter` / ボタン) | `STEP2_VECTOR` | 見積査定厳しさ(`quoteStrictness`)確定・モーダル閉鎖 |
| `STEP2_VECTOR` | 輪郭100%＋中央トンボD&D確定 | `STEP3_EMULSION` | `stencilCanvas` 更新・フィルムプレビュー反映 |
| `STEP3_EMULSION` | 22.5cm印 → フィルム貼り完了 | `STEP4_EXPOSURE` | `setStation()` で他工程遷移時に `22.5cm` ルーラー自動消去 |
| `STEP6_PRINT_INK` | ヘラ塗布完了 | `STEP6_PRINT_SQUEEGEE` | 粘性インクリボン緩和終了・スキージ表示 |
| `STEP6_PRINT_DRY` | ヒートガン直接ドラッグ / 各乾燥機完了 | 2回目印刷 または `STEP6_PACK` | `stopDryerTimer()`・進捗バー非表示・乾燥結果サマリー記録 |
| 任意工程 | 工程切替 / 案件一覧に戻る | 遷移先工程 / `TITLE` | `cleanupActiveStage()` で全タイマー・ドラッグ状態・モーダル初期化 |
