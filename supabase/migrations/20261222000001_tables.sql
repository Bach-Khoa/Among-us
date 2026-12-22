-- Leaf: cơ sở dữ liệu cho web thật.
-- Nguyên tắc: trình duyệt KHÔNG đọc/ghi thẳng vào bảng nào. Mọi thứ đi qua các hàm public.* bên dưới,
-- mỗi hàm tự kiểm tra người gọi (auth.uid()), giới hạn tần suất và lọc nội dung.

create schema if not exists app;
revoke all on schema app from public, anon, authenticated;
grant usage on schema app to authenticated;

-- ---------- bảng ----------
create table app.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  birth date not null,
  gender text not null check (gender in ('f','m','x')),
  seek text[] not null check (seek <@ array['f','m','x'] and cardinality(seek) between 1 and 3),
  role text not null check (role in ('stu','work')),
  school text not null default '' check (school in ('','HUST','NEU','FTU','VNU','other')),
  work text not null default '' check (char_length(work) <= 60),
  home text not null default '' check (char_length(home) <= 40),
  purpose text not null check (purpose in ('friend','love','lang','serious')),
  age_min int not null default 18 check (age_min between 18 and 60),
  age_max int not null default 40 check (age_max between 18 and 60),
  q1 int not null default 0 check (q1 between 0 and 7), a1 text not null default '' check (char_length(a1) <= 200),
  q2 int not null default 1 check (q2 between 0 and 7), a2 text not null default '' check (char_length(a2) <= 200),
  tags text[] not null default '{}' check (cardinality(tags) <= 6 and tags <@ array['film','book','badminton','indie','game','basketball','pho','lang','paint','run','cook','chess','karaoke','tea','pets','movie','podcast','kdrama']),
  style text not null default '' check (style in ('','cheer','deep','warm','calm','open')),
  langs text[] not null default '{}' check (langs <@ array['vi','en','zh','ja','ko']),
  xh text not null default 'auto' check (xh in ('auto','minh')),
  photos text[] not null default '{}' check (cardinality(photos) <= 3),
  hide_school boolean not null default true,
  paused boolean not null default false,
  hidden boolean not null default false,
  held boolean not null default false,      -- tạm ẩn khỏi gợi ý, chờ quản trị xem
  banned boolean not null default false,
  consent_version text not null,
  consent_at timestamptz not null default now(),
  consent_sensitive_at timestamptz, -- có khi người dùng chọn riêng giới muốn gặp (dữ liệu nhạy cảm)
  created_at timestamptz not null default now(),
  check (age_min <= age_max)
);

create table app.swipes (
  src uuid not null references app.profiles(id) on delete cascade,
  dst uuid not null references app.profiles(id) on delete cascade,
  liked boolean not null,
  created_at timestamptz not null default now(),
  primary key (src, dst)
);
create index on app.swipes (dst) where liked;

create table app.matches (
  id uuid primary key default gen_random_uuid(),
  a uuid not null references app.profiles(id) on delete cascade,
  b uuid not null references app.profiles(id) on delete cascade,
  theme text not null default 'leaf' check (theme in ('leaf','romance','vintage','mystic','autumn','ocean','retro')),
  read_a bigint not null default 0,
  read_b bigint not null default 0,
  game_a text check (game_a ~ '^[ab]{8}$'),
  game_b text check (game_b ~ '^[ab]{8}$'),
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  unique (a, b), check (a < b)
);
create index on app.matches (b);

create table app.messages (
  id bigint generated always as identity primary key,
  match_id uuid not null references app.matches(id) on delete cascade,
  sender uuid references app.profiles(id) on delete cascade,
  kind text not null check (kind in ('text','sticker','sys')),
  body text check (char_length(body) <= 1000),
  sticker int check (sticker between 0 and 7),
  reply_to bigint references app.messages(id) on delete set null,
  flag text not null default '',
  reaction text check (reaction in ('❤️','😂','😮','🥺','👍')),
  recalled_at timestamptz,
  created_at timestamptz not null default now()
);
create index on app.messages (match_id, id desc);
create index on app.messages (sender, created_at desc);

-- Tin đã thu hồi vẫn được giữ riêng để xử lý báo cáo; chỉ quản trị xem được.
create table app.recalled (
  message_id bigint primary key references app.messages(id) on delete cascade,
  body text, created_at timestamptz not null default now()
);

create table app.blocks (
  src uuid not null references app.profiles(id) on delete cascade,
  dst uuid not null references app.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (src, dst)
);
create index on app.blocks (dst);

-- Không khoá ngoại: báo cáo còn lại kể cả khi người bị báo cáo xoá tài khoản.
create table app.reports (
  id bigint generated always as identity primary key,
  reporter uuid, reported uuid not null, reported_name text not null default '',
  reason text not null check (reason in ('harass','scam','nude','fake','hate','other')),
  note text not null default '' check (char_length(note) <= 1000),
  evidence jsonb not null default '[]',
  status text not null default 'new' check (status in ('new','dismissed','banned')),
  created_at timestamptz not null default now(), resolved_at timestamptz
);
create index on app.reports (reported, created_at desc);

create table app.feedback (
  id bigint generated always as identity primary key,
  user_id uuid references app.profiles(id) on delete set null, -- chỉ có khi người gửi cho phép liên hệ lại
  rating int check (rating between 1 and 5),
  category text not null check (category in ('bug','idea','love','other')),
  body text not null default '' check (char_length(body) <= 2000),
  screen text not null default '' check (char_length(screen) <= 40),
  lang text not null default 'vi' check (lang in ('vi','en','zh','ja','ko')),
  status text not null default 'new' check (status in ('new','doing','done','closed')),
  reply text not null default '' check (char_length(reply) <= 1000),
  reply_seen boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table app.daily_answers (
  user_id uuid not null references app.profiles(id) on delete cascade,
  day date not null, body text not null check (char_length(body) between 1 and 200),
  primary key (user_id, day)
);

create table app.admins (user_id uuid primary key references auth.users(id) on delete cascade);

create table app.usage (
  user_id uuid not null references app.profiles(id) on delete cascade,
  action text not null, day date not null, n int not null default 0,
  primary key (user_id, action, day)
);

create table if not exists public.waitlist (
  id bigint generated always as identity primary key,
  email text not null unique check (char_length(email) <= 200), org text check (char_length(org) <= 100),
  created_at timestamptz default now()
);
alter table public.waitlist enable row level security;
revoke all on public.waitlist from anon, authenticated;
grant insert (email, org) on public.waitlist to anon, authenticated;
drop policy if exists "insert only" on public.waitlist;
create policy "insert only" on public.waitlist for insert to anon, authenticated with check (true);

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'app' loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------- hàm nội bộ ----------
create function app.today() returns date language sql stable set search_path = '' as
$$ select (now() at time zone 'Asia/Ho_Chi_Minh')::date $$;

create function app.age(d date) returns int language sql stable set search_path = '' as
$$ select extract(year from age(app.today(), d))::int $$;

create function app.zodiac(d date) returns int language sql immutable set search_path = '' as $$
  -- 0 Bạch Dương … 11 Song Ngư
  select case
    when md >= 321 and md <= 419 then 0 when md >= 420 and md <= 520 then 1 when md >= 521 and md <= 620 then 2
    when md >= 621 and md <= 722 then 3 when md >= 723 and md <= 822 then 4 when md >= 823 and md <= 922 then 5
    when md >= 923 and md <= 1022 then 6 when md >= 1023 and md <= 1121 then 7 when md >= 1122 and md <= 1221 then 8
    when md >= 1222 or md <= 119 then 9 when md <= 218 then 10 else 11 end
  from (select (extract(month from d) * 100 + extract(day from d))::int md) x $$;

-- Người gọi phải đăng nhập, có hồ sơ và không bị khoá.
create function app.me() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); b boolean;
begin
  if u is null then raise exception 'not_signed_in'; end if;
  select banned into b from app.profiles where id = u;
  if b is null then raise exception 'no_profile'; end if;
  if b then raise exception 'banned'; end if;
  return u;
end $$;

create function app.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from app.admins where user_id = auth.uid()) $$;

create function app.need_admin() returns void language plpgsql stable security definer set search_path = '' as
$$ begin if not app.is_admin() then raise exception 'not_admin'; end if; end $$;

create function app.bump(u uuid, act text, lim int) returns void language plpgsql security definer set search_path = '' as $$
declare k int;
begin
  insert into app.usage as x values (u, act, app.today(), 1)
  on conflict (user_id, action, day) do update set n = x.n + 1 returning n into k;
  if k > lim then raise exception 'limit_%', act; end if;
end $$;

-- Chuẩn hoá: bỏ dấu, đ→d, leet (z4lo), ghép chữ bị chèn dấu (z.a.l.o), nối cụm số.
create function app.norm(s text) returns text language plpgsql immutable set search_path = '' as $$
declare t text; m text; i int := 0;
begin
  t := lower(translate(regexp_replace(normalize(coalesce(s, ''), NFD), '[\u0300-\u036f]', '', 'g'), 'đĐ', 'dd'));
  select coalesce(string_agg(case
      when w[1] ~ '^[a-z0-9@$]+$' and char_length(regexp_replace(w[1], '[^a-z]', '', 'g')) >= 2
       and w[1] ~ '[0-9@$]' and w[1] !~ '^\d+(k|tr|m)$'
      then translate(w[1], '0134@57$', 'oieaasts') else w[1] end, '' order by o), '')
    into t from regexp_matches(t, '[a-z0-9@$]+|[^a-z0-9@$]+', 'g') with ordinality r(w, o);
  loop
    m := (regexp_match(t, '\y[a-z](?:[\s._*,-]+[a-z]\y){2,}'))[1];
    exit when m is null or i > 20;
    t := replace(t, m, regexp_replace(m, '[\s._*,-]+', '', 'g')); i := i + 1;
  end loop;
  t := regexp_replace(t, '(\d)[\s.-]+(?=\d{3})', '\1', 'g');
  return trim(regexp_replace(t, '\s+', ' ', 'g'));
end $$;

-- '' | money | harass | off
create function app.risk(s text) returns text language plpgsql immutable set search_path = '' as $$
declare n text := app.norm(s); r text := normalize(coalesce(s, ''), NFC);
begin
  if n ~ $re$\y(chuyen ?khoan|stk|so ?tk|so ?tai ?khoan|nap ?tien(?! (dien thoai|dt|the cao|game))|rut ?tien|vay (it |chut |)tien|muon (it |chut |)tien|vay \d+ ?(k|tr|trieu)\y|momo|zalopay|vietqr|ma otp|otp|ma xac (nhan|thuc))\y|\yck\y.{0,15}(\d+ ?(k|tr|trieu|nghin|ngan|cu|m)\y|tien|giup|ho\y)|\ydau tu\y.{0,25}(lai|loi nhuan|%|san|coin|crypto|forex|usdt)|\ylai \d+ ?%|viec nhe luong cao|kiem them|cong tac vien|\yctv\y|lam nhiem vu|hoa hong|\y[1-9]\d{8,15}\y|\y0\d{10,15}\y$re$
  or r ~* $re$\y(transfer (money|me|to my|\d|\$)|bank (account|transfer)|wire (me|money|transfer)|send (me )?(money|cash|\$?\d+ ?(usd|dollars?|bucks))|lend me|crypto|bitcoin|btc|usdt|forex|invest(ment)? (plan|opportunity|with me|together)|gift ?cards?|western union|paypal|venmo|cash ?app|verification code|one[- ]time code)\y|송금|계좌|입금|이체|투자|코인|인증 ?번호|돈 (좀 )?(보내|빌려)|转账|汇款|打钱|银行卡|账号|投资|比特币|验证码|借钱|振込|振り込|送金|口座|投資|仮想通貨|暗号資産|認証コード|お金(を)?(貸|送)$re$ then return 'money'; end if;
  if n ~ $re$\y(bac ky|nam ky|trung ky|bac cay|parky|thanh hoa thi|dan nghe an thi|dan [a-z ]{2,12} thi|do ngu|ngu nhu|con dien|do diem|im mom|xau nhu)\y$re$ then return 'harass'; end if;
  if n ~ $re$\y(zalo|zl|tele|telegram|insta|instagram|ig|fb|facebook|messenger|whatsapp|viber|sdt|so dt)\y|\y0\d{9}\y$re$
  or r ~* $re$\y(kakao(talk)?|wechat|weixin|snapchat|signal (app|id)|line ?id|add me on line|whats ?app)\y|카톡|카카오|텔레그램|인스타|라인 ?(아이디|id)|微信|加我|电报|ライン|インスタ|テレグラム$re$
  or r ~ $re$\yLINE\y$re$ then return 'off'; end if;
  return '';
end $$;

-- x có thể thấy y trong gợi ý không (chưa xét đã lướt hay chưa)
create function app.can_meet(x uuid, y uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from app.profiles p, app.profiles q
    where p.id = x and q.id = y and x <> y
      and not q.banned and not q.held and not q.hidden and not q.paused
      and q.gender = any(p.seek) and p.gender = any(q.seek)
      and app.age(q.birth) between p.age_min and p.age_max
      and app.age(p.birth) between q.age_min and q.age_max
      and not ((p.hide_school or q.hide_school) and p.role = q.role
        and case when p.role = 'stu' then p.school not in ('', 'other') and p.school = q.school
                 else p.work <> '' and lower(p.work) = lower(q.work) end)
      and not exists (select 1 from app.blocks k where (k.src, k.dst) in ((x, y), (y, x)))) $$;

create function app.matched(x uuid, y uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.matches where a = least(x, y) and b = greatest(x, y))
     and not exists (select 1 from app.blocks k where (k.src, k.dst) in ((x, y), (y, x))) $$;

create function app.card(y uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'name', name, 'age', app.age(birth), 'zodiac', app.zodiac(birth), 'gender', gender,
    'role', role, 'school', school, 'work', work, 'home', home, 'purpose', purpose, 'q1', q1, 'a1', a1, 'q2', q2, 'a2', a2,
    'tags', tags, 'style', style, 'langs', langs, 'photos', photos)
  from app.profiles where id = y $$;

-- Dùng cho quyền xem ảnh: thư mục đầu tiên trong đường dẫn là id chủ ảnh.
create function app.can_see_photo(path text) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); o uuid;
begin
  if u is null then return false; end if;
  begin o := split_part(path, '/', 1)::uuid; exception when others then return false; end;
  if o = u or app.is_admin() then return true; end if;
  return exists (select 1 from app.profiles where id = o and path = any(photos))
     and not exists (select 1 from app.profiles where id = u and banned)
     and (app.can_meet(u, o) or app.matched(u, o));
end $$;

create function app.my_match(m uuid, u uuid) returns app.matches language plpgsql stable security definer set search_path = '' as $$
declare r app.matches;
begin
  select * into r from app.matches where id = m and u in (a, b);
  if r.id is null or exists (select 1 from app.blocks where src = u and dst = case when r.a = u then r.b else r.a end)
  then raise exception 'not_found'; end if;
  return r;
end $$;

create function app.is_member(m uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from app.matches where id = m and auth.uid() in (a, b)) $$;
