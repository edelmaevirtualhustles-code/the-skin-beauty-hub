-- Weekly email nudge (Demand, Gaps and App Review, recommendation 9).
-- Each Monday a Netlify scheduled function emails every business owner who
-- hasn't turned it off: this week's 3 actions, last week's bookings from
-- campaigns, and one ready-to-send message for a lapsed client.
-- The function uses the service role key; nothing here is callable by members.

alter table public.business_profile
  add column weekly_email boolean not null default true;

comment on column public.business_profile.weekly_email is 'Owner can switch off the Monday email in Brand settings.';
grant update (weekly_email) on public.business_profile to authenticated;

-- One row per business per week, so a retried run never emails twice.
create table public.nudge_sends (
  business_id uuid not null references public.businesses (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  sent_at timestamptz not null default now(),
  primary key (business_id, week_start)
);
comment on table public.nudge_sends is 'Weekly emails already sent. Written by the weekly-nudge function only.';

alter table public.nudge_sends enable row level security;
revoke all on public.nudge_sends from anon, authenticated;
-- No policies: only the service role (which bypasses RLS) reads or writes it.
grant select, insert on public.nudge_sends to service_role;

/** Who gets this week's email, with what to put in it. Seeds the week's actions if needed. */
create function public.weekly_nudge_recipients(p_week_start date)
returns table (
  business_id uuid,
  business_name text,
  owner_email text,
  booking_link text,
  bookings_last_week integer,
  actions text[]
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if extract(isodow from p_week_start) <> 1 then
    raise exception 'Weeks start on a Monday' using errcode = '22023';
  end if;

  insert into public.weekly_actions (business_id, week_start, position, title)
  select p.business_id, p_week_start, a.position, a.title
    from public.business_profile p
   cross join (values
     (0::smallint, 'Post this week’s campaign post'),
     (1::smallint, 'Send one message to a client you haven’t seen in a while'),
     (2::smallint, 'Check in: how many bookings came from your marketing?')
   ) as a (position, title)
   where p.weekly_email
  on conflict on constraint weekly_actions_business_id_week_start_position_key do nothing;

  return query
    select b.id,
           b.name,
           u.email::text,
           p.booking_link,
           coalesce((
             select sum(c.bookings)::integer from public.booking_checkins c
              where c.business_id = b.id
                and c.checkin_date >= p_week_start - 7
                and c.checkin_date < p_week_start
           ), 0),
           array(
             select w.title from public.weekly_actions w
              where w.business_id = b.id and w.week_start = p_week_start
              order by w.position
           )
      from public.businesses b
      join public.business_profile p on p.business_id = b.id
      join public.members m on m.business_id = b.id and m.role = 'owner'
      join auth.users u on u.id = m.user_id
     where p.weekly_email
       and u.email is not null
       and not exists (
         select 1 from public.nudge_sends s
          where s.business_id = b.id and s.week_start = p_week_start
       );
end;
$$;

revoke all on function public.weekly_nudge_recipients(date) from public, anon, authenticated;
grant execute on function public.weekly_nudge_recipients(date) to service_role;
