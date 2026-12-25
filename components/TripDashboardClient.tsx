'use client';

import { useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { useTripPlanner } from '@/hooks/useTripPlanner';
import SnsPlaceAnalyzer from '@/components/SnsPlaceAnalyzer';

export default function TripDashboardClient({ tripId, userEmail }: { tripId: string; userEmail: string }) {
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

  const handleLogout = async () => {
    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
    await supabase.auth.signOut();
    window.location.href = '/login';
  };

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">여행 데이터 불러오는 중...</div>;
  }

  const dayItems = itinerary.filter((i) => i.day_number === activeDay);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3">
        <div>
          <h1 className="text-base font-bold text-slate-900">TripPin · {trip?.title ?? '내 여행'}</h1>
          <p className="text-xs text-slate-500">{userEmail}</p>
        </div>
        <button type="button" onClick={handleLogout} className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200">
          로그아웃
        </button>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 p-6 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-5">
          <SnsPlaceAnalyzer tripId={tripId} />
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-slate-900">저장된 지도 핀 ({savedPlaces.length})</h2>
            <div className="space-y-2">
              {savedPlaces.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900">{p.place_name}</p>
                    <p className="text-[11px] text-slate-500">{p.category} · {p.source_platform}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addItineraryItem({ savedPlaceId: p.id, dayNumber: activeDay })}
                    className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    + Day {activeDay}
                  </button>
                </div>
              ))}
              {savedPlaces.length === 0 && <p className="text-xs text-slate-400">SNS 링크를 분석해 첫 핀을 저장해 보세요.</p>}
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
                    className={`rounded-lg px-3 py-1 text-xs font-bold ${activeDay === d ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`}
                  >
                    Day {d}
                  </button>
                ))}
              </div>
              <span className="text-xs font-semibold text-blue-700">
                총 지출 ₩{budgetSummary.totalSpentKrw.toLocaleString('ko-KR')} / 예산 ₩{budgetSummary.totalBudgetKrw.toLocaleString('ko-KR')}
              </span>
            </div>

            <div className="space-y-2">
              {dayItems.map((item, idx) => (
                <div key={item.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900">{idx + 1}. {item.saved_places?.place_name}</p>
                    <p className="text-[11px] text-slate-500">{item.visit_time ?? '10:00'} · {item.memo || item.saved_places?.address}</p>
                  </div>
                  <button type="button" onClick={() => deleteItineraryItem(item.id)} className="text-xs text-rose-600 hover:underline">
                    삭제
                  </button>
                </div>
              ))}
              {dayItems.length === 0 && <p className="py-6 text-center text-xs text-slate-400">Day {activeDay} 일정이 비어 있습니다.</p>}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
