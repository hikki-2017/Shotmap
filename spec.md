# spec.md — DB構造

撮影地点マップのDBとファイル保存の仕様。開発のルールは `AGENTS.md` を見る。

- DBはSupabase（PostgreSQL）
- この文書と `supabase/migrations/` は、必ず同じPRで一緒に変更する
- 「（仮）」はチームでまだ合意していない項目

## 1. 全体像

```mermaid
erDiagram
  sites ||--o{ plans : "図面"
  plans ||--o{ shot_points : "撮影地点"
  sites ||--o{ photos : "写真"
  shot_points |o--o{ photos : "未分類なら地点なし"
  sites ||--o{ reports : "報告書"
  reports ||--o{ report_photos : "載せる写真"
  photos ||--o{ report_photos : ""
```

| テーブル | 1行が表すもの |
|---|---|
| `sites` | 現場 |
| `plans` | 図面1枚 |
| `shot_points` | 図面上の撮影地点（ピン） |
| `photos` | 写真1枚 |
| `reports` | 報告書1つ |
| `report_photos` | 報告書に載せる写真と、その順番 |

## 2. テーブル

全テーブル共通: `created_at`（作成日時）。`report_photos` 以外は `id`（uuid）と `updated_at`（更新日時、自動で更新）も持つ。

### sites

| 列 | 型 | 必須 | 説明 |
|---|---|---|---|
| `name` | text | ○ | 現場名 |

### plans

| 列 | 型 | 必須 | 説明 |
|---|---|---|---|
| `site_id` | uuid | ○ | 現場 |
| `name` | text | ○ | 例: 配筋図 |
| `floor` | text | ○ | 例: 1F。階での検索に使う |
| `original_image_path` | text | ○ | ゆがみ補正前の画像 |
| `image_path` | text | ○ | ゆがみ補正後の画像 |
| `width` / `height` | integer | ○ | 補正後の画像の大きさ（px） |
| `corners` | jsonb | ○ | 補正前の画像での四隅。`[{"x":0,"y":0}, …]` を左上、右上、右下、左下の順に4つ |
| `cal_a_x` / `cal_a_y` | double precision | | 基準点1の位置（補正後の画像のpx） |
| `cal_a_x_mm` / `cal_a_y_mm` | double precision | | 基準点1の実寸（mm） |
| `cal_b_x` / `cal_b_y` | double precision | | 基準点2の位置（px） |
| `cal_b_x_mm` / `cal_b_y_mm` | double precision | | 基準点2の実寸（mm） |
| `north_deg` | double precision | ○ | 図面の上方向の方位。初期値0 |

- `cal_*` の8列は、すべて入っているか、すべて空（基準点が未設定）のどちらか
- 2つの基準点を、同じ位置や同じ実寸にはできない

### shot_points

| 列 | 型 | 必須 | 説明 |
|---|---|---|---|
| `site_id` | uuid | ○ | 現場。図面の現場と同じもの |
| `plan_id` | uuid | ○ | 図面 |
| `name` | text | ○ | 例: X2-Y1 柱脚 |
| `x` / `y` | double precision | ○ | 補正後の画像での位置（px） |
| `planned` | boolean | ○ | 撮影予定地点ならtrue。初期値false |

### photos

| 列 | 型 | 必須 | 説明 |
|---|---|---|---|
| `site_id` | uuid | ○ | 現場 |
| `shot_point_id` | uuid | | 撮影地点。空なら「未分類」 |
| `image_path` | text | ○ | 写真 |
| `thumb_path` | text | ○ | 一覧用の小さい画像 |
| `direction_deg` | double precision | | 向き。0以上360未満。空なら未設定 |
| `direction_source` | text | | `exif` / `compass` / `manual`。向きが空なら、これも空 |
| `taken_at` | timestamptz | ○ | 撮影日時 |
| `label` | text | | `配筋検査` / `型枠検査` / `設備` / `仕上げ` / `是正` / `その他` |
| `memo` | text | ○ | 初期値は空文字 |

- 図面は `shot_point_id` → `shot_points.plan_id` でたどる。`photos` に図面の列は作らない
- EXIFの撮影日時にタイムゾーンがなければ、日本時間（+09:00）として扱う

### reports

| 列 | 型 | 必須 | 説明 |
|---|---|---|---|
| `site_id` | uuid | ○ | 現場 |
| `title` | text | ○ | 報告書の名前 |
| `author` | text | ○ | 作成者。初期値は空文字 |
| `report_date` | date | ○ | 作成日 |

### report_photos

| 列 | 型 | 必須 | 説明 |
|---|---|---|---|
| `report_id` | uuid | ○ | 報告書 |
| `photo_id` | uuid | ○ | 写真 |
| `site_id` | uuid | ○ | 現場。報告書、写真の現場と同じもの |
| `position` | integer | ○ | 並び順。0から |

- 同じ報告書に、同じ写真は1回だけ入れられる
- メモは `photos.memo` を使う。報告書で直すと、元の写真のメモも変わる

## 3. 現場の取り違えを防ぐ仕組み

`shot_points` と `report_photos` も `site_id` を持ち、外部キーを `(site_id, id)` の組で張る。これにより「A現場の写真をB現場の地点にひもづける」ような間違いをDBが拒否する。

## 4. 削除したときの動き

| 消すもの | 動き |
|---|---|
| 写真 | 報告書からも外れる |
| 報告書 | 載せる写真の一覧も消える。写真は残る |
| 撮影地点 | 写真があれば消せない。予定地点をやめるだけなら `planned` をfalseにする |
| 図面 | 写真がなければ、地点ごと消える。写真があれば消せない |
| 現場 | 図面、写真、報告書のどれかがあれば消せない |

DBの行を消しても画像ファイルは消えない。行を消した後に、アプリからStorageのファイルも消す。

## 5. 画像の保存（Storage）

バケットは `plans` と `photos` の2つ。どちらも非公開にし、表示には期限付きの署名付きURLを使う。

| バケット | パス |
|---|---|
| `plans` | `{site_id}/{plan_id}/original-{uuid}.{拡張子}` |
| `plans` | `{site_id}/{plan_id}/corrected-{uuid}.jpg` |
| `photos` | `{site_id}/{photo_id}/image.jpg` |
| `photos` | `{site_id}/{photo_id}/thumb.jpg` |

- DBにはバケット名を除いたパスだけを入れる。URLは入れない
- 登録の順番: アプリでidを作る → 画像を保存 → DBに追加。DBの追加に失敗したら、保存した画像を消す
- ゆがみ補正をやり直すときは新しいファイル名で保存し、DBの更新が成功してから古いファイルを消す

## 6. アクセス権限（仮）

- ログインした人は、すべての現場を見て編集できる。ログインしていない人は何もできない
- そのため、**Supabaseの設定で自由な新規登録をオフにし、チームの人だけを招待する**。オンのままだと、登録した人が誰でも全データを見られる
- 現場ごとの権限は「余裕があれば作る」の項目。実際の現場のデータを入れる前に、必要かどうかを決める

## 7. SQL

最初のマイグレーションの内容。

```sql
create table public.sites (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete restrict,
  name text not null check (btrim(name) <> ''),
  floor text not null check (btrim(floor) <> ''),
  original_image_path text not null,
  image_path text not null,
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  corners jsonb not null
    check (jsonb_typeof(corners) = 'array' and jsonb_array_length(corners) = 4),
  cal_a_x double precision,
  cal_a_y double precision,
  cal_a_x_mm double precision,
  cal_a_y_mm double precision,
  cal_b_x double precision,
  cal_b_y double precision,
  cal_b_x_mm double precision,
  cal_b_y_mm double precision,
  north_deg double precision not null default 0
    check (north_deg >= 0 and north_deg < 360),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, id),
  constraint plans_calibration_all_or_none check (
    num_nonnulls(cal_a_x, cal_a_y, cal_a_x_mm, cal_a_y_mm,
                 cal_b_x, cal_b_y, cal_b_x_mm, cal_b_y_mm) in (0, 8)
  ),
  constraint plans_calibration_distinct check (
    cal_a_x is null
    or ((cal_a_x <> cal_b_x or cal_a_y <> cal_b_y)
        and (cal_a_x_mm <> cal_b_x_mm or cal_a_y_mm <> cal_b_y_mm))
  )
);

create table public.shot_points (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null,
  plan_id uuid not null,
  name text not null check (btrim(name) <> ''),
  x double precision not null check (x >= 0),
  y double precision not null check (y >= 0),
  planned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, id),
  foreign key (site_id, plan_id)
    references public.plans (site_id, id) on delete cascade
);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete restrict,
  shot_point_id uuid,
  image_path text not null,
  thumb_path text not null,
  direction_deg double precision
    check (direction_deg >= 0 and direction_deg < 360),
  direction_source text
    check (direction_source in ('exif', 'compass', 'manual')),
  taken_at timestamptz not null,
  label text
    check (label in ('配筋検査', '型枠検査', '設備', '仕上げ', '是正', 'その他')),
  memo text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, id),
  foreign key (site_id, shot_point_id)
    references public.shot_points (site_id, id) on delete restrict,
  constraint photos_direction_pair check (
    (direction_deg is null) = (direction_source is null)
  )
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete restrict,
  title text not null check (btrim(title) <> ''),
  author text not null default '',
  report_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, id)
);

create table public.report_photos (
  report_id uuid not null,
  photo_id uuid not null,
  site_id uuid not null,
  position integer not null check (position >= 0),
  created_at timestamptz not null default now(),
  primary key (report_id, photo_id),
  -- 並べ替えの途中で番号が重なってもよいよう、確認を処理の最後に行う
  unique (report_id, position) deferrable initially deferred,
  foreign key (site_id, report_id)
    references public.reports (site_id, id) on delete cascade,
  foreign key (site_id, photo_id)
    references public.photos (site_id, id) on delete cascade
);

-- 検索と外部キーのためのインデックス
create index shot_points_plan_idx on public.shot_points (site_id, plan_id);
create index photos_shot_point_idx on public.photos (site_id, shot_point_id);
create index photos_taken_at_idx on public.photos (site_id, taken_at);
create index report_photos_photo_idx on public.report_photos (site_id, photo_id);
create index report_photos_report_idx on public.report_photos (site_id, report_id);

-- updated_at の自動更新
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_updated_at before update on public.sites
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.plans
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.shot_points
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.photos
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.reports
  for each row execute function public.set_updated_at();

-- アクセス権限
alter table public.sites enable row level security;
alter table public.plans enable row level security;
alter table public.shot_points enable row level security;
alter table public.photos enable row level security;
alter table public.reports enable row level security;
alter table public.report_photos enable row level security;

revoke all on public.sites, public.plans, public.shot_points,
  public.photos, public.reports, public.report_photos from anon;
grant select, insert, update, delete on public.sites, public.plans,
  public.shot_points, public.photos, public.reports, public.report_photos
  to authenticated;

create policy "team" on public.sites
  for all to authenticated using (true) with check (true);
create policy "team" on public.plans
  for all to authenticated using (true) with check (true);
create policy "team" on public.shot_points
  for all to authenticated using (true) with check (true);
create policy "team" on public.photos
  for all to authenticated using (true) with check (true);
create policy "team" on public.reports
  for all to authenticated using (true) with check (true);
create policy "team" on public.report_photos
  for all to authenticated using (true) with check (true);

-- 画像の保存先
insert into storage.buckets (id, name, public)
values ('plans', 'plans', false), ('photos', 'photos', false);

create policy "team files" on storage.objects
  for all to authenticated
  using (bucket_id in ('plans', 'photos'))
  with check (bucket_id in ('plans', 'photos'));
```

## 8. アプリ側で確認すること

DBでは防げないので、`shared/` のコードで確認する。

- `corners` の中身が4つの `{x, y}` で、四角形としてつぶれていないこと（Zodと `shared/geometry`）
- 撮影地点が図面の画像の範囲内にあること
- 報告書に入れる写真に撮影地点があること。未分類の写真は入れない
- 報告書に入っている写真を未分類に戻すときは、報告書からも外すこと
- 報告書の並べ替えは、変わる行を1回の `upsert` でまとめて送ること。1行ずつ送ると番号が重なって失敗する

## 9. 型の作り方

TypeScriptの型は手で書かず、DBから作る。列名は変換せず、`direction_deg` のようにDBのまま使う。

```sh
npx supabase gen types typescript --local > src/shared/types/database.ts
```

DBを変えたら作り直し、マイグレーションと同じPRに入れる。

## 10. DBの変え方

1. Issueに着手のコメントを書く（`AGENTS.md` の11章）
2. `npx supabase migration new 変更内容` で新しいファイルを作る。`main` に入ったマイグレーションは書き換えない
3. この文書を直す
4. 手元のDBで `npx supabase db reset` を実行し、最初から通ることを確認する（手元のデータは消える）
5. 型を作り直す
