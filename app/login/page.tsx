export const dynamic = 'force-dynamic';

import SocialLoginButtons from '@/components/SocialLoginButtons';

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-slate-900">TripPin 로그인</h1>
          <p className="mt-1 text-sm text-slate-500">
            소셜 계정으로 로그인하고 앱·웹 여행 일정을 실시간으로 동기화하세요.
          </p>
        </div>
        <div className="flex justify-center">
          <SocialLoginButtons />
        </div>
      </div>
    </main>
  );
}
