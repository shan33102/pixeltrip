-- ============================================================
-- 像素旅记 PixelTrip · Supabase schema
-- 在 Supabase 控制台 → SQL Editor 里整段粘贴执行即可（可重复执行）
-- 作用：建表 + RLS 权限 + 邀请加入函数 + 照片存储桶 + Realtime
-- ============================================================

-- 1) 旅程表：整份 Trip 存在 data(jsonb)，rev 做乐观并发，invite_code 用于邀请链接
create table if not exists public.trips (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  invite_code text not null unique,
  invite_role text not null default 'editor' check (invite_role in ('editor', 'viewer')),
  rev bigint not null default 1,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- 2) 成员表：记录「哪个登录用户」对应 Trip.members 里的「哪个成员」
create table if not exists public.trip_members (
  trip_id text not null references public.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  member_id text not null,
  role text not null default 'editor' check (role in ('owner', 'editor', 'viewer')),
  joined_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

create index if not exists trip_members_user_idx on public.trip_members (user_id);

-- 3) 权限判断函数（security definer 避免 RLS 递归）
create or replace function public.is_trip_member(p_trip_id text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.trip_members
    where trip_id = p_trip_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_trip_owner(p_trip_id text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.trips
    where id = p_trip_id and owner_id = auth.uid()
  );
$$;

create or replace function public.can_edit_trip(p_trip_id text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.trip_members
    where trip_id = p_trip_id
      and user_id = auth.uid()
      and role in ('owner', 'editor')
  );
$$;

-- 4) RLS
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;

drop policy if exists "trips_select_members" on public.trips;
create policy "trips_select_members" on public.trips
  for select to authenticated
  using (public.is_trip_member(id) or owner_id = auth.uid());

drop policy if exists "trips_insert_own" on public.trips;
create policy "trips_insert_own" on public.trips
  for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "trips_update_editors" on public.trips;
create policy "trips_update_editors" on public.trips
  for update to authenticated
  using (public.can_edit_trip(id))
  with check (public.can_edit_trip(id));

drop policy if exists "trips_delete_owner" on public.trips;
create policy "trips_delete_owner" on public.trips
  for delete to authenticated
  using (owner_id = auth.uid());

drop policy if exists "members_select_same_trip" on public.trip_members;
create policy "members_select_same_trip" on public.trip_members
  for select to authenticated
  using (public.is_trip_member(trip_id) or user_id = auth.uid());

drop policy if exists "members_insert_owner" on public.trip_members;
create policy "members_insert_owner" on public.trip_members
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_trip_owner(trip_id));

drop policy if exists "members_delete_self_or_owner" on public.trip_members;
create policy "members_delete_self_or_owner" on public.trip_members
  for delete to authenticated
  using (user_id = auth.uid() or public.is_trip_owner(trip_id));

-- 5) 通过邀请码加入旅程（新设备打开 #join=邀请码 时调用）
--    已经在旅程里 → 直接返回；否则按当前 invite_role 新增一个成员并写入动态
create or replace function public.join_trip_by_code(
  code text,
  p_name text default null,
  p_member_id text default null,
  p_color text default null,
  p_face int default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.trips%rowtype;
  existing public.trip_members%rowtype;
  new_member jsonb;
  joined_activity jsonb;
  final_role text;
  final_name text;
  final_member_id text;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select * into t
  from public.trips
  where invite_code = upper(trim(coalesce(code, '')))
  limit 1
  for update;

  if not found then
    raise exception 'INVITE_NOT_FOUND';
  end if;

  select * into existing
  from public.trip_members
  where trip_id = t.id and user_id = auth.uid();

  if found then
    return jsonb_build_object(
      'trip', t.data,
      'member_id', existing.member_id,
      'role', existing.role,
      'rev', t.rev,
      'invite_role', t.invite_role,
      'already', true
    );
  end if;

  final_role := case when t.invite_role = 'viewer' then 'viewer' else 'editor' end;
  final_name := coalesce(nullif(trim(coalesce(p_name, '')), ''), '新旅伴');
  final_member_id := coalesce(
    nullif(trim(coalesce(p_member_id, '')), ''),
    'm-' || substr(replace(auth.uid()::text, '-', ''), 1, 8)
  );

  new_member := jsonb_build_object(
    'id', final_member_id,
    'name', left(final_name, 12),
    'color', coalesce(nullif(trim(coalesce(p_color, '')), ''), '#7FA88B'),
    'face', coalesce(p_face, 0),
    'role', final_role
  );

  joined_activity := jsonb_build_object(
    'id', 'act-' || substr(replace(auth.uid()::text, '-', ''), 1, 10) || '-' || floor(extract(epoch from now()))::bigint,
    'memberId', final_member_id,
    'text', '通过邀请链接加入了旅程',
    'time', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  );

  update public.trips
  set data = jsonb_set(
        jsonb_set(
          t.data,
          '{members}',
          coalesce(t.data->'members', '[]'::jsonb) || jsonb_build_array(new_member),
          true
        ),
        '{activities}',
        (jsonb_build_array(joined_activity) || coalesce(t.data->'activities', '[]'::jsonb)),
        true
      ),
      rev = t.rev + 1,
      updated_at = now()
  where id = t.id
  returning * into t;

  insert into public.trip_members (trip_id, user_id, member_id, role)
  values (t.id, auth.uid(), final_member_id, final_role);

  return jsonb_build_object(
    'trip', t.data,
    'member_id', final_member_id,
    'role', final_role,
    'rev', t.rev,
    'invite_role', t.invite_role,
    'already', false
  );
end;
$$;

-- 6) 修改邀请链接的默认权限（可编辑 / 仅查看）
create or replace function public.set_invite_role(p_trip_id text, p_role text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  next_role text;
begin
  if not public.can_edit_trip(p_trip_id) then
    raise exception 'FORBIDDEN';
  end if;

  next_role := case when p_role = 'viewer' then 'viewer' else 'editor' end;

  update public.trips
  set invite_role = next_role, updated_at = now()
  where id = p_trip_id;

  return next_role;
end;
$$;

-- 函数执行权限：只给已登录（含匿名登录）用户
revoke all on function public.is_trip_member(text) from public, anon;
revoke all on function public.is_trip_owner(text) from public, anon;
revoke all on function public.can_edit_trip(text) from public, anon;
revoke all on function public.join_trip_by_code(text, text, text, text, int) from public, anon;
revoke all on function public.set_invite_role(text, text) from public, anon;

grant execute on function public.is_trip_member(text) to authenticated;
grant execute on function public.is_trip_owner(text) to authenticated;
grant execute on function public.can_edit_trip(text) to authenticated;
grant execute on function public.join_trip_by_code(text, text, text, text, int) to authenticated;
grant execute on function public.set_invite_role(text, text) to authenticated;

-- 7) 照片存储桶：公开读，登录用户可上传
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-photos', 'trip-photos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 3145728,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "trip_photos_read" on storage.objects;
create policy "trip_photos_read" on storage.objects
  for select using (bucket_id = 'trip-photos');

drop policy if exists "trip_photos_insert" on storage.objects;
create policy "trip_photos_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'trip-photos');

drop policy if exists "trip_photos_delete" on storage.objects;
create policy "trip_photos_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'trip-photos' and owner = auth.uid());

-- 8) 开启 Realtime（把 trips 加进 supabase_realtime 发布）
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'trips'
  ) then
    alter publication supabase_realtime add table public.trips;
  end if;
end $$;

-- 完成！记得在 Authentication → Sign In / Providers 里开启 Anonymous Sign-ins。
