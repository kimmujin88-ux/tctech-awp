-- =====================================================================
-- TC TECH 고소차 프레임 통합 관리 — 1단계 데이터베이스 구성
-- 실행: Supabase → SQL Editor → 이 파일 전체를 붙여 넣고 Run
-- 여러 번 실행해도 안전합니다 (이미 있으면 건너뜀).
-- 이 파일에는 자료가 없습니다 — 표 구조와 잠금 규칙(RLS)만 있습니다.
-- =====================================================================

-- 1) 계정 역할 -----------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  name       text,
  role       text not null default 'none' check (role in ('admin','member','none')),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

drop policy if exists "본인 프로필 읽기" on public.profiles;
create policy "본인 프로필 읽기" on public.profiles
  for select to authenticated using (id = auth.uid());

-- 관리자 여부 (RLS 안에서 쓰므로 security definer)
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 새 계정이 생기면 역할 'none'(아무것도 못 봄)으로 프로필을 만든다 — 관리자가 직접 올려야 함
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, role) values (new.id, split_part(new.email, '@', 1), 'none')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2) 화면별 원장 (1단계: 구매 탭 = 절단품 v1.9 원장 그대로) -------------------
--    id = 'purchase.state'   : 원장 JSON (발주서 PDF 원본은 po_blobs 로 분리)
--    id = 'purchase.private' : 기준 정보(단가표 · 업체 · 담당자 등) — 공개 화면 파일에 넣지 않기 위해 여기 보관
create table if not exists public.app_docs (
  id         text primary key,
  data       jsonb,
  text_data  text,
  revision   integer not null default 0,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
alter table public.app_docs enable row level security;
drop policy if exists "관리자 전체" on public.app_docs;
create policy "관리자 전체" on public.app_docs
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 발주서 PDF 원본 (base64) — 한 번 올리면 바뀌지 않으므로 원장과 따로 둔다
create table if not exists public.po_blobs (
  id         text primary key,
  sha        text,
  b64        text not null,
  created_at timestamptz not null default now()
);
alter table public.po_blobs enable row level security;
drop policy if exists "관리자 전체" on public.po_blobs;
create policy "관리자 전체" on public.po_blobs
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 원장 이력 — 저장할 때마다 직전 판을 남긴다 (같은 원장은 10분에 1개까지, 최근 300개 보관)
create table if not exists public.app_doc_history (
  hid        bigint generated always as identity primary key,
  id         text not null,
  revision   integer not null,
  data       jsonb,
  text_data  text,
  saved_at   timestamptz not null,
  saved_by   uuid
);
create index if not exists app_doc_history_id_idx on public.app_doc_history (id, saved_at desc);
alter table public.app_doc_history enable row level security;
drop policy if exists "관리자 읽기" on public.app_doc_history;
create policy "관리자 읽기" on public.app_doc_history
  for select to authenticated using (public.is_admin());

create or replace function public.keep_doc_history() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.app_doc_history
                 where id = old.id and saved_at > now() - interval '10 minutes') then
    insert into public.app_doc_history (id, revision, data, text_data, saved_at, saved_by)
    values (old.id, old.revision, old.data, old.text_data, old.updated_at, old.updated_by);
    delete from public.app_doc_history
     where id = old.id
       and hid not in (select hid from public.app_doc_history where id = old.id order by saved_at desc limit 300);
  end if;
  return new;
end $$;
drop trigger if exists app_docs_history on public.app_docs;
create trigger app_docs_history before update on public.app_docs
  for each row execute function public.keep_doc_history();

-- 3) 저장 — 판 번호가 맞을 때만 저장 (다른 창에서 먼저 저장했으면 거절) ---------
create or replace function public.save_doc(p_id text, p_data jsonb, p_expected integer)
returns integer language plpgsql security invoker set search_path = public as $$
declare v integer;
begin
  if not public.is_admin() then
    raise exception '권한이 없습니다' using errcode = '42501';
  end if;
  update public.app_docs
     set data = p_data, revision = revision + 1, updated_at = now(), updated_by = auth.uid()
   where id = p_id and revision = p_expected
  returning revision into v;
  if v is null then
    if p_expected = 0 and not exists (select 1 from public.app_docs where id = p_id) then
      insert into public.app_docs (id, data, revision, updated_by) values (p_id, p_data, 1, auth.uid());
      return 1;
    end if;
    raise exception 'conflict' using errcode = '40001';
  end if;
  return v;
end $$;
revoke all on function public.save_doc(text, jsonb, integer) from public, anon;
grant execute on function public.save_doc(text, jsonb, integer) to authenticated;

-- 4) 권한 정리 — 로그인하지 않은 사람(anon)은 어떤 표도 못 봄 ----------------
revoke all on public.profiles, public.app_docs, public.po_blobs, public.app_doc_history from anon;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.app_docs, public.po_blobs to authenticated;
grant select on public.app_doc_history to authenticated;

-- 5) 관리자 지정 — 지금 Authentication 에 있는 계정을 모두 관리자로 ------------
--    (이 SQL 을 실행하기 전에 관리자 계정 1개만 만들어 두세요)
insert into public.profiles (id, name, role)
select id, split_part(email, '@', 1), 'admin' from auth.users
on conflict (id) do update set role = 'admin';

select email, p.role from auth.users u join public.profiles p on p.id = u.id;
