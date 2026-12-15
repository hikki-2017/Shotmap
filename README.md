# 撮影地点マップ

建設現場で撮った写真を、図面上の撮影地点と向きにひもづけ、報告書（PDF）まで作るWebアプリです。
似た写真が多く、後から「どこで撮ったか」がわからず、報告書づくりに手間がかかる、という課題を解きます。

> 図面を登録 → 写真を追加 → 地点と向きを決める → 探す → 報告書をPDFで出す

開発のルールは [`AGENTS.md`](./AGENTS.md)、DBと画像の保存の仕様は [`spec.md`](./spec.md) を見てください。

| スマホ（ホーム） | 写真の追加（地点と向き） |
|---|---|
| <img src="docs/screenshots/mobile-home.jpg" width="240" alt="スマホのホーム画面"> | <img src="docs/screenshots/capture.jpg" width="420" alt="写真の追加画面"> |

| 探す（ピン・検索） | 報告書（並べ替え・PDF） |
|---|---|
| <img src="docs/screenshots/browse.jpg" width="420" alt="写真を探す画面"> | <img src="docs/screenshots/report.jpg" width="420" alt="報告書の画面"> |

（画面の図面と写真は、アプリの中で作った作り物です）

## すぐに試す（お試しモード）

Supabaseのプロジェクトがなくても、ブラウザの中だけで全体の流れを試せます。

```sh
npm install
npm run dev
```

表示されたURL（ふつうは http://localhost:5173 ）を開き、「サンプルの現場で試す」を押します。
作り物の図面と写真で、登録から報告書のPDFまで試せます。データはそのブラウザの中（IndexedDB）にだけ保存されます。

スマホで試すときは、同じWi-FiでPCの `npm run dev -- --host` のURLを開きます。
カメラはそのままでも使えますが、**コンパスはHTTPSのページでしか使えません**（使えないときは手で向きを選べます）。

## Supabaseにつなぐ

1. Supabaseでプロジェクトを作る
2. `supabase/migrations/` のSQLを適用する（`npx supabase link` の後に `npx supabase db push`。または、SQL Editorに貼って実行）
3. **Authentication の設定で、自由な新規登録（Allow new users to sign up）をオフにし、チームの人だけを招待する**（spec.md 6章）
4. `.env.example` を `.env` にコピーして、`VITE_SUPABASE_URL` と `VITE_SUPABASE_ANON_KEY` を入れる
5. `npm run dev` で開くと、ログイン画面が出る

`.env` はコミットしないでください。`service_role` キーはブラウザ側で絶対に使いません（AGENTS.md 9章）。

## コマンド

```sh
npm install
npm run dev        # 開発サーバー
npm run typecheck  # 型チェック
npm run lint       # Lint
npm test           # テスト
npm run build      # ビルド
```

`npm install` のとき、npm 10 の依存関係の解決で止まることがあるため、`.npmrc` に `legacy-peer-deps=true` を入れています。

## フォルダ

```text
src/
  app/          ログイン、現場の選択、ホーム、お試しモードのサンプル
  features/
    plans/      図面の登録、ゆがみ補正（四隅）、基準点、方位、予定地点
    capture/    撮影、コンパス、位置決め（吸着）、未分類の振り分け、写真の取り込み
    browse/     図面表示、ピン、写真一覧、検索、写真の詳細
    report/     報告書の並べ替え、メモの修正、PDF
  shared/
    types/      DBの型（database.ts）とZodスキーマ
    geometry/   射影変換、基準点、向き、吸着の計算（Reactに依存しない・テストあり）
    db/         保存先（Supabase / お試しモード）。spec.md の決まりはここで守る
    image/      画像の縮小、ゆがみ補正の描画、EXIFの読み取り
    ui/         共通の部品（図面のSVG表示、向きの入力、コンパス など）
supabase/
  migrations/   DBの変更履歴（spec.md 7章のSQL）
```

`features/` どうしは直接importしません（ESLintで止まります）。

## 最初の版でできること

- 図面写真の登録、四隅の手動タップによるゆがみ補正（A判の縦・横、A判以外）、基準点2つの設定、図面の方位
- 撮影予定地点の登録と、タップ時の吸着
- 写真の追加（カメラ、撮影済み写真の選択。まとめて選ぶと未分類に入る）
- 向きの入力（写真の方位情報 → 撮影直後のコンパス → 手動 の順。自動で入った向きも手で直せる）
- 「場所はあとで」（未分類）と、後からの振り分け
- ラベル、メモ、検索（キーワード、階、ラベル、撮影日）、図面のピンでのしぼりこみ（地点ごとの枚数）
- 報告書の並べ替え、メモの修正（写真のメモが変わる）、PDF出力（ふつうのダウンロード）

AGENTS.md 2章の「余裕があれば作る」（部屋ごとの枚数、PDF図面、仰角、四隅の自動検出、細かい権限、オフライン）は作っていません。
