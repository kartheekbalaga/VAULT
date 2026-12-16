-- ============================================================================
-- Migration 0002: Digital Wardrobe (My Vault) + Private Storage + RLS
-- Phase 2 (VAULT)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Reference Taxonomy: Categories & Subcategories (VAULT_SPEC.md Section 3)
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

create index if not exists subcategories_category_id_idx
  on public.subcategories(category_id);

alter table public.categories enable row level security;
alter table public.categories force row level security;

alter table public.subcategories enable row level security;
alter table public.subcategories force row level security;

drop policy if exists categories_select_authenticated on public.categories;
create policy categories_select_authenticated
  on public.categories for select
  using (auth.uid() is not null);

drop policy if exists subcategories_select_authenticated on public.subcategories;
create policy subcategories_select_authenticated
  on public.subcategories for select
  using (auth.uid() is not null);

-- Seed exact main categories from VAULT_SPEC.md Section 3
insert into public.categories (slug, name, sort_order) values
  ('clothing', 'Clothing', 1),
  ('footwear', 'Footwear', 2),
  ('accessories', 'Accessories', 3),
  ('bags', 'Bags', 4),
  ('other-essentials', 'Other fashion essentials', 5)
on conflict (slug) do update
  set name = excluded.name,
      sort_order = excluded.sort_order;

-- Seed exact subcategories from VAULT_SPEC.md Section 3
with cat as (
  select id, slug from public.categories
),
seed(cat_slug, slug, name, sort_order) as (
  values
    -- Clothing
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
    -- Footwear
    ('footwear', 'sneakers', 'Sneakers', 1),
    ('footwear', 'formal-shoes', 'Formal shoes', 2),
    ('footwear', 'sandals', 'Sandals', 3),
    ('footwear', 'boots', 'Boots', 4),
    ('footwear', 'slippers', 'Slippers', 5),
    -- Accessories
    ('accessories', 'watches', 'Watches', 1),
    ('accessories', 'sunglasses', 'Sunglasses', 2),
    ('accessories', 'bracelets', 'Bracelets', 3),
    ('accessories', 'rings', 'Rings', 4),
    ('accessories', 'necklaces', 'Necklaces', 5),
    ('accessories', 'earrings', 'Earrings', 6),
    ('accessories', 'caps', 'Caps', 7),
    ('accessories', 'hats', 'Hats', 8),
    -- Bags
    ('bags', 'backpacks', 'Backpacks', 1),
    ('bags', 'handbags', 'Handbags', 2),
    ('bags', 'sling-bags', 'Sling bags', 3),
    ('bags', 'travel-bags', 'Travel bags', 4),
    -- Other fashion essentials
    ('other-essentials', 'belts', 'Belts', 1),
    ('other-essentials', 'wallets', 'Wallets', 2),
    ('other-essentials', 'perfumes-and-personal-accessories', 'Perfumes and similar personal accessories', 3)
)
insert into public.subcategories (category_id, slug, name, sort_order)
select c.id, s.slug, s.name, s.sort_order
from seed s
join cat c on c.slug = s.cat_slug
on conflict (category_id, slug) do update
  set name = excluded.name,
      sort_order = excluded.sort_order;

-- ----------------------------------------------------------------------------
-- 2. Personal Wardrobe Items (Strictly scoped by profile_id)
-- ----------------------------------------------------------------------------
create table if not exists public.wardrobe_items (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  name text not null
    check (char_length(trim(name)) between 1 and 120),
  category_id uuid not null references public.categories(id),
  subcategory_id uuid not null references public.subcategories(id),
  primary_color text not null
    check (char_length(trim(primary_color)) between 1 and 40),
  secondary_color text
    check (secondary_color is null or char_length(trim(secondary_color)) <= 40),
  style text not null default 'Casual'
    check (char_length(trim(style)) between 1 and 40),
  pattern text not null default 'Solid'
    check (char_length(trim(pattern)) between 1 and 40),
  occasions text[] not null default '{}',
  seasons text[] not null default '{}',
  material text
    check (material is null or char_length(trim(material)) <= 60),
  fit text
    check (fit is null or char_length(trim(fit)) <= 40),
  status text not null default 'clean'
    check (status in ('clean', 'worn', 'laundry')),
  is_favorite boolean not null default false,
  is_shared boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists wardrobe_items_profile_active_idx
  on public.wardrobe_items(profile_id, archived_at, created_at desc);

create index if not exists wardrobe_items_profile_category_idx
  on public.wardrobe_items(profile_id, category_id);

create index if not exists wardrobe_items_profile_favorite_idx
  on public.wardrobe_items(profile_id, is_favorite);

create or replace function public.validate_wardrobe_item_subcategory()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.subcategories sc
    where sc.id = new.subcategory_id
      and sc.category_id = new.category_id
  ) then
    raise exception 'subcategory_id % does not belong to category_id %', new.subcategory_id, new.category_id;
  end if;
  return new;
end;
$$;

drop trigger if exists wardrobe_items_validate_subcategory on public.wardrobe_items;
create trigger wardrobe_items_validate_subcategory
  before insert or update on public.wardrobe_items
  for each row execute function public.validate_wardrobe_item_subcategory();

drop trigger if exists wardrobe_items_set_updated_at on public.wardrobe_items;
create trigger wardrobe_items_set_updated_at
  before update on public.wardrobe_items
  for each row execute function public.set_updated_at();

alter table public.wardrobe_items enable row level security;
alter table public.wardrobe_items force row level security;

drop policy if exists wardrobe_items_select_own on public.wardrobe_items;
create policy wardrobe_items_select_own
  on public.wardrobe_items for select
  using (public.owns_profile(profile_id));

drop policy if exists wardrobe_items_insert_own on public.wardrobe_items;
create policy wardrobe_items_insert_own
  on public.wardrobe_items for insert
  with check (public.owns_profile(profile_id));

drop policy if exists wardrobe_items_update_own on public.wardrobe_items;
create policy wardrobe_items_update_own
  on public.wardrobe_items for update
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

drop policy if exists wardrobe_items_delete_own on public.wardrobe_items;
create policy wardrobe_items_delete_own
  on public.wardrobe_items for delete
  using (public.owns_profile(profile_id));

-- ----------------------------------------------------------------------------
-- 3. Item Photos (Multiple photos per item, primary flag + sort order)
-- ----------------------------------------------------------------------------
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

create index if not exists item_photos_item_sort_idx
  on public.item_photos(item_id, sort_order asc, created_at asc);

create index if not exists item_photos_profile_idx
  on public.item_photos(profile_id);

create unique index if not exists item_photos_one_primary_idx
  on public.item_photos(item_id)
  where is_primary = true;

create or replace function public.validate_item_photo_ownership()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.wardrobe_items wi
    where wi.id = new.item_id
      and wi.profile_id = new.profile_id
  ) then
    raise exception 'item_photos.profile_id % must match parent wardrobe_items.profile_id', new.profile_id;
  end if;
  return new;
end;
$$;

drop trigger if exists item_photos_validate_ownership on public.item_photos;
create trigger item_photos_validate_ownership
  before insert or update on public.item_photos
  for each row execute function public.validate_item_photo_ownership();

alter table public.item_photos enable row level security;
alter table public.item_photos force row level security;

drop policy if exists item_photos_select_own on public.item_photos;
create policy item_photos_select_own
  on public.item_photos for select
  using (public.owns_profile(profile_id));

drop policy if exists item_photos_insert_own on public.item_photos;
create policy item_photos_insert_own
  on public.item_photos for insert
  with check (public.owns_profile(profile_id));

drop policy if exists item_photos_update_own on public.item_photos;
create policy item_photos_update_own
  on public.item_photos for update
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

drop policy if exists item_photos_delete_own on public.item_photos;
create policy item_photos_delete_own
  on public.item_photos for delete
  using (public.owns_profile(profile_id));

-- ----------------------------------------------------------------------------
-- 4. Private Supabase Storage Bucket & Profile-Isolated Policies
-- Path convention: <profile_id>/<item_id>/<filename>
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'wardrobe-photos',
  'wardrobe-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create or replace function public.owns_storage_profile_path(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  first_segment text;
begin
  first_segment := (string_to_array(object_name, '/'))[1];
  if first_segment is null
     or first_segment !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return false;
  end if;
  return public.owns_profile(first_segment::uuid);
end;
$$;

drop policy if exists wardrobe_storage_select_own on storage.objects;
create policy wardrobe_storage_select_own
  on storage.objects for select
  using (
    bucket_id = 'wardrobe-photos'
    and public.owns_storage_profile_path(name)
  );

drop policy if exists wardrobe_storage_insert_own on storage.objects;
create policy wardrobe_storage_insert_own
  on storage.objects for insert
  with check (
    bucket_id = 'wardrobe-photos'
    and public.owns_storage_profile_path(name)
  );

drop policy if exists wardrobe_storage_update_own on storage.objects;
create policy wardrobe_storage_update_own
  on storage.objects for update
  using (
    bucket_id = 'wardrobe-photos'
    and public.owns_storage_profile_path(name)
  )
  with check (
    bucket_id = 'wardrobe-photos'
    and public.owns_storage_profile_path(name)
  );

drop policy if exists wardrobe_storage_delete_own on storage.objects;
create policy wardrobe_storage_delete_own
  on storage.objects for delete
  using (
    bucket_id = 'wardrobe-photos'
    and public.owns_storage_profile_path(name)
  );
