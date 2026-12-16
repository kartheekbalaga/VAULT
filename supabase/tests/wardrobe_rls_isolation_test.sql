-- ============================================================================
-- Phase 2 RLS & Storage Isolation Verification Script
-- Proves User A cannot read/mutate User B's wardrobe_items, item_photos,
-- or storage.objects in the private `wardrobe-photos` bucket.
-- ============================================================================

begin;

do $$
declare
  user_a_id uuid := gen_random_uuid();
  user_b_id uuid := gen_random_uuid();
  account_a_id uuid;
  account_b_id uuid;
  profile_a_id uuid;
  profile_b_id uuid;
  cat_id uuid;
  subcat_id uuid;
  item_b_id uuid;
  photo_b_id uuid;
  visible_count int;
  updated_count int;
  deleted_count int;
begin
  insert into auth.users (id, email)
  values
    (user_a_id, 'wardrobe-rls-a@vault.local'),
    (user_b_id, 'wardrobe-rls-b@vault.local');

  select id into account_a_id from public.accounts where owner_user_id = user_a_id;
  select id into account_b_id from public.accounts where owner_user_id = user_b_id;

  insert into public.profiles (account_id, name, role, is_child)
  values
    (account_a_id, 'Member A', 'admin', false),
    (account_b_id, 'Member B', 'admin', false);

  select id into profile_a_id from public.profiles where account_id = account_a_id;
  select id into profile_b_id from public.profiles where account_id = account_b_id;

  select c.id, sc.id into cat_id, subcat_id
  from public.categories c
  join public.subcategories sc on sc.category_id = c.id
  where c.slug = 'clothing' and sc.slug = 'shirts'
  limit 1;

  insert into public.wardrobe_items (
    profile_id, name, category_id, subcategory_id, primary_color
  )
  values (profile_b_id, 'User B Silk Shirt', cat_id, subcat_id, 'Obsidian Black')
  returning id into item_b_id;

  insert into public.item_photos (
    item_id, profile_id, storage_path, thumbnail_path, mime_type, byte_size, is_primary
  )
  values (
    item_b_id,
    profile_b_id,
    profile_b_id::text || '/' || item_b_id::text || '/photo.webp',
    profile_b_id::text || '/' || item_b_id::text || '/photo_thumb.webp',
    'image/webp',
    102400,
    true
  )
  returning id into photo_b_id;

  insert into storage.objects (bucket_id, name, owner)
  values (
    'wardrobe-photos',
    profile_b_id::text || '/' || item_b_id::text || '/photo.webp',
    user_b_id
  );

  -- Impersonate User A
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', user_a_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_a_id::text, 'role', 'authenticated')::text, true);

  -- User A cannot see User B's wardrobe item or photo
  select count(*) into visible_count from public.wardrobe_items where id = item_b_id;
  if visible_count <> 0 then
    raise exception 'RLS VIOLATION: User A could read User B wardrobe_item';
  end if;

  select count(*) into visible_count from public.item_photos where id = photo_b_id;
  if visible_count <> 0 then
    raise exception 'RLS VIOLATION: User A could read User B item_photo';
  end if;

  select count(*) into visible_count
  from storage.objects
  where bucket_id = 'wardrobe-photos'
    and name = profile_b_id::text || '/' || item_b_id::text || '/photo.webp';
  if visible_count <> 0 then
    raise exception 'STORAGE RLS VIOLATION: User A could read User B storage object';
  end if;

  -- User A cannot update or delete User B's item
  update public.wardrobe_items set name = 'Stolen' where id = item_b_id;
  get diagnostics updated_count = row_count;
  if updated_count <> 0 then
    raise exception 'RLS VIOLATION: User A updated User B wardrobe_item';
  end if;

  delete from public.wardrobe_items where id = item_b_id;
  get diagnostics deleted_count = row_count;
  if deleted_count <> 0 then
    raise exception 'RLS VIOLATION: User A deleted User B wardrobe_item';
  end if;

  -- User A cannot insert into User B's profile
  begin
    insert into public.wardrobe_items (
      profile_id, name, category_id, subcategory_id, primary_color
    )
    values (profile_b_id, 'Injected Item', cat_id, subcat_id, 'Cream');
    raise exception 'RLS VIOLATION: User A inserted wardrobe_item into User B profile';
  exception
    when insufficient_privilege then
      null;
  end;

  raise notice 'PASS: Phase 2 wardrobe & storage RLS isolation verified.';
end;
$$;

rollback;
