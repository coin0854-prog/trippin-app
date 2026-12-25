export const dynamic = 'force-dynamic';

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import TripDashboardClient from '@/components/TripDashboardClient';

export default async function HomePage() {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return <TripDashboardClient tripId="" userEmail="" />;
  }

  const { data: existingTrips } = await supabase
    .from('trips')
    .select('id')
    .order('created_at', { ascending: false })
    .limit(1);

  let activeTripId = existingTrips?.[0]?.id as string | undefined;

  if (!activeTripId) {
    const { data: createdTrip } = await supabase
      .from('trips')
      .insert({
        owner_id: user.id,
        title: '도쿄 3일 자유여행',
        destination: '도쿄',
        total_budget_krw: 1200000,
        base_currency: 'JPY',
        exchange_rate: 8.24,
      })
      .select('id')
      .single();

    if (createdTrip?.id) {
      activeTripId = createdTrip.id;
      await supabase.from('trip_members').insert({
        trip_id: activeTripId,
        user_id: user.id,
        display_name: (user.user_metadata?.name as string) || '나',
        role: 'owner',
      });
    }
  }

  return <TripDashboardClient tripId={activeTripId ?? ''} userEmail={user.email ?? ''} />;
}
