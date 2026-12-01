-- Events & Community Builder, phase 1: the quarterly event planner, event
-- templates, editable campaign kits, the shared task list, a daily cap on AI
-- writing, and the "offers injectable treatments" flag that switches on the
-- aesthetics safeguards. See the Application Specification, "Events &
-- Community Builder".

-- ---------------------------------------------------------------------------
-- Aesthetics safeguards switch
-- ---------------------------------------------------------------------------
alter table public.business_profile
  add column offers_injectables boolean not null default false;
comment on column public.business_profile.offers_injectables is
  'The business offers cosmetic injectables. Event and creator campaigns then stay on non-injectable skin services and education.';
grant update (offers_injectables) on public.business_profile to authenticated;

-- ---------------------------------------------------------------------------
-- Event templates (12 categories, shared by every business)
-- ---------------------------------------------------------------------------
create type public.event_category as enum (
  'new_client_welcome', 'consultation_day', 'education_workshop', 'masterclass',
  'creator_event', 'vip_appreciation', 'product_launch', 'seasonal',
  'networking', 'local_collaboration', 'membership_intro', 'loyalty'
);

create table public.event_templates (
  id uuid primary key default gen_random_uuid(),
  -- Null = a shared template. A business id = that business's own template (later phase).
  business_id uuid references public.businesses (id) on delete cascade,
  category public.event_category not null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  objective text not null check (char_length(btrim(objective)) between 1 and 200),
  description text not null check (char_length(description) <= 600),
  created_at timestamptz not null default now()
);
create unique index event_templates_shared_category on public.event_templates (category) where business_id is null;
comment on table public.event_templates is 'Event templates. Rows without a business are the shared library; owners will save their own in a later phase.';

alter table public.event_templates enable row level security;
create policy "Everyone signed in reads shared templates; members read their own" on public.event_templates
  for select to authenticated using (business_id is null or public.is_member(business_id));
revoke all on public.event_templates from anon, authenticated;
grant select on public.event_templates to authenticated;

insert into public.event_templates (category, name, objective, description) values
  ('new_client_welcome', 'New Client Welcome Evening', 'Meet new local clients and book first consultations', 'A relaxed evening for people who have never visited: a tour, a short skin talk and a first-visit offer.'),
  ('consultation_day', 'Skin Consultation Day', 'Fill the book with skin consultations', 'A day of short one-to-one skin consultations with a tailored plan for each guest.'),
  ('education_workshop', 'Skincare Education Workshop', 'Build trust by teaching, then invite guests to book', 'A small-group workshop on one skin topic, such as building a routine or protecting skin in the sun.'),
  ('masterclass', 'Beauty Masterclass', 'Show your expertise and sell the products you use', 'A hands-on masterclass where guests learn a technique and try the products.'),
  ('creator_event', 'Local Creator Evening', 'Reach new local audiences through creators', 'An evening for local creators to experience your services and share them, with paid or gifted posts clearly disclosed.'),
  ('vip_appreciation', 'VIP Client Appreciation', 'Thank loyal clients and encourage rebooking and referrals', 'An invitation-only thank-you event for your most loyal clients.'),
  ('product_launch', 'Product Launch', 'Launch a new product or service with a full room', 'An event to introduce a new product, service or range, with demonstrations and a launch offer.'),
  ('seasonal', 'Seasonal Skin Event', 'Help clients prepare their skin for the season ahead', 'A seasonal event about what the change of season means for skin, with seasonal treatment plans.'),
  ('networking', 'Community Networking Morning', 'Build local relationships that send you clients', 'A morning for local business owners and community members to meet and connect.'),
  ('local_collaboration', 'Local Business Collaboration', 'Share audiences with a complementary local business', 'A joint event with a gym, boutique, cafe or wellness studio, promoted by both businesses.'),
  ('membership_intro', 'Membership Introduction Evening', 'Sign clients up to your membership or treatment plan', 'An evening that explains your membership or plan, with a founding-member offer.'),
  ('loyalty', 'Client Loyalty Experience', 'Reward regulars and bring lapsed clients back', 'A loyalty event with rewards for regular clients and a welcome back for those you have not seen in a while.');

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------
create type public.event_status as enum ('planned', 'completed', 'archived');

create table public.events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  template_id uuid references public.event_templates (id) on delete set null,
  category public.event_category not null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  objective text not null default '' check (char_length(objective) <= 200),
  event_date date not null,
  start_time text not null default '' check (start_time = '' or start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  location text not null default '' check (char_length(location) <= 200),
  capacity integer check (capacity between 1 and 5000),
  budget numeric(12, 2) check (budget >= 0),
  audience text not null default '' check (char_length(audience) <= 200),
  services text[] not null default '{}' check (cardinality(services) <= 10),
  offer text not null default '' check (char_length(offer) <= 200),
  booking_link text check (booking_link is null or booking_link ~ '^https?://'),
  status public.event_status not null default 'planned',
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.events is 'Quarterly and one-off events. Four suggested per year, one per quarter.';
create index events_business_date on public.events (business_id, event_date);
create trigger events_updated_at before update on public.events
  for each row execute function public.set_updated_at();

alter table public.events enable row level security;
create policy "Members can view events" on public.events
  for select to authenticated using (public.is_member(business_id));
create policy "Owners and integrators plan events" on public.events
  for insert to authenticated
  with check (public.has_role(business_id, array['owner', 'integrator']::public.member_role[]));
create policy "Owners and integrators edit events" on public.events
  for update to authenticated
  using (public.has_role(business_id, array['owner', 'integrator']::public.member_role[]))
  with check (public.has_role(business_id, array['owner', 'integrator']::public.member_role[]));

revoke all on public.events from anon, authenticated;
grant select on public.events to authenticated;
grant insert (business_id, template_id, category, name, objective, event_date, start_time, location, capacity, budget, audience, services, offer, booking_link)
  on public.events to authenticated;
grant update (name, objective, event_date, start_time, location, capacity, budget, audience, services, offer, booking_link, status)
  on public.events to authenticated;

-- ---------------------------------------------------------------------------
-- Campaign kit assets (19 per event)
-- ---------------------------------------------------------------------------
create type public.asset_status as enum ('draft', 'needs_review', 'approved');

create table public.event_assets (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  kind text not null check (kind in (
    'announcement', 'save_the_date', 'landing_page', 'registration_form', 'instagram_captions',
    'story_sequence', 'reel_scripts', 'facebook_event', 'email_invitation', 'sms_invitation',
    'countdown', 'reminders', 'collaboration_outreach', 'front_of_house', 'run_sheet',
    'thank_you', 'consultation_follow_up', 'nurture_sequence', 'feedback_questionnaire'
  )),
  content text not null check (char_length(content) between 1 and 6000),
  status public.asset_status not null default 'draft',
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (event_id, kind),
  check ((status = 'approved') = (approved_at is not null))
);
comment on table public.event_assets is 'Editable campaign kit for an event. Written through save_event_assets and approve_event_asset only.';

alter table public.event_assets enable row level security;
create policy "Members can view event assets" on public.event_assets
  for select to authenticated using (public.is_member(business_id));
revoke all on public.event_assets from anon, authenticated;
grant select on public.event_assets to authenticated;

/**
 * Saves one or more kit assets for an event (insert or replace). Saving changed
 * text clears an approval. p_assets is [{kind, content, needs_review}].
 */
create function public.save_event_assets(p_event_id uuid, p_assets jsonb)
returns setof public.event_assets
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business uuid;
begin
  select business_id into v_business from public.events where id = p_event_id;
  if v_business is null or not public.has_role(v_business, array['owner', 'integrator']::public.member_role[]) then
    raise exception 'Only the owner or a marketing integrator can edit this campaign' using errcode = '42501';
  end if;
  if jsonb_typeof(p_assets) <> 'array' or jsonb_array_length(p_assets) not between 1 and 19 then
    raise exception 'Send between 1 and 19 assets' using errcode = '22023';
  end if;

  return query
    insert into public.event_assets as a (event_id, business_id, kind, content, status)
    select p_event_id, v_business, x.kind, x.content,
           case when coalesce(x.needs_review, false) then 'needs_review' else 'draft' end::public.asset_status
      from jsonb_to_recordset(p_assets) as x (kind text, content text, needs_review boolean)
    on conflict (event_id, kind) do update
      set content = excluded.content,
          status = case
            when a.content = excluded.content and a.status = 'approved' then a.status
            else excluded.status end,
          approved_by = case when a.content = excluded.content then a.approved_by end,
          approved_at = case when a.content = excluded.content and a.status = 'approved' then a.approved_at end,
          updated_at = now()
    returning a.*;
end;
$$;

/** Owner approves an asset (the human review the spec requires). */
create function public.approve_event_asset(p_asset_id uuid)
returns public.event_assets
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.event_assets;
begin
  select * into v_row from public.event_assets where id = p_asset_id;
  if v_row.id is null or not public.has_role(v_row.business_id, array['owner']::public.member_role[]) then
    raise exception 'Only the owner can approve marketing' using errcode = '42501';
  end if;
  update public.event_assets
     set status = 'approved', approved_by = (select auth.uid()), approved_at = now()
   where id = p_asset_id
   returning * into v_row;
  return v_row;
end;
$$;

/** Copies an event (new date) with its kit. Approvals are not copied. */
create function public.duplicate_event(p_event_id uuid, p_event_date date)
returns public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_src public.events;
  v_new public.events;
begin
  select * into v_src from public.events where id = p_event_id;
  if v_src.id is null or not public.has_role(v_src.business_id, array['owner', 'integrator']::public.member_role[]) then
    raise exception 'Only the owner or a marketing integrator can duplicate events' using errcode = '42501';
  end if;
  insert into public.events (business_id, template_id, category, name, objective, event_date, start_time,
                             location, capacity, budget, audience, services, offer, booking_link, created_by)
  values (v_src.business_id, v_src.template_id, v_src.category, left(v_src.name || ' (copy)', 80), v_src.objective,
          p_event_date, v_src.start_time, v_src.location, v_src.capacity, v_src.budget, v_src.audience,
          v_src.services, v_src.offer, v_src.booking_link, (select auth.uid()))
  returning * into v_new;
  insert into public.event_assets (event_id, business_id, kind, content, status)
  select v_new.id, v_new.business_id, kind, content,
         case when status = 'approved' then 'needs_review' else status end
    from public.event_assets where event_id = p_event_id;
  return v_new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Shared tasks (events now, campaigns later)
-- ---------------------------------------------------------------------------
create type public.task_status as enum ('todo', 'done');

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  event_id uuid references public.events (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  instructions text not null default '' check (char_length(instructions) <= 2000),
  copy_text text not null default '' check (char_length(copy_text) <= 6000),
  links text[] not null default '{}' check (cardinality(links) <= 5),
  due_date date,
  assignee public.member_role,
  needs_approval boolean not null default false,
  status public.task_status not null default 'todo',
  done_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((status = 'done') = (done_at is not null))
);
comment on table public.tasks is 'Delegated or personal tasks. Solo operators use the same list as a checklist.';
create index tasks_business_event on public.tasks (business_id, event_id);

alter table public.tasks enable row level security;
create policy "Members can view tasks" on public.tasks
  for select to authenticated using (public.is_member(business_id));
create policy "Owners and integrators create tasks" on public.tasks
  for insert to authenticated
  with check (public.has_role(business_id, array['owner', 'integrator']::public.member_role[]));
create policy "Members tick off tasks" on public.tasks
  for update to authenticated
  using (public.is_member(business_id)) with check (public.is_member(business_id));
create policy "Owners remove tasks" on public.tasks
  for delete to authenticated using (public.has_role(business_id, array['owner']::public.member_role[]));

revoke all on public.tasks from anon, authenticated;
grant select, delete on public.tasks to authenticated;
grant insert (business_id, event_id, title, instructions, copy_text, links, due_date, assignee, needs_approval)
  on public.tasks to authenticated;
grant update (status, done_at) on public.tasks to authenticated;

-- ---------------------------------------------------------------------------
-- AI writing: a daily cap per business, claimed by the ai-generate function
-- ---------------------------------------------------------------------------
create table public.ai_generations (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index ai_generations_business_time on public.ai_generations (business_id, created_at desc);
alter table public.ai_generations enable row level security;
revoke all on public.ai_generations from anon, authenticated;

/** Records one AI rewrite if the business is under today's cap (40). Returns how many are left, or -1 when the cap is reached. */
create function public.claim_ai_generation(p_business_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_used integer;
  v_cap constant integer := 40;
begin
  if (select auth.uid()) is null
     or not public.has_role(p_business_id, array['owner', 'integrator']::public.member_role[]) then
    raise exception 'Only the owner or a marketing integrator can use AI writing' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_business_id::text));
  select count(*) into v_used from public.ai_generations
   where business_id = p_business_id and created_at > now() - interval '1 day';
  if v_used >= v_cap then
    return -1;
  end if;
  insert into public.ai_generations (business_id) values (p_business_id);
  return v_cap - v_used - 1;
end;
$$;

revoke all on function public.save_event_assets(uuid, jsonb) from public, anon;
revoke all on function public.approve_event_asset(uuid) from public, anon;
revoke all on function public.duplicate_event(uuid, date) from public, anon;
revoke all on function public.claim_ai_generation(uuid) from public, anon;
grant execute on function public.save_event_assets(uuid, jsonb) to authenticated;
grant execute on function public.approve_event_asset(uuid) to authenticated;
grant execute on function public.duplicate_event(uuid, date) to authenticated;
grant execute on function public.claim_ai_generation(uuid) to authenticated;
