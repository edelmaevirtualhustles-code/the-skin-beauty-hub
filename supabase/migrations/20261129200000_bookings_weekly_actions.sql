-- Bookings from campaigns and this week's three actions.
-- From the Demand, Gaps and App Review: make bookings the headline number
-- (recommendations 4 and 5) and give members a short weekly plan they can
-- hand to staff.

-- ---------------------------------------------------------------------------
-- Booking check-ins: "how many bookings did this campaign bring?"
-- ---------------------------------------------------------------------------
create table public.booking_checkins (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  campaign text not null check (char_length(btrim(campaign)) between 1 and 80),
  checkin_date date not null default current_date,
  bookings integer not null check (bookings between 1 and 500),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
comment on table public.booking_checkins is 'Bookings a member says came from a campaign. Summed for the Home headline.';
create index booking_checkins_business_date on public.booking_checkins (business_id, checkin_date desc);

alter table public.booking_checkins enable row level security;

create policy "Members can view booking check-ins" on public.booking_checkins
  for select to authenticated using (public.is_member(business_id));
create policy "Owners and front of house record bookings" on public.booking_checkins
  for insert to authenticated
  with check (public.has_role(business_id, array['owner', 'front_of_house']::public.member_role[]));
create policy "Owners can remove a check-in" on public.booking_checkins
  for delete to authenticated
  using (public.has_role(business_id, array['owner']::public.member_role[]));

revoke all on public.booking_checkins from anon, authenticated;
grant select, delete on public.booking_checkins to authenticated;
grant insert (business_id, campaign, checkin_date, bookings) on public.booking_checkins to authenticated;

-- ---------------------------------------------------------------------------
-- This week's three actions
-- ---------------------------------------------------------------------------
create table public.weekly_actions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  position smallint not null check (position between 0 and 2),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  assignee public.member_role,
  done boolean not null default false,
  done_at timestamptz,
  unique (business_id, week_start, position),
  check (done = (done_at is not null))
);
comment on table public.weekly_actions is 'Three actions per business per week (weeks start on Monday). Any member can tick them off; owners assign them.';

alter table public.weekly_actions enable row level security;

create policy "Members can view weekly actions" on public.weekly_actions
  for select to authenticated using (public.is_member(business_id));
create policy "Members can tick off weekly actions" on public.weekly_actions
  for update to authenticated
  using (public.is_member(business_id))
  with check (public.is_member(business_id));

revoke all on public.weekly_actions from anon, authenticated;
grant select on public.weekly_actions to authenticated;
grant update (done, done_at) on public.weekly_actions to authenticated;

/** Creates this week's three default actions if they don't exist yet, and returns them. */
create function public.ensure_weekly_actions(p_business_id uuid, p_week_start date)
returns setof public.weekly_actions
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.is_member(p_business_id) then
    raise exception 'Not a member of this business' using errcode = '42501';
  end if;
  if extract(isodow from p_week_start) <> 1 then
    raise exception 'Weeks start on a Monday' using errcode = '22023';
  end if;
  insert into public.weekly_actions (business_id, week_start, position, title)
  values
    (p_business_id, p_week_start, 0, 'Post this week’s campaign post'),
    (p_business_id, p_week_start, 1, 'Send one message to a client you haven’t seen in a while'),
    (p_business_id, p_week_start, 2, 'Check in: how many bookings came from your marketing?')
  on conflict (business_id, week_start, position) do nothing;
  return query
    select * from public.weekly_actions
     where business_id = p_business_id and week_start = p_week_start
     order by position;
end;
$$;

revoke all on function public.ensure_weekly_actions(uuid, date) from public, anon;
grant execute on function public.ensure_weekly_actions(uuid, date) to authenticated;

/** Owners assign an action to a role (front of house, VA and so on), or clear it. */
create function public.assign_weekly_action(p_action_id uuid, p_assignee public.member_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business uuid;
begin
  select business_id into v_business from public.weekly_actions where id = p_action_id;
  if v_business is null or not public.has_role(v_business, array['owner']::public.member_role[]) then
    raise exception 'Only the owner can assign actions' using errcode = '42501';
  end if;
  update public.weekly_actions set assignee = p_assignee where id = p_action_id;
end;
$$;

revoke all on function public.assign_weekly_action(uuid, public.member_role) from public, anon;
grant execute on function public.assign_weekly_action(uuid, public.member_role) to authenticated;
