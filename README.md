# TC TECH 고소차 프레임 통합 관리

구매(절단품 발주·입고·마감) · 생산(가접·용접, 도장, 포장) · 출하 · 업체별 마감을 한 화면에서 보는 사내 관리 시스템.

- 화면: GitHub Pages (`docs/index.html`)
- 자료·계정: Supabase (로그인 + RLS)

> 이 저장소는 공개입니다. 자료·단가·비밀번호·비공개 키는 절대 커밋하지 않습니다.

## 구성
- `docs/index.html` — 로그인 · 하단 시트 탭 (설계서 INT-000)
- `docs/purchase.html` — 구매 탭 (절단품 발주·입고·마감). `tools/build-purchase.cjs` 로 절단품 관리시스템 HTML 에서 만든다.
  기준 정보(단가표 · 업체 · 담당자)는 빌드 때 떼어 내어 저장소 밖 `../tctech-awp-private/` 에 SQL 로 남기고, 로그인 후 Supabase 에서 읽는다.
- `supabase/001_schema.sql` — 표 · 잠금 규칙(RLS) · 저장 함수
- `docs/vendor/supabase.js` — supabase-js 2.120.0 (MIT)
