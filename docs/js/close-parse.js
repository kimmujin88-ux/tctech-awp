/* 사내 협력사 월 정산 엑셀 판독 — 화면(close.html)과 시험(node)이 함께 쓴다.
   업체 이름은 코드에 두지 않고 파일 이름과 시트 내용에서 읽는다.
   파일 3종: ① 「…정산 보고서_종합」 품목별 대수 · 중량 · 금액 (여러 달 누적)
            ② 「…비정규 작업 내역_종합」 월별 시트의 작업 건
            ③ 「…정산_업체」 모델별 단가 · 대수 (시트 머리글로 양식 구분) — 「정산_업체_…」 는 별도 소모품 */
(function (root) {
  'use strict';
  const T = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const K = v => T(v).replace(/\s/g, '');
  const N = v => typeof v === 'number' && isFinite(v) ? v : 0;
  const clean = v => T(v).replace(/\(?\s*S\s*-?\s*PILE\s*(\([^)]*\))?\s*/gi, '(').replace(/\(\s*\)+/g, '').replace(/\(\s+/g, '(').replace(/(\([^()]*\))\)+/g, '$1');
  const iso = v => typeof v === 'number' && v > 40000 ? new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10) : T(v);
  const ymOf = (y, m) => y + '-' + String(m).padStart(2, '0');

  function kind(name) {
    const n = String(name).normalize('NFC'), m = n.match(/(\d{4})년\s*(\d{1,2})월/);
    if (!m || /^~\$/.test(n) || !/\.xlsx?$/i.test(n)) return null;
    const month = ymOf(m[1], m[2]);
    if (/정산\s*보고서/.test(n)) return { type: 'report', month };
    if (/비정규\s*작업\s*내역.*종합/.test(n)) return { type: 'irr', month };
    const v = n.match(/정산_([^_.(]+?)\s*(_[^.(]+?)?\s*(\([^)]*\))?\s*\.xlsx?$/i);
    return v ? { type: v[2] ? 'extra' : 'vendor', month, vendor: v[1].trim(), extra: v[2] ? v[2].slice(1).trim() : '' } : null;
  }
  const grid = (X, ws) => X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, range: 0 });

  /* ① 보고서 — 「대수/중량/금액」 세 칸씩 월이 이어진다. 소계 행은 버리고, 업체 합계는 대조용으로 따로 둔다 */
  function report(X, wb) {
    const nm = wb.SheetNames.find(s => /상세/.test(s)); if (!nm) throw new Error('「상세 내역」 시트가 없습니다');
    const g = grid(X, wb.Sheets[nm]), h = g.findIndex(r => r && r.some(v => K(v) === '매입처') && r.some(v => K(v) === '업체'));
    if (h < 0) throw new Error('품목별 표의 머리글을 찾지 못했습니다');
    const A = g[h].findIndex(v => K(v) === '업체'), cols = []; let y = 0;
    const end = g[h].findIndex((v, j) => j > A && /전월대비/.test(K(v)));
    g[h].slice(0, end < 0 ? undefined : end).forEach((v, j) => {
      const m = T(v).match(/(?:(\d{4})년\s*)?(\d{1,2})월/); if (!m) return;
      y = m[1] ? +m[1] : y;
      if (cols.length && ymOf(y, m[2]) <= cols[cols.length - 1].m) y++;        // 머리글 연도 오기 · 해 넘김
      cols.push({ j, m: ymOf(y, m[2]) });
    });
    const months = {}, totals = {}; cols.forEach(c => { months[c.m] = []; totals[c.m] = {}; });
    let v = '', k = '', c1 = '';
    for (let i = h + 2; i < g.length; i++) {
      const r = g[i] || [], a = T(r[A]), b = T(r[A + 1]), c = T(r[A + 2]), d = T(r[A + 3]);
      if (/^정규\s*금액|^합계/.test(a)) break;
      if (a) v = a;
      if (/합계$/.test(b)) { cols.forEach(q => totals[q.m][v] = N(r[q.j + 2])); continue; }
      if (/금액$/.test(b)) continue;
      if (b) { k = b; c1 = ''; } if (c) c1 = c;
      if (!v || !(c || d)) continue;
      cols.forEach(q => { const Q = N(r[q.j]), W = N(r[q.j + 1]), P = N(r[q.j + 2]); if (Q || P) months[q.m].push({ v, k, b: d ? c1 : '', n: d || c, q: Q, w: Math.round(W), a: P }); });
    }
    return { months, totals };
  }

  /* ② 비정규 작업 건 — 같은 금액에 묶인 여러 날짜(금액 빈칸)는 윗줄에 합친다 */
  function irregular(X, wb, year) {
    const out = {};
    wb.SheetNames.forEach(s => {
      const mm = s.match(/(?:(\d{4})년\s*)?(\d{1,2})월/); if (!mm) return;
      const g = grid(X, wb.Sheets[s]), h = g.findIndex(r => r && r.some(v => K(v) === '작업내용') && r.some(v => K(v) === '비정규금액')); if (h < 0) return;
      const at = t => g[h].findIndex(v => K(v) === t), C = { d: at('작업일자'), k: at('구분'), t: at('작업내용'), q: at('완료수량'), h: at('투입시간'), p: at('비정규단가'), a: at('비정규금액'), m: at('비고') };
      const list = [], tot = {}; let buf = [];
      for (let i = h + 1; i < g.length; i++) {
        const r = g[i] || [], d = r[C.d], t = clean(r[C.t]);
        if (/^합\s*계/.test(T(d))) break;
        if (T(d) && !t && !T(r[C.k])) { const v = T(d); tot[v] = N(r[C.a]); buf.forEach(x => { x.v = v; list.push(x); }); buf = []; continue; }
        if (!t) continue;
        const last = buf[buf.length - 1];
        if (typeof r[C.a] !== 'number' && last) { last.t += ' / ' + t; last.q += N(r[C.q]); if (T(r[C.m]) && !last.m) last.m = clean(r[C.m]); continue; }
        buf.push({ d: iso(d), k: /강건재/.test(T(r[C.k])) ? '강건재' : '제작', t, q: N(r[C.q]), h: N(r[C.h]), p: N(r[C.p]), a: N(r[C.a]), m: clean(r[C.m]) });
      }
      out[ymOf(mm[1] || year, mm[2])] = { list: list.filter(x => x.a), totals: tot };
    });
    return out;
  }

  /* ③ 업체 파일 — 모델별 단가 · 대수. 머리글 낱말로 양식 네 가지를 구분한다.
     「색상 변경」 시트는 비정규 작업 내역에 이미 들어 있으므로 여기서 세지 않는다 */
  function vendor(X, wb) {
    const agg = new Map(); let total = null;
    const add = (b, n, pn, p, q, w, a) => { if (!q && !a) return; const key = [b, n, pn, p].join('|'), o = agg.get(key); if (o) { o.q += q; o.w += w; o.a += a; } else agg.set(key, { b, n, pn, p, q, w, a }); };
    const hidden = n => { const m = ((wb.Workbook || {}).Sheets || []).find(x => x.name === n); return !!(m && m.Hidden); };
    wb.SheetNames.forEach(s => {
      const ws = wb.Sheets[s]; if (hidden(s) || !ws || !ws['!ref'] || /단가표|색상/.test(s)) return;
      const g = grid(X, ws), U = v => K(v).replace(/\(.*\)/, '');
      const find = (...w) => g.findIndex(r => r && w.every(x => r.some(v => U(v) === x)));
      const col = (i, t) => (g[i] || []).findIndex(v => U(v) === t);
      const body = (h, fn) => { for (let i = h + 1; i < g.length; i++) { const r = g[i] || []; if (/^합계/.test(K(r[0]))) break; fn(r); } };
      let h = find('공급가액', '부가세', '품목');
      if (h >= 0 && total == null) { const c = col(h, '공급가액'), r = g.slice(h + 1).find(r => r && r.some(v => K(v) === '합계')); if (r) total = N(r[c]); }
      h = find('생산대수', '단가', '금액');
      if (h >= 0) {                                             // 생산 대수 양식
        const q = col(h, '생산대수'), p = col(h, '단가'), a = col(h, '금액'), w = col(h, '중량'); let c0 = '', c1 = '';
        body(h, r => {
          if (/누계$/.test(K(r[0]))) { c0 = c1 = ''; return; }
          if (T(r[1])) { c0 = T(r[1]); c1 = ''; } if (T(r[2])) c1 = T(r[2]);
          const nm = T(r[3]), n = nm ? (/DECK$|^DC$/.test(nm) ? c1 + ' ' + nm : nm) : c1 || c0;
          add(c0 === n ? '' : c0, n, '', N(r[p]), N(r[q]), N(r[q]) * N(r[w]), N(r[a]));
        });
        const t = g.find(r => r && K(r[0]) === '종합'); if (t) total = N(t[a]); return;
      }
      h = find('작업일', '모델', '작업대수');
      if (h >= 0) {                                             // 작업 대수 양식
        const c = t => col(h, t);
        body(h, r => { if (T(r[c('모델')])) add('', T(r[c('모델')]), T(r[c('품번')]), N(r[c('단가')]), N(r[c('작업대수')]), N(r[c('작업중량')]), N(r[c('금액')])); }); return;
      }
      h = find('납품처명', '출고수량', '금액');
      if (h >= 0) {                                             // 출고 명세 양식
        const c = t => col(h, t), b = s.replace(/^정규_/, '');
        body(h, r => { if (T(r[c('품목')])) add(b, T(r[c('규격')]) || T(r[c('품목명')]), T(r[c('품목')]), N(r[c('단가')]), N(r[c('출고수량')]), N(r[c('중량')]), N(r[c('금액')])); }); return;
      }
      h = find('순서', '모델', '설비', '단가');
      if (h >= 0) {                                             // 가공 일보 양식 — 수량 · 금액 · 중량은 아래 머리글 줄
        const q = col(h + 1, '수량'), a = col(h + 1, '금액'), w = col(h + 1, '중량'), p = col(h, '단가'), b = s.replace(/\s*정규.*/, '');
        const Mo = col(h, '모델'), E = col(h, '설비'), pn = col(h, '가공품번') >= 0 ? col(h, '가공품번') : g[h].map(K).lastIndexOf('품번'), nm = col(h, '품명'); let mo = '', pp = '', pr = 0;
        for (let i = h + 2; i < g.length; i++) {
          const r = g[i] || [], z = K(r[0]);
          if (z === '구분' || K(r[1]) === '구분') break; if (/누계$/.test(z)) { mo = ''; continue; }
          if (T(r[Mo])) { mo = T(r[Mo]); pp = ''; pr = 0; } if (T(r[pn])) pp = T(r[pn]); if (N(r[p])) pr = N(r[p]);
          add(b + (/사외/.test(T(r[E])) ? ' (사외)' : ''), mo + (nm >= 0 ? ' ' + T(r[nm]) : ''), /^[-.]$/.test(pp) ? '' : pp, pr, N(r[q]), N(r[w]), N(r[a]));
        }
      }
    });
    if (total == null) throw new Error('합계(공급가액)를 찾지 못했습니다');
    return { total, lines: [...agg.values()].map(o => Object.assign(o, { w: Math.round(o.w) })) };
  }

  function parse(X, name, wb) {
    const k = kind(name); if (!k) return null;
    if (k.type === 'report') return Object.assign(k, report(X, wb));
    if (k.type === 'irr') return Object.assign(k, { months: irregular(X, wb, +k.month.slice(0, 4)) });
    const r = vendor(X, wb); return Object.assign(k, k.type === 'extra' ? { total: r.total } : r);
  }

  /* 저장 자료에 합치기 — 뒤 달 보고서에서 앞 달 값을 고치는 일이 있어, 가장 최근 달 보고서가 모든 달의 기준이 된다 */
  function merge(doc, p, file) {
    doc = doc || {}; ['items', 'rtot', 'irr', 'vend', 'extra', 'src'].forEach(k => doc[k] = doc[k] || {});
    const s = doc.src[p.month] = doc.src[p.month] || {}, stamp = { file, at: new Date().toISOString() };
    if (p.type === 'report') {
      const newer = p.month >= (doc.reportMonth || '');
      Object.keys(p.months).forEach(m => { if (newer || !doc.items[m]) { doc.items[m] = p.months[m]; doc.rtot[m] = p.totals[m]; } });
      if (newer) doc.reportMonth = p.month; s.report = stamp;
    } else if (p.type === 'irr') {
      const newer = p.month >= (doc.irrMonth || '');
      Object.keys(p.months).forEach(m => { if (newer || !doc.irr[m]) doc.irr[m] = p.months[m]; });
      if (newer) doc.irrMonth = p.month; s.irr = stamp;
    } else if (p.type === 'vendor') { (doc.vend[p.month] = doc.vend[p.month] || {})[p.vendor] = { total: p.total, lines: p.lines }; s[p.vendor] = stamp; }
    else { (doc.extra[p.month] = doc.extra[p.month] || {})[p.vendor] = { name: p.extra, total: p.total }; s['+' + p.vendor] = stamp; }
    return doc;
  }
  const api = { kind, parse, merge };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CLP = api;
})(typeof window !== 'undefined' ? window : globalThis);
