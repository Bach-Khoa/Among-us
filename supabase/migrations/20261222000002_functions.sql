-- ---------- hồ sơ ----------
create function public.me() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); p app.profiles;
begin
  if u is null then raise exception 'not_signed_in'; end if;
  select * into p from app.profiles where id = u;
  return jsonb_build_object('id', u, 'admin', app.is_admin(), 'banned', coalesce(p.banned, false),
    'replies', (select count(*) from app.feedback where user_id = u and not reply_seen),
    'profile', case when p.id is null then null else to_jsonb(p) - '{banned,held,consent_version,consent_at,consent_sensitive_at}'::text[]
      || jsonb_build_object('age', app.age(p.birth), 'zodiac', app.zodiac(p.birth)) end);
end $$;

create function public.save_profile(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); o app.profiles; n app.profiles; isnew boolean; s text;
begin
  if u is null then raise exception 'not_signed_in'; end if;
  select * into o from app.profiles where id = u;
  isnew := o.id is null;
  if o.banned then raise exception 'banned'; end if;
  if isnew then
    if coalesce(p->>'consent_version', '') = '' then raise exception 'consent_required'; end if;
    select * into n from jsonb_populate_record(null::app.profiles, '{"seek":["f","m","x"],"purpose":"friend","school":"","work":"","home":"","age_min":18,"age_max":40,"q1":0,"a1":"","q2":1,"a2":"",
      "tags":[],"style":"","langs":[],"xh":"auto","photos":[],"hide_school":true,"paused":false,"hidden":false}'::jsonb || p);
    n.consent_at := now(); n.consent_sensitive_at := null; n.created_at := now();
    if n.birth is null then raise exception 'birth_required'; end if;
    if app.age(n.birth) < 18 then raise exception 'too_young'; end if;
    if app.age(n.birth) > 60 then raise exception 'bad_birth'; end if;
  else
    -- Chỉ nhận các trường người dùng được sửa; ngày sinh không đổi được sau khi tạo.
    n := jsonb_populate_record(o, p - '{id,birth,held,banned,consent_version,consent_at,consent_sensitive_at,created_at}'::text[]);
  end if;
  -- Chọn riêng giới muốn gặp có thể lộ xu hướng tính dục nên cần đồng ý riêng; chọn "mọi người" thì không.
  if cardinality(array(select distinct unnest(n.seek))) = 3 then n.consent_sensitive_at := null;
  elsif n.consent_sensitive_at is null then
    if (p->>'consent_sensitive') is distinct from 'true' then raise exception 'consent_sensitive_required'; end if;
    n.consent_sensitive_at := now();
  end if;
  n.id := u; n.held := coalesce(o.held, false); n.banned := false;
  n.name := trim(n.name); n.home := trim(n.home); n.work := trim(n.work); n.a1 := trim(n.a1); n.a2 := trim(n.a2);
  if exists (select 1 from unnest(n.photos) f where f !~ ('^' || u || '/[a-z0-9-]+\.jpg$')) then raise exception 'bad_photo'; end if;
  -- Không để số điện thoại, tài khoản, lời lẽ xúc phạm trong hồ sơ.
  foreach s in array array[n.name, n.home, n.work, n.a1, n.a2] loop
    if app.risk(s) <> '' then raise exception 'profile_text'; end if;
  end loop;
  if isnew then insert into app.profiles select n.*;
  else
    update app.profiles set (name, gender, seek, role, school, work, home, purpose, age_min, age_max, q1, a1, q2, a2, tags, style, langs, xh, photos, hide_school, paused, hidden, consent_sensitive_at)
      = (n.name, n.gender, n.seek, n.role, n.school, n.work, n.home, n.purpose, n.age_min, n.age_max, n.q1, n.a1, n.q2, n.a2, n.tags, n.style, n.langs, n.xh, n.photos, n.hide_school, n.paused, n.hidden, n.consent_sensitive_at)
      where id = u;
  end if;
  return public.me();
end $$;

create function public.delete_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  -- Người đang bị khoá không tự xoá để đăng ký lại được.
  if exists (select 1 from app.profiles where id = auth.uid() and banned) then raise exception 'banned'; end if;
  update app.reports set reporter = null where reporter = auth.uid();
  delete from app.feedback where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;

-- ---------- gợi ý và ghép đôi ----------
create function public.suggestions() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me(); r jsonb;
begin
  select coalesce(jsonb_agg(app.card(id) order by score desc, rnd), '[]') into r from (
    select q.id, md5(q.id::text || u::text || app.today()::text) rnd,
      (q.purpose = p.purpose)::int * 3 + (p.home <> '' and lower(q.home) = lower(p.home))::int
      + (select count(*) from unnest(q.tags) t where t = any(p.tags))::int
      + (p.purpose = 'lang' and q.langs && p.langs)::int * 2
      + (select count(*) from app.swipes s where s.src = q.id and s.dst = u and s.liked)::int * 2 score
    from app.profiles p join app.profiles q on app.can_meet(p.id, q.id)
    where p.id = u
      and not exists (select 1 from app.swipes s where s.src = u and s.dst = q.id and (s.liked or s.created_at > now() - interval '14 days'))
      and not exists (select 1 from app.matches m where m.a = least(u, q.id) and m.b = greatest(u, q.id))
    order by score desc, rnd limit 10) x;
  return r;
end $$;

create function public.get_card(target uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  if not (app.can_meet(u, target) or app.matched(u, target)) then raise exception 'not_found'; end if;
  return app.card(target) || jsonb_build_object('match_id', (select id from app.matches where a = least(u, target) and b = greatest(u, target)));
end $$;

create function public.swipe(target uuid, liked boolean) returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); m uuid;
begin
  if not app.can_meet(u, target) then raise exception 'not_found'; end if;
  -- Hai người cùng bấm một lúc vẫn chỉ tạo đúng một cặp.
  perform pg_advisory_xact_lock(hashtextextended(least(u, target)::text || greatest(u, target)::text, 0));
  select id into m from app.matches where a = least(u, target) and b = greatest(u, target);
  if m is not null then return m; end if;
  if swipe.liked then perform app.bump(u, 'like', 30); end if;
  insert into app.swipes values (u, target, swipe.liked)
    on conflict (src, dst) do update set liked = excluded.liked, created_at = now();
  if swipe.liked and exists (select 1 from app.swipes s where s.src = target and s.dst = u and s.liked) then
    insert into app.matches (a, b) values (least(u, target), greatest(u, target)) returning id into m;
    insert into app.messages (match_id, kind, body) values (m, 'sys', 'matched');
  end if;
  return m;
end $$;

-- ---------- trò chuyện ----------
create function public.my_matches() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me(); r jsonb;
begin
  select coalesce(jsonb_agg(x.j order by x.t desc), '[]') into r from (
    select l.created_at t, jsonb_build_object('id', m.id, 'other', app.card(o.id), 'ended', m.ended_at is not null,
      'last', jsonb_build_object('kind', l.kind, 'body', l.body, 'sticker', l.sticker, 'mine', l.sender = u, 'recalled', l.recalled_at is not null, 'at', l.created_at),
      'unread', (select count(*) from app.messages z where z.match_id = m.id and z.sender <> u and z.id > case when m.a = u then m.read_a else m.read_b end)) j
    from app.matches m
    cross join lateral (select case when m.a = u then m.b else m.a end id) o
    cross join lateral (select * from app.messages z where z.match_id = m.id order by z.id desc limit 1) l
    where u in (m.a, m.b) and not exists (select 1 from app.blocks k where k.src = u and k.dst = o.id)) x;
  return r;
end $$;

create function public.get_chat(m uuid, before_id bigint default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me(); r app.matches := app.my_match(m, u); ms jsonb;
begin
  select coalesce(jsonb_agg(j order by id), '[]') into ms from (
    select z.id, jsonb_build_object('id', z.id, 'kind', z.kind, 'body', z.body, 'sticker', z.sticker, 'mine', z.sender = u,
      'flag', case when z.sender = u then '' else z.flag end, 'reaction', z.reaction, 'recalled', z.recalled_at is not null, 'at', z.created_at,
      'reply', (select case when y.kind = 'sticker' then '🌱' else coalesce(left(y.body, 80), '…') end from app.messages y where y.id = z.reply_to)) j
    from app.messages z where z.match_id = m and (before_id is null or z.id < before_id) order by z.id desc limit 50) q;
  return jsonb_build_object('id', r.id, 'other', app.card(case when r.a = u then r.b else r.a end), 'theme', r.theme, 'ended', r.ended_at is not null,
    'seen', case when r.a = u then r.read_b else r.read_a end, 'messages', ms);
end $$;

-- Trả {"warn": loại} khi nội dung đáng ngờ và người gửi chưa xác nhận.
create function public.send_message(m uuid, body text default null, sticker int default null, reply_to bigint default null, confirmed boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); r app.matches := app.my_match(m, u); f text := ''; b text := trim(send_message.body); k bigint;
begin
  if r.ended_at is not null then raise exception 'ended'; end if;
  if (b is null or b = '') = (sticker is null) then raise exception 'empty'; end if;
  if char_length(b) > 1000 then raise exception 'too_long'; end if;
  if (select count(*) from app.messages z where z.sender = u and z.created_at > now() - interval '1 minute') >= 20 then raise exception 'limit_message'; end if;
  if b is not null then f := app.risk(b); end if;
  if f <> '' and not confirmed then return jsonb_build_object('warn', f); end if;
  if reply_to is not null and not exists (select 1 from app.messages z where z.id = send_message.reply_to and z.match_id = m) then raise exception 'not_found'; end if;
  insert into app.messages (match_id, sender, kind, body, sticker, reply_to, flag)
    values (m, u, case when b is null then 'sticker' else 'text' end, b, send_message.sticker, send_message.reply_to, f) returning id into k;
  return jsonb_build_object('id', k);
end $$;

create function public.recall_message(msg bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); z app.messages;
begin
  select * into z from app.messages where id = msg and sender = u and recalled_at is null for update;
  if z.id is null then raise exception 'not_found'; end if;
  if z.created_at < now() - interval '2 minutes' then raise exception 'too_late'; end if;
  insert into app.recalled (message_id, body) values (msg, coalesce(z.body, 'sticker ' || z.sticker));
  update app.messages set body = null, sticker = null, flag = '', recalled_at = now() where id = msg;
end $$;

create function public.react(msg bigint, emoji text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); z app.messages;
begin
  select * into z from app.messages where id = msg and sender <> u and recalled_at is null;
  if z.id is null then raise exception 'not_found'; end if;
  perform app.my_match(z.match_id, u);
  update app.messages set reaction = case when reaction = emoji then null else emoji end where id = msg;
end $$;

create function public.mark_read(m uuid, upto bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); r app.matches := app.my_match(m, u); k bigint;
begin
  select least(upto, max(id)) into k from app.messages where match_id = m;
  update app.matches set read_a = case when a = u then greatest(read_a, k) else read_a end,
                         read_b = case when b = u then greatest(read_b, k) else read_b end where id = r.id;
end $$;

create function public.set_theme(m uuid, theme text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.my_match(m, app.me());
  update app.matches set theme = set_theme.theme where id = m;
end $$;

create function public.end_chat(m uuid, body text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); r app.matches := app.my_match(m, u);
begin
  if r.ended_at is not null then return; end if;
  if app.risk(body) <> '' then raise exception 'profile_text'; end if;
  insert into app.messages (match_id, sender, kind, body) values (m, u, 'text', left(trim(end_chat.body), 300));
  update app.matches set ended_at = now() where id = m;
end $$;

-- ---------- an toàn ----------
create function public.block_user(target uuid) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  if u = target or not exists (select 1 from app.profiles where id = target) then raise exception 'not_found'; end if;
  insert into app.blocks values (u, target) on conflict do nothing;
  update app.matches set ended_at = coalesce(ended_at, now()) where a = least(u, target) and b = greatest(u, target);
end $$;

create function public.report_user(target uuid, reason text, note text default '') returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); ev jsonb;
begin
  if not (app.can_meet(u, target) or app.matched(u, target)) then raise exception 'not_found'; end if;
  perform app.bump(u, 'report', 10);
  select coalesce(jsonb_agg(jsonb_build_object('at', z.created_at, 'from', case when z.sender = u then 'reporter' else 'reported' end,
      'body', coalesce(z.body, (select c.body from app.recalled c where c.message_id = z.id), 'sticker'), 'recalled', z.recalled_at is not null) order by z.id), '[]')
    into ev from (select y.* from app.messages y join app.matches m on m.id = y.match_id
      where m.a = least(u, target) and m.b = greatest(u, target) and y.kind <> 'sys' order by y.id desc limit 30) z;
  insert into app.reports (reporter, reported, reported_name, reason, note, evidence)
    select u, target, p.name, report_user.reason, trim(report_user.note), ev from app.profiles p where p.id = target;
  -- 3 người khác nhau báo cáo trong 7 ngày: tạm ẩn khỏi gợi ý, chờ quản trị xem.
  if (select count(distinct reporter) from app.reports where reported = target and status = 'new' and created_at > now() - interval '7 days') >= 3 then
    update app.profiles set held = true where id = target;
  end if;
  perform public.block_user(target);
end $$;

-- ---------- phòng chơi ----------
create function public.game_state(m uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me(); r app.matches := app.my_match(m, u); mine text; theirs text;
begin
  mine := case when r.a = u then r.game_a else r.game_b end; theirs := case when r.a = u then r.game_b else r.game_a end;
  -- Chỉ mở đáp án của người kia khi mình đã trả lời xong.
  return jsonb_build_object('mine', mine, 'theirs', case when mine is null then null else theirs end, 'waiting', mine is null and theirs is not null);
end $$;

create function public.game_answer(m uuid, answers text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); r app.matches := app.my_match(m, u);
begin
  if r.ended_at is not null then raise exception 'ended'; end if;
  if answers !~ '^[ab]{8}$' then raise exception 'empty'; end if;
  update app.matches set game_a = case when a = u then coalesce(game_a, answers) else game_a end,
                         game_b = case when b = u then coalesce(game_b, answers) else game_b end where id = m;
  if (r.a = u and r.game_a is null) or (r.b = u and r.game_b is null) then
    insert into app.messages (match_id, sender, kind, body) values (m, u, 'sys', 'game');
  end if;
  return public.game_state(m);
end $$;

create function public.daily_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me(); d date := app.today(); mine text;
begin
  select body into mine from app.daily_answers where user_id = u and day = d;
  return jsonb_build_object('q', (d - date '2026-01-01') % 7, 'mine', mine,
    'count', (select count(*) from app.daily_answers where day = d),
    'others', case when mine is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('name', p.name, 'body', x.body))
      from app.daily_answers x join app.profiles p on p.id = x.user_id where x.day = d and app.matched(u, x.user_id)), '[]') end);
end $$;

create function public.daily_answer(body text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  if app.risk(body) <> '' then raise exception 'profile_text'; end if;
  insert into app.daily_answers values (u, app.today(), trim(daily_answer.body)) on conflict do nothing;
  return public.daily_state();
end $$;

-- ---------- góp ý ----------
create function public.send_feedback(rating int, category text, body text, contact boolean, screen text, lang text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  if rating is null and trim(coalesce(body, '')) = '' then raise exception 'empty'; end if;
  perform app.bump(u, 'feedback', 10);
  insert into app.feedback (user_id, rating, category, body, screen, lang)
    values (case when contact then u end, send_feedback.rating, send_feedback.category, trim(coalesce(send_feedback.body, '')), send_feedback.screen, send_feedback.lang);
end $$;

create function public.my_feedback() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); r jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'category', category, 'rating', rating, 'body', body, 'status', status, 'reply', reply, 'at', created_at) order by id desc), '[]')
    into r from app.feedback where user_id = u;
  update app.feedback set reply_seen = true where user_id = u and not reply_seen;
  return r;
end $$;

-- ---------- quản trị ----------
create function public.admin_overview() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return jsonb_build_object('users', (select count(*) from app.profiles), 'matches', (select count(*) from app.matches),
    'messages', (select count(*) from app.messages where kind <> 'sys'), 'reports', (select count(*) from app.reports where status = 'new'),
    'feedback', (select count(*) from app.feedback where status = 'new'), 'rating', (select round(avg(rating), 1) from app.feedback));
end $$;

create function public.admin_feedback() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'rating', rating, 'category', category, 'body', body, 'screen', screen, 'lang', lang,
      'status', status, 'reply', reply, 'can_reply', user_id is not null, 'at', created_at) order by id desc), '[]')
    from (select * from app.feedback order by id desc limit 200) f);
end $$;

create function public.admin_feedback_update(fid bigint, status text, reply text default '') returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.need_admin();
  update app.feedback f set status = admin_feedback_update.status, updated_at = now(),
    reply = case when f.user_id is null then '' else trim(admin_feedback_update.reply) end,
    reply_seen = f.user_id is null or trim(admin_feedback_update.reply) in ('', f.reply) and f.reply_seen
    where f.id = fid;
end $$;

create function public.admin_reports() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'reported', r.reported, 'name', r.reported_name, 'reason', r.reason, 'note', r.note,
      'evidence', r.evidence, 'status', r.status, 'at', r.created_at, 'card', app.card(r.reported),
      'total', (select count(distinct x.reporter) from app.reports x where x.reported = r.reported)) order by (r.status = 'new') desc, r.id desc), '[]')
    from (select * from app.reports order by (status = 'new') desc, id desc limit 100) r);
end $$;

create function public.admin_resolve(rid bigint, ban boolean) returns void language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  perform app.need_admin();
  update app.reports set status = case when ban then 'banned' else 'dismissed' end, resolved_at = now() where id = rid returning reported into t;
  if ban then
    update app.profiles set banned = true where id = t;
    update app.matches set ended_at = coalesce(ended_at, now()) where t in (a, b);
    update app.reports set status = 'banned', resolved_at = now() where reported = t and status = 'new';
  elsif not exists (select 1 from app.reports where reported = t and status = 'new') then
    update app.profiles set held = false where id = t;
  end if;
end $$;

-- ---------- quyền gọi hàm ----------
do $$ declare f regprocedure; n text; begin
  for f, n in select p.oid::regprocedure, s.nspname from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'app' or (s.nspname = 'public' and p.proname in ('me','save_profile','delete_account','suggestions','get_card','swipe','my_matches','get_chat',
      'send_message','recall_message','react','mark_read','set_theme','end_chat','block_user','report_user','game_state','game_answer','daily_state','daily_answer',
      'send_feedback','my_feedback','admin_overview','admin_feedback','admin_feedback_update','admin_reports','admin_resolve')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if n = 'public' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
grant execute on function app.is_member(uuid), app.can_see_photo(text) to authenticated;

-- ---------- realtime: chỉ báo "có tin mới", nội dung lấy qua get_chat ----------
grant select (id, match_id) on app.messages to authenticated;
create policy "member ping" on app.messages for select to authenticated using (app.is_member(match_id));
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table app.messages;
  end if;
end $$;

-- ---------- kho ảnh riêng tư ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('photos', 'photos', false, 2097152, array['image/jpeg']) on conflict (id) do nothing;
create policy "leaf photo read" on storage.objects for select to authenticated using (bucket_id = 'photos' and app.can_see_photo(name));
create policy "leaf photo add" on storage.objects for insert to authenticated with check (bucket_id = 'photos' and split_part(name, '/', 1) = (select auth.uid())::text
  and (select count(*) from storage.objects o where o.bucket_id = 'photos' and split_part(o.name, '/', 1) = (select auth.uid())::text) < 6);
create policy "leaf photo delete" on storage.objects for delete to authenticated using (bucket_id = 'photos' and split_part(name, '/', 1) = (select auth.uid())::text);
