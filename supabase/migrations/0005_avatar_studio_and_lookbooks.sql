-- ============================================================================
-- Migration 0005: Part 4B — Avatar Studio, Reference Photos, Jobs & Generated Images
-- Phase 4B (VAULT)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Avatar Configurations (1-to-1 per profile_id; private measurements)
-- ----------------------------------------------------------------------------
create table if not exists public.avatar_configs (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  -- 2D & shared appearance
  hair_style text not null default 'classic-short'
    check (hair_style in ('classic-short', 'wavy-bob', 'long-layered', 'buzz', 'bun', 'curls')),
  hair_color text not null default '#1C1917',
  skin_tone text not null default '#D8A985',
  face_shape text not null default 'oval'
    check (face_shape in ('oval', 'round', 'square', 'heart')),
  expression text not null default 'confident'
    check (expression in ('confident', 'smiling', 'editorial', 'relaxed')),
  pose text not null default 'standing'
    check (pose in ('standing', 'editorial', 'walk')),
  -- 3D parametric measurements (private to profile_id)
  height_cm numeric(5,1) default 172.0
    check (height_cm is null or height_cm between 80.0 and 230.0),
  weight_kg numeric(5,1) default 68.0
    check (weight_kg is null or weight_kg between 20.0 and 250.0),
  shoulder_width_cm numeric(5,1)
    check (shoulder_width_cm is null or shoulder_width_cm between 25.0 and 75.0),
  chest_cm numeric(5,1)
    check (chest_cm is null or chest_cm between 50.0 and 170.0),
  waist_cm numeric(5,1)
    check (waist_cm is null or waist_cm between 40.0 and 160.0),
  hip_cm numeric(5,1)
    check (hip_cm is null or hip_cm between 50.0 and 180.0),
  body_build text not null default 'balanced'
    check (body_build in ('slim', 'balanced', 'athletic', 'broad')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists avatar_configs_set_updated_at on public.avatar_configs;
create trigger avatar_configs_set_updated_at
  before update on public.avatar_configs
  for each row execute function public.set_updated_at();

alter table public.avatar_configs enable row level security;
alter table public.avatar_configs force row level security;

drop policy if exists avatar_configs_select_own on public.avatar_configs;
create policy avatar_configs_select_own
  on public.avatar_configs for select
  using (public.owns_profile(profile_id));

drop policy if exists avatar_configs_insert_own on public.avatar_configs;
create policy avatar_configs_insert_own
  on public.avatar_configs for insert
  with check (public.owns_profile(profile_id));

drop policy if exists avatar_configs_update_own on public.avatar_configs;
create policy avatar_configs_update_own
  on public.avatar_configs for update
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

drop policy if exists avatar_configs_delete_own on public.avatar_configs;
create policy avatar_configs_delete_own
  on public.avatar_configs for delete
  using (public.owns_profile(profile_id));

-- ----------------------------------------------------------------------------
-- 2. Avatar Reference Photos (Explicit consent timestamp required)
-- ----------------------------------------------------------------------------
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

create index if not exists avatar_reference_photos_profile_idx
  on public.avatar_reference_photos(profile_id);

alter table public.avatar_reference_photos enable row level security;
alter table public.avatar_reference_photos force row level security;

drop policy if exists avatar_reference_photos_select_own on public.avatar_reference_photos;
create policy avatar_reference_photos_select_own
  on public.avatar_reference_photos for select
  using (public.owns_profile(profile_id));

drop policy if exists avatar_reference_photos_insert_own on public.avatar_reference_photos;
create policy avatar_reference_photos_insert_own
  on public.avatar_reference_photos for insert
  with check (public.owns_profile(profile_id));

drop policy if exists avatar_reference_photos_update_own on public.avatar_reference_photos;
create policy avatar_reference_photos_update_own
  on public.avatar_reference_photos for update
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

drop policy if exists avatar_reference_photos_delete_own on public.avatar_reference_photos;
create policy avatar_reference_photos_delete_own
  on public.avatar_reference_photos for delete
  using (public.owns_profile(profile_id));

-- ----------------------------------------------------------------------------
-- 3. Asynchronous AI Image Generation Jobs (pending -> processing -> done/failed)
-- ----------------------------------------------------------------------------
create table if not exists public.image_jobs (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  outfit_id uuid references public.outfits(id) on delete set null,
  reference_photo_id uuid references public.avatar_reference_photos(id) on delete set null,
  prompt_summary text not null check (char_length(trim(prompt_summary)) between 1 and 400),
  pose text not null default 'editorial',
  background text not null default 'minimal-studio',
  provider text not null,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'done', 'failed')),
  error_message text,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists image_jobs_profile_created_idx
  on public.image_jobs(profile_id, created_at desc);

drop trigger if exists image_jobs_set_updated_at on public.image_jobs;
create trigger image_jobs_set_updated_at
  before update on public.image_jobs
  for each row execute function public.set_updated_at();

alter table public.image_jobs enable row level security;
alter table public.image_jobs force row level security;

drop policy if exists image_jobs_select_own on public.image_jobs;
create policy image_jobs_select_own
  on public.image_jobs for select
  using (public.owns_profile(profile_id));

drop policy if exists image_jobs_insert_own on public.image_jobs;
create policy image_jobs_insert_own
  on public.image_jobs for insert
  with check (public.owns_profile(profile_id));

drop policy if exists image_jobs_update_own on public.image_jobs;
create policy image_jobs_update_own
  on public.image_jobs for update
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

drop policy if exists image_jobs_delete_own on public.image_jobs;
create policy image_jobs_delete_own
  on public.image_jobs for delete
  using (public.owns_profile(profile_id));

-- ----------------------------------------------------------------------------
-- 4. Generated Fashion Images (Always labelled AI-generated; private storage)
-- ----------------------------------------------------------------------------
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

create index if not exists generated_images_profile_created_idx
  on public.generated_images(profile_id, created_at desc);

alter table public.generated_images enable row level security;
alter table public.generated_images force row level security;

drop policy if exists generated_images_select_own on public.generated_images;
create policy generated_images_select_own
  on public.generated_images for select
  using (public.owns_profile(profile_id));

drop policy if exists generated_images_insert_own on public.generated_images;
create policy generated_images_insert_own
  on public.generated_images for insert
  with check (public.owns_profile(profile_id));

drop policy if exists generated_images_update_own on public.generated_images;
create policy generated_images_update_own
  on public.generated_images for update
  using (public.owns_profile(profile_id))
  with check (public.owns_profile(profile_id));

drop policy if exists generated_images_delete_own on public.generated_images;
create policy generated_images_delete_own
  on public.generated_images for delete
  using (public.owns_profile(profile_id));

-- ----------------------------------------------------------------------------
-- 5. Private Storage Bucket `avatar-assets` (Reference Photos & AI Images)
-- Path convention: <profile_id>/<asset_kind>/<filename>
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatar-assets',
  'avatar-assets',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists avatar_storage_select_own on storage.objects;
create policy avatar_storage_select_own
  on storage.objects for select
  using (
    bucket_id = 'avatar-assets'
    and public.owns_storage_profile_path(name)
  );

drop policy if exists avatar_storage_insert_own on storage.objects;
create policy avatar_storage_insert_own
  on storage.objects for insert
  with check (
    bucket_id = 'avatar-assets'
    and public.owns_storage_profile_path(name)
  );

drop policy if exists avatar_storage_update_own on storage.objects;
create policy avatar_storage_update_own
  on storage.objects for update
  using (
    bucket_id = 'avatar-assets'
    and public.owns_storage_profile_path(name)
  )
  with check (
    bucket_id = 'avatar-assets'
    and public.owns_storage_profile_path(name)
  );

drop policy if exists avatar_storage_delete_own on storage.objects;
create policy avatar_storage_delete_own
  on storage.objects for delete
  using (
    bucket_id = 'avatar-assets'
    and public.owns_storage_profile_path(name)
  );
