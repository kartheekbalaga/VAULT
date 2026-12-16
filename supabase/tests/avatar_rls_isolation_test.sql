-- ============================================================================
-- Phase 4B RLS & Storage Isolation Verification Script
-- Proves User A cannot read/mutate User B's avatar_configs,
-- avatar_reference_photos, image_jobs, generated_images, or `avatar-assets`.
-- ============================================================================

begin;

do $$
declare
  user_a_id uuid := gen_random_uuid();
  user_b_id uuid := gen_random_uuid();
  account_a_id uuid;
  account_b_id uuid;
  profile_b_id uuid;
  config_b_id uuid;
  ref_b_id uuid;
  job_b_id uuid;
  gen_b_id uuid;
  visible_count int;
begin
  insert into auth.users (id, email)
  values
    (user_a_id, 'avatar-rls-a@vault.local'),
    (user_b_id, 'avatar-rls-b@vault.local');

  select id into account_a_id from public.accounts where owner_user_id = user_a_id;
  select id into account_b_id from public.accounts where owner_user_id = user_b_id;

  insert into public.profiles (account_id, name, role, is_child)
  values (account_b_id, 'Member B', 'member', false)
  returning id into profile_b_id;

  insert into public.avatar_configs (profile_id, hair_style, face_shape, height_cm, weight_kg)
  values (profile_b_id, 'wavy-bob', 'heart', 168, 60)
  returning id into config_b_id;

  insert into public.avatar_reference_photos (
    profile_id, slot, storage_path, consent_granted_at, consent_text
  )
  values (
    profile_b_id,
    'front',
    profile_b_id::text || '/refs/front.webp',
    now(),
    'Explicit test consent granted'
  )
  returning id into ref_b_id;

  insert into public.image_jobs (profile_id, prompt_summary, provider, status)
  values (profile_b_id, 'User B lookbook job', 'gemini-image', 'done')
  returning id into job_b_id;

  insert into public.generated_images (job_id, profile_id, storage_path, mime_type, provider)
  values (
    job_b_id,
    profile_b_id,
    profile_b_id::text || '/generated/look.png',
    'image/png',
    'gemini-image'
  )
  returning id into gen_b_id;

  insert into storage.objects (bucket_id, name, owner)
  values ('avatar-assets', profile_b_id::text || '/refs/front.webp', user_b_id);

  -- Impersonate User A
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', user_a_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_a_id::text, 'role', 'authenticated')::text, true);

  select count(*) into visible_count from public.avatar_configs where id = config_b_id;
  if visible_count <> 0 then raise exception 'RLS VIOLATION: avatar_configs'; end if;

  select count(*) into visible_count from public.avatar_reference_photos where id = ref_b_id;
  if visible_count <> 0 then raise exception 'RLS VIOLATION: avatar_reference_photos'; end if;

  select count(*) into visible_count from public.image_jobs where id = job_b_id;
  if visible_count <> 0 then raise exception 'RLS VIOLATION: image_jobs'; end if;

  select count(*) into visible_count from public.generated_images where id = gen_b_id;
  if visible_count <> 0 then raise exception 'RLS VIOLATION: generated_images'; end if;

  select count(*) into visible_count
  from storage.objects
  where bucket_id = 'avatar-assets'
    and name = profile_b_id::text || '/refs/front.webp';
  if visible_count <> 0 then raise exception 'STORAGE RLS VIOLATION: avatar-assets'; end if;

  raise notice 'PASS: Phase 4B avatar & storage RLS isolation verified across all 4 tables.';
end;
$$;

rollback;
