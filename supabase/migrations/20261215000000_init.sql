-- 最初のマイグレーション（spec.md 7章のSQLと同じ内容）
-- main に入ったら書き換えない。変更は新しいマイグレーションで行う（spec.md 10章）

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
