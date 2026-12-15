-- ============================================================================
-- Migration 0001: Foundation — Family Accounts & Profiles + RLS Isolation
-- Phase 1 (VAULT)
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Household Accounts (1-to-1 with Supabase Auth user)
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

-- ----------------------------------------------------------------------------
-- 2. Family Profiles (multiple members per household account)
-- ----------------------------------------------------------------------------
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
  -- Approved child/parental data fields (enforced in future AI/sharing phases)
  allow_ai_image_gen boolean not null default true,
  allow_external_sharing boolean not null default false,
  -- Optional per-profile unit overrides (fallback to household defaults)
  temp_unit text check (temp_unit is null or temp_unit in ('C', 'F')),
  measurement_unit text check (measurement_unit is null or measurement_unit in ('metric', 'imperial')),
  currency text check (currency is null or currency in ('INR', 'USD', 'EUR', 'GBP')),
  -- Privacy default: personal records are never shared automatically
  is_shared_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_role_child_sync check ((role = 'child') = is_child)
);

create index if not exists profiles_account_id_idx
  on public.profiles(account_id);

-- ----------------------------------------------------------------------------
-- 3. Updated-at Triggers & Auto-Provision Household Account on Signup
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists accounts_set_updated_at on public.accounts;
create trigger accounts_set_updated_at
  before update on public.accounts
  for each row execute function public.set_updated_at();

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.accounts (owner_user_id)
  values (new.id)
  on conflict (owner_user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 4. Row Level Security (RLS)
-- ----------------------------------------------------------------------------
alter table public.accounts enable row level security;
alter table public.accounts force row level security;

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

-- Accounts policies: only the owning auth user may read/write their household
drop policy if exists accounts_select_own on public.accounts;
create policy accounts_select_own
  on public.accounts for select
  using (owner_user_id = auth.uid());

drop policy if exists accounts_insert_own on public.accounts;
create policy accounts_insert_own
  on public.accounts for insert
  with check (owner_user_id = auth.uid());

drop policy if exists accounts_update_own on public.accounts;
create policy accounts_update_own
  on public.accounts for update
  using (owner_user_id = auth.uid())
  with check (owner_user_id = auth.uid());

drop policy if exists accounts_delete_own on public.accounts;
create policy accounts_delete_own
  on public.accounts for delete
  using (owner_user_id = auth.uid());

-- Profiles policies: only the owning household account may read/write profiles
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles for select
  using (
    exists (
      select 1 from public.accounts a
      where a.id = profiles.account_id
        and a.owner_user_id = auth.uid()
    )
  );

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own
  on public.profiles for insert
  with check (
    exists (
      select 1 from public.accounts a
      where a.id = profiles.account_id
        and a.owner_user_id = auth.uid()
    )
  );

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
  on public.profiles for update
  using (
    exists (
      select 1 from public.accounts a
      where a.id = profiles.account_id
        and a.owner_user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.accounts a
      where a.id = profiles.account_id
        and a.owner_user_id = auth.uid()
    )
  );

drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_delete_own
  on public.profiles for delete
  using (
    exists (
      select 1 from public.accounts a
      where a.id = profiles.account_id
        and a.owner_user_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- 5. Reusable Ownership Helper for Future Personal Tables (Phase 2+)
-- Every personal table MUST have a `profile_id` FK and enforce RLS with this.
-- ----------------------------------------------------------------------------
create or replace function public.owns_profile(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    join public.accounts a on a.id = p.account_id
    where p.id = target_profile_id
      and a.owner_user_id = auth.uid()
  );
$$;
