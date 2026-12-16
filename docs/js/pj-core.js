/* 공정현황 계산 — 신호 · 집계 · 대사(L-01 · L-04 · L-05) · 업로드 비교 (설계서 3 · 4.5절) */
(function (root) {
  'use strict';
  const PJ = root.PJ = root.PJ || {};
  const OP_START = '2026-12';                       // L-05 운영 시작
  const STAGE_NAME = { in: '단품입고', ga: '가접', yj: '용접', dj: '도장', pk: '포장', sh: '출하', br: '베어링단품' };
  const ORDER = ['in', 'ga', 'yj', 'dj', 'pk', 'sh'];

  /* ---------- 날짜 ---------- */
  const ym = d => (d || '').slice(0, 7);
  const t = d => Date.parse(d + 'T00:00:00Z');
  const days = (a, b) => Math.round((t(b) - t(a)) / 864e5);           // b − a
  const addDays = (d, n) => new Date(t(d) + n * 864e5).toISOString().slice(0, 10);
  const md = d => d ? (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) : '';
  const ymLabel = m => m ? m.slice(0, 4) + '년 ' + (+m.slice(5, 7)) + '월' : '';
  const addMonths = (m, n) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
  /* 그 달의 주 (월~일). 1주 = 1일이 든 주 */
  function weeksOfMonth(m) {
    const first = m + '-01', last = addDays(addMonths(m, 1) + '-01', -1), out = [];
    let s = first;
    while (s <= last) {
      const dow = (new Date(t(s)).getUTCDay() + 6) % 7;        // 월=0
      const e0 = addDays(s, 6 - dow), e = e0 > last ? last : e0;
      out.push({ n: out.length + 1, from: s, to: e, label: (out.length + 1) + '주 (' + md(s) + '~' + md(e) + ')' });
      s = addDays(e, 1);
    }
    return out;
  }
  /* 근무일 수 (토 · 일 · 휴일 제외) — from 다음날부터 to 까지 */
  function workdays(from, to, holidays) {
    const H = new Set(holidays || []); let n = 0, d = from;
    while (d < to) { d = addDays(d, 1); const w = new Date(t(d)).getUTCDay(); if (w && w !== 6 && !H.has(d)) n++; }
    return n;
  }

  const addWorkdays = (d, n, holidays) => { while (n > 0) { const e = addDays(d, 1); n -= workdays(d, e, holidays); d = e; } return d; };

  /* ---------- 포장 (2026-12-16 사용자 기준) ----------
     엑셀 포장 칸에 날짜가 있으면 그 날짜. 없으면 도장 완료 + 근무일 2일(D+2)로 추정하고 est 표시를 남긴다.
     · 「패킹완료」 글자만 있으면 포장 끝 — 날짜는 D+2 (기준일을 넘지 않게)
     · 「패킹대기」 「상도검사」 같은 글자가 있으면 아직 포장 전
     · 포장 칸이 있는 시트에서 비어 있으면 추정하지 않는다 (사람이 적는 칸) — 이미 출하된 호기만 예외
     · 추정 날짜는 출하일을 넘지 않는다. 원본은 바꾸지 않고 복사본을 돌려준다 */
  const PACK_LAG = 2;
  function fillPack(parsed, base) {
    if (parsed.packFilled) return parsed;
    base = base || parsed.baseDate; const H = parsed.holidays || [], plus = d => addWorkdays(d, PACK_LAG, H), min = (a, b) => a < b ? a : b;
    const sheets = parsed.sheets.map(s => {
      const col = !!(s.recog && s.recog['포장']);
      return Object.assign({}, s, { packCol: col, units: s.units.map(u => {
        if (u.back) return u;
        const pk = u.st.pk || {}, dj = u.st.dj || {}, sh = u.st.sh || {}, D = dj.a && dj.a.d, S = sh.a && sh.a.d, txt = [pk.a, sh.a].find(x => x && x.t);
        let p = pk.p || null, a = pk.a && pk.a.d ? pk.a : null;
        if (!p && dj.p && dj.p.d) p = { d: plus(dj.p.d), est: 1 };
        if (!a) {
          const e = D ? plus(D) : null;
          if (S) a = { d: e ? min(e, S) : S, est: 1 };
          else if (txt && txt.c === 'packed') a = e ? { d: min(e, base), est: 1 } : { t: txt.t, c: 'packed' };
          else if (txt) a = D || pk.a ? { t: txt.t, c: txt.c } : null;
          else if (!col && e && e <= base && !u.hold) a = { d: e, est: 1 };
        }
        return p || a ? Object.assign({}, u, { st: Object.assign({}, u.st, { pk: { p, a } }) }) : u;
      }) });
    });
    return Object.assign({}, parsed, { sheets, packFilled: true });
  }
  const shippedOf = u => !!(u.st.sh && u.st.sh.a && u.st.sh.a.d);
  /* 포장 끝 (출하 여부와 무관) — fillPack 을 거친 호기에 쓴다 */
  const packedOf = u => { const a = u.st.pk && u.st.pk.a, b = u.st.sh && u.st.sh.a; return !!((a && (a.d || a.c === 'packed')) || (b && b.c === 'packed')); };

  /* ---------- 호기 · 단계 상태 (3.2 신호) ---------- */
  const normal = u => !u.back && !u.scrap;
  /* 실적 칸의 글자 = 지금 있는 곳 (예: 도장(실적) 칸의 「라인-로봇대기」 = 아직 용접 라인).
     글자가 가리키는 공정을 찾아 그 단계의 진행 상태로 본다. */
  const LOC = [
    [/^라인-|수용접|로봇/, 'yj', 'wip'],
    [/이송대기/, 'dj', 'wait'],
    [/수정|불량|이슈/, null, 'fix'],          // 적힌 칸의 단계에서 문제
    [/방청/, 'dj', 'na'],                      // 무도장 (방청품)
    [/패킹대기/, 'pk', 'wait'],
    [/하도|상도|쇼트|도장/, 'dj', 'wip'],
    [/일부 입고/, 'in', 'wip']
  ];
  function locOf(u) {                          // 가장 뒤 단계 칸에 적힌 위치 글자
    for (let i = ORDER.length - 1; i >= 0; i--) {
      const k = ORDER[i], a = u.st[k] && u.st[k].a;
      if (a && a.t && (a.c === 'wip' || a.c === 'hold')) {
        const hit = LOC.find(([re]) => re.test(a.t)) || [null, k, 'wip'];
        return { t: a.t, k: hit[1] || k, s: a.c === 'hold' ? 'hold' : hit[2], col: k };
      }
    }
    return null;
  }
  function stage(u, k, base) {
    const s = u.st[k];
    if (s && s.a && s.a.d) return { s: 'done', d: s.a.d };
    if (s && s.a && s.a.c && s.a.c !== 'wip') {
      if (s.a.c === 'packed') return { s: 'packed', t: s.a.t };
      if (s.a.c === 'hold') return { s: 'hold', t: s.a.t };
      if (s.a.c === 'scrap') return { s: 'scrap', t: s.a.t };
      if (s.a.c === 'na') return { s: 'na', t: s.a.t };
    }
    if (k === 'pk' && s && s.a && s.a.t && u.st.dj && u.st.dj.a && u.st.dj.a.d) {   // 도장은 끝났는데 포장 칸에 글자 = 포장 전 (패킹대기 · 상도검사 …)
      const n = s.p && s.p.d && s.p.d < base ? days(s.p.d, base) : 0;
      return n ? { s: 'wait', t: s.a.t, n, p: s.p.d } : { s: 'wait', t: s.a.t };
    }
    const L = locOf(u);
    if (L && L.k === k) {                     // 진행 중이어도 계획일이 지났으면 지연 일수를 함께
      const late = s && s.p && s.p.d && s.p.d < base ? days(s.p.d, base) : 0;
      return late ? { s: L.s, t: L.t, n: late, p: s.p.d } : { s: L.s, t: L.t };
    }
    if (u.hold) return { s: 'hold', t: (s && s.p && s.p.t) || '홀딩' };
    if (s && s.p && s.p.d) return s.p.d < base ? { s: 'late', p: s.p.d, n: days(s.p.d, base) } : { s: 'plan', p: s.p.d };
    if (s && s.p && s.p.c === 'hold') return { s: 'hold', t: s.p.t };
    return { s: 'none' };
  }
  const isLate = st => st.s === 'late' || (!!st.n && st.s !== 'hold' && st.s !== 'na');
  const actIn = (u, k, m) => !!(u.st[k] && u.st[k].a && u.st[k].a.d && ym(u.st[k].a.d) === m);
  const planIn = (u, k, m) => !!(u.st[k] && u.st[k].p && u.st[k].p.d && ym(u.st[k].p.d) === m);
  function current(u) {                       // 실적이 있는 마지막 단계
    let last = null; ORDER.forEach(k => { if (u.st[k] && u.st[k].a && u.st[k].a.d) last = k; });
    return last;
  }
  const unitLabel = u => u.ho != null ? '#' + u.ho : (u.hoT || '행 ' + u.r);

  /* ---------- 저장용 압축 — 빈 값 제거, 400일 전에 출하 끝난 호기 제외 ---------- */
  function compact(parsed) {
    const cut = addDays(parsed.baseDate, -400);
    const strip = o => JSON.parse(JSON.stringify(o, (k, v) => (v === null || v === undefined) ? undefined : v));
    const p = strip(parsed);
    p.sheets.forEach(s => { s.units = s.units.filter(u => !(u.st.sh && u.st.sh.a && u.st.sh.a.d && u.st.sh.a.d < cut)); });
    return p;
  }

  /* ---------- 요약 (업로드 이력 · 비교용) ---------- */
  function summarize(parsed) {
    const sheets = {};
    parsed.sheets.forEach(s => {
      const c = {}; ORDER.forEach(k => c[k] = { a: {}, p: {} });
      let n = 0, back = 0, scrap = 0, hold = 0;
      s.units.forEach(u => {
        if (u.back) { back++; return; } if (u.scrap) { scrap++; return; } n++; if (u.hold) hold++;
        ORDER.forEach(k => { const x = u.st[k]; if (!x) return;
          if (x.a && x.a.d) c[k].a[x.a.d] = (c[k].a[x.a.d] || 0) + 1;
          if (x.p && x.p.d) c[k].p[x.p.d] = (c[k].p[x.p.d] || 0) + 1; });
      });
      sheets[s.name] = { n, back, scrap, hold, recog: s.recog, error: s.error || null, c };
    });
    return { base: parsed.baseDate, sheets, excluded: parsed.excluded, issues: parsed.issues };
  }
  /* 직전 판과 비교 — 날짜별 대수 차이 */
  function diff(prev, cur) {
    const out = [];
    Object.keys(cur.sheets).forEach(name => {
      const a = cur.sheets[name], b = prev && prev.sheets[name];
      const row = { name, units: b ? a.n - b.n : null, act: {}, plan: {}, actDates: {} };
      ORDER.forEach(k => {
        const A = a.c[k], B = b ? b.c[k] : { a: {}, p: {} };
        let plus = 0, minus = 0, pc = 0; const dates = {};
        new Set([...Object.keys(A.a), ...Object.keys(B.a)]).forEach(d => { const x = (A.a[d] || 0) - (B.a[d] || 0); if (x > 0) { plus += x; dates[d] = x; } if (x < 0) minus -= x; });
        new Set([...Object.keys(A.p), ...Object.keys(B.p)]).forEach(d => { pc += Math.abs((A.p[d] || 0) - (B.p[d] || 0)); });
        row.act[k] = { plus, minus }; row.plan[k] = Math.ceil(pc / 2); row.actDates[k] = dates;
      });
      out.push(row);
    });
    return out;
  }

  /* ---------- 구매 ↔ 공정 대사 (L-01 · L-02 · L-04 · L-05) ----------
     구매: 절단품 입고 대수 (입고일 = 마감 귀속일)
     공정: 단품입고 실적 호기 — 귀속월 = ERP(단품) 「N월등록 / N월선등록」, 없으면 실적일의 달 */
  const vnorm = s => String(s || '').toLowerCase().replace(/\(주\)|주식회사|\s/g, '');
  function vendorCode(name, VENDORS) {
    const k = vnorm(name); if (!k) return null;
    const v = (VENDORS || []).find(v => [v.name, v.alt].some(x => { const n = vnorm(x); return n && (n.includes(k) || k.includes(n)); }));
    return v ? v.code : null;
  }
  function reconcile(parsed, purchase, m) {
    if (!purchase) return null;
    const { BOMS = [], RECEIPTS = [], VENDORS = [] } = purchase;
    const rows = [];
    parsed.sheets.forEach(s => {
      const boms = BOMS.filter(b => String(b.parent) === String(s.pn) && b.status !== '제외');
      if (!boms.length) return;
      const byV = {};
      boms.forEach(b => { byV[b.vendor] = byV[b.vendor] || { vendor: b.vendor, name: (VENDORS.find(v => v.code === b.vendor) || {}).name || b.vendor, buy: 0, proc: 0, pre: 0, preDates: {}, dates: {} }; });
      RECEIPTS.forEach(r => { const b = boms.find(b => b.id === r.bom); if (b && ym(r.date) === m) byV[b.vendor].buy += Number(r.qty) || 0; });
      const one = boms.length === 1 ? boms[0].vendor : null;
      s.units.forEach(u => {
        if (!normal(u)) return;
        const parts = u.inParts && u.inParts.length ? u.inParts
          : [{ v: u.supplier || null, a: u.st.in && u.st.in.a, erp: u.erpIn }];
        parts.forEach(p => {
          if (!p.a || !p.a.d) return;
          const code = p.v ? vendorCode(p.v, VENDORS) : one;
          if (!code || !byV[code]) return;
          const e = p.erp && p.erp.m && /등록/.test(p.erp.kind || '') ? p.erp : null;
          const attr = e ? e.m : ym(p.a.d), pre = e && e.kind === '선등록' && e.m !== ym(p.a.d);
          if (attr === m) { byV[code].proc++; byV[code].dates[p.a.d] = (byV[code].dates[p.a.d] || 0) + 1; }
          if (pre && ym(p.a.d) === m) { byV[code].pre++; byV[code].preDates[p.a.d] = (byV[code].preDates[p.a.d] || 0) + 1; }
        });
      });
      Object.values(byV).forEach(v => rows.push(Object.assign({ sheet: s.name, before: m < OP_START, gap: v.proc - v.buy }, v)));
    });
    return rows;
  }

  /* ---------- 월 마감 판 ----------
     마감월 = 파일 이름의 날짜(_YYMMDD) — 1행 날짜는 파일을 연 날로 바뀌므로 쓰지 않는다 */
  function closeDateOf(fileName, baseDate) {
    const m = String(fileName || '').match(/_(\d{2})(\d{2})(\d{2})(?:\D|$)/);
    if (m && +m[2] >= 1 && +m[2] <= 12) { const dd = '20' + m[1] + '-' + m[2] + '-' + m[3]; if (!isNaN(t(dd))) return dd; }
    return baseDate || null;
  }
  const CLOSE_KEYS = ['ga', 'yj', 'erp', 'dj', 'st', 'pk', 'pkE', 'sh', 'back'];   // pkE = 포장 실적 중 D+2 추정 대수
  /* 그 달 모델별 집계 — 백쉽 · 폐기 제외 (백쉽 재출하는 따로).
     업체 정산 대조용: 작업 뒤 폐기된 호기(erpX · djX · shX)는 정산 대상이라 따로 세고, pack = 월말 현재 포장 완료 · 미출하 */
  function closeStats(parsed, m, base) {
    const out = {}; parsed = fillPack(parsed, base);
    parsed.sheets.forEach(s => {
      const o = { pn: String(s.pn || ''), erpX: 0, djX: 0, shX: 0, pack: 0 }; CLOSE_KEYS.forEach(k => o[k] = 0);
      const erpIn = u => !!(u.erpYj && u.erpYj.m === m && /등록/.test(u.erpYj.kind || '등록'));
      s.units.forEach(u => {
        if (u.back) { if (actIn(u, 'sh', m)) o.back++; return; }
        if (u.scrap) { if (erpIn(u)) o.erpX++; if (actIn(u, 'dj', m)) o.djX++; if (actIn(u, 'sh', m)) o.shX++; return; }
        if (packedOf(u) && !shippedOf(u)) o.pack++;
        if (actIn(u, 'pk', m) && u.st.pk.a.est) o.pkE++;
        ['ga', 'yj', 'dj', 'pk', 'sh'].forEach(k => { if (actIn(u, k, m)) o[k]++; });
        if (erpIn(u)) o.erp++;
        if (u.settle && u.settle.kind === '정산' && u.settle.m === m) o.st++;
      });
      out[s.name] = o;
    });
    return out;
  }
  async function loadClosings(sb) {
    const { data, error } = await sb.from('pj_closings').select('month,file_name,close_date,base_date,uploaded_at,stats').order('month');
    if (error) throw error;
    return data || [];
  }
  async function loadClosing(sb, m) {
    const { data, error } = await sb.from('pj_closings').select('month,file_name,close_date,data').eq('month', m).maybeSingle();
    if (error) throw error;
    return data;
  }

  /* ---------- Supabase ---------- */
  async function loadLatest(sb, withData) {
    const cols = 'id,file_name,base_date,uploaded_at,summary' + (withData ? ',data' : '');
    const q = sb.from('pj_uploads').select(cols).order('id', { ascending: false }).limit(1);
    const { data, error } = await (withData ? q.not('data', 'is', null) : q);
    if (error) throw error;
    return data && data[0] || null;
  }
  async function loadPurchase(sb) {
    const { data, error } = await sb.from('app_docs').select('data').eq('id', 'purchase.state').maybeSingle();
    if (error) throw error;
    return data && data.data || null;
  }

  /* 발주 라인별 입고 수량 — 구매관리 화면의 배분 규칙(alloc, R-10 · R-12)과 같게 유지할 것.
     ① 지정된 라인(r.ord) → ② 같은 모델·품번·월 라인에 납기 순 → ③ 남으면 다음 달 라인을 앞당겨 채움 */
  function orderGot(ORDERS, RECEIPTS) {
    const got = new Map(), free = new Map(), grp = {}, byId = new Map(ORDERS.map(o => [o.id, o]));
    const key = (b, pn, m) => b + '|' + (pn || '') + '|' + m, cmp = k => (a, b) => a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : a.id - b.id;
    ORDERS.forEach(o => { const k = key(o.bom, o.pn, ym(o.due)); (grp[k] = grp[k] || []).push(o); got.set(o.id, 0); });
    Object.values(grp).forEach(g => g.sort(cmp('due')));
    const put = (r, o) => { const n = Math.min(o.qty - got.get(o.id), free.get(r.id)); if (n > 0) { got.set(o.id, got.get(o.id) + n); free.set(r.id, free.get(r.id) - n); } };
    const recs = RECEIPTS.slice().sort(cmp('date'));
    RECEIPTS.forEach(r => { free.set(r.id, Number(r.qty) || 0); const o = r.ord == null ? null : byId.get(r.ord); if (o && o.bom === r.bom && String(o.pn || '') === String(r.pn || '')) put(r, o); });
    [0, 1].forEach(step => recs.forEach(r => (grp[key(r.bom, r.pn, addMonths(ym(r.date), step))] || []).forEach(o => put(r, o))));
    return got;
  }

  Object.assign(PJ, { addWorkdays, fillPack, packedOf, shippedOf, PACK_LAG, orderGot, OP_START, STAGE_NAME, ORDER, ym, days, addDays, md, ymLabel, addMonths, weeksOfMonth, workdays,
    normal, stage, locOf, isLate, actIn, planIn, current, unitLabel, compact, summarize, diff, reconcile, vendorCode, loadLatest, loadPurchase,
    closeDateOf, CLOSE_KEYS, closeStats, loadClosings, loadClosing });
})(typeof globalThis !== 'undefined' ? globalThis : this);
