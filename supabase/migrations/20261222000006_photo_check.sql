-- Lọc ảnh nhạy cảm: ảnh chỉ hiện cho người khác sau khi máy chủ chấm là an toàn, hoặc quản trị viên duyệt.
-- Mặc định là chờ duyệt, nên bỏ qua bước chấm (sửa web, gọi thẳng API) hay bộ chấm hỏng đều không làm ảnh lọt ra.

create table app.photos (
  path text primary key,
  owner uuid not null references app.profiles(id) on delete cascade,
  -- Phiên bản tệp trong kho lúc chấm. Thay tệp khác vào cùng đường dẫn thì phiên bản đổi và ảnh lại thành chờ duyệt.
  version text not null default '',
  status text not null default 'pending' check (status in ('pending','ok','rejected')),
  scores jsonb,
  created_at timestamptz not null default now(), decided_at timestamptz
);
create index on app.photos (owner);
alter table app.photos enable row level security;
revoke all on app.photos from public, anon, authenticated;

create function app.photo_version(p text) returns text language sql stable security definer set search_path = '' as
$$ select coalesce(o.version, '') from storage.objects o where o.bucket_id = 'photos' and o.name = p $$;

create function app.photo_status(p text) returns text language sql stable security definer set search_path = '' as
$$ select coalesce((select status from app.photos where path = p and version = app.photo_version(p)), 'pending') $$;

-- Ảnh nào vào hồ sơ cũng có dòng chờ duyệt, kể cả khi trình duyệt không gọi bộ chấm.
create function app.track_photos() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into app.photos (path, owner, version) select f, new.id, coalesce(app.photo_version(f), '') from unnest(new.photos) f on conflict do nothing;
  return null;
end $$;
create trigger track_photos after insert or update of photos on app.profiles for each row execute function app.track_photos();
insert into app.photos (path, owner, version) select f, p.id, coalesce(app.photo_version(f), '') from app.profiles p, unnest(p.photos) f on conflict do nothing;

-- Người khác chỉ nhận được ảnh đã duyệt.
create or replace function app.card(y uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'name', name, 'age', app.age(birth), 'zodiac', app.zodiac(birth), 'gender', gender,
    'role', role, 'school', school, 'work', work, 'home', home, 'purpose', purpose, 'q1', q1, 'a1', a1, 'q2', q2, 'a2', a2,
    'tags', tags, 'style', style, 'langs', langs,
    'photos', array(select f from unnest(photos) with ordinality x(f, n) where app.photo_status(f) = 'ok' order by n))
  from app.profiles where id = y $$;

create or replace function app.can_see_photo(path text) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); o uuid;
begin
  if u is null then return false; end if;
  begin o := split_part(path, '/', 1)::uuid; exception when others then return false; end;
  if o = u or app.is_admin() then return true; end if;
  return exists (select 1 from app.profiles where id = o and path = any(photos))
     and app.photo_status(path) = 'ok'
     and not exists (select 1 from app.profiles where id = u and banned)
     and (app.can_meet(u, o) or app.matched(u, o));
end $$;

-- photo_status: ảnh của mình chưa hiện cho người khác. review: số ảnh quản trị viên cần xem.
create function app.photo_queue() returns setof app.photos language sql stable security definer set search_path = '' as $$
  select a.* from app.photos a join app.profiles p on p.id = a.owner and a.path = any(p.photos)
  where not p.banned and app.photo_status(a.path) = 'pending' and app.photo_version(a.path) is not null $$;

create or replace function public.me() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); p app.profiles;
begin
  if u is null then raise exception 'not_signed_in'; end if;
  select * into p from app.profiles where id = u;
  return jsonb_build_object('id', u, 'admin', app.is_admin(), 'banned', coalesce(p.banned, false),
    'replies', (select count(*) from app.feedback where user_id = u and not reply_seen),
    'review', case when app.is_admin() then (select count(*) from app.photo_queue()) else 0 end,
    'photo_status', (select coalesce(jsonb_object_agg(f, app.photo_status(f)), '{}') from unnest(p.photos) f where app.photo_status(f) <> 'ok'),
    'profile', case when p.id is null then null else to_jsonb(p) - '{banned,held,consent_version,consent_at,consent_sensitive_at}'::text[]
      || jsonb_build_object('age', app.age(p.birth), 'zodiac', app.zodiac(p.birth)) end);
end $$;

-- Bộ chấm gọi bằng quyền của chủ ảnh trước khi tải ảnh về. Trả false khi phiên bản này đã chấm hoặc đã duyệt rồi.
create function public.photo_begin(path text) returns boolean language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); v text := app.photo_version(photo_begin.path); a app.photos;
begin
  if split_part(photo_begin.path, '/', 1) <> u::text or v is null then raise exception 'not_found'; end if;
  select * into a from app.photos x where x.path = photo_begin.path for update;
  if a.version = v and (a.scores is not null or a.status <> 'pending') then return false; end if;
  perform app.bump(u, 'photo', 30);
  insert into app.photos (path, owner, version) values (photo_begin.path, u, v)
    on conflict on constraint photos_pkey do update set version = v, status = 'pending', scores = null, decided_at = null;
  return true;
end $$;

-- Chỉ máy chủ (service_role) gọi được. Tệp bị thay giữa chừng thì phiên bản không khớp và ảnh vẫn chờ duyệt.
create function public.photo_score(path text, ok boolean, scores jsonb) returns text language plpgsql security definer set search_path = '' as $$
begin
  update app.photos x set scores = photo_score.scores, status = case when ok then 'ok' else 'pending' end, decided_at = case when ok then now() end
    where x.path = photo_score.path and x.status = 'pending' and x.scores is null;
  return app.photo_status(photo_score.path);
end $$;

-- ---------- quản trị ----------
create function public.admin_photos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('path', q.path, 'version', app.photo_version(q.path), 'name', p.name, 'scores', q.scores, 'at', q.created_at,
      'rejected', (select count(*) from app.photos x where x.owner = q.owner and x.status = 'rejected')) order by q.created_at), '[]')
    from (select * from app.photo_queue() order by created_at limit 50) q join app.profiles p on p.id = q.owner);
end $$;

-- act: ok (cho hiện), reject (chỉ chủ ảnh còn thấy), ban (từ chối và khoá tài khoản). version là bản quản trị viên vừa xem.
create function public.admin_photo(path text, version text, act text) returns void language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  perform app.need_admin();
  if act not in ('ok', 'reject', 'ban') then raise exception 'not_found'; end if;
  update app.photos x set status = case when act = 'ok' then 'ok' else 'rejected' end, version = admin_photo.version, decided_at = now()
    where x.path = admin_photo.path returning owner into t;
  if t is null then raise exception 'not_found'; end if;
  if act = 'ban' then
    update app.profiles set banned = true where id = t;
    update app.matches set ended_at = coalesce(ended_at, now()) where t in (a, b);
    update app.reports set status = 'banned', resolved_at = now() where reported = t and status = 'new';
  end if;
end $$;

-- Người xử lý báo cáo cần thấy cả ảnh chưa duyệt.
create or replace function public.admin_reports() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'reported', r.reported, 'name', r.reported_name, 'reason', r.reason, 'note', r.note,
      'evidence', r.evidence, 'status', r.status, 'at', r.created_at,
      'card', app.card(r.reported) || jsonb_build_object('photos', (select p.photos from app.profiles p where p.id = r.reported)),
      'total', (select count(distinct x.reporter) from app.reports x where x.reported = r.reported)) order by (r.status = 'new') desc, r.id desc), '[]')
    from (select * from app.reports order by (status = 'new') desc, id desc limit 100) r);
end $$;

revoke all on function app.photo_version(text), app.photo_status(text), app.photo_queue(), app.track_photos(),
  public.photo_begin(text), public.photo_score(text, boolean, jsonb), public.admin_photos(), public.admin_photo(text, text, text) from public, anon, authenticated;
grant execute on function public.photo_begin(text), public.admin_photos(), public.admin_photo(text, text, text) to authenticated;
grant execute on function public.photo_score(text, boolean, jsonb) to service_role;
