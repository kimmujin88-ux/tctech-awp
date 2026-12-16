/* 업체별 월 마감 화면 (close.html) — 업체 이름 · 금액은 코드에 두지 않는다. 모두 app_docs 'close.vendor' 에서 읽는다 */
(async function () {
  'use strict';
  const $ = id => document.getElementById(id), sb = TCA.sb, DOC = 'close.vendor';
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const won = n => Math.round(n).toLocaleString('ko-KR'), sgn = n => (n > 0 ? '+' : n < 0 ? '−' : '') + won(Math.abs(n));
  const eok = n => { const a = Math.round(Math.abs(n) / 1e4), e = Math.floor(a / 1e4), r = a % 1e4; return ((e ? e + '억 ' : '') + (r || !e ? won(r) + '만' : '')).trim() + ' 원'; };
  const pct = (a, b) => b ? (a - b) / b * 100 : null, pf = p => p == null ? '-' : (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p).toFixed(1) + '%';
  const sum = (a, k) => a.reduce((x, y) => x + (y[k] || 0), 0), add = a => a.reduce((x, y) => x + y, 0);
  const ml = m => m.slice(0, 4) + '년 ' + +m.slice(5) + '월', ms = m => +m.slice(5) + '월';
  const prevOf = m => { const y = +m.slice(0, 4), k = +m.slice(5); return k === 1 ? (y - 1) + '-12' : y + '-' + String(k - 1).padStart(2, '0'); };
  const EMPTY = '<div class="empty">아직 올린 마감 자료가 없습니다. 오른쪽 위 「마감 파일 올리기」를 눌러 주세요.</div>';
  const td = (v, c) => '<td class="n' + (c ? ' ' + c : '') + '">' + v + '</td>';
  const ths = a => '<thead><tr>' + a.map(x => '<th>' + x + '</th>').join('') + '</tr></thead>';

  let D = null, rev = 0, M = '', V = '', P = '';   // P = 위에서 고른 업체 ('' = 전체 업체)
  const done = () => Object.keys(D.rtot).sort();                                   // 보고서까지 끝난 달
  const months = () => [...new Set([...done(), ...Object.keys(D.vend)])].sort();
  const vends = () => { const s = new Set(); done().reverse().forEach(m => Object.keys(D.rtot[m]).forEach(v => s.add(v))); Object.values(D.vend).forEach(o => Object.keys(o).forEach(v => s.add(v)));
    const R = D.rtot[done().slice(-1)[0]] || {}; return [...s].sort((a, b) => (R[b] || 0) - (R[a] || 0)); };   // 최근 달 금액이 큰 순
  const mTot = m => P ? (D.rtot[m] || {})[P] || 0 : add(Object.values(D.rtot[m] || {}));

  /* 한 업체 한 달 — 보고서 기준, 보고서가 없으면 업체 파일 */
  function cell(m, v) {
    const R = D.rtot[m], F = (D.vend[m] || {})[v]; if (!R && !F) return null;
    const it = R ? D.items[m].filter(x => x.v === v) : [], lines = F ? F.lines : [], irr = D.irr[m] ? D.irr[m].list.filter(x => x.v === v) : null;
    const rg = it.filter(x => x.k === '정규'), tot = R ? (R[v] || 0) : F.total, reg = R ? sum(rg, 'a') : sum(lines, 'a'), ir = tot - reg, bad = [];
    const chk = (a, b, t) => { if (Math.abs(a - b) > 1) bad.push(t + ' ' + won(Math.abs(a - b)) + '원 차이'); };
    if (R) {
      chk(sum(it, 'a'), tot, '보고서 품목 합계와');
      if (F) { chk(F.total, tot, '업체 파일 합계와'); chk(sum(lines, 'a'), reg, '업체 파일 모델별 합과'); }
      if (irr) chk(sum(irr, 'a'), ir, '비정규 작업 내역과');
    }
    return { tot, reg, ir, st: sum(it.filter(x => /강건재/.test(x.b + x.n)), 'a'), it, lines, irr, F, R: !!R, bad, q: R ? sum(rg, 'q') : sum(lines, 'q') };
  }

  /* 전월 대비 원인 — 단가 = 단가 차 × 이번 달 대수, 물량 = 나머지 정규 증감(모델 구성 변화 포함) */
  const key = l => (l.b + '|' + l.n + '|' + l.pn).replace(/\s/g, '');
  function why(m, v) {
    const a = cell(m, v), b = cell(prevOf(m), v); if (!a || !b || !a.F || !b.F) return null;
    const P = {}, ch = {}; let pr = 0; b.lines.forEach(l => P[key(l)] = l);
    a.lines.forEach(l => { const o = P[key(l)]; if (o && o.p !== l.p) { pr += (l.p - o.p) * l.q; ch[key(l)] = o.p; } });
    return { price: pr, vol: a.reg - b.reg - pr, irr: a.ir - b.ir, ch };
  }
  const badge = c => !c.R ? '<span class="sg wip">작성 중</span>' : c.bad.length ? '<span class="sg bad" title="' + esc(c.bad.join(' / ')) + '">차이 있음</span>' : c.F ? '<span class="sg ok">일치</span>' : '<span class="sg na">업체 파일 없음</span>';

  function headHtml(C, T, PT, hasP, closed) {
    const bad = C.filter(x => x.c && x.c.bad.length), df = T - PT; let h3, p = '', wy = '';
    if (!closed) {
      h3 = P ? ms(M) + '은 아직 마감 전입니다 — ' + (C[0].c ? '업체 파일만 들어와 있습니다.' : '업체 파일이 아직 없습니다.') : ms(M) + '은 아직 마감 전입니다 — ' + C.length + '개 업체 중 ' + C.filter(x => x.c).length + '곳 파일만 들어와 있습니다.';
      p = '지금 금액은 작성 중인 값이라 월별 추이와 누계에는 넣지 않았습니다.';
    } else {
      if (hasP) {
        h3 = df ? '전월보다 ' + eok(df) + (df < 0 ? ' 줄었습니다' : ' 늘었습니다') + ' (' + pf(pct(T, PT)) + ').' : '전월과 같습니다.';
        const top = C.map(x => ({ v: x.v, d: (x.c ? x.c.tot : 0) - (x.p ? x.p.tot : 0) })).filter(x => x.d).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 2);
        if (top.length && !P) p = '변동이 큰 업체: ' + top.map(x => esc(x.v) + ' ' + sgn(x.d) + '원').join(', ') + '. ';
        const W = C.map(x => why(M, x.v));
        if (W.every(Boolean)) wy = '<div class="cl-why" title="단가 = 단가 차이 × 이번 달 대수, 물량 = 나머지 정규 금액 변동(모델 구성 변화 포함)">' + [['물량', 'vol'], ['단가', 'price'], ['비정규', 'irr']].map(x => '<div>' + x[0] + '<b>' + sgn(sum(W, x[1])) + '</b></div>').join('') + '</div>';
      } else h3 = '비교할 전월 자료가 없습니다.';
      p += bad.length ? '<span class="k-late">자료 대조에서 차이 ' + bad.length + '곳 — ' + esc(bad.map(x => x.v + ': ' + x.c.bad.join(', ')).join(' / ')) + '</span>'
        : C.every(x => x.c && x.c.F) ? '보고서와 업체 파일 금액이 모두 일치합니다.' : '업체 파일이 없어 대조하지 못한 업체가 있습니다.';
    }
    return '<div class="cl-head"><div class="amt">' + (P ? esc(P) + ' · ' : '') + ms(M) + ' 정산 금액' + (closed ? '' : ' (작성 중)') + '<b>' + won(T) + '<small>원</small></b></div><div class="say"><h3>' + h3 + '</h3><p>' + p + '</p></div>' + wy + '</div>';
  }

  function vendTable(C, T, PT, hasP, closed) {
    const L = done().filter(m => m <= M).slice(-12);
    const row = ({ v, c, p }) => {
      if (!c) return '<tr data-v="' + esc(v) + '"><td><b>' + esc(v) + '</b></td><td class="c z" colspan="8">아직 파일이 없습니다</td></tr>';
      const tr = L.map(m => (cell(m, v) || {}).tot || 0), mx = Math.max(1, ...tr), d = closed && hasP && p ? c.tot - p.tot : null;
      return '<tr data-v="' + esc(v) + '" tabindex="0"' + (v === V ? ' class="on"' : '') + '><td><b>' + esc(v) + '</b>' + (c.st ? '<small>제작 ' + won(c.tot - c.st) + '</small><small>강건재 ' + won(c.st) + '</small>' : '') + '</td>' +
        td(won(c.reg)) + td(won(c.ir), c.ir ? '' : 'z') + td('<b>' + won(c.tot) + '</b>') + td(won(c.tot * .1)) + td(won(c.tot * 1.1)) + td(d == null ? '-' : sgn(d) + '<br><span class="dimt">' + pf(pct(c.tot, p.tot)) + '</span>') +
        '<td><div class="spark">' + tr.map((t, i) => '<i' + (L[i] === M ? ' class="on"' : '') + ' style="height:' + Math.max(1, t / mx * 26) + 'px" title="' + ml(L[i]) + ' ' + won(t) + '원"></i>').join('') + '</div></td><td class="c">' + badge(c) + '</td></tr>';
    };
    const got = C.filter(x => x.c).map(x => x.c), ex = Object.entries(D.extra[M] || {}).filter(x => !P || x[0] === P);
    return '<div class="ox"><table class="t cl-v">' + ths(['업체', '정규', '비정규', '공급가액', '부가세', '합계', '전월 대비', '최근 추이', '자료 대조']) + '<tbody>' + C.map(row).join('') +
      (P ? '' : '<tr class="sum"><td>합계</td>' + td(won(sum(got, 'reg'))) + td(won(sum(got, 'ir'))) + td(won(T)) + td(won(T * .1)) + td(won(T * 1.1)) + td(closed && hasP ? sgn(T - PT) : '-') + '<td></td><td></td></tr>') + '</tbody></table></div>' +
      (ex.length ? '<div class="note">별도: ' + ex.map(([v, e]) => esc(v) + ' ' + esc(e.name) + ' ' + won(e.total) + '원 (소모품 · 위 합계에 들어 있지 않음)').join(', ') + '</div>' : '');
  }

  function movers(hasP, closed) {
    if (!closed || !hasP) return '<div class="empty">' + (closed ? '전월 자료가 없어 비교할 수 없습니다.' : '마감이 끝나면 표시됩니다.') + '</div>';
    const k = x => [x.v, x.k, x.b, x.n].join('|'), O = {}, mine = x => !P || x.v === P;
    D.items[prevOf(M)].filter(mine).forEach(x => O[k(x)] = { x, a0: x.a, q0: x.q, a1: 0, q1: 0 });
    D.items[M].filter(mine).forEach(x => { const o = O[k(x)] || (O[k(x)] = { x, a0: 0, q0: 0 }); o.a1 = x.a; o.q1 = x.q; });
    const l = Object.values(O).map(o => Object.assign(o, { d: o.a1 - o.a0 })).filter(o => o.d).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 8), mx = Math.max(1, ...l.map(o => Math.abs(o.d)));
    return '<table class="mv"><tbody>' + l.map(o => '<tr><td>' + esc(o.x.n) + '<small>' + esc((o.x.b ? o.x.b + ' · ' : '') + o.x.v) + '</small></td><td class="q">' + (o.q0 || o.q1 ? won(o.q0) + ' → ' + won(o.q1) : '') + '</td><td style="width:28%"><div class="tr"><i' + (o.d < 0 ? ' class="dn"' : '') + ' style="' + (o.d < 0 ? 'right' : 'left') + ':50%;width:' + (Math.abs(o.d) / mx * 50) + '%"></i></div></td><td class="n">' + sgn(o.d) + '</td></tr>').join('') + '</tbody></table>';
  }

  function trend(vs) {
    const yr = done().filter(m => m.slice(0, 4) === M.slice(0, 4)), mil = n => (n / 1e6).toFixed(1); if (!yr.length) return '<div class="empty">마감된 달이 없습니다.</div>';
    const line = (a, l, c) => '<tr' + (c ? ' class="' + c + '"' : '') + '><td><b>' + l + '</b></td>' + a.map((n, i) => td(mil(n), yr[i] === M && !c ? 'on' : '')).join('') + td('<b>' + mil(add(a)) + '</b>') + td(mil(add(a) / yr.length)) + '</tr>';
    return '<div class="ox"><table class="t"><thead><tr><th>업체</th>' + yr.map(m => '<th' + (m === M ? ' class="on"' : '') + '>' + ms(m) + '</th>').join('') + '<th>누계</th><th>월평균</th></tr></thead><tbody>' +
      vs.map(v => line(yr.map(m => D.rtot[m][v] || 0), esc(v))).join('') + (P ? '' : line(yr.map(mTot), '합계', 'sum')) + '</tbody></table></div>';
  }

  function detail() {
    const c = cell(M, V), b = D.rtot[prevOf(M)] ? cell(prevOf(M), V) : null; if (!c) return '<div class="empty">이 달에는 아직 파일이 없습니다.</div>';
    const w = why(M, V), k = x => [x.k, x.b, x.n].join('|'), q0 = {}; (b ? b.it : []).forEach(x => q0[k(x)] = x);
    const its = c.it.slice(); Object.values(q0).forEach(x => { if (!its.some(y => k(y) === k(x))) its.push(Object.assign({}, x, { q: 0, a: 0 })); });
    its.sort((x, y) => (x.k === '정규' ? 0 : 1) - (y.k === '정규' ? 0 : 1));
    const A = c.R ? '<div><h4>품목별 증감<small>보고서 기준</small></h4><div class="ox"><table class="t">' + ths(['구분', '품목', '전월 대수', '대수', '금액', '전월 대비']) + '<tbody>' +
      its.map(x => { const o = q0[k(x)], d = x.a - (o ? o.a : 0); return '<tr><td class="c">' + esc(x.k) + '</td><td>' + esc(x.n) + (x.b ? ' <span class="dimt">' + esc(x.b) + '</span>' : '') + '</td>' + td(o && o.q ? won(o.q) : '-') + td(x.q ? won(x.q) : '-') + td(won(x.a)) + td(b ? (d ? sgn(d) : '0') : '-') + '</tr>'; }).join('') +
      '<tr class="sum"><td colspan="2">합계</td>' + td(b ? won(b.q) : '-') + td(won(c.q)) + td(won(c.tot)) + td(b ? sgn(c.tot - b.tot) : '-') + '</tr></tbody></table></div></div>' : '';
    const n = w ? Object.keys(w.ch).length : 0;
    const B = c.F ? '<div' + (A ? '' : ' class="full"') + '><h4>모델별 단가 · 대수<small>업체 파일 기준' + (n ? ' · 단가가 바뀐 모델 ' + n + '건' : '') + '</small></h4><div class="scroll"><table class="t">' + ths(['구분', '모델', '품번', '단가', '대수', '금액']) + '<tbody>' +
      c.lines.map(l => { const o = w && w.ch[key(l)]; return '<tr><td>' + esc(l.b || '-') + '</td><td>' + esc(l.n) + '</td><td class="num">' + esc(l.pn || '-') + '</td>' + td((o != null ? '<span class="pchg">전월 ' + won(o) + '</span> ' : '') + won(l.p)) + td(won(l.q)) + td(won(l.a)) + '</tr>'; }).join('') +
      '<tr class="sum"><td colspan="4">정규 합계</td>' + td(won(sum(c.lines, 'q'))) + td(won(sum(c.lines, 'a'))) + '</tr></tbody></table></div></div>' : '<div class="empty">업체 파일이 없어 모델별 내역을 볼 수 없습니다.</div>';
    const I = c.irr ? '<div class="full"><h4>비정규 작업<small>' + c.irr.length + '건 · ' + won(sum(c.irr, 'a')) + '원</small></h4>' + (c.irr.length ? '<div class="scroll"><table class="t">' + ths(['작업일', '구분', '작업 내용', '수량', '시간', '단가', '금액', '비고']) + '<tbody>' +
      c.irr.map(x => '<tr><td class="num">' + esc(x.d) + '</td><td class="c">' + esc(x.k) + '</td><td class="w">' + esc(x.t) + '</td>' + td(x.q ? won(x.q) : '-') + td(x.h || '-') + td(x.p ? won(x.p) : '-') + td(x.a < 0 ? '−' + won(-x.a) : won(x.a), x.a < 0 ? 'k-late' : '') + '<td class="w">' + esc(x.m) + '</td></tr>').join('') + '</tbody></table></div>' : '<div class="note">이 달에는 비정규 작업이 없습니다.</div>') + '</div>' : '';
    return '<div class="cl-d">' + A + B + I + '</div>';
  }

  /* ---------- 공정현황 대수 대조 ----------
     용접 = ERP(용접) 등록 대수 · 도장 = 도장 실적(쇼트만 한 것 포함) · 포장 = 출하 + 백쉽 재출하.
     포장 업체는 포장 개수가 아니라 출하 대수로 정산해 온 관행을 따른다. 작업 뒤 폐기된 호기는 정산 대상이므로 더한다 */
  let PC = null;
  const STG = [['weld', '용접', 'ERP 등록', s => s.erp + (s.erpX || 0)], ['paint', '도장', '도장 실적', s => s.dj + (s.djX || 0)], ['ship', '포장', '출하+재출하', s => s.sh + s.back + (s.shX || 0)]];
  const mkey = s => String(s).toUpperCase().replace(/\s/g, '').replace('STEERAXLE', 'SA').replace('REARAXLE', 'RA').replace('MAINDECK', 'MD').replace('EXTENSIONDECK', 'ED');
  /* 업체의 담당 공정 — 업체 파일 양식으로 구분 (이름을 코드에 두지 않는다) */
  function roles() {
    const R = {}; Object.keys(D.vend).sort().forEach(m => Object.entries(D.vend[m]).forEach(([v, f]) => { const l = f.lines; if (!l.length) return;
      if (l.some(x => /제작품|절단품/.test(x.b))) R.ship = v; else if (l.every(x => !x.pn)) R.weld = v; else if (l.every(x => !x.b)) R.paint = v; }));
    return R;
  }
  const linesOf = (m, v, name, pn) => { const F = (D.vend[m] || {})[v], k = mkey(name); return F ? F.lines.filter(l => l.pn ? pn && l.pn.replace(/-B$/, '') === pn : mkey(l.n) === k || mkey(l.n) + 'DC' === k) : []; };
  /* 정규에서 빼고 비정규로 정산한 대수 — 비정규 내역 비고의 「정규 N대분 … 제외」를 읽는다 */
  const irrOf = (m, v, n) => ((D.irr[m] || {}).list || []).filter(x => x.v === v && mkey(x.t).includes(mkey(n))).map(x => ({ x, q: +((String(x.m).match(/정규\s*(\d+)\s*대분.*제외/) || [])[1] || 0) })).filter(o => o.q);
  const stgs = () => { const R = roles(); return STG.filter(([k]) => !P || R[k] === P); };
  function qtyRows(m) {
    const S = PC && PC[m], R = roles(); if (!S || !D.vend[m]) return null;
    return Object.keys(S).map(n => { const s = S[n], o = { n };
      STG.forEach(([k, , , f]) => { const v = R[k], F = v && D.vend[m][v]; if (!F) { o[k] = null; return; } const b = sum(linesOf(m, v, n, s.pn), 'q'), ir = sum(irrOf(m, v, n), 'q'), a = f(s); o[k] = { b, ir, a, d: b + ir - a }; });
      const p0 = (PC[prevOf(m)] || {})[n]; o.pack = s.pack; o.dp = p0 && p0.pack != null && s.pack != null ? s.pack - p0.pack : null; o.pr = price(m, R.ship, n, s.pn); return o; });
  }
  /* 단가 — 그 달에 없으면 가장 가까운 앞 달 단가 */
  function price(m, v, n, pn) { const L = Object.keys(D.vend).filter(x => x <= m).sort().reverse(); for (const x of L) { const l = linesOf(x, v, n, pn).filter(l => !/-B$/.test(l.pn) && l.p); if (l.length) return l[0].p; } return 0; }
  /* 올해 모든 달의 차이 — 뒤 달에서 상쇄되면 '월 귀속 차이', 남으면 '확인 필요' */
  function qtyHist() {
    const G = {}, R = roles(); done().filter(m => m.slice(0, 4) === M.slice(0, 4)).forEach(m => (qtyRows(m) || []).forEach(o => stgs().forEach(([k, t]) => { const x = o[k]; if (!x || !x.d) return;
      const g = G[k + o.n] || (G[k + o.n] = { k, t, n: o.n, v: R[k], sum: 0, l: [], pr: price(m, R[k], o.n, (PC[m][o.n] || {}).pn) }); g.sum += x.d; g.l.push(ms(m) + ' ' + (x.d > 0 ? '+' : '−') + Math.abs(x.d)); })));
    return Object.values(G).sort((a, b) => (a.sum ? 0 : 1) - (b.sum ? 0 : 1));
  }
  /* 비정규로 정산해서 대수가 맞는 건 — 근거를 남긴다 */
  function irrNotes() {
    const R = roles(), l = []; done().filter(m => m.slice(0, 4) === M.slice(0, 4)).forEach(m => (qtyRows(m) || []).forEach(o => stgs().forEach(([k, t]) => { if (o[k] && o[k].ir) irrOf(m, R[k], o.n).forEach(i =>
      l.push('<li><span class="sg ok">비정규 정산</span><b>' + esc(o.n) + ' ' + t + '</b> (' + esc(R[k]) + ') ' + ms(m) + ' ' + i.q + '대 — 정규가 아니라 비정규로 정산했습니다. 근거: 비정규 내역 비고 「' + esc(i.x.m) + '」</li>')); })));
    return l.join('');
  }
  function qtyHtml() {
    const ST = stgs(), ship = ST.some(x => x[0] === 'ship'); if (!ST.length) return '<div class="empty">공정현황과 대조하지 않는 업체입니다 (서브품 가공).</div>';
    if (!PC) return '<div class="empty">공정현황 월 마감 자료를 불러오는 중입니다…</div>';
    if (PC.err) return '<div class="empty err">공정현황 자료를 불러오지 못했습니다: ' + esc(PC.err) + '</div>';
    if (!PC[M]) return '<div class="empty">' + ms(M) + ' 월말 공정현황이 아직 없습니다. 「설정 › 자료 올리기 › 월 마감 판」에 월말 파일을 올리면 대조합니다.</div>';
    const r = qtyRows(M), R = roles(); if (!r) return '<div class="empty">이 달의 업체 파일이 없어 대조할 수 없습니다.</div>';
    const H = qtyHist(), N = irrNotes(), dt = d => d ? '<b class="k-warn">' + (d > 0 ? '+' : '−') + Math.abs(d) + '</b>' : '<span class="k-ok">일치</span>', tot = (k, f) => add(r.map(o => o[k] ? o[k][f] : 0));
    const box = ST.map(([k, t]) => { const v = R[k], F = v && (D.vend[M] || {})[v]; if (!F) return '<div class="i"><b>' + t + '</b>업체 파일 없음</div>'; const n = r.filter(o => o[k] && o[k].d).length;
      return '<div' + (n ? ' class="w"' : '') + '><b>' + t + ' · ' + esc(v) + ' — ' + (n ? '차이 ' + n + '개 모델' : '모두 일치') + '</b>정산 ' + won(sum(F.lines, 'q')) + '대 중 공정현황에 있는 ' + won(tot(k, 'b')) + '대를 대조' + (tot(k, 'ir') ? ' · 비정규로 정산한 ' + tot(k, 'ir') + '대 더함' : '') + '</div>'; }).join('');
    const pk = add(r.map(o => o.pack || 0)), pa = add(r.map(o => (o.pack || 0) * o.pr)), dp = r.every(o => o.dp != null) ? add(r.map(o => o.dp)) : null;
    return '<div class="q-sum">' + box + (!ship ? '' : '<div class="i"><b>포장 완료 · 미출하 ' + won(pk) + '대</b>출하되면 정산될 금액 약 ' + won(pa) + '원' + (dp == null ? '' : ' · 전월보다 ' + (dp > 0 ? '+' : dp < 0 ? '−' : '') + Math.abs(dp) + '대') + '</div>') + '</div>' +
      '<div class="ox"><table class="t"><thead><tr><th rowspan="2">모델</th>' + ST.map(([k, t]) => '<th colspan="3" class="gl">' + t + '</th>').join('') + (ship ? '<th colspan="3" class="gl">포장 완료 · 미출하 (월말)</th>' : '') + '</tr><tr>' + ST.map(x => '<th class="gl">정산</th><th>' + x[2] + '</th><th>차이</th>').join('') + (ship ? '<th class="gl">대수</th><th>전월 대비</th><th>예상 금액</th>' : '') + '</tr></thead><tbody>' +
      r.map(o => '<tr><td><b>' + esc(o.n) + '</b></td>' + ST.map(([k]) => o[k] ? td(won(o[k].b + o[k].ir) + (o[k].ir ? '<span class="ir">비정규 ' + o[k].ir + ' 포함</span>' : ''), 'gl') + td(won(o[k].a)) + '<td class="c">' + dt(o[k].d) + '</td>' : '<td class="c z gl" colspan="3">업체 파일 없음</td>').join('') + (ship ? td(won(o.pack || 0), 'gl') + td(o.dp == null ? '-' : o.dp ? sgn(o.dp) : '0') + td(won((o.pack || 0) * o.pr)) : '') + '</tr>').join('') +
      '<tr class="sum"><td>합계</td>' + ST.map(([k]) => td(won(tot(k, 'b') + tot(k, 'ir')), 'gl') + td(won(tot(k, 'a'))) + '<td class="c">' + (tot(k, 'd') ? (tot(k, 'd') > 0 ? '+' : '−') + Math.abs(tot(k, 'd')) : '0') + '</td>').join('') + (ship ? td(won(pk), 'gl') + td(dp == null ? '-' : dp ? sgn(dp) : '0') + td(won(pa)) : '') + '</tr></tbody></table></div>' +
      (H.length || N ? '<ul class="q-list">' + H.map(g => '<li>' + (g.sum ? '<span class="sg wip">확인 필요</span>' : '<span class="sg ok">누계 일치</span>') + '<b>' + esc(g.n) + ' ' + g.t + '</b> (' + esc(g.v) + ') ' + g.l.join(', ') + '대 — ' + (g.sum ? '그해 누계로 ' + Math.abs(g.sum) + '대 ' + (g.sum > 0 ? '더 정산됨' : '덜 정산됨') + ' (약 ' + won(Math.abs(g.sum) * g.pr) + '원)' : '달만 다르게 잡혔고 합치면 같습니다') + '</li>').join('') + N + '</ul>' : '<div class="note">' + M.slice(0, 4) + '년에는 모델별 대수 차이가 없습니다.</div>') +
      '<div class="note">차이 = 정산 − 공정현황. 작업한 뒤 폐기된 호기는 정산 대상이라 포함했습니다. 포장은 포장 개수가 아니라 출하 대수(백쉽 재출하 포함)로 정산하는 기준입니다. 공정현황에 없는 모델은 다른 담당자의 실적을 근거로 정산하므로 여기서 대조하지 않습니다. 가공 업체는 전량 서브품 가공이라 대조 대상이 아닙니다.</div>';
  }

  function chart() {
    const el = $('chart'); if (!el) return; el.innerHTML = '';
    const l = done().slice(-12), v = l.map(mTot), W = Math.max(280, el.clientWidth), H = Math.max(236, Math.floor(el.parentElement.getBoundingClientRect().bottom - el.getBoundingClientRect().top) - 18), mx = Math.max(...v, 1), s = W / l.length, bw = Math.min(34, s * .62);
    el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" height="' + H + '" role="img" aria-label="월별 정산 금액">' + l.map((m, i) => {
      const h = v[i] / mx * (H - 46), x = i * s + (s - bw) / 2, y = H - 24 - h, cx = i * s + s / 2, b = m === M ? ' font-weight="700"' : '';
      return '<g class="m" data-m="' + m + '"><title>' + ml(m) + ' ' + won(v[i]) + '원</title><rect class="hit" x="' + i * s + '" y="0" width="' + s + '" height="' + H + '" fill="transparent"/><rect x="' + x + '" y="' + y + '" width="' + bw + '" height="' + h + '" fill="' + (m === M ? '#2A5DB0' : '#B9B4A8') + '"/><text x="' + cx + '" y="' + (y - 5) + '" text-anchor="middle"' + b + '>' + Math.round(v[i] / 1e6) + '</text><text x="' + cx + '" y="' + (H - 7) + '" text-anchor="middle"' + b + '>' + (i === 0 && m.slice(5) !== '01' ? "'" + m.slice(2, 4) + '.' + +m.slice(5) : ms(m)) + '</text></g>';
    }).join('') + '<line x1="0" x2="' + W + '" y1="' + (H - 24) + '" y2="' + (H - 24) + '" stroke="#2B3036"/></svg>';
  }

  function paint() {
    if (!D || !months().length) { $('main').innerHTML = EMPTY; return; }
    const L = months(); if (!L.includes(M)) M = done().slice(-1)[0] || L.slice(-1)[0];
    const pm = prevOf(M), all = vends(); if (!all.includes(P)) P = ''; const vs = P ? [P] : all, C = vs.map(v => ({ v, c: cell(M, v), p: cell(pm, v) })), closed = !!D.rtot[M], hasP = !!D.rtot[pm];
    if (!vs.includes(V)) V = vs[0];
    if (!closed && !cell(M, V)) V = (C.find(x => x.c) || C[0]).v;
    $('selM').innerHTML = L.map(m => '<option value="' + m + '"' + (m === M ? ' selected' : '') + '>' + ml(m) + (D.rtot[m] ? '' : ' (작성 중)') + '</option>').join('');
    $('selV').innerHTML = '<option value="">전체 업체</option>' + all.map(v => '<option' + (v === P ? ' selected' : '') + '>' + esc(v) + '</option>').join(''); $('selM').disabled = $('selV').disabled = false;
    const MV = '<h2>전월 대비 변동이 큰 품목 <small>대수 · 원</small><span class="r lg"><span><i style="background:#2A5DB0"></i>증가</span><span><i style="background:#C96F22"></i>감소</span></span></h2>' + movers(hasP, closed);
    const DT = '<div class="card"><h2>업체 상세 <small>' + (P ? esc(P) + ' · ' : '') + ml(M) + '</small></h2>' + (P ? '' : '<div class="cl-tabs">' + vs.map(v => '<button type="button" data-v="' + esc(v) + '" aria-pressed="' + (v === V) + '">' + esc(v) + '</button>').join('') + '</div>') + detail() + '</div>';
    const T = add(C.map(x => x.c ? x.c.tot : 0)), PT = hasP ? mTot(pm) : 0;
    $('main').innerHTML = headHtml(C, T, PT, hasP, closed) +
      '<div class="cl-two"><div class="card"><h2>업체별 정산 <small>단위 원' + (P ? '' : ' · 업체를 누르면 아래에 상세가 나옵니다') + '</small></h2>' + vendTable(C, T, PT, hasP, closed) + (P ? '<div style="height:16px"></div>' + MV : '') + '</div>' +
      '<div class="card"><h2>월별 정산 금액 <small>단위 백만원 · 막대를 누르면 그 달로 이동</small></h2><div id="chart"></div></div></div>' + (P ? DT : '') +
      (P ? '' : '<div class="cl-two b"><div class="card">' + MV + '</div>') +
      '<div class="card"><h2>' + M.slice(0, 4) + '년 월별 추이 <small>단위 백만원 · 공급가액</small></h2>' + trend(vs) + '</div>' + (P ? '' : '</div>') +
      '<div class="card"><h2>공정현황 대수 대조 <small>' + ml(M) + ' · 업체가 정산받은 대수와 실제 작업 대수 비교</small></h2><div id="qty">' + qtyHtml() + '</div></div>' +
      (P ? '' : DT);
    chart();
  }

  const pick = e => { const g = e.target.closest('[data-m]'), r = e.target.closest('[data-v]'); if (!g && !r) return; if (g) M = g.dataset.m; else V = r.dataset.v; const y = scrollY; paint(); scrollTo(0, y); };
  $('selM').onchange = e => { M = e.target.value; paint(); }; $('selV').onchange = e => { P = e.target.value; paint(); }; $('prt').onclick = () => print();
  $('main').addEventListener('click', pick);
  $('main').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('tr[data-v]')) pick(e); });
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => D && chart(), 120); });

  /* 엑셀 라이브러리는 필요할 때만 읽는다 */
  let xp; const XL = () => xp || (xp = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/xlsx.full.min.js'; s.onload = () => ok(window.XLSX); s.onerror = () => { xp = null; no(new Error('엑셀 기능을 불러오지 못했습니다')); }; document.head.appendChild(s); }));
  $('xls').onclick = async () => {
    if (!D || !M) return; const X = await XL(), wb = X.utils.book_new(), hasP = !!D.rtot[prevOf(M)], C = (P ? [P] : vends()).map(v => [v, cell(M, v), hasP ? cell(prevOf(M), v) : null]).filter(x => x[1]);
    const sheet = (n, rows, w) => { const s = X.utils.aoa_to_sheet(rows); s['!cols'] = w.map(x => ({ wch: x })); Object.keys(s).forEach(k => { if (s[k] && s[k].t === 'n') s[k].z = Number.isInteger(s[k].v) ? '#,##0' : '#,##0.##'; }); X.utils.book_append_sheet(wb, s, n); };
    const t = C.map(([v, c, p]) => [v, c.reg, c.ir, c.tot, Math.round(c.tot * .1), Math.round(c.tot * 1.1), p ? p.tot : null, p ? c.tot - p.tot : null]);
    sheet('업체별 정산', [[ml(M) + ' 사내 협력사 정산' + (D.rtot[M] ? '' : ' (작성 중)')], ['업체', '정규', '비정규', '공급가액', '부가세', '합계', '전월 공급가액', '전월 대비'], ...t, ['합계', ...[1, 2, 3, 4, 5, 6, 7].map(i => add(t.map(r => r[i] || 0)))]], [14, 14, 13, 14, 13, 14, 14, 13]);
    sheet('품목별', [['업체', '구분', '매입처', '품목', '대수', '금액'], ...C.flatMap(([v, c]) => c.it.map(x => [v, x.k, x.b, x.n, x.q, x.a]))], [12, 8, 22, 34, 9, 14]);
    sheet('모델별 단가', [['업체', '구분', '모델', '품번', '단가', '대수', '금액'], ...C.flatMap(([v, c]) => c.lines.map(l => [v, l.b, l.n, l.pn, l.p, l.q, l.a]))], [12, 18, 34, 18, 11, 9, 14]);
    const ST = stgs(), Qr = PC && !PC.err && ST.length && qtyRows(M); if (Qr) sheet('대수 대조', [['모델', ...ST.flatMap(x => [x[1] + ' 정산', x[1] + ' ' + x[2], x[1] + ' 차이']), '포장 완료·미출하', '예상 금액'], ...Qr.map(o => [o.n, ...ST.flatMap(([k]) => o[k] ? [o[k].b + o[k].ir, o[k].a, o[k].d] : [null, null, null]), o.pack || 0, (o.pack || 0) * o.pr])], [14, 10, 14, 10, 10, 14, 10, 10, 16, 10, 16, 13]);
    sheet('비정규', [['업체', '작업일', '구분', '작업 내용', '수량', '시간', '단가', '금액', '비고'], ...C.flatMap(([v, c]) => (c.irr || []).map(x => [v, x.d, x.k, x.t, x.q, x.h, x.p, x.a, x.m]))], [12, 12, 8, 70, 8, 8, 10, 12, 36]);
    X.writeFile(wb, ml(M) + ' 업체별 월 마감' + (P ? '_' + P : '') + '.xlsx');
  };

  /* 올리기 — 먼저 읽어서 보여 주고, 「이대로 저장」을 눌러야 저장한다 */
  let draft = null, dm = '', busy = false;
  const open = o => { $('dlg').hidden = !o; $('dres').innerHTML = ''; draft = null; $('file').value = ''; };
  const NM = { report: '정산 보고서', irr: '비정규 작업 내역', vendor: '업체 정산', extra: '별도 소모품' }, OR = ['report', 'irr', 'vendor', 'extra'];
  async function read(files) {
    const l = [...files]; if (!l.length || busy) return; busy = true; $('dres').innerHTML = '<div class="note">읽는 중입니다…</div>';
    try {
      const X = await XL(), R = []; let ok = 0; draft = JSON.parse(JSON.stringify(D || {})); dm = '';
      for (const f of l) {
        const k = CLP.kind(f.name); if (!k) { R.push([9, f.name, '-', '<span class="sg na">대상 아님</span>', '']); continue; }
        try {
          const p = CLP.parse(X, f.name, X.read(new Uint8Array(await f.arrayBuffer()))); draft = CLP.merge(draft, p, f.name); ok++; if (p.month > dm) dm = p.month;
          const a = p.type === 'report' ? add(Object.values(p.totals[p.month] || {})) : p.type === 'irr' ? (p.months[p.month] ? sum(p.months[p.month].list, 'a') : 0) : p.total;
          R.push([OR.indexOf(k.type), f.name, ml(k.month), '<span class="sg ok">' + NM[k.type] + (p.vendor ? ' · ' + esc(p.vendor) : '') + '</span>', won(a)]);
        } catch (e) { R.push([8, f.name, ml(k.month), '<span class="sg bad">읽지 못함</span>', esc(e.message)]); }
      }
      R.sort((a, b) => a[0] - b[0]);
      $('dres').innerHTML = '<div class="scroll" style="margin-top:10px;max-height:340px"><table class="t">' + ths(['파일', '월', '종류', '금액(원)']) + '<tbody>' + R.map(r => '<tr><td>' + esc(r[1]) + '</td><td class="c">' + r[2] + '</td><td>' + r[3] + '</td><td class="n">' + r[4] + '</td></tr>').join('') + '</tbody></table></div>' +
        '<div class="bar" style="margin:10px 0 0"><span class="note" id="dmsg">' + (ok ? '같은 달을 다시 올리면 새 파일 값으로 바뀝니다.' : '저장할 수 있는 파일이 없습니다.') + '</span><span class="sp"></span><button class="btn pri" id="dsave" type="button"' + (ok ? '' : ' disabled') + '>이대로 저장</button></div>';
      $('dsave').onclick = save;
    } catch (e) { $('dres').innerHTML = '<div class="note err">' + esc(e.message) + '</div>'; }
    busy = false;
  }
  async function save() {
    if (!draft || busy) return; busy = true; $('dsave').disabled = true;
    const { data, error } = await sb.rpc('save_doc', { p_id: DOC, p_data: draft, p_expected: rev }); busy = false;
    if (error) { $('dsave').disabled = false; $('dmsg').innerHTML = '<span class="err">' + (/conflict/.test(error.message) ? '다른 창에서 먼저 저장했습니다. 새로고침한 뒤 다시 올려 주세요.' : '저장하지 못했습니다: ' + esc(error.message)) + '</span>'; return; }
    D = draft; rev = data; M = dm; open(false); paint();
  }
  $('up').onclick = () => open(true); $('dx').onclick = () => { if (!busy) open(false); };
  $('file').onchange = e => read(e.target.files);
  $('drop').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('file').click(); } });
  ['dragover', 'dragleave', 'drop'].forEach(t => $('drop').addEventListener(t, e => { e.preventDefault(); $('drop').classList.toggle('over', t === 'dragover'); if (t === 'drop') read(e.dataTransfer.files); }));
  addEventListener('keydown', e => { if (e.key === 'Escape' && !$('dlg').hidden && !busy) open(false); });

  const me = await TCA.currentAdmin(); if (!me || me.denied) { $('main').innerHTML = '<div class="empty err">로그인이 필요합니다.</div>'; $('up').disabled = $('xls').disabled = true; return; }
  const { data, error } = await sb.from('app_docs').select('data,revision').eq('id', DOC).maybeSingle();
  if (error) { $('main').innerHTML = '<div class="empty err">자료를 불러오지 못했습니다: ' + esc(error.message) + '</div>'; $('up').disabled = $('xls').disabled = true; return; }
  D = data ? data.data : null; rev = data ? data.revision : 0; paint();
  try { const o = {}; (await PJ.loadClosings(sb)).forEach(r => { if (r.stats) o[r.month] = r.stats; }); const pn = {}; Object.values(o).forEach(s => Object.keys(s).forEach(n => { if (s[n].pn) pn[n] = s[n].pn; })); Object.values(o).forEach(s => Object.keys(s).forEach(n => { s[n].pn = s[n].pn || pn[n] || ''; })); PC = o; } catch (e) { PC = { err: e.message }; }
  if ($('qty')) $('qty').innerHTML = qtyHtml();
})();
