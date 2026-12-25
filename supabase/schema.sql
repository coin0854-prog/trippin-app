create extension if not exists postgis;
create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  nickname text not null default '여행러',
  avatar_url text,
  primary_provider text not null default 'google'
    check (primary_provider in ('google', 'kakao', 'naver')),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, email, nickname, avatar_url, primary_provider)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'nickname', '여행러'),
    new.raw_user_meta_data->>'avatar_url',
    coalesce(new.raw_app_meta_data->>'provider', 'google')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  destination text not null default '도쿄',
  start_date date,
  end_date date,
  total_budget_krw integer not null default 1200000,
  base_currency text not null default 'JPY',
  exchange_rate numeric(10, 4) not null default 8.2400,
  created_at timestamptz not null default now()
);

create table public.trip_members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  display_name text not null,
  role text not null default 'editor' check (role in ('owner', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  unique (trip_id, user_id)
);

create table public.saved_places (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  place_name text not null,
  external_place_id text,
  category text not null default '관광지'
    check (category in ('관광지', '맛집', '카페/쇼핑', '숙소', '기타')),
  address text,
  rating numeric(2, 1),
  lat double precision not null,
  lng double precision not null,
  location geography(Point, 4326) generated always as (
    st_setsrid(st_makepoint(lng, lat), 4326)::geography
  ) stored,
  source_platform text not null default '직접 검색',
  source_url text,
  memo text default '',
  created_at timestamptz not null default now()
);

create index idx_saved_places_trip on public.saved_places (trip_id);
create index idx_saved_places_location on public.saved_places using gist (location);

create table public.itinerary_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  saved_place_id uuid not null references public.saved_places(id) on delete cascade,
  day_number integer not null check (day_number >= 1),
  sort_order integer not null default 0,
  visit_time time,
  memo text default '',
  created_at timestamptz not null default now()
);

create index idx_itinerary_trip_day on public.itinerary_items (trip_id, day_number, sort_order);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  itinerary_item_id uuid references public.itinerary_items(id) on delete set null,
  title text not null,
  category text not null default '식비'
    check (category in ('식비', '숙박', '교통', '입장권', '쇼핑', '기타')),
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'JPY',
  exchange_rate_snapshot numeric(10, 4) not null default 8.2400,
  amount_krw integer not null,
  paid_by_member_id uuid not null references public.trip_members(id) on delete restrict,
  spent_at timestamptz not null default now()
);

create index idx_expenses_trip on public.expenses (trip_id);

create table public.expense_splits (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  member_id uuid not null references public.trip_members(id) on delete cascade,
  share_amount_krw integer not null,
  primary key (expense_id, member_id)
);

alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.saved_places enable row level security;
alter table public.itinerary_items enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;

create or replace function public.is_trip_member(p_trip_id uuid)
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.trips t where t.id = p_trip_id and t.owner_id = auth.uid()
  ) or exists (
    select 1 from public.trip_members tm where tm.trip_id = p_trip_id and tm.user_id = auth.uid()
  );
$$;

create policy "본인 프로필 조회/수정" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "여행 멤버만 trips 접근" on public.trips
  for all using (public.is_trip_member(id)) with check (owner_id = auth.uid());
create policy "여행 멤버만 trip_members 접근" on public.trip_members
  for all using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
create policy "여행 멤버만 saved_places 접근" on public.saved_places
  for all using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
create policy "여행 멤버만 itinerary_items 접근" on public.itinerary_items
  for all using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
create policy "여행 멤버만 expenses 접근" on public.expenses
  for all using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
create policy "여행 멤버만 expense_splits 접근" on public.expense_splits
  for all using (
    exists (select 1 from public.expenses e where e.id = expense_id and public.is_trip_member(e.trip_id))
  ) with check (
    exists (select 1 from public.expenses e where e.id = expense_id and public.is_trip_member(e.trip_id))
  );
