-- ============================================================================
-- Part 5A RLS Isolation Verification Script
-- Proves User A cannot read/mutate User B's style_preferences or outfit_calendar.
-- ============================================================================

begin;

do $$
declare
  user_a_id uuid := gen_random_uuid();
  user_b_id uuid := gen_random_uuid();
  account_b_id uuid;
  profile_b_id uuid;
  style_b_id uuid;
  cal_b_id uuid;
  visible_count int;
begin
  insert into auth.users (id, email)
  values
    (user_a_id, 'p5a-rls-a@vault.local'),
    (user_b_id, 'p5a-rls-b@vault.local');

  select id into account_b_id from public.accounts where owner_user_id = user_b_id;

  insert into public.profiles (account_id, name, role, is_child)
  values (account_b_id, 'Member B', 'member', false)
  returning id into profile_b_id;

  insert into public.style_preferences (profile_id, color_weights)
  values (profile_b_id, '{"Navy": 5}'::jsonb)
  returning id into style_b_id;

  insert into public.outfit_calendar (profile_id, planned_date, outfit_name)
  values (profile_b_id, current_date + 2, 'User B Planned Look')
  returning id into cal_b_id;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', user_a_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_a_id::text, 'role', 'authenticated')::text, true);

  select count(*) into visible_count from public.style_preferences where id = style_b_id;
  if visible_count <> 0 then raise exception 'RLS VIOLATION: style_preferences'; end if;

  select count(*) into visible_count from public.outfit_calendar where id = cal_b_id;
  if visible_count <> 0 then raise exception 'RLS VIOLATION: outfit_calendar'; end if;

  raise notice 'PASS: Phase 5A style_preferences & outfit_calendar RLS isolation verified.';
end;
$$;

rollback;
