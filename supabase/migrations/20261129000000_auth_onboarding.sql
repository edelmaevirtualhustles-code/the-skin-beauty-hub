-- The Skin & Beauty Hub: businesses, memberships and business profile.
-- Phase 1 (authentication and personalised business onboarding).
--
-- Every table has Row Level Security. The tenant key is business_id and a
-- user's access comes from their row in public.members.
-- Businesses are created only through public.complete_onboarding(), which
-- creates the business, the owner membership and the profile atomically.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.member_role as enum ('owner', 'front_of_house', 'integrator', 'va');
create type public.business_type as enum ('clinic', 'salon', 'solo_therapist', 'mobile', 'skincare_retail');
create type public.workspace_mode as enum ('solo', 'team');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  country char(2) not null check (country ~ '^[A-Z]{2}$'),
  business_type public.business_type not null,
  workspace_mode public.workspace_mode not null default 'solo',
  created_by uuid not null references auth.users (id) on delete restrict,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.businesses is 'A skin or beauty business (the tenant).';

create table public.members (
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null,
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index members_user_id_idx on public.members (user_id);
comment on table public.members is 'Who can access a business, and with which role.';

create table public.business_profile (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  -- [{ "name": text, "price": number }], at most 50 services.
  services jsonb not null default '[]'::jsonb
    check (jsonb_typeof(services) = 'array' and jsonb_array_length(services) <= 50),
  booking_link text check (booking_link is null or (booking_link ~* '^https?://' and char_length(booking_link) <= 500)),
  brand_voice text[] not null default '{}'
    check (cardinality(brand_voice) <= 3),
  sample_post text check (sample_post is null or char_length(sample_post) <= 2200),
  updated_at timestamptz not null default now()
);
comment on table public.business_profile is 'Services, prices, booking link and brand voice that auto-fill campaigns.';

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------
create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger businesses_updated_at before update on public.businesses
  for each row execute function public.set_updated_at();
create trigger business_profile_updated_at before update on public.business_profile
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Access helpers. SECURITY DEFINER so policies can read members without
-- recursing into members' own policies.
-- ---------------------------------------------------------------------------
create function public.is_member(p_business_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.business_id = p_business_id and m.user_id = (select auth.uid())
  );
$$;

create function public.has_role(p_business_id uuid, p_roles public.member_role[]) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and m.role = any (p_roles)
  );
$$;

revoke all on function public.is_member(uuid) from public, anon;
revoke all on function public.has_role(uuid, public.member_role[]) from public, anon;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.has_role(uuid, public.member_role[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.businesses enable row level security;
alter table public.members enable row level security;
alter table public.business_profile enable row level security;

-- businesses: members read; owners update. No direct insert or delete.
create policy "Members can view their business"
  on public.businesses for select to authenticated
  using (public.is_member(id));

create policy "Owners can update their business"
  on public.businesses for update to authenticated
  using (public.has_role(id, array['owner']::public.member_role[]))
  with check (public.has_role(id, array['owner']::public.member_role[]));

-- members: everyone in a business can see the team. Changes to membership
-- (invites, role changes) arrive with team delegation in a later phase.
create policy "Members can view their team"
  on public.members for select to authenticated
  using (public.is_member(business_id));

-- business_profile: members read; owners update.
create policy "Members can view the business profile"
  on public.business_profile for select to authenticated
  using (public.is_member(business_id));

create policy "Owners can update the business profile"
  on public.business_profile for update to authenticated
  using (public.has_role(business_id, array['owner']::public.member_role[]))
  with check (public.has_role(business_id, array['owner']::public.member_role[]));

-- Column privileges: clients may not rewrite ownership or audit columns.
revoke all on public.businesses from anon, authenticated;
revoke all on public.members from anon, authenticated;
revoke all on public.business_profile from anon, authenticated;
grant select on public.businesses to authenticated;
grant update (name, country, business_type, workspace_mode) on public.businesses to authenticated;
grant select on public.members to authenticated;
grant select on public.business_profile to authenticated;
grant update (currency, services, booking_link, brand_voice, sample_post) on public.business_profile to authenticated;

-- ---------------------------------------------------------------------------
-- Onboarding
-- ---------------------------------------------------------------------------
create function public.complete_onboarding(
  p_name text,
  p_country text,
  p_currency text,
  p_business_type public.business_type,
  p_workspace_mode public.workspace_mode,
  p_services jsonb,
  p_booking_link text,
  p_brand_voice text[],
  p_sample_post text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_business uuid;
  v_service jsonb;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  -- v1: one business per owner account. Prevents duplicates from double taps.
  if exists (select 1 from public.members where user_id = v_user and role = 'owner') then
    raise exception 'This account already has a business' using errcode = '23505';
  end if;

  if p_name is null or char_length(btrim(p_name)) not between 1 and 120 then
    raise exception 'Business name is required' using errcode = '22023';
  end if;
  if p_country is null or p_country !~ '^[A-Za-z]{2}$' then
    raise exception 'Country must be a two-letter ISO code' using errcode = '22023';
  end if;
  if p_currency is null or p_currency !~ '^[A-Za-z]{3}$' then
    raise exception 'Currency must be a three-letter ISO code' using errcode = '22023';
  end if;

  if p_services is null or jsonb_typeof(p_services) <> 'array' or jsonb_array_length(p_services) = 0 then
    raise exception 'Add at least one service' using errcode = '22023';
  end if;
  for v_service in select * from jsonb_array_elements(p_services) loop
    if jsonb_typeof(v_service -> 'name') <> 'string'
       or char_length(btrim(v_service ->> 'name')) not between 1 and 80
       or jsonb_typeof(v_service -> 'price') <> 'number'
       or (v_service ->> 'price')::numeric < 0
       or (v_service ->> 'price')::numeric > 100000 then
      raise exception 'Each service needs a name and a price' using errcode = '22023';
    end if;
  end loop;

  if p_brand_voice is null or cardinality(p_brand_voice) <> 3
     or exists (select 1 from unnest(p_brand_voice) w where char_length(btrim(w)) not between 1 and 24) then
    raise exception 'Brand voice needs three words' using errcode = '22023';
  end if;

  insert into public.businesses (name, country, business_type, workspace_mode, created_by, onboarding_completed_at)
  values (btrim(p_name), upper(p_country), p_business_type, p_workspace_mode, v_user, now())
  returning id into v_business;

  insert into public.members (business_id, user_id, role)
  values (v_business, v_user, 'owner');

  insert into public.business_profile (business_id, currency, services, booking_link, brand_voice, sample_post)
  values (
    v_business,
    upper(p_currency),
    p_services,
    nullif(btrim(p_booking_link), ''),
    p_brand_voice,
    nullif(btrim(p_sample_post), '')
  );

  return v_business;
end;
$$;

revoke all on function public.complete_onboarding(text, text, text, public.business_type, public.workspace_mode, jsonb, text, text[], text) from public, anon;
grant execute on function public.complete_onboarding(text, text, text, public.business_type, public.workspace_mode, jsonb, text, text[], text) to authenticated;
