-- Bảo vệ quản trị: ngoài đăng nhập còn phải nhập mã từ ứng dụng xác thực (TOTP) trong 12 giờ gần nhất, và mọi việc quản trị đều vào nhật ký.
-- Mất điện thoại thì gỡ lớp mã trong Supabase, xem web/README.md.

create table app.admin_log (
  id bigint generated always as identity primary key,
  admin uuid, -- trống khi sửa thẳng trong Supabase
  action text not null check (action in ('enter','admin_add','admin_remove','ban','unban','dismiss','feedback','bup_on','bup_off')),
  target uuid,
  agent text not null default '', -- trình duyệt, để nhận ra máy lạ
  entry text unique, -- mỗi lần nhập mã chỉ ghi một dòng "enter"
  created_at timestamptz not null default now()
);
alter table app.admin_log enable row level security;
revoke all on app.admin_log from public, anon, authenticated;

-- Lúc nhập mã xác thực gần nhất của phiên này; null nếu phiên chưa qua bước mã.
create function app.mfa_at() returns timestamptz language sql stable set search_path = '' as $$
  select to_timestamp(max((x->>'timestamp')::bigint)) from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]')) x
  where x->>'method' = 'totp' and auth.jwt()->>'aal' = 'aal2' $$;

create function app.admin_ok() returns boolean language sql stable security definer set search_path = '' as
$$ select app.is_admin() and coalesce(app.mfa_at() > now() - interval '12 hours', false) $$;

create function app.log_admin(act text, target uuid default null, entry text default null) returns void language sql security definer set search_path = '' as $$
  insert into app.admin_log (admin, action, target, agent, entry)
  values (auth.uid(), act, target, left(coalesce(nullif(current_setting('request.headers', true), '')::json->>'user-agent', ''), 300), entry)
  on conflict do nothing $$;

create or replace function app.need_admin() returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not app.is_admin() then raise exception 'not_admin'; end if;
  if not app.admin_ok() then raise exception 'need_mfa'; end if;
  -- PostgREST chạy hàm stable trong giao dịch chỉ đọc nên không ghi được; admin_log bên dưới là volatile và trang quản trị luôn gọi nó trước.
  if current_setting('transaction_read_only') = 'off' then
    perform app.log_admin('enter', null, (auth.jwt()->>'session_id') || ' ' || app.mfa_at());
  end if;
end $$;
-- Các hàm đọc dữ liệu nhạy cảm cũng phải để lại dấu khi bị gọi thẳng, không qua trang quản trị.
alter function public.admin_overview() volatile;
alter function public.admin_feedback() volatile;
alter function public.admin_reports() volatile;

create or replace function app.can_see_photo(path text) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); o uuid;
begin
  if u is null then return false; end if;
  begin o := split_part(path, '/', 1)::uuid; exception when others then return false; end;
  if o = u or app.admin_ok() then return true; end if;
  return exists (select 1 from app.profiles where id = o and path = any(photos))
     and not exists (select 1 from app.profiles where id = u and banned)
     and (app.can_meet(u, o) or app.matched(u, o));
end $$;

-- Ghi bằng trigger để không việc nào lọt, kể cả sửa thẳng trong Supabase.
create function app.audit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  case tg_table_name
    when 'admins' then if tg_op = 'INSERT' then perform app.log_admin('admin_add', new.user_id); else perform app.log_admin('admin_remove', old.user_id); end if;
    when 'profiles' then perform app.log_admin(case when new.banned then 'ban' else 'unban' end, new.id);
    when 'reports' then if new.status = 'dismissed' then perform app.log_admin('dismiss', new.reported); end if;
    when 'feedback' then perform app.log_admin('feedback');
    when 'bup_settings' then perform app.log_admin(case when new.enabled then 'bup_on' else 'bup_off' end);
  end case;
  return null;
end $$;
create trigger audit after insert or delete on app.admins for each row execute function app.audit();
create trigger audit after update on app.profiles for each row when (old.banned is distinct from new.banned) execute function app.audit();
create trigger audit after update on app.reports for each row when (old.status is distinct from new.status) execute function app.audit();
create trigger audit after update on app.feedback for each row when ((old.status, old.reply) is distinct from (new.status, new.reply)) execute function app.audit();
create trigger audit after update on app.bup_settings for each row when (old.enabled is distinct from new.enabled) execute function app.audit();

create function public.admin_log() returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'action', l.action, 'target', p.name, 'agent', l.agent, 'direct', l.admin is null, 'at', l.created_at) order by l.id desc), '[]')
    from (select * from app.admin_log order by id desc limit 50) l left join app.profiles p on p.id = l.target);
end $$;

revoke all on function app.mfa_at(), app.admin_ok(), app.log_admin(text, uuid, text), app.audit(), public.admin_log() from public, anon, authenticated;
grant execute on function public.admin_log() to authenticated;
