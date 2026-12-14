-- =====================================================================
-- TC TECH 고소차 프레임 통합 관리 — 월 마감 판 (공정현황 월말 파일)
-- 실행: Supabase → SQL Editor → 전체 붙여 넣고 Run (여러 번 실행해도 안전)
-- 이 파일에는 자료가 없습니다 — 표 구조와 잠금 규칙만 있습니다.
-- 한 달 = 1행. 같은 달을 다시 올리면 바꿔 끼웁니다.
-- =====================================================================
create table if not exists public.pj_closings (
  month       text primary key check (month ~ '^\d{4}-\d{2}$'),
  file_name   text not null,
  close_date  date,                 -- 파일 이름의 날짜 (예: _261130 → 2026-11-30)
  base_date   date,                 -- 파일 1행 날짜 (저장한 날)
  uploaded_at timestamptz not null default now(),
  uploaded_by uuid default auth.uid() references auth.users(id),
  stats       jsonb,                -- 모델별 그 달 집계 (가접 · 용접 · ERP 등록 · 도장 · 정산 · 출하 · 백쉽 재출하)
  data        jsonb                 -- 판독 결과 (호기별)
);
alter table public.pj_closings enable row level security;
drop policy if exists "관리자 전체" on public.pj_closings;
create policy "관리자 전체" on public.pj_closings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.pj_closings from anon;
grant select, insert, update, delete on public.pj_closings to authenticated;

select 'pj_closings' as 표, count(*) from public.pj_closings;
