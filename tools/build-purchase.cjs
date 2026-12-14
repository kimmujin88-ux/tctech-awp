/* 구매 탭 빌드 — 절단품 관리시스템(단일 HTML)을 온라인 구매 탭으로 바꾼다.
   사용: node tools/build-purchase.cjs "<절단품 관리시스템 HTML 경로>"
   결과:
     docs/purchase.html                          공개 (GitHub) — 프로그램만, 자료 없음
     ../tctech-awp-private/002_purchase_private.sql  비공개 — 기준 정보(단가표 · 업체 · 담당자 …). Supabase SQL Editor 에서 실행
   공개 파일에 자료가 남으면 빌드를 멈춘다 (마지막 검사). */
'use strict';
const fs = require('fs');
const path = require('path');

const SRC = process.argv[2];
if (!SRC || !fs.existsSync(SRC)) { console.error('원본 HTML 경로를 주세요.'); process.exit(1); }
const ROOT = path.resolve(__dirname, '..');
const OUT_PUBLIC = path.join(ROOT, 'docs', 'purchase.html');
const OUT_PRIVATE_DIR = path.resolve(ROOT, '..', 'tctech-awp-private');

let s = fs.readFileSync(SRC, 'utf8');

function once(find, repl, label) {
  const i = s.indexOf(find);
  if (i < 0) throw new Error('찾지 못함: ' + label);
  if (s.indexOf(find, i + find.length) >= 0) throw new Error('두 곳 이상: ' + label);
  s = s.slice(0, i) + (typeof repl === 'function' ? repl() : repl) + s.slice(i + find.length);
}
function cut(startMark, endMark, label) {   // [start, end) 를 잘라 돌려준다
  const a = s.indexOf(startMark); if (a < 0) throw new Error('시작 못 찾음: ' + label);
  const b = s.indexOf(endMark, a); if (b < 0) throw new Error('끝 못 찾음: ' + label);
  return [a, b];
}

/* 1) 기준 정보 블록 → 비공개 ------------------------------------------------ */
const [pa, pb] = cut('const PARTNAME_SEED = ', '/* ============================================================\n   공통 계산', '기준 정보 블록');
let priv = s.slice(pa, pb);
// 내장 발주서 PDF(PO_SEED)는 온라인에서 쓰지 않는다 — 원장(백업)에 이미 들어 있음
priv = priv.replace(/^const PO_SEED = .*$/m, 'const PO_SEED = [];');
priv = "var __NM = {staff:'김무진', closer:'염윤정'};\n" + priv;
s = s.slice(0, pa) + '/*__TCA_PRIVATE__*/\n' + s.slice(pb);

/* 2) 사람 이름 · 업체명이 코드에 직접 적힌 곳 ------------------------------------- */
once("let ROLE = {kind:'staff', vendor:null, name:'김무진', dept:'생산관리', label:'담당자'};",
     "let ROLE = {kind:'staff', vendor:null, name:__NM.staff, dept:'생산관리', label:'담당자'};", 'ROLE');
once("{kind:'staff', vendor:null, name:'김무진', dept:'생산관리', label:'담당자'}",
     "{kind:'staff', vendor:null, name:__NM.staff, dept:'생산관리', label:'담당자'}", '역할 전환 staff');
once("{kind:'closer',vendor:null, name:'염윤정', dept:'생산관리', label:'마감 담당자'}",
     "{kind:'closer',vendor:null, name:__NM.closer, dept:'생산관리', label:'마감 담당자'}", '역할 전환 closer');
once('개 모델 · 김무진 프로 담당 · ', "개 모델 · ${esc((OWNERS[0]||{}).name||'')} 담당 · ", '관리대상 머리말');
s = s.replace(/^(\s*\/\* v2 \(2026-11-27\) — )김무진 프로 담당/m, '$1담당자');
// 화면 글귀 속 업체명 · 스크랩 단가 → 기준 정보(VENDORS · SCRAP_REV)에서 읽기
once("bxP('a2','대림S&T 모델 진행',", "bxP('a2',(vOf('1020').name||'').replace(/^\\(주\\)|^주식회사\\s*/,'')+' 모델 진행',", '상황판 a2');
once('/* a2 · a3 모델별 진행 — 대림S&T / 그 외 업체 */', '/* a2 · a3 모델별 진행 — 업체 1020 / 그 외 업체 */', '상황판 주석');
once('<div class="lbl">가공비 (다성테크)</div>', '<div class="lbl">가공비 (${esc(vOf(\'DS01\').name)})</div>', '가공비 KPI');
once('<div class="foot">다성테크 별도</div>', '<div class="foot">${esc(vOf(\'DS01\').name)} 별도</div>', '가공비 별도');
once('11월 개정으로 대림S&amp;T·YSP윤성·비에스산업이 440 → 390원으로 조정되었습니다. 아도는 360원 동결입니다.',
     "현재 스크랩 단가: ${SCRAP_REV.map(r=>esc(r.name)+' '+(r.prev===r.cur?r.cur+'원 동결':r.prev+' → '+r.cur+'원')+' ('+esc(r.from)+')').join(' · ')}", '스크랩 개정 안내');

/* 3) 머리 · 상단바 — 역할 전환(시연용 업체 목록) · 가짜 로그아웃 제거 ------------------- */
once('<title>사외 절단품 발주·입고·마감 관리시스템</title>', '<title>구매 — TC TECH 고소차 프레임 통합 관리</title>', 'title');
{
  const [a, b] = cut('<select id="roleSel"', '</select>', '역할 전환');
  s = s.slice(0, a) + '<select id="roleSel" hidden><option value="staff">사내 담당자</option>' + s.slice(b);
}
once('    <button class="ghost">로그아웃</button>\n', '', '로그아웃 버튼');
once('<b>TC TECH 절단품 발주·입고·마감</b>', '<b>구매 · 절단품 발주·입고·마감</b>', '로고');

/* 4) 「자료 포함 HTML 저장」 끔 — 온라인에서는 서버가 원본 */
once("const SELF_HTML = (()=>{ try{ return '<!DOCTYPE html>\\n'+document.documentElement.outerHTML; }catch(e){ return ''; } })();",
     "const SELF_HTML = '';   /* 온라인판: 자료 포함 HTML 저장을 쓰지 않는다 (서버가 원본) */", 'SELF_HTML');

/* 5) 저장 어댑터 — IndexedDB → Supabase ------------------------------------- */
once('/* 저장 어댑터 — IndexedDB 자동 저장 + JSON 백업 + 자료 포함 HTML 저장.\n   외부 통신 없음. 파일 실행(file://)과 서버 배포 모두에서 동작한다. */',
     '/* 저장 어댑터 (온라인판) — Supabase 원장 자동 저장 + JSON 백업. 판 번호가 맞을 때만 저장한다. */', '어댑터 머리말');
{
  const [a, b] = cut('  function request(req){', '  function download(name,blob){', '저장 함수');
  const ONLINE = String.raw`  /* 원장 = app_docs('purchase.state'), 발주서 PDF 원본 = po_blobs (한 번만 올림) */
  const DOC_ID='purchase.state', sbc=window.TCA&&window.TCA.sb, BLOBS=new Set();
  let retryTimer=null;
  async function attachBlobs(st){
    const need=(st.PO_FILES||[]).filter(f=>f&&!f.b64).map(f=>String(f.id));
    for(let i=0;i<need.length;i+=10){
      const {data,error}=await sbc.from('po_blobs').select('id,b64').in('id',need.slice(i,i+10)); if(error) throw error;
      (data||[]).forEach(b=>{ const f=st.PO_FILES.find(x=>String(x.id)===b.id); if(f){ f.b64=b.b64; BLOBS.add(b.id); } });
    }
  }
  async function pushBlobs(lite){
    for(const f of (lite.PO_FILES||[])){
      if(!f||!f.b64) continue;
      const id=String(f.id);
      if(!BLOBS.has(id)){ const {error}=await sbc.from('po_blobs').upsert({id,sha:f.sha||null,b64:f.b64}); if(error) throw error; BLOBS.add(id); }
      f.b64=null;
    }
  }
  async function load(){
    try{
      if(!sbc) throw new Error('로그인 연결이 없습니다');
      const {data,error}=await sbc.from('app_docs').select('data,revision').eq('id',DOC_ID).maybeSingle();
      if(error) throw error;
      if(data&&data.data){ const st=data.data; await attachBlobs(st); restore(st); revision=data.revision||0; }
      else revision=0;
      status(revision?'온라인 저장 · 버전 '+revision:'온라인 · 저장된 원장 없음 — ‘백업 가져오기’로 옮기세요', revision?'ok':'error');
    }catch(error){
      memoryOnly=true;
      status('불러오기 실패 · 새로고침하세요','error');
      alert('원장을 불러오지 못했습니다. 새로고침하세요.\n'+(error&&error.message||error));
    }
    savedJSON=migrated?'':JSON.stringify(capture());ready=true;basePaint();
    if(migrated){ migrated=false; queueSave(); }
    const overlay=document.getElementById('offlineLoading');if(overlay)overlay.hidden=true;
  }
  function queueSave(){if(!ready||conflict)return;clearTimeout(timer);timer=setTimeout(save,350);}
  async function save(){
    if(!ready||saving||conflict)return;
    const text=JSON.stringify(capture());if(text===savedJSON)return;
    if(new TextEncoder().encode(text).byteLength>MAX_BYTES){status('자료가 16MB를 넘었습니다 · ‘자료 백업’으로 보관하세요','error');return;}
    if(memoryOnly){status('불러오기 실패 상태라 저장하지 않습니다 · 새로고침하세요','error');return;}
    saving=true;status('저장 중');clearTimeout(retryTimer);retryTimer=null;
    let ok=false;
    try{
      const lite=JSON.parse(text); await pushBlobs(lite);
      const {data,error}=await sbc.rpc('save_doc',{p_id:DOC_ID,p_data:lite,p_expected:revision});
      if(error){ if(error.code==='40001'||/conflict/i.test(error.message||'')) conflict=true; throw error; }
      revision=data;savedJSON=text;ok=true;status('저장 완료 · 버전 '+revision);
    }catch(error){
      if(conflict) status('다른 창에서 먼저 저장됨 · ‘자료 백업’으로 이 창 내용을 받은 뒤 새로고침하세요','error');
      else{ status('저장 실패 · 10초 뒤 다시 시도','error'); console.error(error); retryTimer=setTimeout(save,10000); }
    }
    finally{saving=false;if(ok&&JSON.stringify(capture())!==savedJSON)queueSave();}
  }
`;
  s = s.slice(0, a) + ONLINE + s.slice(b);
}
once("status('저장 완료 · 버전 '+revision);\n    }catch", "status('저장 완료 · 버전 '+revision);\n    }catch", '확인'); // 어댑터가 한 번만 들어갔는지

/* 6) 앱 스크립트는 로그인 + 기준 정보를 받은 뒤에 실행 ------------------------------- */
once('<script>\n/* 자기 원본 사본', '<script type="text/plain" id="app-src">\n/* 자기 원본 사본', '앱 스크립트 시작');
const BOOT = `
<div id="tcaBoot" style="position:fixed;inset:0;display:grid;place-content:center;text-align:center;background:#eef3f8;color:#17456b;font-size:15px;z-index:9998">로그인 확인 중…</div>
<script src="vendor/supabase.js"></` + `script>
<script src="js/common.js"></` + `script>
<script>
(async function(){
  'use strict';
  const boot=document.getElementById('tcaBoot');
  try{
    const me=await TCA.currentAdmin();
    if(!me||me.denied){ if(window.top===window) location.replace('index.html'); else boot.textContent='로그인이 필요합니다. 화면을 새로고침하세요.'; return; }
    boot.textContent='기준 정보를 불러오는 중…';
    const {data,error}=await TCA.sb.from('app_docs').select('text_data').eq('id','purchase.private').maybeSingle();
    if(error) throw error;
    if(!data||!data.text_data){ boot.innerHTML='기준 정보가 아직 없습니다.<br>Supabase SQL Editor 에서 002_purchase_private.sql 을 실행하세요.'; return; }
    const src=document.getElementById('app-src').textContent.replace('/*__TCA_PRIVATE__*/',()=>data.text_data);
    const el=document.createElement('script'); el.textContent=src; document.body.appendChild(el);
    boot.remove();
  }catch(e){ boot.textContent='불러오기 실패: '+(e&&e.message||e); }
})();
</` + `script>
`;
{
  const i = s.lastIndexOf('</body>');
  if (i < 0) throw new Error('</body> 없음');
  s = s.slice(0, i) + BOOT + s.slice(i);
}

/* 7) 공개 파일 검사 — 자료가 남아 있으면 멈춘다 ----------------------------------- */
const pub = s;
const leaks = [];
const rules = [
  [/010-\d{3,4}-\d{4}/, '휴대전화 번호'],
  [/\b\d{3}-\d{2}-\d{5}\b/, '사업자번호'],
  [/"price":\s*\d/, '단가'],
  [/\bPO26\d{6}\b(?!.*placeholder)/, 'ERP P/O 번호'],
  [/김무진|염윤정/, '사람 이름'],
  [/대림S&T|YSP 윤성|비에스산업|주식회사 아도|다성테크/, '업체명'],
  [/data:application\/pdf|JVBERi0/, 'PDF 원본']
];
pub.split('\n').forEach((line, n) => {
  if (line.length > 200000) return;            // 내장 라이브러리 · 글꼴 줄
  rules.forEach(([re, label]) => { if (re.test(line)) leaks.push(label + ' @' + (n + 1) + ': ' + line.trim().slice(0, 120)); });
});
const allowed = l => /placeholder="PO26090000"|\['PO26090000'|PO26080081 발주일/.test(l) || /^\s*(\/\*|\*|\/\/)/.test(l.split(': ').slice(1).join(': '));
const real = leaks.filter(l => !allowed(l));
if (real.length) { console.error('공개 파일에 자료가 남아 있습니다:\n' + real.join('\n')); process.exit(2); }

fs.writeFileSync(OUT_PUBLIC, pub);
fs.mkdirSync(OUT_PRIVATE_DIR, { recursive: true });
if (priv.includes('$tcapriv$')) throw new Error('구분자 충돌');
const sql = `-- 비공개 — GitHub 에 올리지 마세요. 구매 탭 기준 정보 (단가표 · 업체 · 담당자 · 스크랩 단가 …)
-- 실행: Supabase → SQL Editor → 전체 붙여 넣고 Run. 다시 실행하면 최신본으로 바뀝니다.
insert into public.app_docs (id, text_data, revision)
values ('purchase.private', $tcapriv$${priv}$tcapriv$, 1)
on conflict (id) do update set text_data = excluded.text_data, revision = public.app_docs.revision + 1, updated_at = now();
select id, length(text_data) as 글자수, revision from public.app_docs where id = 'purchase.private';
`;
fs.writeFileSync(path.join(OUT_PRIVATE_DIR, '002_purchase_private.sql'), sql);
console.log('공개 purchase.html', (pub.length / 1048576).toFixed(2) + 'MB', '· 비공개 기준 정보', (priv.length / 1024).toFixed(1) + 'KB');
if (leaks.length) console.log('허용한 표기(예시 · 주석):\n' + leaks.filter(allowed).join('\n'));
