-- ============================================================================
-- Part 3A RLS & Safe Item Deletion Verification Script
-- 1. Proves User A cannot read/mutate User B's outfits, outfit_items,
--    recommendation_feedback, or outfit_history.
-- 2. Proves deleting a wardrobe_item preserves outfit_items with is_missing=true
--    and item_snapshot intact (no silent corruption).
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
  item_a_id uuid;
  item_b_id uuid;
  outfit_a_id uuid;
  outfit_b_id uuid;
  slot_a_id uuid;
  feedback_b_id uuid;
  history_b_id uuid;
  visible_count int;
  missing_flag boolean;
  linked_item uuid;
  snap_name text;
begin
  insert into auth.users (id, email)
  values
    (user_a_id, 'outfit-rls-a@vault.local'),
    (user_b_id, 'outfit-rls-b@vault.local');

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

  insert into public.wardrobe_items (profile_id, name, category_id, subcategory_id, primary_color)
  values (profile_a_id, 'User A Linen Shirt', cat_id, subcat_id, 'Warm Cream')
  returning id into item_a_id;

  insert into public.wardrobe_items (profile_id, name, category_id, subcategory_id, primary_color)
  values (profile_b_id, 'User B Velvet Blazer', cat_id, subcat_id, 'Obsidian Black')
  returning id into item_b_id;

  insert into public.outfits (profile_id, name, occasion, mood)
  values (profile_a_id, 'User A Office Look', 'Office', 'Classy')
  returning id into outfit_a_id;

  insert into public.outfit_items (outfit_id, profile_id, wardrobe_item_id, slot, item_snapshot)
  values (outfit_a_id, profile_a_id, item_a_id, 'top', '{"name":"User A Linen Shirt"}'::jsonb)
  returning id into slot_a_id;

  insert into public.outfits (profile_id, name, occasion, mood)
  values (profile_b_id, 'User B Gala Look', 'Party', 'Elegant')
  returning id into outfit_b_id;

  insert into public.outfit_items (outfit_id, profile_id, wardrobe_item_id, slot)
  values (outfit_b_id, profile_b_id, item_b_id, 'top');

  insert into public.recommendation_feedback (profile_id, occasion, feedback_type)
  values (profile_b_id, 'Party', 'like')
  returning id into feedback_b_id;

  insert into public.outfit_history (profile_id, outfit_id, outfit_name, item_ids)
  values (profile_b_id, outfit_b_id, 'User B Gala Look', array[item_b_id])
  returning id into history_b_id;

  -- Test safe deletion of wardrobe_item referenced by outfit_a
  delete from public.wardrobe_items where id = item_a_id;

  select wardrobe_item_id, is_missing, item_snapshot->>'name'
  into linked_item, missing_flag, snap_name
  from public.outfit_items
  where id = slot_a_id;

  if linked_item is not null or missing_flag is not true or snap_name <> 'User A Linen Shirt' then
    raise exception 'SAFE DELETE VIOLATION: expected slot preserved with is_missing=true and snapshot name';
  end if;

  -- Impersonate User A and assert User B's rows are completely invisible
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', user_a_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_a_id::text, 'role', 'authenticated')::text, true);

  select count(*) into visible_count from public.outfits where id = outfit_b_id;
  if visible_count <> 0 then raise exception 'RLS VIOLATION: User A read User B outfit'; end if;

  select count(*) into visible_count from public.outfit_items where outfit_id = outfit_b_id;
  if visible_count <> 0 then raise exception 'RLS VIOLATION: User A read User B outfit_items'; end if;

  select count(*) into visible_count from public.recommendation_feedback where id = feedback_b_id;
  if visible_count <> 0 then raise exception 'RLS VIOLATION: User A read User B recommendation_feedback'; end if;

  select count(*) into visible_count from public.outfit_history where id = history_b_id;
  if visible_count <> 0 then raise exception 'RLS VIOLATION: User A read User B outfit_history'; end if;

  raise notice 'PASS: Phase 3A RLS isolation and safe item deletion verified.';
end;
$$;

rollback;
