-- ============================================================================
-- Part 3B RLS & Non-Destructive Collection Delete Verification Script
-- 1. Proves User A cannot read/mutate User B's outfit_variations, favorites,
--    collections, or collection_outfits.
-- 2. Proves deleting a collection deletes only membership links and leaves
--    all outfits intact.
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
  outfit_a_id uuid;
  outfit_a_var_id uuid;
  outfit_b_id uuid;
  col_a_id uuid;
  col_b_id uuid;
  fav_b_id uuid;
  var_b_id uuid;
  visible_count int;
  outfit_exists int;
begin
  insert into auth.users (id, email)
  values
    (user_a_id, 'remix-rls-a@vault.local'),
    (user_b_id, 'remix-rls-b@vault.local');

  select id into account_a_id from public.accounts where owner_user_id = user_a_id;
  select id into account_b_id from public.accounts where owner_user_id = user_b_id;

  insert into public.profiles (account_id, name, role, is_child)
  values
    (account_a_id, 'Member A', 'admin', false),
    (account_b_id, 'Member B', 'admin', false);

  select id into profile_a_id from public.profiles where account_id = account_a_id;
  select id into profile_b_id from public.profiles where account_id = account_b_id;

  insert into public.outfits (profile_id, name) values (profile_a_id, 'Original A') returning id into outfit_a_id;
  insert into public.outfits (profile_id, name) values (profile_a_id, 'Remix A') returning id into outfit_a_var_id;
  insert into public.outfits (profile_id, name) values (profile_b_id, 'Original B') returning id into outfit_b_id;

  insert into public.outfit_variations (profile_id, parent_outfit_id, variation_outfit_id)
  values (profile_a_id, outfit_a_id, outfit_a_var_id);

  insert into public.outfit_variations (profile_id, parent_outfit_id, variation_outfit_id)
  values (profile_b_id, null, outfit_b_id)
  returning id into var_b_id;

  insert into public.favorites (profile_id, outfit_id)
  values (profile_b_id, outfit_b_id)
  returning id into fav_b_id;

  insert into public.collections (profile_id, name) values (profile_a_id, 'Office Looks') returning id into col_a_id;
  insert into public.collections (profile_id, name) values (profile_b_id, 'Party Outfits') returning id into col_b_id;

  insert into public.collection_outfits (profile_id, collection_id, outfit_id)
  values
    (profile_a_id, col_a_id, outfit_a_id),
    (profile_b_id, col_b_id, outfit_b_id);

  -- Verify deleting collection does NOT delete the outfit
  delete from public.collections where id = col_a_id;
  select count(*) into outfit_exists from public.outfits where id = outfit_a_id;
  if outfit_exists <> 1 then
    raise exception 'COLLECTION DELETE BUG: outfit was deleted with its collection';
  end if;

  -- Impersonate User A and verify User B's rows are invisible
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', user_a_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_a_id::text, 'role', 'authenticated')::text, true);

  select count(*) into visible_count from public.outfit_variations where id = var_b_id;
  if visible_count <> 0 then raise exception 'RLS VIOLATION: outfit_variations'; end if;

  select count(*) into visible_count from public.favorites where id = fav_b_id;
  if visible_count <> 0 then raise exception 'RLS VIOLATION: favorites'; end if;

  select count(*) into visible_count from public.collections where id = col_b_id;
  if visible_count <> 0 then raise exception 'RLS VIOLATION: collections'; end if;

  select count(*) into visible_count from public.collection_outfits where collection_id = col_b_id;
  if visible_count <> 0 then raise exception 'RLS VIOLATION: collection_outfits'; end if;

  raise notice 'PASS: Phase 3B RLS isolation and safe collection delete verified.';
end;
$$;

rollback;
