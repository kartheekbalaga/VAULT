-- ============================================================================
-- VAULT — Consolidated Idempotent Production Sync Script
-- Safe to run on fresh OR partially-migrated Supabase databases (0001 -> 0006)
-- Includes missing FK indexes + PostgREST schema cache reload.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- SECTION 1: Foundation (Accounts & Family Profiles)
-- ----------------------------------------------------------------------------
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references auth.users(id) on delete cascade,
  household_name text not null default 'Family Vault'
    check (char_length(trim(household_name)) between 1 and 80),
  default_temp_unit text not null default 'C'
    check (default_temp_unit in ('C', 'F')),
  default_measurement_unit text not null default 'metric'
    check (default_measurement_unit in ('metric', 'imperial')),
  default_currency text not null default 'INR'
    check (default_currency in ('INR', 'USD', 'EUR', 'GBP')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  name text not null
    check (char_length(trim(name)) between 1 and 40),
  role text not null default 'member'
    check (role in ('admin', 'member', 'child')),
  is_child boolean not null default false,
  avatar_key text not null default 'silhouette-1',
  accent_color text not null default '#D4B88C',
  pin_hash text,
  allow_ai_image_gen boolean not null default true,
  allow_external_sharing boolean not null default false,
  temp_unit text check (temp_unit is null or temp_unit in ('C', 'F')),
  measurement_unit text check (measurement_unit is null or measurement_unit in ('metric', 'imperial')),
  currency text check (currency is null or currency in ('INR', 'USD', 'EUR', 'GBP')),
  is_shared_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_role_child_sync check ((role = 'child') = is_child)
);

alter table public.profiles add column if not exists is_child boolean not null default false;
alter table public.profiles add column if not exists allow_ai_image_gen boolean not null default true;
alter table public.profiles add column if not exists allow_external_sharing boolean not null default false;
alter table public.profiles add column if not exists temp_unit text;
alter table public.profiles add column if not exists measurement_unit text;
alter table public.profiles add column if not exists currency text;
alter table public.profiles add column if not exists is_shared_default boolean not null default false;

create index if not exists profiles_account_id_idx on public.profiles(account_id);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists accounts_set_updated_at on public.accounts;
create trigger accounts_set_updated_at
  before update on public.accounts for each row execute function public.set_updated_at();

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.accounts (owner_user_id) values (new.id)
  on conflict (owner_user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

alter table public.accounts enable row level security;
alter table public.accounts force row level security;
alter table public.profiles enable row level security;
alter table public.profiles force row level security;

drop policy if exists accounts_select_own on public.accounts;
create policy accounts_select_own on public.accounts for select using (owner_user_id = auth.uid());
drop policy if exists accounts_insert_own on public.accounts;
create policy accounts_insert_own on public.accounts for insert with check (owner_user_id = auth.uid());
drop policy if exists accounts_update_own on public.accounts;
create policy accounts_update_own on public.accounts for update using (owner_user_id = auth.uid()) with check (owner_user_id = auth.uid());
drop policy if exists accounts_delete_own on public.accounts;
create policy accounts_delete_own on public.accounts for delete using (owner_user_id = auth.uid());

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles for select using (
  exists (select 1 from public.accounts a where a.id = profiles.account_id and a.owner_user_id = auth.uid())
);
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles for insert with check (
  exists (select 1 from public.accounts a where a.id = profiles.account_id and a.owner_user_id = auth.uid())
);
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update
  using (exists (select 1 from public.accounts a where a.id = profiles.account_id and a.owner_user_id = auth.uid()))
  with check (exists (select 1 from public.accounts a where a.id = profiles.account_id and a.owner_user_id = auth.uid()));
drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_delete_own on public.profiles for delete using (
  exists (select 1 from public.accounts a where a.id = profiles.account_id and a.owner_user_id = auth.uid())
);

create or replace function public.owns_profile(target_profile_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    join public.accounts a on a.id = p.account_id
    where p.id = target_profile_id and a.owner_user_id = auth.uid()
  );
$$;

-- ----------------------------------------------------------------------------
-- SECTION 2: Digital Wardrobe, Taxonomy, Purchase Price & Storage
-- ----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null unique,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.subcategories (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  slug text not null,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (category_id, slug),
  unique (category_id, name)
);

create index if not exists subcategories_category_id_idx on public.subcategories(category_id);

alter table public.categories enable row level security;
alter table public.categories force row level security;
alter table public.subcategories enable row level security;
alter table public.subcategories force row level security;

drop policy if exists categories_select_authenticated on public.categories;
create policy categories_select_authenticated on public.categories for select using (auth.uid() is not null);
drop policy if exists subcategories_select_authenticated on public.subcategories;
create policy subcategories_select_authenticated on public.subcategories for select using (auth.uid() is not null);

insert into public.categories (slug, name, sort_order) values
  ('clothing', 'Clothing', 1),
  ('footwear', 'Footwear', 2),
  ('accessories', 'Accessories', 3),
  ('bags', 'Bags', 4),
  ('other-essentials', 'Other fashion essentials', 5)
on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

with cat as (select id, slug from public.categories),
seed(cat_slug, slug, name, sort_order) as (
  values
    ('clothing', 't-shirts', 'T-shirts', 1),
    ('clothing', 'shirts', 'Shirts', 2),
    ('clothing', 'jeans', 'Jeans', 3),
    ('clothing', 'trousers', 'Trousers', 4),
    ('clothing', 'shorts', 'Shorts', 5),
    ('clothing', 'dresses', 'Dresses', 6),
    ('clothing', 'jackets', 'Jackets', 7),
    ('clothing', 'hoodies', 'Hoodies', 8),
    ('clothing', 'traditional-clothing', 'Traditional clothing', 9),
    ('clothing', 'formal-wear', 'Formal wear', 10),
    ('footwear', 'sneakers', 'Sneakers', 1),
    ('footwear', 'formal-shoes', 'Formal shoes', 2),
    ('footwear', 'sandals', 'Sandals', 3),
    ('footwear', 'boots', 'Boots', 4),
    ('footwear', 'slippers', 'Slippers', 5),
    ('accessories', 'watches', 'Watches', 1),
    ('accessories', 'sunglasses', 'Sunglasses', 2),
    ('accessories', 'bracelets', 'Bracelets', 3),
    ('accessories', 'rings', 'Rings', 4),
    ('accessories', 'necklaces', 'Necklaces', 5),
    ('accessories', 'earrings', 'Earrings', 6),
    ('accessories', 'caps', 'Caps', 7),
    ('accessories', 'hats', 'Hats', 8),
    ('bags', 'backpacks', 'Backpacks', 1),
    ('bags', 'handbags', 'Handbags', 2),
    ('bags', 'sling-bags', 'Sling bags', 3),
    ('bags', 'travel-bags', 'Travel bags', 4),
    ('other-essentials', 'belts', 'Belts', 1),
    ('other-essentials', 'wallets', 'Wallets', 2),
    ('other-essentials', 'perfumes-and-personal-accessories', 'Perfumes and similar personal accessories', 3)
)
insert into public.subcategories (category_id, slug, name, sort_order)
select c.id, s.slug, s.name, s.sort_order from seed s join cat c on c.slug = s.cat_slug
on conflict (category_id, slug) do update set name = excluded.name, sort_order = excluded.sort_order;

create table if not exists public.wardrobe_items (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  category_id uuid not null references public.categories(id),
  subcategory_id uuid not null references public.subcategories(id),
  primary_color text not null check (char_length(trim(primary_color)) between 1 and 40),
  secondary_color text check (secondary_color is null or char_length(trim(secondary_color)) <= 40),
  style text not null default 'Casual' check (char_length(trim(style)) between 1 and 40),
  pattern text not null default 'Solid' check (char_length(trim(pattern)) between 1 and 40),
  occasions text[] not null default '{}',
  seasons text[] not null default '{}',
  material text check (material is null or char_length(trim(material)) <= 60),
  fit text check (fit is null or char_length(trim(fit)) <= 40),
  purchase_price numeric(10,2) check (purchase_price is null or purchase_price >= 0),
  status text not null default 'clean' check (status in ('clean', 'worn', 'laundry')),
  is_favorite boolean not null default false,
  is_shared boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Critical drift guard for databases upgraded from Phases 2-4
alter table public.wardrobe_items
  add column if not exists purchase_price numeric(10,2)
  check (purchase_price is null or purchase_price >= 0);

create index if not exists wardrobe_items_profile_active_idx on public.wardrobe_items(profile_id, archived_at, created_at desc);
create index if not exists wardrobe_items_profile_category_idx on public.wardrobe_items(profile_id, category_id);
create index if not exists wardrobe_items_profile_subcategory_idx on public.wardrobe_items(profile_id, subcategory_id);
create index if not exists wardrobe_items_profile_favorite_idx on public.wardrobe_items(profile_id, is_favorite);

create or replace function public.validate_wardrobe_item_subcategory()
returns trigger language plpgsql as $$
begin
  if not exists (
    select 1 from public.subcategories sc
    where sc.id = new.subcategory_id and sc.category_id = new.category_id
  ) then
    raise exception 'subcategory_id % does not belong to category_id %', new.subcategory_id, new.category_id;
  end if;
  return new;
end;
$$;

drop trigger if exists wardrobe_items_validate_subcategory on public.wardrobe_items;
create trigger wardrobe_items_validate_subcategory
  before insert or update on public.wardrobe_items for each row execute function public.validate_wardrobe_item_subcategory();

drop trigger if exists wardrobe_items_set_updated_at on public.wardrobe_items;
create trigger wardrobe_items_set_updated_at
  before update on public.wardrobe_items for each row execute function public.set_updated_at();

alter table public.wardrobe_items enable row level security;
alter table public.wardrobe_items force row level security;
drop policy if exists wardrobe_items_select_own on public.wardrobe_items;
create policy wardrobe_items_select_own on public.wardrobe_items for select using (public.owns_profile(profile_id));
drop policy if exists wardrobe_items_insert_own on public.wardrobe_items;
create policy wardrobe_items_insert_own on public.wardrobe_items for insert with check (public.owns_profile(profile_id));
drop policy if exists wardrobe_items_update_own on public.wardrobe_items;
create policy wardrobe_items_update_own on public.wardrobe_items for update using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
drop policy if exists wardrobe_items_delete_own on public.wardrobe_items;
create policy wardrobe_items_delete_own on public.wardrobe_items for delete using (public.owns_profile(profile_id));

create table if not exists public.item_photos (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.wardrobe_items(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null,
  thumbnail_path text not null,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  byte_size integer not null check (byte_size > 0 and byte_size <= 5242880),
  width integer,
  height integer,
  is_primary boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists item_photos_item_sort_idx on public.item_photos(item_id, sort_order asc, created_at asc);
create index if not exists item_photos_profile_idx on public.item_photos(profile_id);
create unique index if not exists item_photos_one_primary_idx on public.item_photos(item_id) where is_primary = true;

create or replace function public.validate_item_photo_ownership()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.wardrobe_items wi where wi.id = new.item_id and wi.profile_id = new.profile_id) then
    raise exception 'item_photos.profile_id % must match parent wardrobe_items.profile_id', new.profile_id;
  end if;
  return new;
end;
$$;

drop trigger if exists item_photos_validate_ownership on public.item_photos;
create trigger item_photos_validate_ownership
  before insert or update on public.item_photos for each row execute function public.validate_item_photo_ownership();

alter table public.item_photos enable row level security;
alter table public.item_photos force row level security;
drop policy if exists item_photos_select_own on public.item_photos;
create policy item_photos_select_own on public.item_photos for select using (public.owns_profile(profile_id));
drop policy if exists item_photos_insert_own on public.item_photos;
create policy item_photos_insert_own on public.item_photos for insert with check (public.owns_profile(profile_id));
drop policy if exists item_photos_update_own on public.item_photos;
create policy item_photos_update_own on public.item_photos for update using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
drop policy if exists item_photos_delete_own on public.item_photos;
create policy item_photos_delete_own on public.item_photos for delete using (public.owns_profile(profile_id));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wardrobe-photos', 'wardrobe-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create or replace function public.owns_storage_profile_path(object_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare first_segment text;
begin
  first_segment := (string_to_array(object_name, '/'))[1];
  if first_segment is null or first_segment !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return false;
  end if;
  return public.owns_profile(first_segment::uuid);
end;
$$;

drop policy if exists wardrobe_storage_select_own on storage.objects;
create policy wardrobe_storage_select_own on storage.objects for select using (bucket_id = 'wardrobe-photos' and public.owns_storage_profile_path(name));
drop policy if exists wardrobe_storage_insert_own on storage.objects;
create policy wardrobe_storage_insert_own on storage.objects for insert with check (bucket_id = 'wardrobe-photos' and public.owns_storage_profile_path(name));
drop policy if exists wardrobe_storage_update_own on storage.objects;
create policy wardrobe_storage_update_own on storage.objects for update using (bucket_id = 'wardrobe-photos' and public.owns_storage_profile_path(name)) with check (bucket_id = 'wardrobe-photos' and public.owns_storage_profile_path(name));
drop policy if exists wardrobe_storage_delete_own on storage.objects;
create policy wardrobe_storage_delete_own on storage.objects for delete using (bucket_id = 'wardrobe-photos' and public.owns_storage_profile_path(name));

-- ----------------------------------------------------------------------------
-- SECTION 3: Outfits, Safe Items, Variations, Favorites & Collections
-- ----------------------------------------------------------------------------
create table if not exists public.outfits (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  occasion text check (occasion is null or char_length(trim(occasion)) <= 60),
  mood text check (mood is null or char_length(trim(mood)) <= 60),
  notes text check (notes is null or char_length(trim(notes)) <= 500),
  is_shared boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists outfits_profile_created_idx on public.outfits(profile_id, created_at desc);

drop trigger if exists outfits_set_updated_at on public.outfits;
create trigger outfits_set_updated_at before update on public.outfits for each row execute function public.set_updated_at();

alter table public.outfits enable row level security;
alter table public.outfits force row level security;
drop policy if exists outfits_select_own on public.outfits;
create policy outfits_select_own on public.outfits for select using (public.owns_profile(profile_id));
drop policy if exists outfits_insert_own on public.outfits;
create policy outfits_insert_own on public.outfits for insert with check (public.owns_profile(profile_id));
drop policy if exists outfits_update_own on public.outfits;
create policy outfits_update_own on public.outfits for update using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
drop policy if exists outfits_delete_own on public.outfits;
create policy outfits_delete_own on public.outfits for delete using (public.owns_profile(profile_id));

create table if not exists public.outfit_items (
  id uuid primary key default gen_random_uuid(),
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  wardrobe_item_id uuid references public.wardrobe_items(id) on delete set null,
  slot text not null check (slot in ('top', 'bottom', 'footwear', 'outerwear', 'accessory', 'bag', 'belt', 'other')),
  sort_order integer not null default 0,
  is_missing boolean not null default false,
  item_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint outfit_items_missing_integrity check (wardrobe_item_id is not null or is_missing = true)
);

create index if not exists outfit_items_outfit_sort_idx on public.outfit_items(outfit_id, sort_order asc, created_at asc);
create index if not exists outfit_items_profile_idx on public.outfit_items(profile_id);
create index if not exists outfit_items_wardrobe_item_idx on public.outfit_items(wardrobe_item_id);

create or replace function public.validate_outfit_item_ownership()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.outfits o where o.id = new.outfit_id and o.profile_id = new.profile_id) then
    raise exception 'outfit_items.profile_id % must match parent outfits.profile_id', new.profile_id;
  end if;
  if new.wardrobe_item_id is not null then
    if not exists (select 1 from public.wardrobe_items wi where wi.id = new.wardrobe_item_id and wi.profile_id = new.profile_id) then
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
create trigger outfit_items_validate_ownership before insert or update on public.outfit_items for each row execute function public.validate_outfit_item_ownership();

create or replace function public.preserve_outfit_slot_snapshot()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.outfit_items
  set item_snapshot = jsonb_build_object('name', old.name, 'primary_color', old.primary_color, 'secondary_color', old.secondary_color, 'style', old.style, 'pattern', old.pattern),
      is_missing = true
  where wardrobe_item_id = old.id;
  return old;
end;
$$;

drop trigger if exists wardrobe_items_preserve_outfit_slots on public.wardrobe_items;
create trigger wardrobe_items_preserve_outfit_slots before delete on public.wardrobe_items for each row execute function public.preserve_outfit_slot_snapshot();

alter table public.outfit_items enable row level security;
alter table public.outfit_items force row level security;
drop policy if exists outfit_items_select_own on public.outfit_items;
create policy outfit_items_select_own on public.outfit_items for select using (public.owns_profile(profile_id));
drop policy if exists outfit_items_insert_own on public.outfit_items;
create policy outfit_items_insert_own on public.outfit_items for insert with check (public.owns_profile(profile_id));
drop policy if exists outfit_items_update_own on public.outfit_items;
create policy outfit_items_update_own on public.outfit_items for update using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
drop policy if exists outfit_items_delete_own on public.outfit_items;
create policy outfit_items_delete_own on public.outfit_items for delete using (public.owns_profile(profile_id));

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

create index if not exists recommendation_feedback_profile_idx on public.recommendation_feedback(profile_id, created_at desc);

alter table public.recommendation_feedback enable row level security;
alter table public.recommendation_feedback force row level security;
drop policy if exists recommendation_feedback_select_own on public.recommendation_feedback;
create policy recommendation_feedback_select_own on public.recommendation_feedback for select using (public.owns_profile(profile_id));
drop policy if exists recommendation_feedback_insert_own on public.recommendation_feedback;
create policy recommendation_feedback_insert_own on public.recommendation_feedback for insert with check (public.owns_profile(profile_id));
drop policy if exists recommendation_feedback_update_own on public.recommendation_feedback;
create policy recommendation_feedback_update_own on public.recommendation_feedback for update using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
drop policy if exists recommendation_feedback_delete_own on public.recommendation_feedback;
create policy recommendation_feedback_delete_own on public.recommendation_feedback for delete using (public.owns_profile(profile_id));

create table if not exists public.outfit_history (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  outfit_id uuid references public.outfits(id) on delete set null,
  outfit_name text not null check (char_length(trim(outfit_name)) between 1 and 120),
  item_ids uuid[] not null default '{}',
  worn_date date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists outfit_history_profile_date_idx on public.outfit_history(profile_id, worn_date desc);
create index if not exists outfit_history_outfit_idx on public.outfit_history(outfit_id);

alter table public.outfit_history enable row level security;
alter table public.outfit_history force row level security;
drop policy if exists outfit_history_select_own on public.outfit_history;
create policy outfit_history_select_own on public.outfit_history for select using (public.owns_profile(profile_id));
drop policy if exists outfit_history_insert_own on public.outfit_history;
create policy outfit_history_insert_own on public.outfit_history for insert with check (public.owns_profile(profile_id));
drop policy if exists outfit_history_update_own on public.outfit_history;
create policy outfit_history_update_own on public.outfit_history for update using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
drop policy if exists outfit_history_delete_own on public.outfit_history;
create policy outfit_history_delete_own on public.outfit_history for delete using (public.owns_profile(profile_id));

create table if not exists public.outfit_variations (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  parent_outfit_id uuid references public.outfits(id) on delete set null,
  variation_outfit_id uuid not null unique references public.outfits(id) on delete cascade,
  change_summary text check (change_summary is null or char_length(trim(change_summary)) <= 300),
  created_at timestamptz not null default now()
);

create index if not exists outfit_variations_profile_parent_idx on public.outfit_variations(profile_id, parent_outfit_id);

create or replace function public.validate_outfit_variation_ownership()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.outfits o where o.id = new.variation_outfit_id and o.profile_id = new.profile_id) then
    raise exception 'variation_outfit_id % must belong to profile_id %', new.variation_outfit_id, new.profile_id;
  end if;
  if new.parent_outfit_id is not null and not exists (select 1 from public.outfits o where o.id = new.parent_outfit_id and o.profile_id = new.profile_id) then
    raise exception 'parent_outfit_id % must belong to profile_id %', new.parent_outfit_id, new.profile_id;
  end if;
  return new;
end;
$$;

drop trigger if exists outfit_variations_validate_ownership on public.outfit_variations;
create trigger outfit_variations_validate_ownership before insert or update on public.outfit_variations for each row execute function public.validate_outfit_variation_ownership();

alter table public.outfit_variations enable row level security;
alter table public.outfit_variations force row level security;
drop policy if exists outfit_variations_select_own on public.outfit_variations;
create policy outfit_variations_select_own on public.outfit_variations for select using (public.owns_profile(profile_id));
drop policy if exists outfit_variations_insert_own on public.outfit_variations;
create policy outfit_variations_insert_own on public.outfit_variations for insert with check (public.owns_profile(profile_id));
drop policy if exists outfit_variations_update_own on public.outfit_variations;
create policy outfit_variations_update_own on public.outfit_variations for update using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
drop policy if exists outfit_variations_delete_own on public.outfit_variations;
create policy outfit_variations_delete_own on public.outfit_variations for delete using (public.owns_profile(profile_id));

create table if not exists public.favorites (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (profile_id, outfit_id)
);

create index if not exists favorites_profile_created_idx on public.favorites(profile_id, created_at desc);
create index if not exists favorites_outfit_idx on public.favorites(outfit_id);

create or replace function public.validate_favorite_ownership()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.outfits o where o.id = new.outfit_id and o.profile_id = new.profile_id) then
    raise exception 'favorite outfit_id % must belong to profile_id %', new.outfit_id, new.profile_id;
  end if;
  return new;
end;
$$;

drop trigger if exists favorites_validate_ownership on public.favorites;
create trigger favorites_validate_ownership before insert or update on public.favorites for each row execute function public.validate_favorite_ownership();

alter table public.favorites enable row level security;
alter table public.favorites force row level security;
drop policy if exists favorites_select_own on public.favorites;
create policy favorites_select_own on public.favorites for select using (public.owns_profile(profile_id));
drop policy if exists favorites_insert_own on public.favorites;
create policy favorites_insert_own on public.favorites for insert with check (public.owns_profile(profile_id));
drop policy if exists favorites_update_own on public.favorites;
create policy favorites_update_own on public.favorites for update using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
drop policy if exists favorites_delete_own on public.favorites;
create policy favorites_delete_own on public.favorites for delete using (public.owns_profile(profile_id));

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text check (description is null or char_length(trim(description)) <= 240),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists collections_profile_name_unique_idx on public.collections(profile_id, lower(trim(name)));
create index if not exists collections_profile_idx on public.collections(profile_id, created_at desc);

drop trigger if exists collections_set_updated_at on public.collections;
create trigger collections_set_updated_at before update on public.collections for each row execute function public.set_updated_at();

alter table public.collections enable row level security;
alter table public.collections force row level security;
drop policy if exists collections_select_own on public.collections;
create policy collections_select_own on public.collections for select using (public.owns_profile(profile_id));
drop policy if exists collections_insert_own on public.collections;
create policy collections_insert_own on public.collections for insert with check (public.owns_profile(profile_id));
drop policy if exists collections_update_own on public.collections;
create policy collections_update_own on public.collections for update using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
drop policy if exists collections_delete_own on public.collections;
create policy collections_delete_own on public.collections for delete using (public.owns_profile(profile_id));

create table if not exists public.collection_outfits (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  collection_id uuid not null references public.collections(id) on delete cascade,
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (collection_id, outfit_id)
);

create index if not exists collection_outfits_collection_idx on public.collection_outfits(collection_id, sort_order asc, created_at asc);
create index if not exists collection_outfits_profile_idx on public.collection_outfits(profile_id);
create index if not exists collection_outfits_outfit_idx on public.collection_outfits(outfit_id);

create or replace function public.validate_collection_outfit_ownership()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.collections c where c.id = new.collection_id and c.profile_id = new.profile_id) then
    raise exception 'collection_id % must belong to profile_id %', new.collection_id, new.profile_id;
  end if;
  if not exists (select 1 from public.outfits o where o.id = new.outfit_id and o.profile_id = new.profile_id) then
    raise exception 'outfit_id % must belong to profile_id %', new.outfit_id, new.profile_id;
  end if;
  return new;
end;
$$;

drop trigger if exists collection_outfits_validate_ownership on public.collection_outfits;
create trigger collection_outfits_validate_ownership before insert or update on public.collection_outfits for each row execute function public.validate_collection_outfit_ownership();

alter table public.collection_outfits enable row level security;
alter table public.collection_outfits force row level security;
drop policy if exists collection_outfits_select_own on public.collection_outfits;
create policy collection_outfits_select_own on public.collection_outfits for select using (public.owns_profile(profile_id));
drop policy if exists collection_outfits_insert_own on public.collection_outfits;
create policy collection_outfits_insert_own on public.collection_outfits for insert with check (public.owns_profile(profile_id));
drop policy if exists collection_outfits_update_own on public.collection_outfits;
create policy collection_outfits_update_own on public.collection_outfits for update using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
drop policy if exists collection_outfits_delete_own on public.collection_outfits;
create policy collection_outfits_delete_own on public.collection_outfits for delete using (public.owns_profile(profile_id));

-- ----------------------------------------------------------------------------
-- SECTION 4: Avatar Studio, Reference Photos, Image Jobs & Avatar Storage
-- ----------------------------------------------------------------------------
create table if not exists public.avatar_configs (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  hair_style text not null default 'classic-short' check (hair_style in ('classic-short', 'wavy-bob', 'long-layered', 'buzz', 'bun', 'curls')),
  hair_color text not null default '#1C1917',
  skin_tone text not null default '#D8A985',
  face_shape text not null default 'oval' check (face_shape in ('oval', 'round', 'square', 'heart')),
  expression text not null default 'confident' check (expression in ('confident', 'smiling', 'editorial', 'relaxed')),
  pose text not null default 'standing' check (pose in ('standing', 'editorial', 'walk')),
  height_cm numeric(5,1) default 172.0 check (height_cm is null or height_cm between 80.0 and 230.0),
  weight_kg numeric(5,1) default 68.0 check (weight_kg is null or weight_kg between 20.0 and 250.0),
  shoulder_width_cm numeric(5,1) check (shoulder_width_cm is null or shoulder_width_cm between 25.0 and 75.0),
  chest_cm numeric(5,1) check (chest_cm is null or chest_cm between 50.0 and 170.0),
  waist_cm numeric(5,1) check (waist_cm is null or waist_cm between 40.0 and 160.0),
  hip_cm numeric(5,1) check (hip_cm is null or hip_cm between 50.0 and 180.0),
  body_build text not null default 'balanced' check (body_build in ('slim', 'balanced', 'athletic', 'broad')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists avatar_configs_set_updated_at on public.avatar_configs;
create trigger avatar_configs_set_updated_at before update on public.avatar_configs for each row execute function public.set_updated_at();

alter table public.avatar_configs enable row level security;
alter table public.avatar_configs force row level security;
drop policy if exists avatar_configs_select_own on public.avatar_configs;
create policy avatar_configs_select_own on public.avatar_configs for select using (public.owns_profile(profile_id));
drop policy if exists avatar_configs_insert_own on public.avatar_configs;
create policy avatar_configs_insert_own on public.avatar_configs for insert with check (public.owns_profile(profile_id));
drop policy if exists avatar_configs_update_own on public.avatar_configs;
create policy avatar_configs_update_own on public.avatar_configs for update using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
drop policy if exists avatar_configs_delete_own on public.avatar_configs;
create policy avatar_configs_delete_own on public.avatar_configs for delete using (public.owns_profile(profile_id));

create table if not exists public.avatar_reference_photos (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  slot text not null check (slot in ('front', 'side', 'full_body')),
  storage_path text not null,
  consent_granted_at timestamptz not null,
  consent_text text not null check (char_length(trim(consent_text)) >= 10),
  created_at timestamptz not null default now(),
  unique (profile_id, slot)
);

create index if not exists avatar_reference_photos_profile_idx on public.avatar_reference_photos(profile_id);

alter table public.avatar_reference_photos enable row level security;
alter table public.avatar_reference_photos force row level security;
drop policy if exists avatar_reference_photos_select_own on public.avatar_reference_photos;
create policy avatar_reference_photos_select_own on public.avatar_reference_photos for select using (public.owns_profile(profile_id));
drop policy if exists avatar_reference_photos_insert_own on public.avatar_reference_photos;
create policy avatar_reference_photos_insert_own on public.avatar_reference_photos for insert with check (public.owns_profile(profile_id));
drop policy if exists avatar_reference_photos_update_own on public.avatar_reference_photos;
create policy avatar_reference_photos_update_own on public.avatar_reference_photos for update using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
drop policy if exists avatar_reference_photos_delete_own on public.avatar_reference_photos;
create policy avatar_reference_photos_delete_own on public.avatar_reference_photos for delete using (public.owns_profile(profile_id));

create table if not exists public.image_jobs (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  outfit_id uuid references public.outfits(id) on delete set null,
  reference_photo_id uuid references public.avatar_reference_photos(id) on delete set null,
  prompt_summary text not null check (char_length(trim(prompt_summary)) between 1 and 400),
  pose text not null default 'editorial',
  background text not null default 'minimal-studio',
  provider text not null,
  status text not null default 'pending' check (status in ('pending', 'processing', 'done', 'failed')),
  error_message text,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists image_jobs_profile_created_idx on public.image_jobs(profile_id, created_at desc);
create index if not exists image_jobs_outfit_idx on public.image_jobs(outfit_id);

drop trigger if exists image_jobs_set_updated_at on public.image_jobs;
create trigger image_jobs_set_updated_at before update on public.image_jobs for each row execute function public.set_updated_at();

alter table public.image_jobs enable row level security;
alter table public.image_jobs force row level security;
drop policy if exists image_jobs_select_own on public.image_jobs;
create policy image_jobs_select_own on public.image_jobs for select using (public.owns_profile(profile_id));
drop policy if exists image_jobs_insert_own on public.image_jobs;
create policy image_jobs_insert_own on public.image_jobs for insert with check (public.owns_profile(profile_id));
drop policy if exists image_jobs_update_own on public.image_jobs;
create policy image_jobs_update_own on public.image_jobs for update using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
drop policy if exists image_jobs_delete_own on public.image_jobs;
create policy image_jobs_delete_own on public.image_jobs for delete using (public.owns_profile(profile_id));

create table if not exists public.generated_images (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.image_jobs(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  outfit_id uuid references public.outfits(id) on delete set null,
  storage_path text not null,
  mime_type text not null check (mime_type in ('image/png', 'image/jpeg', 'image/webp')),
  provider text not null,
  label text not null default 'AI-generated',
  created_at timestamptz not null default now()
);

create index if not exists generated_images_profile_created_idx on public.generated_images(profile_id, created_at desc);
create index if not exists generated_images_job_idx on public.generated_images(job_id);
create index if not exists generated_images_outfit_idx on public.generated_images(outfit_id);

alter table public.generated_images enable row level security;
alter table public.generated_images force row level security;
drop policy if exists generated_images_select_own on public.generated_images;
create policy generated_images_select_own on public.generated_images for select using (public.owns_profile(profile_id));
drop policy if exists generated_images_insert_own on public.generated_images;
create policy generated_images_insert_own on public.generated_images for insert with check (public.owns_profile(profile_id));
drop policy if exists generated_images_update_own on public.generated_images;
create policy generated_images_update_own on public.generated_images for update using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
drop policy if exists generated_images_delete_own on public.generated_images;
create policy generated_images_delete_own on public.generated_images for delete using (public.owns_profile(profile_id));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatar-assets', 'avatar-assets', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists avatar_storage_select_own on storage.objects;
create policy avatar_storage_select_own on storage.objects for select using (bucket_id = 'avatar-assets' and public.owns_storage_profile_path(name));
drop policy if exists avatar_storage_insert_own on storage.objects;
create policy avatar_storage_insert_own on storage.objects for insert with check (bucket_id = 'avatar-assets' and public.owns_storage_profile_path(name));
drop policy if exists avatar_storage_update_own on storage.objects;
create policy avatar_storage_update_own on storage.objects for update using (bucket_id = 'avatar-assets' and public.owns_storage_profile_path(name)) with check (bucket_id = 'avatar-assets' and public.owns_storage_profile_path(name));
drop policy if exists avatar_storage_delete_own on storage.objects;
create policy avatar_storage_delete_own on storage.objects for delete using (bucket_id = 'avatar-assets' and public.owns_storage_profile_path(name));

-- ----------------------------------------------------------------------------
-- SECTION 5: Style Preferences & Outfit Calendar
-- ----------------------------------------------------------------------------
create table if not exists public.style_preferences (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  learning_enabled boolean not null default true,
  influence_weight numeric(3,2) not null default 0.70 check (influence_weight >= 0.00 and influence_weight <= 1.50),
  color_weights jsonb not null default '{}'::jsonb,
  style_weights jsonb not null default '{}'::jsonb,
  item_weights jsonb not null default '{}'::jsonb,
  accessory_weights jsonb not null default '{}'::jsonb,
  combination_pairs jsonb not null default '[]'::jsonb,
  comfort_bias text not null default 'balanced' check (comfort_bias in ('comfort', 'balanced', 'appearance')),
  last_computed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists style_preferences_set_updated_at on public.style_preferences;
create trigger style_preferences_set_updated_at before update on public.style_preferences for each row execute function public.set_updated_at();

alter table public.style_preferences enable row level security;
alter table public.style_preferences force row level security;
drop policy if exists style_preferences_select_own on public.style_preferences;
create policy style_preferences_select_own on public.style_preferences for select using (public.owns_profile(profile_id));
drop policy if exists style_preferences_insert_own on public.style_preferences;
create policy style_preferences_insert_own on public.style_preferences for insert with check (public.owns_profile(profile_id));
drop policy if exists style_preferences_update_own on public.style_preferences;
create policy style_preferences_update_own on public.style_preferences for update using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
drop policy if exists style_preferences_delete_own on public.style_preferences;
create policy style_preferences_delete_own on public.style_preferences for delete using (public.owns_profile(profile_id));

create table if not exists public.outfit_calendar (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  planned_date date not null,
  outfit_id uuid references public.outfits(id) on delete set null,
  outfit_name text not null check (char_length(trim(outfit_name)) between 1 and 120),
  item_ids uuid[] not null default '{}',
  occasion text check (occasion is null or char_length(trim(occasion)) <= 60),
  notes text check (notes is null or char_length(trim(notes)) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists outfit_calendar_profile_date_idx on public.outfit_calendar(profile_id, planned_date asc);
create index if not exists outfit_calendar_outfit_idx on public.outfit_calendar(outfit_id);

drop trigger if exists outfit_calendar_set_updated_at on public.outfit_calendar;
create trigger outfit_calendar_set_updated_at before update on public.outfit_calendar for each row execute function public.set_updated_at();

alter table public.outfit_calendar enable row level security;
alter table public.outfit_calendar force row level security;
drop policy if exists outfit_calendar_select_own on public.outfit_calendar;
create policy outfit_calendar_select_own on public.outfit_calendar for select using (public.owns_profile(profile_id));
drop policy if exists outfit_calendar_insert_own on public.outfit_calendar;
create policy outfit_calendar_insert_own on public.outfit_calendar for insert with check (public.owns_profile(profile_id));
drop policy if exists outfit_calendar_update_own on public.outfit_calendar;
create policy outfit_calendar_update_own on public.outfit_calendar for update using (public.owns_profile(profile_id)) with check (public.owns_profile(profile_id));
drop policy if exists outfit_calendar_delete_own on public.outfit_calendar;
create policy outfit_calendar_delete_own on public.outfit_calendar for delete using (public.owns_profile(profile_id));

-- ----------------------------------------------------------------------------
-- SECTION 6: Refresh PostgREST Schema Cache & Verification Queries
-- ----------------------------------------------------------------------------
notify pgrst, 'reload schema';

-- Verify RLS is enabled and forced on all 20 public tables:
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;

-- Verify purchase_price column exists on wardrobe_items:
select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'wardrobe_items'
  and column_name = 'purchase_price';

-- Verify private buckets and category counts:
select id, name, public from storage.buckets where id in ('wardrobe-photos', 'avatar-assets');
select count(*) as category_count from public.categories;
select count(*) as subcategory_count from public.subcategories;
