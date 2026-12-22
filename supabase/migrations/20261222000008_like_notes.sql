-- Làm quen kèm một câu nhắn, và cho biết ai muốn làm quen với mình.
-- Lời nhắn đến trước khi ghép đôi nên lọc chặt hơn chat: có dấu hiệu xấu là không gửi được, không có nút "Vẫn gửi".

alter table app.swipes
  add column note text not null default '' check (char_length(note) <= 200),
  -- Chụp lại điều được nhắc tới lúc gửi, để người nhận sửa hồ sơ thì lời nhắn vẫn hiểu được.
  add column quote text not null default '' check (char_length(quote) <= 200),
  add column photo text not null default '';
-- Tin đầu tiên sinh ra từ lời nhắn làm quen không trả lời tin nào, nên giữ câu trích ở đây.
alter table app.messages add column quote text check (char_length(quote) <= 200);

create function app.has_link(s text) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(s, '') ~* '(https?:|www\.|\y[a-z0-9-]+\.[a-z]{2,6}/\w|\y[a-z0-9-]{2,}\.(com|net|org|vn|io|gg|xyz|shop|site|online|link)\y)' $$;

-- Những người đang chờ u trả lời. "Để sau" ẩn 14 ngày, giống gợi ý.
create function app.likers(u uuid) returns setof app.swipes language sql stable security definer set search_path = '' as $$
  select s.* from app.swipes s
  where s.dst = u and s.liked and app.can_meet(u, s.src)
    and not exists (select 1 from app.swipes z where z.src = u and z.dst = s.src and (z.liked or z.created_at > now() - interval '14 days'))
    and not exists (select 1 from app.matches m where m.a = least(u, s.src) and m.b = greatest(u, s.src)) $$;

create function app.like_json(s app.swipes) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('note', s.note, 'quote', s.quote, 'at', s.created_at,
    'photo', case when s.photo <> '' and exists (select 1 from app.profiles p where p.id = s.dst and s.photo = any(p.photos)) then s.photo else '' end) $$;

create function public.likes_me() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  return (select coalesce(jsonb_agg(app.card(x.src) || jsonb_build_object('like', app.like_json(x)) order by x.note <> '' desc, x.created_at desc), '[]')
    from (select * from app.likers(u) s order by s.note <> '' desc, s.created_at desc limit 50) x);
end $$;

create function public.likes_count() returns int language plpgsql stable security definer set search_path = '' as $$
begin return (select count(*) from app.likers(app.me())); end $$;

-- Người đã muốn làm quen có mục riêng nên không lặp lại trong gợi ý.
create or replace function public.suggestions() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me(); r jsonb;
begin
  select coalesce(jsonb_agg(app.card(id) order by score desc, rnd), '[]') into r from (
    select q.id, md5(q.id::text || u::text || app.today()::text) rnd,
      (q.purpose = p.purpose)::int * 3 + (p.home <> '' and lower(q.home) = lower(p.home))::int
      + (select count(*) from unnest(q.tags) t where t = any(p.tags))::int
      + (p.purpose = 'lang' and q.langs && p.langs)::int * 2 score
    from app.profiles p join app.profiles q on app.can_meet(p.id, q.id)
    where p.id = u
      and not exists (select 1 from app.swipes s where s.src = u and s.dst = q.id and (s.liked or s.created_at > now() - interval '14 days'))
      and not exists (select 1 from app.swipes s where s.src = q.id and s.dst = u and s.liked)
      and not exists (select 1 from app.matches m where m.a = least(u, q.id) and m.b = greatest(u, q.id))
    order by score desc, rnd limit 10) x;
  return r;
end $$;

create or replace function public.get_card(target uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  if not (app.can_meet(u, target) or app.matched(u, target)) then raise exception 'not_found'; end if;
  return app.card(target) || jsonb_build_object('match_id', (select id from app.matches where a = least(u, target) and b = greatest(u, target)),
    'like', (select app.like_json(s) from app.likers(u) s where s.src = target));
end $$;

-- about: '' | a1 | a2 | p0 | p1 | p2, chỉ phần hồ sơ mà lời nhắn nói tới. Bản web cũ chỉ gửi hai tham số đầu vẫn chạy.
drop function public.swipe(uuid, boolean);
create function public.swipe(target uuid, liked boolean, note text default '', about text default '') returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); m uuid; msg text := trim(coalesce(swipe.note, '')); t app.profiles; ref text := ''; pic text := '';
begin
  if not app.can_meet(u, target) then raise exception 'not_found'; end if;
  if not swipe.liked then msg := ''; end if;
  if char_length(msg) > 200 then raise exception 'too_long'; end if;
  if app.risk(msg) <> '' or app.has_link(msg) then raise exception 'note_text'; end if;
  -- Hai người cùng bấm một lúc vẫn chỉ tạo đúng một cặp.
  perform pg_advisory_xact_lock(hashtextextended(least(u, target)::text || greatest(u, target)::text, 0));
  select id into m from app.matches where a = least(u, target) and b = greatest(u, target);
  if m is not null then return m; end if;
  if swipe.liked then perform app.bump(u, 'like', 30); end if;
  if msg <> '' then
    perform app.bump(u, 'note', 10);
    select * into t from app.profiles where id = target;
    ref := case swipe.about when 'a1' then t.a1 when 'a2' then t.a2 else '' end;
    if swipe.about ~ '^p[0-2]$' then pic := coalesce(t.photos[right(swipe.about, 1)::int + 1], ''); end if;
  end if;
  -- Đã gửi lời nhắn rồi thì không thay được, để bằng chứng khi bị báo cáo không đổi.
  insert into app.swipes as s (src, dst, liked, note, quote, photo) values (u, target, swipe.liked, msg, ref, pic)
    on conflict (src, dst) do update set liked = excluded.liked, created_at = now(),
      note = case when s.note = '' then excluded.note else s.note end,
      quote = case when s.note = '' then excluded.quote else s.quote end,
      photo = case when s.note = '' then excluded.photo else s.photo end;
  if swipe.liked and exists (select 1 from app.swipes s where s.src = target and s.dst = u and s.liked) then
    insert into app.matches (a, b) values (least(u, target), greatest(u, target)) returning id into m;
    insert into app.messages (match_id, kind, body) values (m, 'sys', 'matched');
    -- Lời nhắn thành tin đầu tiên, của người gửi trước đứng trước.
    insert into app.messages (match_id, sender, kind, body, quote)
      select m, s.src, 'text', s.note, case when s.photo <> '' then '📷' else nullif(s.quote, '') end
      from app.swipes s where (s.src, s.dst) in ((u, target), (target, u)) and s.note <> '' order by s.src = u;
  end if;
  return m;
end $$;

create or replace function public.get_chat(m uuid, before_id bigint default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me(); r app.matches := app.my_match(m, u); ms jsonb;
begin
  select coalesce(jsonb_agg(j order by id), '[]') into ms from (
    select z.id, jsonb_build_object('id', z.id, 'kind', z.kind, 'body', z.body, 'sticker', z.sticker, 'mine', z.sender = u,
      'flag', case when z.sender = u then '' else z.flag end, 'reaction', z.reaction, 'recalled', z.recalled_at is not null, 'at', z.created_at,
      'reply', coalesce((select case when y.kind = 'sticker' then '🌱' else coalesce(left(y.body, 80), '…') end from app.messages y where y.id = z.reply_to), left(z.quote, 80))) j
    from app.messages z where z.match_id = m and (before_id is null or z.id < before_id) order by z.id desc limit 50) q;
  return jsonb_build_object('id', r.id, 'other', app.card(case when r.a = u then r.b else r.a end), 'theme', r.theme, 'ended', r.ended_at is not null,
    'seen', case when r.a = u then r.read_b else r.read_a end, 'messages', ms);
end $$;

-- Báo cáo khi chưa ghép đôi thì bằng chứng là lời nhắn làm quen; đã ghép đôi thì lời nhắn nằm sẵn trong cuộc trò chuyện.
create or replace function public.report_user(target uuid, reason text, note text default '') returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); ev jsonb;
begin
  if not (app.can_meet(u, target) or app.matched(u, target)) then raise exception 'not_found'; end if;
  perform app.bump(u, 'report', 10);
  select coalesce(jsonb_agg(jsonb_build_object('at', z.created_at, 'from', case when z.sender = u then 'reporter' else 'reported' end,
      'body', coalesce(z.body, (select c.body from app.recalled c where c.message_id = z.id), 'sticker'), 'recalled', z.recalled_at is not null) order by z.id), '[]')
    into ev from (select y.* from app.messages y join app.matches m on m.id = y.match_id
      where m.a = least(u, target) and m.b = greatest(u, target) and y.kind <> 'sys' order by y.id desc limit 30) z;
  if not app.matched(u, target) then
    select coalesce(jsonb_agg(jsonb_build_object('at', s.created_at, 'from', case when s.src = u then 'reporter' else 'reported' end, 'body', s.note, 'recalled', false) order by s.created_at), '[]')
      into ev from app.swipes s where (s.src, s.dst) in ((u, target), (target, u)) and s.note <> '';
  end if;
  insert into app.reports (reporter, reported, reported_name, reason, note, evidence)
    select u, target, p.name, report_user.reason, trim(report_user.note), ev from app.profiles p where p.id = target;
  -- 3 người khác nhau báo cáo trong 7 ngày: tạm ẩn khỏi gợi ý, chờ quản trị xem.
  if (select count(distinct reporter) from app.reports where reported = target and status = 'new' and created_at > now() - interval '7 days') >= 3 then
    update app.profiles set held = true where id = target;
  end if;
  perform public.block_user(target);
end $$;

revoke all on function app.has_link(text), app.likers(uuid), app.like_json(app.swipes), public.likes_me(), public.likes_count(), public.swipe(uuid, boolean, text, text) from public, anon, authenticated;
grant execute on function public.likes_me(), public.likes_count(), public.swipe(uuid, boolean, text, text) to authenticated;
