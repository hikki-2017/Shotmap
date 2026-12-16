-- RLSの確認（AGENTS.md 10章、Issue #13 の完了の条件）。確認用。リポジトリには入れない
-- 別々のチームの A さんと B さん、Aのチームに出入りする C さん、どこにも入っていない D さんで試す
\set ON_ERROR_STOP on
set client_min_messages = warning;

-- ===== 確認用の道具（postgres で作る） =====
create schema t;
grant usage on schema t to anon, authenticated;
create table t.ids (name text primary key, id uuid not null);
grant select, insert, update on t.ids to anon, authenticated;
create table t.results (n serial primary key, name text not null, ok boolean not null);
grant select, insert on t.results to anon, authenticated;
grant usage on sequence t.results_n_seq to anon, authenticated;

create function t.id(k text) returns uuid language sql stable as $$
  select id from t.ids where name = k
$$;
create function t.put(k text, v uuid) returns void language sql as $$
  insert into t.ids values (k, v) on conflict (name) do update set id = excluded.id
$$;
-- 見えている行の数
create function t.count(q text) returns integer language plpgsql as $$
declare n integer;
begin execute format('select count(*) from (%s) s', q) into n; return n; end
$$;
-- 変更・削除できた行の数
create function t.rows(q text) returns integer language plpgsql as $$
declare n integer;
begin execute q; get diagnostics n = row_count; return n; end
$$;
-- エラーで拒否されたら true
create function t.fails(q text) returns boolean language plpgsql as $$
begin execute q; return false;
exception when others then return true; end
$$;
create function t.check(label text, ok boolean) returns void language sql as $$
  insert into t.results (name, ok) values (label, coalesce(ok, false))
$$;
grant execute on all functions in schema t to anon, authenticated;

insert into auth.users (id) values
  (gen_random_uuid()), (gen_random_uuid()), (gen_random_uuid()), (gen_random_uuid());
insert into t.ids select 'user' || chr(64 + row_number() over ()::int), id from auth.users;

-- ===== A さん: チームを作り、現場・図面・地点・写真・報告書・画像を入れる =====
select set_config('request.jwt.claim.sub', t.id('userA')::text, false);
set role authenticated;
select t.put('teamA', public.create_team('Aチーム', 'Aさん'));
do $$
declare s uuid; p uuid; sp uuid; ph uuid; ph2 uuid; r uuid;
begin
  insert into public.sites (team_id, name) values (t.id('teamA'), 'A現場') returning id into s;
  insert into public.plans (site_id, name, floor, original_image_path, image_path, width, height, corners)
    values (s, '1F 平面図', '1F', s || '/p/original-1.jpg', s || '/p/corrected-1.jpg', 100, 100,
            '[{"x":0,"y":0},{"x":100,"y":0},{"x":100,"y":100},{"x":0,"y":100}]')
    returning id into p;
  insert into public.shot_points (site_id, plan_id, name, x, y) values (s, p, '玄関', 10, 10)
    returning id into sp;
  insert into public.photos (site_id, shot_point_id, image_path, thumb_path, taken_at)
    values (s, sp, s || '/1/image.jpg', s || '/1/thumb.jpg', now()) returning id into ph;
  insert into public.photos (site_id, shot_point_id, image_path, thumb_path, taken_at)
    values (s, sp, s || '/2/image.jpg', s || '/2/thumb.jpg', now()) returning id into ph2;
  insert into public.reports (site_id, title, report_date) values (s, '週報', current_date)
    returning id into r;
  insert into public.report_photos (report_id, photo_id, site_id, position)
    values (r, ph, s, 0), (r, ph2, s, 1);
  insert into storage.objects (bucket_id, name) values ('photos', s || '/' || ph || '/image.jpg');

  perform t.put('siteA', s); perform t.put('planA', p); perform t.put('pointA', sp);
  perform t.put('photoA', ph); perform t.put('photoA2', ph2); perform t.put('reportA', r);

  -- 報告書の並べ替えを1回の upsert で送ると、番号が一時的に重なっても通る（spec.md 8章）
  insert into public.report_photos (report_id, photo_id, site_id, position)
    values (r, ph, s, 1), (r, ph2, s, 0)
    on conflict (report_id, photo_id) do update set position = excluded.position;
  perform t.check('A: 報告書の並べ替えを1回のupsertでできる',
    t.count(format('select 1 from public.report_photos where photo_id = %L and position = 1', ph)) = 1);
  perform t.check('A: 自分のチームのデータは見える',
    t.count(format('select 1 from public.photos where site_id = %L', s)) = 2);
end $$;
reset role;

-- ===== B さん: 別のチーム。Aのチームのものは、読む・追加・変更・削除のどれもできない =====
select set_config('request.jwt.claim.sub', t.id('userB')::text, false);
set role authenticated;
select t.put('teamB', public.create_team('Bチーム', 'Bさん'));
do $$
declare
  sA uuid := t.id('siteA');
  rA uuid := t.id('reportA');
  sB uuid;
begin
  -- 読む
  perform t.check('B 読めない: teams', t.count(format('select 1 from public.teams where id = %L', t.id('teamA'))) = 0);
  perform t.check('B 読めない: team_members', t.count(format('select 1 from public.team_members where team_id = %L', t.id('teamA'))) = 0);
  perform t.check('B 読めない: team_invites', t.count('select 1 from public.team_invites') = 0);
  perform t.check('B 読めない: sites', t.count(format('select 1 from public.sites where id = %L', sA)) = 0);
  perform t.check('B 読めない: plans', t.count(format('select 1 from public.plans where site_id = %L', sA)) = 0);
  perform t.check('B 読めない: shot_points', t.count(format('select 1 from public.shot_points where site_id = %L', sA)) = 0);
  perform t.check('B 読めない: photos', t.count(format('select 1 from public.photos where site_id = %L', sA)) = 0);
  perform t.check('B 読めない: reports', t.count(format('select 1 from public.reports where site_id = %L', sA)) = 0);
  perform t.check('B 読めない: report_photos', t.count(format('select 1 from public.report_photos where site_id = %L', sA)) = 0);
  perform t.check('B 読めない: 画像ファイル', t.count(format('select 1 from storage.objects where name like %L', sA || '/%')) = 0);

  -- 追加
  perform t.check('B 追加できない: sites', t.fails(format('insert into public.sites (team_id, name) values (%L, %L)', t.id('teamA'), 'x')));
  perform t.check('B 追加できない: plans', t.fails(format(
    'insert into public.plans (site_id, name, floor, original_image_path, image_path, width, height, corners) values (%L, %L, %L, %L, %L, 1, 1, %L)',
    sA, 'x', '1F', 'a', 'b', '[{"x":0,"y":0},{"x":1,"y":0},{"x":1,"y":1},{"x":0,"y":1}]')));
  perform t.check('B 追加できない: shot_points', t.fails(format('insert into public.shot_points (site_id, plan_id, name, x, y) values (%L, %L, %L, 1, 1)', sA, t.id('planA'), 'x')));
  perform t.check('B 追加できない: photos', t.fails(format('insert into public.photos (site_id, image_path, thumb_path, taken_at) values (%L, %L, %L, now())', sA, 'a', 'b')));
  perform t.check('B 追加できない: reports', t.fails(format('insert into public.reports (site_id, title, report_date) values (%L, %L, current_date)', sA, 'x')));
  perform t.check('B 追加できない: report_photos', t.fails(format('insert into public.report_photos (report_id, photo_id, site_id, position) values (%L, %L, %L, 9)', rA, t.id('photoA'), sA)));
  perform t.check('B 追加できない: 画像ファイル', t.fails(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'photos', sA || '/x/image.jpg')));

  -- 変更
  perform t.check('B 変更できない: sites', t.rows(format('update public.sites set name = %L where id = %L', 'x', sA)) = 0);
  perform t.check('B 変更できない: plans', t.rows(format('update public.plans set name = %L where site_id = %L', 'x', sA)) = 0);
  perform t.check('B 変更できない: shot_points', t.rows(format('update public.shot_points set name = %L where site_id = %L', 'x', sA)) = 0);
  perform t.check('B 変更できない: photos', t.rows(format('update public.photos set memo = %L where site_id = %L', 'x', sA)) = 0);
  perform t.check('B 変更できない: reports', t.rows(format('update public.reports set title = %L where site_id = %L', 'x', sA)) = 0);
  perform t.check('B 変更できない: report_photos', t.rows(format('update public.report_photos set position = position + 10 where site_id = %L', sA)) = 0);
  perform t.check('B 変更できない: teams', t.rows(format('update public.teams set name = %L where id = %L', 'x', t.id('teamA'))) = 0);
  perform t.check('B 変更できない: 画像ファイル', t.rows(format('update storage.objects set name = name || %L where name like %L', 'x', sA || '/%')) = 0);

  -- 削除
  perform t.check('B 削除できない: report_photos', t.rows(format('delete from public.report_photos where site_id = %L', sA)) = 0);
  perform t.check('B 削除できない: reports', t.rows(format('delete from public.reports where site_id = %L', sA)) = 0);
  perform t.check('B 削除できない: photos', t.rows(format('delete from public.photos where site_id = %L', sA)) = 0);
  perform t.check('B 削除できない: shot_points', t.rows(format('delete from public.shot_points where site_id = %L', sA)) = 0);
  perform t.check('B 削除できない: plans', t.rows(format('delete from public.plans where site_id = %L', sA)) = 0);
  perform t.check('B 削除できない: sites', t.rows(format('delete from public.sites where id = %L', sA)) = 0);
  perform t.check('B 削除できない: team_members', t.rows(format('delete from public.team_members where team_id = %L', t.id('teamA'))) = 0);
  perform t.check('B 削除できない: 画像ファイル', t.rows(format('delete from storage.objects where name like %L', sA || '/%')) = 0);

  -- チームに勝手に入れない
  perform t.check('B teams に直接追加できない', t.fails(format('insert into public.teams (name) values (%L)', 'x')));
  perform t.check('B team_members に直接追加できない', t.fails(format(
    'insert into public.team_members (team_id, user_id, display_name) values (%L, %L, %L)', t.id('teamA'), t.id('userB'), 'x')));
  perform t.check('B Aのチームの招待を作れない', t.fails(format('insert into public.team_invites (team_id) values (%L)', t.id('teamA'))));
  perform t.check('B でたらめな招待コードでは入れない', t.fails(format('select public.join_team(%L, %L)', gen_random_uuid(), 'x')));

  -- 別のチームの地点に、自分の現場の写真をひもづけられない（spec.md 3章）
  insert into public.sites (team_id, name) values (t.id('teamB'), 'B現場') returning id into sB;
  perform t.check('B 別の現場の地点にひもづけられない', t.fails(format(
    'insert into public.photos (site_id, shot_point_id, image_path, thumb_path, taken_at) values (%L, %L, %L, %L, now())',
    sB, t.id('pointA'), 'a', 'b')));
end $$;
reset role;

-- B さんの試みのあとも、Aのデータは残っている（postgres で数える）
select t.check('Aのデータが残っている',
  (select count(*) from public.sites where id = t.id('siteA')) = 1
  and (select count(*) from public.photos where site_id = t.id('siteA')) = 2
  and (select count(*) from public.report_photos where site_id = t.id('siteA')) = 2
  and (select count(*) from storage.objects where name like t.id('siteA') || '/%') = 1
  and (select name from public.sites where id = t.id('siteA')) = 'A現場');

-- ===== A さんが招待コードを作り、C さんが入る =====
select set_config('request.jwt.claim.sub', t.id('userA')::text, false);
set role authenticated;
do $$
declare v uuid;
begin
  insert into public.team_invites (team_id) values (t.id('teamA')) returning code into v;
  perform t.put('invite1', v);
end $$;
reset role;

select set_config('request.jwt.claim.sub', t.id('userC')::text, false);
set role authenticated;
do $$
declare sA uuid := t.id('siteA');
begin
  perform public.join_team(t.id('invite1'), 'Cさん');
  perform t.check('C 招待で入ると見える: photos', t.count(format('select 1 from public.photos where site_id = %L', sA)) = 2);
  perform t.check('C 招待で入ると見える: 画像ファイル', t.count(format('select 1 from storage.objects where name like %L', sA || '/%')) = 1);
  perform t.check('C 招待で入ると見える: メンバー一覧', t.count(format('select 1 from public.team_members where team_id = %L', t.id('teamA'))) = 2);
  perform t.check('C 自分の表示名は変えられる', t.rows(format('update public.team_members set display_name = %L where user_id = %L', 'Cさん2', t.id('userC'))) = 1);
  perform t.check('C 自分を owner にできない', t.fails(format('update public.team_members set role = %L where user_id = %L', 'owner', t.id('userC'))));
  perform t.check('C 他の人の表示名は変えられない', t.rows(format('update public.team_members set display_name = %L where user_id = %L', 'x', t.id('userA'))) = 0);
  perform t.check('C memberはチーム名を変えられない', t.rows(format('update public.teams set name = %L where id = %L', 'x', t.id('teamA'))) = 0);
  perform t.check('C memberは招待を作れない', t.fails(format('insert into public.team_invites (team_id) values (%L)', t.id('teamA'))));
  perform t.check('C ownerを外せない', t.rows(format('delete from public.team_members where user_id = %L', t.id('userA'))) = 0);
  -- 自分で抜ける
  perform t.check('C 自分で抜けられる', t.rows(format('delete from public.team_members where team_id = %L and user_id = %L', t.id('teamA'), t.id('userC'))) = 1);
  perform t.check('C 抜けたら見えない: sites', t.count(format('select 1 from public.sites where id = %L', sA)) = 0);
  perform t.check('C 抜けたら見えない: photos', t.count(format('select 1 from public.photos where site_id = %L', sA)) = 0);
  perform t.check('C 抜けたら見えない: 画像ファイル', t.count(format('select 1 from storage.objects where name like %L', sA || '/%')) = 0);
  perform t.check('C 抜けたら変更できない', t.rows(format('update public.photos set memo = %L where site_id = %L', 'x', sA)) = 0);
  -- 同じ招待コードで入り直す（期限内）
  perform public.join_team(t.id('invite1'), 'Cさん');
end $$;
reset role;

-- A さん（owner）が C さんを外す。owner は自分を外せない。チーム名は変えられる
select set_config('request.jwt.claim.sub', t.id('userA')::text, false);
set role authenticated;
do $$
begin
  perform t.check('A ownerはメンバーを外せる', t.rows(format('delete from public.team_members where user_id = %L', t.id('userC'))) = 1);
  perform t.check('A ownerは自分を外せない', t.rows(format('delete from public.team_members where user_id = %L', t.id('userA'))) = 0);
  perform t.check('A ownerはチーム名を変えられる', t.rows(format('update public.teams set name = %L where id = %L', 'Aチーム2', t.id('teamA'))) = 1);
end $$;
reset role;

select set_config('request.jwt.claim.sub', t.id('userC')::text, false);
set role authenticated;
select t.check('C 外されたら見えない', t.count(format('select 1 from public.photos where site_id = %L', t.id('siteA'))) = 0);
reset role;

-- 期限切れの招待コードでは入れない
insert into public.team_invites (team_id, expires_at) values (t.id('teamA'), now() - interval '1 minute');
select t.put('expired', (select code from public.team_invites where expires_at < now() limit 1));

-- ===== D さん: どこにも入っていない =====
select set_config('request.jwt.claim.sub', t.id('userD')::text, false);
set role authenticated;
select t.check('D 期限切れの招待では入れない', t.fails(format('select public.join_team(%L, %L)', t.id('expired'), 'Dさん')));
select t.check('D どのチームの現場も見えない', t.count('select 1 from public.sites') = 0);
select t.check('D どの画像ファイルも見えない', t.count('select 1 from storage.objects') = 0);
reset role;

-- ===== ログインしていない =====
select set_config('request.jwt.claim.sub', '', false);
set role authenticated;
select t.check('ログインなしではチームを作れない', t.fails(format('select public.create_team(%L, %L)', 'x', 'x')));
reset role;
set role anon;
select t.check('anon は現場を読めない', t.fails('select 1 from public.sites'));
select t.check('anon は写真を読めない', t.fails('select 1 from public.photos'));
select t.check('anon はチームを作れない', t.fails(format('select public.create_team(%L, %L)', 'x', 'x')));
select t.check('anon は private の関数を呼べない', t.fails('select private.my_site_ids()'));
reset role;

-- ===== 結果 =====
select n, case when ok then 'OK' else 'NG' end as result, name from t.results order by n;
select count(*) filter (where ok) as ok, count(*) filter (where not ok) as ng from t.results;
do $$
begin
  if exists (select 1 from t.results where not ok) then
    raise exception 'NG があります';
  end if;
end $$;
