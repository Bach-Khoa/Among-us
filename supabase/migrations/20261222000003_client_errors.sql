-- Nhật ký lỗi kỹ thuật của web. Chỉ có loại lỗi và vị trí trong mã, không có câu báo lỗi (có thể chứa chữ người dùng gõ),
-- không có người dùng. Ai cũng gọi được report_error nên mọi trường phải đúng khuôn, và mỗi ngày chỉ nhận thêm 50 lỗi khác nhau.
create table app.client_errors (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('js','rpc','storage','auth')),
  name text not null check (name ~ '^[A-Za-z0-9_]{1,60}$'),
  place text not null check (char_length(place) <= 300 and place ~ '^[A-Za-z0-9_.~:> -]*$'),
  screen text not null check (screen ~ '^[a-z]{0,20}$'),
  version text not null check (version ~ '^[a-z0-9]{1,12}$'),
  browser text not null check (browser in ('chrome','safari','firefox','inapp','other')),
  n int not null default 1,
  seen_n int not null default 0, -- số lần khi được xem xét lần cuối
  status text not null default 'new' check (status in ('new','asked','ignored','fixed')),
  first_at timestamptz not null default now(), last_at timestamptz not null default now(),
  unique (kind, name, place)
);
alter table app.client_errors enable row level security;

create function public.report_error(kind text, name text, place text, screen text, version text, browser text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from app.client_errors e where e.last_at < now() - interval '30 days';
  update app.client_errors e set n = least(e.n + 1, 1000000), last_at = now(), screen = report_error.screen, browser = report_error.browser,
      -- Lỗi đã vá mà gặp lại ở bản web khác thì coi là lỗi mới.
      status = case when e.status = 'fixed' and e.version <> report_error.version then 'new' else e.status end, version = report_error.version
    where e.kind = report_error.kind and e.name = report_error.name and e.place = report_error.place;
  if found or (select count(*) from app.client_errors e where e.first_at > now() - interval '1 day') >= 50 then return; end if;
  insert into app.client_errors (kind, name, place, screen, version, browser)
    values (report_error.kind, report_error.name, report_error.place, report_error.screen, report_error.version, report_error.browser)
    on conflict do nothing;
end $$;

-- Cho lượt kiểm tra mỗi giờ biết cơ sở dữ liệu còn trả lời.
create function public.health() returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) >= 0 from app.admins
$$;

revoke all on function public.report_error(text, text, text, text, text, text), public.health() from public, anon, authenticated;
grant execute on function public.report_error(text, text, text, text, text, text), public.health() to anon;
