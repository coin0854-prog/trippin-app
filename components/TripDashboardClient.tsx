'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@supabase/ssr';
import { useTripPlanner } from '@/hooks/useTripPlanner';
import SnsPlaceAnalyzer from '@/components/SnsPlaceAnalyzer';

const SAMPLE_PLACES = [
  { id: 's1', place_name: '시부야 스카이', category: '관광지', source_platform: '인스타그램', address: '도쿄도 시부야구 시부야 2-24-12' },
  { id: 's2', place_name: '츠키지 장외시장', category: '맛집', source_platform: '네이버 블로그', address: '도쿄도 주오구 츠키지 4-16-2' },
  { id: 's3', place_name: '센소지', category: '관광지', source_platform: '유튜브', address: '도쿄도 다이토구 아사쿠사 2-3-1' },
];

export default function TripDashboardClient({
  tripId,
  userEmail,
}: {
  tripId: string;
  userEmail: string;
}) {
  const router = useRouter();
  const isLoggedIn = Boolean(userEmail);
  const {
    trip,
    savedPlaces,
    itinerary,
    budgetSummary,
    loading,
    addItineraryItem,
    deleteItineraryItem,
  } = useTripPlanner(tripId);

  const [activeDay, setActiveDay] = useState(1);
  const [loginNotice, setLoginNotice] = useState(false);

  const requireLogin = () => {
    setLoginNotice(true);
  };

  const handleLogout = async () => {
    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  if (isLoggedIn && loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        여행 데이터 불러오는 중...
      </div>
    );
  }

  const dayItems = itinerary.filter((i) => i.day_number === activeDay);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3">
        <div>
          <h1 className="text-base font-bold text-slate-900">
            TripPin · {trip?.title ?? '도쿄 3일 자유여행 (미리보기)'}
          </h1>
          <p className="text-xs text-slate-500">
            {isLoggedIn ? userEmail : '비로그인 둘러보기 모드 · 저장하려면 로그인하세요'}
          </p>
        </div>

        {isLoggedIn ? (
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          >
            로그아웃
          </button>
        ) : (
          <Link
            href="/login"
            className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            로그인
          </Link>
        )}
      </header>

      {loginNotice && !isLoggedIn && (
        <div className="mx-auto mt-4 flex max-w-6xl items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
          <span>일정 저장, SNS 링크 분석, 가계부 기록은 로그인 후 이용할 수 있습니다.</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => router.push('/login')}
              className="rounded-lg bg-blue-600 px-3 py-1 font-semibold text-white hover:bg-blue-700"
            >
              로그인하러 가기
            </button>
            <button
              type="button"
              onClick={() => setLoginNotice(false)}
              className="px-2 py-1 text-slate-500 hover:text-slate-800"
            >
              닫기
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 p-6 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-5">
          {isLoggedIn ? (
            <SnsPlaceAnalyzer tripId={tripId} />
          ) : (
            <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900">SNS 링크 · 캡처 자동 장소 추출</h2>
              <p className="text-xs text-slate-500">
                인스타그램·유튜브·블로그 링크를 넣으면 AI가 장소를 추출해 지도에 핀으로 저장합니다.
              </p>
              <button
                type="button"
                onClick={requireLogin}
                className="w-full rounded-xl bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                로그인하고 SNS 링크 분석하기
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-slate-900">
              {isLoggedIn ? `저장된 지도 핀 (${savedPlaces.length})` : '추천 도쿄 스팟 (미리보기)'}
            </h2>
            <div className="space-y-2">
              {(isLoggedIn ? savedPlaces : SAMPLE_PLACES).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-900">{p.place_name}</p>
                    <p className="text-[11px] text-slate-500">
                      {p.category} · {p.source_platform}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      isLoggedIn
                        ? addItineraryItem({ savedPlaceId: p.id, dayNumber: activeDay })
                        : requireLogin()
                    }
                    className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                  >
                    + Day {activeDay}
                  </button>
                </div>
              ))}
              {isLoggedIn && savedPlaces.length === 0 && (
                <p className="text-xs text-slate-400">SNS 링크를 분석해 첫 핀을 저장해 보세요.</p>
              )}
            </div>
          </div>
        </section>

        <section className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex gap-1.5">
                {[1, 2, 3].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setActiveDay(d)}
                    className={`rounded-lg px-3 py-1 text-xs font-bold ${
                      activeDay === d ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    Day {d}
                  </button>
                ))}
              </div>
              <span className="text-xs font-semibold text-blue-700">
                총 지출 ₩{budgetSummary.totalSpentKrw.toLocaleString('ko-KR')} / 예산 ₩
                {(budgetSummary.totalBudgetKrw || 1200000).toLocaleString('ko-KR')}
              </span>
            </div>

            <div className="space-y-2">
              {isLoggedIn ? (
                dayItems.length > 0 ? (
                  dayItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 p-3"
                    >
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          {idx + 1}. {item.saved_places?.place_name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.visit_time ?? '10:00'} · {item.memo || item.saved_places?.address}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteItineraryItem(item.id)}
                        className="text-xs text-rose-600 hover:underline"
                      >
                        삭제
                      </button>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-xs text-slate-400">
                    Day {activeDay} 일정이 비어 있습니다.
                  </p>
                )
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 py-8 text-center">
                  <p className="text-xs font-semibold text-slate-700">
                    로그인하면 나만의 Day {activeDay} 일정과 가계부를 저장할 수 있습니다.
                  </p>
                  <button
                    type="button"
                    onClick={requireLogin}
                    className="mt-3 rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    소셜 로그인으로 시작하기
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
