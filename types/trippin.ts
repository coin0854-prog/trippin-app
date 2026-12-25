export type PlaceCategory = '관광지' | '맛집' | '카페/쇼핑' | '숙소' | '기타';
export type ExpenseCategory = '식비' | '숙박' | '교통' | '입장권' | '쇼핑' | '기타';

export interface Trip {
  id: string;
  owner_id: string;
  title: string;
  destination: string;
  start_date: string | null;
  end_date: string | null;
  total_budget_krw: number;
  base_currency: string;
  exchange_rate: number;
}

export interface TripMember {
  id: string;
  trip_id: string;
  user_id: string | null;
  display_name: string;
  role: 'owner' | 'editor' | 'viewer';
}

export interface SavedPlace {
  id: string;
  trip_id: string;
  created_by: string;
  place_name: string;
  external_place_id: string | null;
  category: PlaceCategory;
  address: string | null;
  rating: number | null;
  lat: number;
  lng: number;
  source_platform: string;
  source_url: string | null;
  memo: string;
}

export interface ItineraryItem {
  id: string;
  trip_id: string;
  saved_place_id: string;
  day_number: number;
  sort_order: number;
  visit_time: string | null;
  memo: string;
  saved_places?: SavedPlace;
}

export interface ExpenseSplit {
  expense_id: string;
  member_id: string;
  share_amount_krw: number;
}

export interface Expense {
  id: string;
  trip_id: string;
  itinerary_item_id: string | null;
  title: string;
  category: ExpenseCategory;
  amount: number;
  currency: string;
  exchange_rate_snapshot: number;
  amount_krw: number;
  paid_by_member_id: string;
  spent_at: string;
  expense_splits?: ExpenseSplit[];
}

export interface SettlementTransfer {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amountKrw: number;
}
