'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createBrowserClient } from '@supabase/ssr';

export default function SocialLoginButtons() {
  const [loadingProvider, setLoadingProvider] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 브라우저 뒤로가기(bfcache)로 돌아왔을 때 버튼 멈춤 해제
  useEffect(() => {
    const resetLoading = () => setLoadingProvider(null);
    window.addEventListener('pageshow', resetLoading);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') setLoadingProvider(null);
    });
    return () => {
      window.removeEventListener('pageshow', resetLoading);
    };
  }, []);

  const handleSupabaseOAuth = async (provider: 'google' | 'kakao') => {
    setErrorMsg(null);
    setLoadingProvider(provider);
    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback?next=/` },
    });
    if (error) {
      setErrorMsg(`${provider === 'google' ? '구글' : '카카오'} 로그인 설정이 아직 완료되지 않았습니다.`);
      setLoadingProvider(null);
    }
  };

  const handleNaverLogin = () => {
    setErrorMsg(null);
    setLoadingProvider('naver');
    window.location.href = '/api/auth/naver';
  };

  return (
    <div className="w-full max-w-sm space-y-3">
      {errorMsg && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
          {errorMsg}
        </p>
      )}
      <button
        type="button"
        disabled={loadingProvider !== null}
        onClick={() => handleSupabaseOAuth('google')}
        className="w-full rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
      >
        {loadingProvider === 'google' ? '구글 연결 중...' : 'Google 계정으로 계속하기'}
      </button>
      <button
        type="button"
        disabled={loadingProvider !== null}
        onClick={() => handleSupabaseOAuth('kakao')}
        className="w-full rounded-xl bg-[#FEE500] py-2.5 text-sm font-semibold text-[#191919] hover:bg-[#f5dc00] disabled:opacity-50"
      >
        {loadingProvider === 'kakao' ? '카카오 연결 중...' : '카카오 계정으로 계속하기'}
      </button>
      <button
        type="button"
        disabled={loadingProvider !== null}
        onClick={handleNaverLogin}
        className="w-full rounded-xl bg-[#03C75A] py-2.5 text-sm font-semibold text-white hover:bg-[#02b350] disabled:opacity-50"
      >
        {loadingProvider === 'naver' ? '네이버 연결 중...' : '네이버 계정으로 계속하기'}
      </button>

      <div className="pt-2 text-center">
        <Link href="/" className="text-xs font-medium text-slate-500 underline hover:text-slate-800">
          로그인 없이 먼저 둘러보기
        </Link>
      </div>
    </div>
  );
}
