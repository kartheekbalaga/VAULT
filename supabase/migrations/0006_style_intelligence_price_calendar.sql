-- ============================================================================
-- Migration 0006: Part 5A — Purchase Price, Style Intelligence & Outfit Calendar
-- Phase 5A (VAULT)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Optional Purchase Price on wardrobe_items (for Cost-per-Wear Analytics)
-- ----------------------------------------------------------------------------
alter table public.wardrobe_items
  add column if not exists purchase_price numeric(10,2)
  check (purchase_price is null or purchase_price >= 0);

-- ----------------------------------------------------------------------------
-- 2. Personal Style Intelligence (Per-profile learned weights & full user control)
-- ----------------------------------------------------------------------------
create table if not exists public.style_preferences (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  learning_enabled boolean not null default true,
  influence_weight numeric(3,2) not null default 0.70
    check (influence_weight >= 0.00 and influence_weight <= 1.50),
  color_weights jsonb not null default '{}'::jsonb,
  style_weights jsonb not null default '{}'::jsonb,
  item_weights jsonb not null default '{}'::jsonb,
  accessory_weights jsonb not null default '{}'::jsonb,
  combination_pairs jsonb not null default '[]'::jsonb,
  comfort_bias text not null default 'balanced'
    check (comfort_bias in ('comfort', 'balanced', 'appearance')),
  last_computed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists style_preferences_set_updated_at on public.style_preferences;
create trigger style_preferences_set_updated_at
  before update on public.style_preferences
  for each row execute function public.set_updated_at();

alter table public.style_preferences enable row level security;
alter table public.style_preferences force row level security;

drop policy if exists style_preferences_select_own on public.style_preferences;
create policy style_preferences_select_own
  on public.style_preferences for select
  using (public.owns_profile(profile_id));

drop policy if exists style_preferences_insert_own on public.style_preferences;
create policy style_preferences_insert_own
  on public.style_preferences for insert
  with check (public.owns_profile(profile_id));

drop policy if exists style_preferences_update_own on public.style_preferences;
create policy style_preferences_update_own
  on public.style_preferences for update
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

drop policy if exists style_preferences_delete_own on public.style_preferences;
create policy style_preferences_delete_own
  on public.style_preferences for delete
  using (public.owns_profile(profile_id));

-- ----------------------------------------------------------------------------
-- 3. Outfit Calendar (Future outfit planning per profile)
-- ----------------------------------------------------------------------------
create table if not exists public.outfit_calendar (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  planned_date date not null,
  outfit_id uuid references public.outfits(id) on delete set null,
  outfit_name text not null
    check (char_length(trim(outfit_name)) between 1 and 120),
  item_ids uuid[] not null default '{}',
  occasion text check (occasion is null or char_length(trim(occasion)) <= 60),
  notes text check (notes is null or char_length(trim(notes)) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists outfit_calendar_profile_date_idx
  on public.outfit_calendar(profile_id, planned_date asc);

drop trigger if exists outfit_calendar_set_updated_at on public.outfit_calendar;
create trigger outfit_calendar_set_updated_at
  before update on public.outfit_calendar
  for each row execute function public.set_updated_at();

alter table public.outfit_calendar enable row level security;
alter table public.outfit_calendar force row level security;

drop policy if exists outfit_calendar_select_own on public.outfit_calendar;
create policy outfit_calendar_select_own
  on public.outfit_calendar for select
  using (public.owns_profile(profile_id));

drop policy if exists outfit_calendar_insert_own on public.outfit_calendar;
create policy outfit_calendar_insert_own
  on public.outfit_calendar for insert
  with check (public.owns_profile(profile_id));

drop policy if exists outfit_calendar_update_own on public.outfit_calendar;
create policy outfit_calendar_update_own
  on public.outfit_calendar for update
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

drop policy if exists outfit_calendar_delete_own on public.outfit_calendar;
create policy outfit_calendar_delete_own
  on public.outfit_calendar for delete
  using (public.owns_profile(profile_id));
