-- =====================================================================
-- TC TECH 고소차 프레임 통합 관리 — 2단계: 공정현황 엑셀 업로드
-- 실행: Supabase → SQL Editor → 전체 붙여 넣고 Run (여러 번 실행해도 안전)
-- 이 파일에는 자료가 없습니다 — 표 구조와 잠금 규칙만 있습니다.
-- =====================================================================

-- 올린 공정현황 (1회 = 1행). data = 판독 결과(호기별), summary = 집계 · 인식 결과
create table if not exists public.pj_uploads (
  id          bigint generated always as identity primary key,
  file_name   text not null,
  base_date   date,
  uploaded_at timestamptz not null default now(),
  uploaded_by uuid default auth.uid() references auth.users(id),
  summary     jsonb,
  data        jsonb
);
create index if not exists pj_uploads_recent on public.pj_uploads (id desc);
alter table public.pj_uploads enable row level security;
drop policy if exists "관리자 전체" on public.pj_uploads;
create policy "관리자 전체" on public.pj_uploads
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 원본 엑셀 (base64)
create table if not exists public.pj_files (
  upload_id bigint primary key references public.pj_uploads(id) on delete cascade,
  b64       text not null
);
alter table public.pj_files enable row level security;
drop policy if exists "관리자 전체" on public.pj_files;
create policy "관리자 전체" on public.pj_files
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 보관 기한 — 판독 결과는 최근 60회, 원본 엑셀은 최근 20회 (요약 · 이력 줄은 계속 남음)
create or replace function public.pj_retention() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.pj_uploads set data = null
   where data is not null and id not in (select id from public.pj_uploads order by id desc limit 60);
  delete from public.pj_files
   where upload_id not in (select id from public.pj_uploads order by id desc limit 20);
  return null;
end $$;
drop trigger if exists pj_uploads_retention on public.pj_uploads;
create trigger pj_uploads_retention after insert on public.pj_uploads
  for each statement execute function public.pj_retention();

revoke all on public.pj_uploads, public.pj_files from anon;
grant select, insert, delete on public.pj_uploads to authenticated;
grant select, insert, delete on public.pj_files to authenticated;

select 'pj_uploads' as 표, count(*) from public.pj_uploads
union all select 'pj_files', count(*) from public.pj_files;
