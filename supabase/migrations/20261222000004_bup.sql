-- Búp AI: công tắc, đồng ý riêng, giới hạn lượt và phần thông tin tối thiểu được phép gửi cho AI.
-- bup_start quyết định phần hồ sơ nào được dùng: không tuổi, trường, ảnh, phần tự giới thiệu hay tin nhắn. Tên (names) chỉ để máy chủ che trong câu hỏi, không gửi cho AI.

create table app.bup_settings (one boolean primary key default true check (one), enabled boolean not null default false);
insert into app.bup_settings default values;
create table app.bup_consents (user_id uuid primary key references app.profiles(id) on delete cascade, created_at timestamptz not null default now());
create table app.bup_daily (day date primary key, n int not null default 0);
alter table app.bup_settings enable row level security;
alter table app.bup_consents enable row level security;
alter table app.bup_daily enable row level security;

create function public.bup_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  return jsonb_build_object('on', (select enabled from app.bup_settings),
    'consent', exists (select 1 from app.bup_consents where user_id = u),
    'left', greatest(0, 10 - coalesce((select n from app.usage where user_id = u and action = 'bup' and day = app.today()), 0)));
end $$;

create function public.bup_consent(agree boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me();
begin
  if agree then insert into app.bup_consents (user_id) values (u) on conflict do nothing;
  else delete from app.bup_consents where user_id = u; end if;
end $$;

-- Gọi trước mỗi lần hỏi AI. Trả {"safety": loại} khi câu hỏi nhắc tới tiền hay đổi sang app khác: giao diện dùng lời nhắc có sẵn, không gọi AI.
create function public.bup_start(m uuid, question text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := app.me(); r app.matches := app.my_match(m, u); p app.profiles; q app.profiles; f text; k int;
begin
  if not (select enabled from app.bup_settings) then raise exception 'bup_off'; end if;
  if not exists (select 1 from app.bup_consents where user_id = u) then raise exception 'bup_consent'; end if;
  if r.ended_at is not null then raise exception 'ended'; end if;
  if char_length(question) > 300 then raise exception 'too_long'; end if;
  f := app.risk(question);
  if f in ('money', 'off') then return jsonb_build_object('safety', f); end if;
  perform app.bump(u, 'bup', 10);
  insert into app.bup_daily as d values (app.today(), 1) on conflict (day) do update set n = d.n + 1 returning n into k;
  if k > 300 then raise exception 'bup_busy'; end if;
  select * into p from app.profiles where id = u;
  select * into q from app.profiles where id = case when r.a = u then r.b else r.a end;
  return jsonb_build_object('names', jsonb_build_array(p.name, q.name), 'my_tags', p.tags, 'their_tags', q.tags, 'my_style', p.style, 'their_style', q.style,
    'purpose', case when p.purpose = q.purpose then p.purpose else '' end);
end $$;

-- Xem số lượt hôm nay; truyền turn_on để bật hoặc tắt cho cả web.
create function public.admin_bup(turn_on boolean default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform app.need_admin();
  if turn_on is not null then update app.bup_settings set enabled = turn_on where one; end if; -- Supabase từ chối update không có where
  return jsonb_build_object('on', (select enabled from app.bup_settings), 'today', coalesce((select n from app.bup_daily where day = app.today()), 0));
end $$;

revoke all on function public.bup_state(), public.bup_consent(boolean), public.bup_start(uuid, text), public.admin_bup(boolean) from public, anon, authenticated;
grant execute on function public.bup_state(), public.bup_consent(boolean), public.bup_start(uuid, text), public.admin_bup(boolean) to authenticated;
