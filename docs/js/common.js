/* TC TECH 고소차 프레임 통합 관리 — 공통 (Supabase 연결 · 로그인 확인)
   여기 있는 키는 공개용(publishable) 키입니다. 자료는 로그인 + RLS 로 잠겨 있어 이 키만으로는 볼 수 없습니다. */
(function () {
  'use strict';
  const SUPABASE_URL = 'https://vrbfwzstaryemxpuenit.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_ZvkeKhdLbizdIPRiEgXrtg_dkJ6fGkz';

  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'tctech-awp-auth' }
  });

  /* 로그인 + 권한 확인. 관리자 = {user, profile} · 조회 계정 = {user, profile, viewer:true} (TCA.readOnly = true)
     권한 없음 = {denied:true} · 로그인 안 함 = null. 저장 · 올리기는 DB(RLS · save_doc)가 관리자만 허용한다 */
  async function currentAdmin() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return null;
    const { data: profile, error } = await sb.from('profiles').select('name,role').eq('id', session.user.id).maybeSingle();
    if (!error && profile && profile.role === 'viewer') {
      window.TCA.readOnly = true; document.documentElement.classList.add('ro');
      return { user: session.user, profile, viewer: true };
    }
    if (error || !profile || profile.role !== 'admin') return { user: session.user, profile: profile || null, denied: true };
    return { user: session.user, profile };
  }

  window.TCA = { sb, currentAdmin, url: SUPABASE_URL, readOnly: false };
})();
