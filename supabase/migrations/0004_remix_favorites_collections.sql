-- ============================================================================
-- Migration 0004: Part 3B — Outfit Variations, Favorites, Collections & RLS
-- Phase 3B (VAULT)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Outfit Variations (Tracks Remix parent-child lineage without mutating parent)
-- ----------------------------------------------------------------------------
create table if not exists public.outfit_variations (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  parent_outfit_id uuid references public.outfits(id) on delete set null,
  variation_outfit_id uuid not null unique references public.outfits(id) on delete cascade,
  change_summary text check (change_summary is null or char_length(trim(change_summary)) <= 300),
  created_at timestamptz not null default now()
);

create index if not exists outfit_variations_profile_parent_idx
  on public.outfit_variations(profile_id, parent_outfit_id);

create or replace function public.validate_outfit_variation_ownership()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.outfits o
    where o.id = new.variation_outfit_id
      and o.profile_id = new.profile_id
  ) then
    raise exception 'variation_outfit_id % must belong to profile_id %', new.variation_outfit_id, new.profile_id;
  end if;

  if new.parent_outfit_id is not null and not exists (
    select 1 from public.outfits o
    where o.id = new.parent_outfit_id
      and o.profile_id = new.profile_id
  ) then
    raise exception 'parent_outfit_id % must belong to profile_id %', new.parent_outfit_id, new.profile_id;
  end if;

  return new;
end;
$$;

drop trigger if exists outfit_variations_validate_ownership on public.outfit_variations;
create trigger outfit_variations_validate_ownership
  before insert or update on public.outfit_variations
  for each row execute function public.validate_outfit_variation_ownership();

alter table public.outfit_variations enable row level security;
alter table public.outfit_variations force row level security;

drop policy if exists outfit_variations_select_own on public.outfit_variations;
create policy outfit_variations_select_own
  on public.outfit_variations for select
  using (public.owns_profile(profile_id));

drop policy if exists outfit_variations_insert_own on public.outfit_variations;
create policy outfit_variations_insert_own
  on public.outfit_variations for insert
  with check (public.owns_profile(profile_id));

drop policy if exists outfit_variations_update_own on public.outfit_variations;
create policy outfit_variations_update_own
  on public.outfit_variations for update
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

drop policy if exists outfit_variations_delete_own on public.outfit_variations;
create policy outfit_variations_delete_own
  on public.outfit_variations for delete
  using (public.owns_profile(profile_id));

-- ----------------------------------------------------------------------------
-- 2. Database-Backed Favorites (Permanent across sessions & devices)
-- ----------------------------------------------------------------------------
create table if not exists public.favorites (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (profile_id, outfit_id)
);

create index if not exists favorites_profile_created_idx
  on public.favorites(profile_id, created_at desc);

create or replace function public.validate_favorite_ownership()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.outfits o
    where o.id = new.outfit_id
      and o.profile_id = new.profile_id
  ) then
    raise exception 'favorite outfit_id % must belong to profile_id %', new.outfit_id, new.profile_id;
  end if;
  return new;
end;
$$;

drop trigger if exists favorites_validate_ownership on public.favorites;
create trigger favorites_validate_ownership
  before insert or update on public.favorites
  for each row execute function public.validate_favorite_ownership();

alter table public.favorites enable row level security;
alter table public.favorites force row level security;

drop policy if exists favorites_select_own on public.favorites;
create policy favorites_select_own
  on public.favorites for select
  using (public.owns_profile(profile_id));

drop policy if exists favorites_insert_own on public.favorites;
create policy favorites_insert_own
  on public.favorites for insert
  with check (public.owns_profile(profile_id));

drop policy if exists favorites_update_own on public.favorites;
create policy favorites_update_own
  on public.favorites for update
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

drop policy if exists favorites_delete_own on public.favorites;
create policy favorites_delete_own
  on public.favorites for delete
  using (public.owns_profile(profile_id));

-- ----------------------------------------------------------------------------
-- 3. Collections & Collection Outfits Join Table
-- Deleting a collection deletes ONLY collection_outfits links, NOT outfits.
-- ----------------------------------------------------------------------------
create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  name text not null
    check (char_length(trim(name)) between 1 and 80),
  description text
    check (description is null or char_length(trim(description)) <= 240),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists collections_profile_name_unique_idx
  on public.collections(profile_id, lower(trim(name)));

create index if not exists collections_profile_idx
  on public.collections(profile_id, created_at desc);

drop trigger if exists collections_set_updated_at on public.collections;
create trigger collections_set_updated_at
  before update on public.collections
  for each row execute function public.set_updated_at();

alter table public.collections enable row level security;
alter table public.collections force row level security;

drop policy if exists collections_select_own on public.collections;
create policy collections_select_own
  on public.collections for select
  using (public.owns_profile(profile_id));

drop policy if exists collections_insert_own on public.collections;
create policy collections_insert_own
  on public.collections for insert
  with check (public.owns_profile(profile_id));

drop policy if exists collections_update_own on public.collections;
create policy collections_update_own
  on public.collections for update
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

drop policy if exists collections_delete_own on public.collections;
create policy collections_delete_own
  on public.collections for delete
  using (public.owns_profile(profile_id));

create table if not exists public.collection_outfits (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  collection_id uuid not null references public.collections(id) on delete cascade,
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (collection_id, outfit_id)
);

create index if not exists collection_outfits_collection_idx
  on public.collection_outfits(collection_id, sort_order asc, created_at asc);

create index if not exists collection_outfits_profile_idx
  on public.collection_outfits(profile_id);

create or replace function public.validate_collection_outfit_ownership()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.collections c
    where c.id = new.collection_id
      and c.profile_id = new.profile_id
  ) then
    raise exception 'collection_id % must belong to profile_id %', new.collection_id, new.profile_id;
  end if;

  if not exists (
    select 1 from public.outfits o
    where o.id = new.outfit_id
      and o.profile_id = new.profile_id
  ) then
    raise exception 'outfit_id % must belong to profile_id %', new.outfit_id, new.profile_id;
  end if;

  return new;
end;
$$;

drop trigger if exists collection_outfits_validate_ownership on public.collection_outfits;
create trigger collection_outfits_validate_ownership
  before insert or update on public.collection_outfits
  for each row execute function public.validate_collection_outfit_ownership();

alter table public.collection_outfits enable row level security;
alter table public.collection_outfits force row level security;

drop policy if exists collection_outfits_select_own on public.collection_outfits;
create policy collection_outfits_select_own
  on public.collection_outfits for select
  using (public.owns_profile(profile_id));

drop policy if exists collection_outfits_insert_own on public.collection_outfits;
create policy collection_outfits_insert_own
  on public.collection_outfits for insert
  with check (public.owns_profile(profile_id));

drop policy if exists collection_outfits_update_own on public.collection_outfits;
create policy collection_outfits_update_own
  on public.collection_outfits for update
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

drop policy if exists collection_outfits_delete_own on public.collection_outfits;
create policy collection_outfits_delete_own
  on public.collection_outfits for delete
  using (public.owns_profile(profile_id));
