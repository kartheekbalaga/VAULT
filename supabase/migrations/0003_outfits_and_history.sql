-- ============================================================================
-- Migration 0003: Part 3A — Outfits, Safe Outfit Items, Feedback & History
-- Phase 3A (VAULT)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Saved Outfits (Strictly scoped by profile_id)
-- ----------------------------------------------------------------------------
create table if not exists public.outfits (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  name text not null
    check (char_length(trim(name)) between 1 and 120),
  occasion text
    check (occasion is null or char_length(trim(occasion)) <= 60),
  mood text
    check (mood is null or char_length(trim(mood)) <= 60),
  notes text
    check (notes is null or char_length(trim(notes)) <= 500),
  is_shared boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists outfits_profile_created_idx
  on public.outfits(profile_id, created_at desc);

drop trigger if exists outfits_set_updated_at on public.outfits;
create trigger outfits_set_updated_at
  before update on public.outfits
  for each row execute function public.set_updated_at();

alter table public.outfits enable row level security;
alter table public.outfits force row level security;

drop policy if exists outfits_select_own on public.outfits;
create policy outfits_select_own
  on public.outfits for select
  using (public.owns_profile(profile_id));

drop policy if exists outfits_insert_own on public.outfits;
create policy outfits_insert_own
  on public.outfits for insert
  with check (public.owns_profile(profile_id));

drop policy if exists outfits_update_own on public.outfits;
create policy outfits_update_own
  on public.outfits for update
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

drop policy if exists outfits_delete_own on public.outfits;
create policy outfits_delete_own
  on public.outfits for delete
  using (public.owns_profile(profile_id));

-- ----------------------------------------------------------------------------
-- 2. Outfit Items (Safe Item References: ON DELETE SET NULL + Snapshot Rule)
-- Deleting a wardrobe_items row NEVER deletes or corrupts the outfit slot.
-- ----------------------------------------------------------------------------
create table if not exists public.outfit_items (
  id uuid primary key default gen_random_uuid(),
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  wardrobe_item_id uuid references public.wardrobe_items(id) on delete set null,
  slot text not null
    check (slot in ('top', 'bottom', 'footwear', 'outerwear', 'accessory', 'bag', 'belt', 'other')),
  sort_order integer not null default 0,
  is_missing boolean not null default false,
  item_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint outfit_items_missing_integrity check (wardrobe_item_id is not null or is_missing = true)
);

create index if not exists outfit_items_outfit_sort_idx
  on public.outfit_items(outfit_id, sort_order asc, created_at asc);

create index if not exists outfit_items_profile_idx
  on public.outfit_items(profile_id);

create index if not exists outfit_items_wardrobe_item_idx
  on public.outfit_items(wardrobe_item_id);

create or replace function public.validate_outfit_item_ownership()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.outfits o
    where o.id = new.outfit_id
      and o.profile_id = new.profile_id
  ) then
    raise exception 'outfit_items.profile_id % must match parent outfits.profile_id', new.profile_id;
  end if;

  if new.wardrobe_item_id is not null then
    if not exists (
      select 1 from public.wardrobe_items wi
      where wi.id = new.wardrobe_item_id
        and wi.profile_id = new.profile_id
    ) then
      raise exception 'wardrobe_item_id % must belong to profile_id %', new.wardrobe_item_id, new.profile_id;
    end if;
    new.is_missing := false;
  else
    new.is_missing := true;
  end if;

  return new;
end;
$$;

drop trigger if exists outfit_items_validate_ownership on public.outfit_items;
create trigger outfit_items_validate_ownership
  before insert or update on public.outfit_items
  for each row execute function public.validate_outfit_item_ownership();

-- DB-level guarantee: deleting a wardrobe item preserves slot snapshot & marks missing
create or replace function public.preserve_outfit_slot_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.outfit_items
  set
    item_snapshot = jsonb_build_object(
      'name', old.name,
      'primary_color', old.primary_color,
      'secondary_color', old.secondary_color,
      'style', old.style,
      'pattern', old.pattern
    ),
    is_missing = true
  where wardrobe_item_id = old.id;
  return old;
end;
$$;

drop trigger if exists wardrobe_items_preserve_outfit_slots on public.wardrobe_items;
create trigger wardrobe_items_preserve_outfit_slots
  before delete on public.wardrobe_items
  for each row execute function public.preserve_outfit_slot_snapshot();

alter table public.outfit_items enable row level security;
alter table public.outfit_items force row level security;

drop policy if exists outfit_items_select_own on public.outfit_items;
create policy outfit_items_select_own
  on public.outfit_items for select
  using (public.owns_profile(profile_id));

drop policy if exists outfit_items_insert_own on public.outfit_items;
create policy outfit_items_insert_own
  on public.outfit_items for insert
  with check (public.owns_profile(profile_id));

drop policy if exists outfit_items_update_own on public.outfit_items;
create policy outfit_items_update_own
  on public.outfit_items for update
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

drop policy if exists outfit_items_delete_own on public.outfit_items;
create policy outfit_items_delete_own
  on public.outfit_items for delete
  using (public.owns_profile(profile_id));

-- ----------------------------------------------------------------------------
-- 3. Recommendation Feedback (Like / Reject storage only; no learning yet)
-- ----------------------------------------------------------------------------
create table if not exists public.recommendation_feedback (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  occasion text,
  mood text,
  feedback_type text not null check (feedback_type in ('like', 'reject')),
  reason text check (reason is null or char_length(trim(reason)) <= 300),
  outfit_snapshot jsonb not null default '{}'::jsonb,
  item_ids uuid[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists recommendation_feedback_profile_idx
  on public.recommendation_feedback(profile_id, created_at desc);

alter table public.recommendation_feedback enable row level security;
alter table public.recommendation_feedback force row level security;

drop policy if exists recommendation_feedback_select_own on public.recommendation_feedback;
create policy recommendation_feedback_select_own
  on public.recommendation_feedback for select
  using (public.owns_profile(profile_id));

drop policy if exists recommendation_feedback_insert_own on public.recommendation_feedback;
create policy recommendation_feedback_insert_own
  on public.recommendation_feedback for insert
  with check (public.owns_profile(profile_id));

drop policy if exists recommendation_feedback_update_own on public.recommendation_feedback;
create policy recommendation_feedback_update_own
  on public.recommendation_feedback for update
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

drop policy if exists recommendation_feedback_delete_own on public.recommendation_feedback;
create policy recommendation_feedback_delete_own
  on public.recommendation_feedback for delete
  using (public.owns_profile(profile_id));

-- ----------------------------------------------------------------------------
-- 4. Outfit History (Worn dates for recently-worn penalty)
-- ----------------------------------------------------------------------------
create table if not exists public.outfit_history (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  outfit_id uuid references public.outfits(id) on delete set null,
  outfit_name text not null
    check (char_length(trim(outfit_name)) between 1 and 120),
  item_ids uuid[] not null default '{}',
  worn_date date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists outfit_history_profile_date_idx
  on public.outfit_history(profile_id, worn_date desc);

alter table public.outfit_history enable row level security;
alter table public.outfit_history force row level security;

drop policy if exists outfit_history_select_own on public.outfit_history;
create policy outfit_history_select_own
  on public.outfit_history for select
  using (public.owns_profile(profile_id));

drop policy if exists outfit_history_insert_own on public.outfit_history;
create policy outfit_history_insert_own
  on public.outfit_history for insert
  with check (public.owns_profile(profile_id));

drop policy if exists outfit_history_update_own on public.outfit_history;
create policy outfit_history_update_own
  on public.outfit_history for update
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

drop policy if exists outfit_history_delete_own on public.outfit_history;
create policy outfit_history_delete_own
  on public.outfit_history for delete
  using (public.owns_profile(profile_id));
