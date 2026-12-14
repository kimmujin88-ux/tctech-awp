/* 공정현황 엑셀 판독 (설계서 4절) — 브라우저 · Node 공용
   PJ.parseWorkbook(XLSX, workbook) → { baseDate, holidays, sheets:[…], excluded:[…], issues:[…] }
   열 위치가 아니라 2행 머리글 이름으로 읽는다. 날짜는 'YYYY-MM-DD' 문자열. */
(function (root) {
  'use strict';
  const IN_SCOPE = ['S45XC', 'S85XC', 'Z80 DC', 'Z80 SA', 'Z80 RA', 'GS4655 DC', 'GS4655 MD', 'GS4655 ED'];
  const STAGES = [            // 공정 순서
    { k: 'in', name: '단품입고' }, { k: 'ga', name: '가접' }, { k: 'yj', name: '용접' },
    { k: 'dj', name: '도장' }, { k: 'pk', name: '포장' }, { k: 'sh', name: '출하' }
  ];
  const VENDOR_WORDS = ['BS산업', '대림S&T', '아도', 'YSP윤성', '비에스산업'];

  const norm = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const pad = n => String(n).padStart(2, '0');
  function serialToISO(v) {
    if (typeof v !== 'number' || v < 30000 || v > 60000) return null;
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5);
    return d.toISOString().slice(0, 10);
  }
  /* 연도 없는 날짜 · 월 → 기준일에 가장 가까운 연도 */
  function nearestYear(m, d, ref) {
    const ry = +ref.slice(0, 4); let best = null, bd = 1e15;
    for (const y of [ry - 1, ry, ry + 1]) {
      const t = Date.UTC(y, m - 1, d), diff = Math.abs(t - Date.parse(ref + 'T00:00:00Z'));
      if (diff < bd) { bd = diff; best = y; }
    }
    return best;
  }
  function textToISO(s, ref) {
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (m) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
    m = s.match(/^(\d{1,2})\s*[/.]\s*(\d{1,2})$/) || s.match(/^(\d{1,2})\s*월\s*(\d{1,2})\s*일$/);
    if (m) { const mo = +m[1], d = +m[2]; if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return nearestYear(mo, d, ref) + '-' + pad(mo) + '-' + pad(d); }
    return null;
  }
  /* 날짜 칸 → {d:'YYYY-MM-DD'} | {t:'글자', c:분류} | null */
  function cell(v, ref) {
    if (v === '' || v == null) return null;
    if (typeof v === 'number') { const d = serialToISO(v); return d ? { d } : null; }   // 작은 숫자 = 수식 잔여값 → 빈칸
    const s = norm(v); if (!s) return null;
    const d = textToISO(s, ref); if (d) return { d };
    return { t: s, c: classify(s) };
  }
  function classify(s) {
    if (/^#(VALUE|REF|N\/A|DIV|NAME|NUM|NULL)/i.test(s)) return 'err';
    if (/폐기/.test(s)) return 'scrap';
    if (/홀딩|미정/.test(s)) return 'hold';
    if (/백쉽/.test(s)) return 'back';
    if (/패킹완료/.test(s)) return 'packed';
    if (/비가공품/.test(s)) return 'na';
    if (VENDOR_WORDS.some(w => s.replace(/\s/g, '').includes(w.replace(/\s/g, '')))) return 'vendor';
    return 'wip';
  }
  /* 「12월등록」 「11월선등록」 「10월정산」 → {m:'YYYY-MM', kind} | {t} */
  function monthCell(v, ref) {
    if (v === '' || v == null || typeof v === 'number') return null;   // 숫자 = 미등록(수식 잔여값)
    const s = norm(v); if (!s) return null;
    const m = s.match(/^(\d{1,2})\s*월\s*(선등록|등록|미정산|정산미포함|정산)$/);
    if (m) { const mo = +m[1]; return { m: nearestYear(mo, 15, ref) + '-' + pad(mo), kind: m[2], t: s }; }
    if (/^미등록$/.test(s)) return { kind: '미등록', t: s };
    return { t: s, c: classify(s) };
  }

  function headerMap(row2) {
    const h = row2.map(norm), cols = { plan: {}, act: {}, inParts: [], erpIn: [], other: {} };
    const pairStage = name => {
      if (/^단품입고$/.test(name)) return 'in';
      if (/^베어링단품$/.test(name)) return 'br';
      if (/가접$/.test(name)) return 'ga';
      if (/용접$/.test(name)) return 'yj';
      if (/^도장$/.test(name)) return 'dj';
      if (/^포장$/.test(name)) return 'pk';
      if (/^출하$/.test(name)) return 'sh';
      return null;
    };
    let lastInPlan = null, gubun = 0;
    h.forEach((t, i) => {
      if (!t) return;
      if (t === '순서') cols.other.seq = i;
      else if (t === '구분') { if (gubun++ === 0) cols.other.kind = i; else cols.other.item = i; }
      else if (t === '모델') cols.other.model = i;
      else if (t === 'GENIE 호기수' || t === '호기') cols.other.ho = i;
      else if (t === 'TC 호기수' || t === 'J&G 호기수') cols.other.tcHo = i;
      else if (t === '출하일') cols.other.ship = i;
      else if (t === '품번') cols.other.pn = i;
      else if (t === '제조오더번호') cols.other.order = i;
      else if (t === '비고') cols.other.note = i;
      else if (/^ERP \(단품\)$/.test(t)) { cols.erpIn.push(i); const p = cols.inParts[cols.inParts.length - 1]; if (p && p.erp == null) p.erp = i; }
      else if (/^(ERP \(용접\)|용접 \(ERP\))$/.test(t)) cols.other.erpYj = i;
      else if (/^도장 \(정산\)$/.test(t)) cols.other.settle = i;
      else if (/^수급업체 \(계획\)$/.test(t)) cols.other.supplier = i;
      else {
        const m = t.match(/^(.+?) \((계획|실적)\)$/); if (!m) return;
        const st = pairStage(m[1]);
        if (st === 'in' && m[2] === '계획') { lastInPlan = i; if (cols.plan.in == null) cols.plan.in = i; return; }
        if (st === 'in' && m[2] === '실적') { cols.inParts.push({ vendor: null, plan: lastInPlan, act: i, erp: null }); return; }
        if (!st && m[2] === '실적') { cols.inParts.push({ vendor: m[1], plan: lastInPlan, act: i, erp: null }); return; }  // 업체별 단품입고
        if (!st) return;
        (m[2] === '계획' ? cols.plan : cols.act)[st] = i;
      }
    });
    return { h, cols };
  }

  function parseSheet(X, ws, name, baseDate) {
    const rows = X.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });
    const { h, cols } = headerMap(rows[1] || []);
    const o = cols.other, issues = [];
    const need = ['ho', 'pn'], missing = need.filter(k => o[k] == null);
    const recog = {
      단품입고: cols.inParts.length ? cols.inParts.map(p => p.vendor || '단품입고').join(' · ') : null,
      가접: cols.act.ga != null, 용접: cols.act.yj != null, 'ERP(용접)': o.erpYj != null,
      도장: cols.act.dj != null, '도장 정산': o.settle != null, 포장: cols.act.pk != null, 출하: cols.act.sh != null
    };
    if (missing.length) return { name, error: '머리글을 찾지 못함: ' + missing.join(', '), recog, units: [] };
    const units = []; let block = 0, prevHo = null, seen = {};
    for (let r = 2; r < rows.length; r++) {
      const row = rows[r], hoRaw = row[o.ho], pnRaw = row[o.pn];
      if ((hoRaw === '' || hoRaw == null) && (pnRaw === '' || pnRaw == null)) continue;
      const hoNum = typeof hoRaw === 'number' ? hoRaw : null;
      if (hoNum != null) { if (prevHo != null && hoNum < prevHo) { block++; seen = {}; } prevHo = hoNum; }
      const u = { r: r + 1, b: block, ho: hoNum, hoT: hoNum == null ? norm(hoRaw) : undefined };
      if (o.tcHo != null && row[o.tcHo] !== '') u.tc = typeof row[o.tcHo] === 'number' ? row[o.tcHo] : norm(row[o.tcHo]);
      if (o.kind != null) u.kind = norm(row[o.kind]);
      if (o.item != null) u.item = norm(row[o.item]);
      u.pn = norm(pnRaw);
      if (o.order != null && norm(row[o.order]) && norm(row[o.order]) !== 'X') u.order = norm(row[o.order]);
      const ship = cell(row[o.ship], baseDate); if (ship) u.ship = ship;
      if (o.note != null && norm(row[o.note])) u.note = String(row[o.note]).trim();
      if (o.supplier != null && norm(row[o.supplier])) u.supplier = norm(row[o.supplier]);
      u.st = {};
      STAGES.concat([{ k: 'br' }]).forEach(({ k }) => {
        if (k === 'in') return;
        const p = cols.plan[k] != null ? cell(row[cols.plan[k]], baseDate) : null;
        const a = cols.act[k] != null ? cell(row[cols.act[k]], baseDate) : null;
        if (p || a) u.st[k] = { p, a };
      });
      /* 단품입고 — 업체별 실적 열이 여러 개면 모두 들어와야 완료, 날짜는 가장 늦은 날 */
      if (cols.inParts.length) {
        const parts = cols.inParts.map(pt => ({
          v: pt.vendor || u.supplier || null,
          p: pt.plan != null ? cell(row[pt.plan], baseDate) : null,
          a: cell(row[pt.act], baseDate),
          erp: pt.erp != null ? monthCell(row[pt.erp], (cell(row[pt.act], baseDate) || {}).d || baseDate) : null
        }));
        const dates = parts.map(x => x.a && x.a.d).filter(Boolean);
        const anyText = parts.map(x => x.a).find(x => x && x.t);
        const a = dates.length === parts.length ? { d: dates.sort().pop() } : (anyText || (dates.length ? { t: '일부 입고 ' + dates.length + '/' + parts.length, c: 'wip' } : null));
        const p = parts.map(x => x.p).find(Boolean) || null;
        if (p || a) u.st.in = { p, a };
        if (parts.length > 1 || parts[0].v) u.inParts = parts;
        const e = parts.map(x => x.erp).find(x => x && x.m) || parts.map(x => x.erp).find(Boolean);
        if (e) u.erpIn = e;
      }
      if (o.erpYj != null) { const e = monthCell(row[o.erpYj], ((u.st.yj || {}).a || {}).d || baseDate); if (e) u.erpYj = e; }
      if (o.settle != null) { const e = monthCell(row[o.settle], ((u.st.dj || {}).a || {}).d || baseDate); if (e) u.settle = e; }

      /* 특수 상태 */
      const all = [u.ship].concat(...Object.values(u.st).map(s => [s.p, s.a])).filter(Boolean);
      if (/백쉽/.test(u.hoT || '') || all.some(c => c.c === 'back')) u.back = true;
      if (all.some(c => c.c === 'scrap') || /폐기/.test((u.settle || {}).t || '')) u.scrap = true;
      if (all.some(c => c.c === 'hold') || (u.settle && u.settle.c === 'hold')) u.hold = true;
      all.forEach(c => { if (c.c === 'err') issues.push({ sheet: name, row: u.r, msg: '수식 오류 「' + c.t + '」 → 빈칸 처리' }); });
      if (hoNum != null && !u.back) {
        const key = u.b + '#' + hoNum;
        if (seen[key]) issues.push({ sheet: name, row: u.r, msg: '같은 블록에 호기 #' + hoNum + ' 중복 (' + seen[key] + '행) — 뒤 행 우선' });
        seen[key] = u.r;
      }
      units.push(u);
    }
    return { name, recog, cols: Object.keys(cols.act).concat(cols.inParts.length ? ['in'] : []), units, issues };
  }

  function parseWorkbook(X, wb) {
    const first = wb.Sheets[wb.SheetNames.find(n => IN_SCOPE.includes(n)) || wb.SheetNames[0]];
    const r1 = X.utils.sheet_to_json(first, { header: 1, defval: '', raw: true })[0] || [];
    const baseDate = r1.map(serialToISO).find(Boolean) || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    const out = { baseDate, holidays: [], sheets: [], excluded: [], issues: [] };
    wb.SheetNames.forEach(n => {
      if (n === '휴일') {
        const rows = X.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: true });
        rows.forEach(r => r.forEach(v => { const d = serialToISO(v); if (d) out.holidays.push(d); }));
        return;
      }
      if (!IN_SCOPE.includes(n)) { out.excluded.push(n); return; }
      const sh = parseSheet(X, wb.Sheets[n], n, baseDate);
      if (sh.error) out.issues.push({ sheet: n, msg: sh.error });
      out.issues.push(...(sh.issues || [])); delete sh.issues;
      const pn = (sh.units.find(u => /^\d+$/.test(u.pn)) || {}).pn;
      sh.pn = pn || null;
      out.sheets.push(sh);
    });
    out.holidays = [...new Set(out.holidays)].sort();
    return out;
  }

  const api = { parseWorkbook, IN_SCOPE, STAGES, _cell: cell, _monthCell: monthCell };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.PJ = Object.assign(root.PJ || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this);
