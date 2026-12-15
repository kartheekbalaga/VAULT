-- ============================================================================
-- RLS Isolation Verification Script (PostgreSQL / Supabase SQL Editor)
-- Proves that User A cannot read, insert, update, or delete User B's profiles.
-- Wrapped in a transaction that ROLLS BACK at the end so no test rows persist.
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
  visible_count int;
  updated_count int;
  deleted_count int;
begin
  -- 1. Seed two simulated auth users (as privileged role before dropping to authenticated)
  insert into auth.users (id, email)
  values
    (user_a_id, 'rls-test-a@vault.local'),
    (user_b_id, 'rls-test-b@vault.local');

  select id into account_a_id from public.accounts where owner_user_id = user_a_id;
  select id into account_b_id from public.accounts where owner_user_id = user_b_id;

  if account_a_id is null or account_b_id is null then
    raise exception 'Expected trigger handle_new_user() to provision accounts for both users';
  end if;

  insert into public.profiles (account_id, name, role, is_child)
  values
    (account_a_id, 'User A Profile', 'admin', false),
    (account_b_id, 'User B Profile', 'admin', false);

  select id into profile_a_id from public.profiles where account_id = account_a_id;
  select id into profile_b_id from public.profiles where account_id = account_b_id;

  -- 2. Impersonate User A under Supabase `authenticated` role
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', user_a_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_a_id::text, 'role', 'authenticated')::text, true);

  -- Assert User A sees ONLY User A's profile (count = 1) and NEVER User B's profile
  select count(*) into visible_count from public.profiles where id = profile_b_id;
  if visible_count <> 0 then
    raise exception 'RLS VIOLATION: User A could read User B profile (%)', visible_count;
  end if;

  select count(*) into visible_count from public.profiles where id = profile_a_id;
  if visible_count <> 1 then
    raise exception 'RLS ERROR: User A could not read own profile (%)', visible_count;
  end if;

  -- Assert User A CANNOT update User B's profile
  update public.profiles set name = 'Hacked' where id = profile_b_id;
  get diagnostics updated_count = row_count;
  if updated_count <> 0 then
    raise exception 'RLS VIOLATION: User A updated User B profile';
  end if;

  -- Assert User A CANNOT delete User B's profile
  delete from public.profiles where id = profile_b_id;
  get diagnostics deleted_count = row_count;
  if deleted_count <> 0 then
    raise exception 'RLS VIOLATION: User A deleted User B profile';
  end if;

  -- Assert User A CANNOT insert a profile into User B's account
  begin
    insert into public.profiles (account_id, name, role, is_child)
    values (account_b_id, 'Injected Profile', 'member', false);
    raise exception 'RLS VIOLATION: User A inserted profile into User B account';
  exception
    when insufficient_privilege then
      null; -- Expected RLS rejection
  end;

  raise notice 'PASS: All cross-account RLS isolation checks succeeded for User A vs User B.';
end;
$$;

rollback;
