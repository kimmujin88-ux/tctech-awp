-- =====================================================================
-- TC TECH 고소차 프레임 통합 관리 — 조회 전용 계정 (role = 'viewer')
-- 실행: Supabase → SQL Editor → 이 파일 전체를 붙여 넣고 Run (여러 번 실행해도 안전)
-- 먼저 Authentication → Users 에서 조회용 계정을 만들어 두세요 (아이디@tctech-awp.local).
-- 이 파일에는 비밀번호가 없습니다.
--
-- 조회 계정이 할 수 있는 것 : 화면 보기 (구매 · 공정 · 출하 · 업체 마감 · 용접 실적)
-- 할 수 없는 것             : 저장 · 올리기 · 삭제 — 쓰기 규칙은 그대로 관리자만
-- =====================================================================

-- 1) 역할에 'viewer' 추가 -----------------------------------------------
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin','member','viewer','none'));

-- 2) 읽어도 되는 사람 = 관리자 또는 조회 ---------------------------------
create or replace function public.can_read() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin','viewer'));
$$;
revoke all on function public.can_read() from public, anon;
grant execute on function public.can_read() to authenticated;

-- 3) 읽기 규칙 추가 (기존 「관리자 전체」 규칙은 그대로 — 쓰기는 관리자만) --------
--    원본 엑셀 파일(pj_files)과 원장 이력(app_doc_history)은 조회 계정에 열지 않는다
drop policy if exists "조회 읽기" on public.app_docs;
create policy "조회 읽기" on public.app_docs    for select to authenticated using (public.can_read());
drop policy if exists "조회 읽기" on public.po_blobs;
create policy "조회 읽기" on public.po_blobs    for select to authenticated using (public.can_read());
drop policy if exists "조회 읽기" on public.pj_uploads;
create policy "조회 읽기" on public.pj_uploads  for select to authenticated using (public.can_read());
drop policy if exists "조회 읽기" on public.pj_closings;
create policy "조회 읽기" on public.pj_closings for select to authenticated using (public.can_read());

-- 4) 조회 계정 지정 — 아래 아이디를 바꿔 쓰면 다른 조회 계정도 지정할 수 있다 ------
update public.profiles p set role = 'viewer', name = split_part(u.email, '@', 1)
  from auth.users u
 where u.id = p.id and u.email = 'usera@tctech-awp.local' and p.role <> 'admin';

select u.email, p.role from auth.users u join public.profiles p on p.id = u.id order by p.role, u.email;
