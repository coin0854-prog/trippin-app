'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import type {
  Expense,
  ExpenseCategory,
  ItineraryItem,
  SavedPlace,
  SettlementTransfer,
  Trip,
  TripMember,
} from '@/types/trippin';

export function useTripPlanner(tripId: string) {
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  );

  const [trip, setTrip] = useState<Trip | null>(null);
  const [members, setMembers] = useState<TripMember[]>([]);
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>([]);
  const [itinerary, setItinerary] = useState<ItineraryItem[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    if (!tripId) { setLoading(false); return; }
    setError(null);
    try {
      const [tripRes, membersRes, placesRes, itinRes, expRes] = await Promise.all([
        supabase.from('trips').select('*').eq('id', tripId).single(),
        supabase.from('trip_members').select('*').eq('trip_id', tripId).order('created_at'),
        supabase.from('saved_places').select('*').eq('trip_id', tripId).order('created_at', { ascending: false }),
        supabase.from('itinerary_items').select('*, saved_places(*)').eq('trip_id', tripId).order('day_number').order('sort_order'),
        supabase.from('expenses').select('*, expense_splits(*)').eq('trip_id', tripId).order('spent_at', { ascending: false }),
      ]);
      if (tripRes.error) throw tripRes.error;
      setTrip(tripRes.data as Trip);
      setMembers((membersRes.data as TripMember[]) ?? []);
      setSavedPlaces((placesRes.data as SavedPlace[]) ?? []);
      setItinerary((itinRes.data as ItineraryItem[]) ?? []);
      setExpenses((expRes.data as Expense[]) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : '데이터 로드 실패');
    } finally {
      setLoading(false);
    }
  }, [supabase, tripId]);

  useEffect(() => {
    fetchAll();
    if (!tripId) return;
    const channel = supabase
      .channel(`trip-sync:${tripId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'saved_places', filter: `trip_id=eq.${tripId}` }, () => fetchAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'itinerary_items', filter: `trip_id=eq.${tripId}` }, () => fetchAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses', filter: `trip_id=eq.${tripId}` }, () => fetchAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expense_splits' }, () => fetchAll())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [supabase, tripId, fetchAll]);

  const addItineraryItem = useCallback(async (params: { savedPlaceId: string; dayNumber: number; visitTime?: string; memo?: string }) => {
    const dayItems = itinerary.filter((i) => i.day_number === params.dayNumber);
    const nextOrder = dayItems.length > 0 ? Math.max(...dayItems.map((i) => i.sort_order)) + 1 : 0;
    const { error: insertErr } = await supabase.from('itinerary_items').insert({
      trip_id: tripId,
      saved_place_id: params.savedPlaceId,
      day_number: params.dayNumber,
      sort_order: nextOrder,
      visit_time: params.visitTime ?? '10:00',
      memo: params.memo ?? '',
    });
    if (insertErr) throw insertErr;
    await fetchAll();
  }, [supabase, tripId, itinerary, fetchAll]);

  const deleteItineraryItem = useCallback(async (itemId: string) => {
    const { error: delErr } = await supabase.from('itinerary_items').delete().eq('id', itemId);
    if (delErr) throw delErr;
    await fetchAll();
  }, [supabase, fetchAll]);

  const addExpense = useCallback(async (params: {
    title: string; category: ExpenseCategory; amount: number; currency: string; paidByMemberId: string; splitMemberIds: string[]; itineraryItemId?: string | null;
  }) => {
    const rate = params.currency === 'KRW' ? 1 : Number(trip?.exchange_rate ?? 8.24);
    const amountKrw = Math.round(params.amount * rate);
    const targetMembers = params.splitMemberIds.length > 0 ? params.splitMemberIds : [params.paidByMemberId];
    const { data: created, error: expErr } = await supabase
      .from('expenses')
      .insert({
        trip_id: tripId, itinerary_item_id: params.itineraryItemId ?? null, title: params.title, category: params.category,
        amount: params.amount, currency: params.currency, exchange_rate_snapshot: rate, amount_krw: amountKrw, paid_by_member_id: params.paidByMemberId,
      })
      .select('id')
      .single();
    if (expErr || !created) throw expErr ?? new Error('지출 저장 실패');
    const baseShare = Math.floor(amountKrw / targetMembers.length);
    const remainder = amountKrw - baseShare * targetMembers.length;
    await supabase.from('expense_splits').insert(
      targetMembers.map((memberId, idx) => ({ expense_id: created.id, member_id: memberId, share_amount_krw: baseShare + (idx === 0 ? remainder : 0) }))
    );
    await fetchAll();
  }, [supabase, tripId, trip?.exchange_rate, fetchAll]);

  const budgetSummary = useMemo(() => {
    const totalSpentKrw = expenses.reduce((sum, e) => sum + e.amount_krw, 0);
    const totalBudgetKrw = trip?.total_budget_krw ?? 0;
    const paidMap = new Map<string, number>();
    const owedMap = new Map<string, number>();
    members.forEach((m) => { paidMap.set(m.id, 0); owedMap.set(m.id, 0); });
    expenses.forEach((e) => {
      paidMap.set(e.paid_by_member_id, (paidMap.get(e.paid_by_member_id) ?? 0) + e.amount_krw);
      (e.expense_splits ?? []).forEach((s) => owedMap.set(s.member_id, (owedMap.get(s.member_id) ?? 0) + s.share_amount_krw));
    });
    const memberBalances = members.map((m) => ({
      memberId: m.id, name: m.display_name, paidKrw: paidMap.get(m.id) ?? 0, owedKrw: owedMap.get(m.id) ?? 0, netKrw: (paidMap.get(m.id) ?? 0) - (owedMap.get(m.id) ?? 0),
    }));
    const debtors = memberBalances.filter((b) => b.netKrw < -10).map((b) => ({ id: b.memberId, name: b.name, amt: -b.netKrw }));
    const creditors = memberBalances.filter((b) => b.netKrw > 10).map((b) => ({ id: b.memberId, name: b.name, amt: b.netKrw }));
    const transfers: SettlementTransfer[] = [];
    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
      const amount = Math.min(debtors[i].amt, creditors[j].amt);
      if (amount >= 10) transfers.push({ fromMemberId: debtors[i].id, fromName: debtors[i].name, toMemberId: creditors[j].id, toName: creditors[j].name, amountKrw: Math.round(amount) });
      debtors[i].amt -= amount; creditors[j].amt -= amount;
      if (debtors[i].amt < 10) i++; if (creditors[j].amt < 10) j++;
    }
    return { totalSpentKrw, totalBudgetKrw, remainingKrw: totalBudgetKrw - totalSpentKrw, memberBalances, transfers };
  }, [expenses, members, trip?.total_budget_krw]);

  return { trip, members, savedPlaces, itinerary, expenses, budgetSummary, loading, error, refetch: fetchAll, addItineraryItem, deleteItineraryItem, addExpense };
}
