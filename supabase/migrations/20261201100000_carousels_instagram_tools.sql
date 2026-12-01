-- Carousel editor and Instagram writing tools (the parts that need nothing
-- from Meta). See the Application Specification, "Carousel editor" and
-- "Instagram tools and connection". The Instagram connection itself comes in
-- a later migration, once the Meta app exists.

-- ---------------------------------------------------------------------------
-- Voice profile and Instagram handle, on the business profile
-- ---------------------------------------------------------------------------
alter table public.business_profile
  add column instagram_handle text not null default ''
    check (instagram_handle = '' or instagram_handle ~ '^[A-Za-z0-9._]{1,30}$'),
  add column voice_guide text not null default '' check (char_length(voice_guide) <= 3000),
  add column voice_samples text[] not null default '{}'
    check (cardinality(voice_samples) <= 3);
comment on column public.business_profile.voice_guide is
  'How the business sounds: words they use, words they never say, who they talk to. Every writing tool reads it.';
comment on column public.business_profile.voice_samples is 'Up to three captions or scripts in the business''s own words.';

/** Owners and marketing integrators save the Instagram handle and voice profile. */
create function public.save_instagram_profile(p_business_id uuid, p_handle text, p_voice_guide text, p_voice_samples text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_samples text[] := coalesce(p_voice_samples, '{}');
  v_sample text;
begin
  if not public.has_role(p_business_id, array['owner', 'integrator']::public.member_role[]) then
    raise exception 'Only the owner or a marketing integrator can change the voice profile' using errcode = '42501';
  end if;
  foreach v_sample in array v_samples loop
    if char_length(v_sample) > 2200 then
      raise exception 'Keep each sample under 2,200 characters' using errcode = '22023';
    end if;
  end loop;
  update public.business_profile
     set instagram_handle = ltrim(btrim(coalesce(p_handle, '')), '@'),
         voice_guide = btrim(coalesce(p_voice_guide, '')),
         voice_samples = array(select btrim(s) from unnest(v_samples) as s where btrim(s) <> '')
   where business_id = p_business_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Carousels
-- ---------------------------------------------------------------------------
create type public.carousel_status as enum ('draft', 'approved');

create table public.carousels (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  caption text not null default '' check (char_length(caption) <= 2200),
  accent text not null default '#650D28' check (accent ~ '^#[0-9A-Fa-f]{6}$'),
  event_id uuid references public.events (id) on delete set null,
  status public.carousel_status not null default 'draft',
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'approved') = (approved_at is not null))
);
create index carousels_business on public.carousels (business_id, updated_at desc);
create trigger carousels_updated_at before update on public.carousels
  for each row execute function public.set_updated_at();
comment on table public.carousels is 'Instagram carousels made in the carousel editor. Written through save_carousel and approve_carousel.';

create table public.carousel_slides (
  id uuid primary key default gen_random_uuid(),
  carousel_id uuid not null references public.carousels (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  position smallint not null check (position between 1 and 10),
  kind text not null check (kind in ('cover', 'stat', 'step', 'proof', 'cta')),
  background text not null check (background in ('brand', 'blush', 'offwhite')),
  label text not null default '' check (char_length(label) <= 40),
  headline text not null default '' check (char_length(headline) <= 140),
  body text not null default '' check (char_length(body) <= 400),
  stat text not null default '' check (char_length(stat) <= 12),
  image_path text check (image_path is null or char_length(image_path) <= 300),
  alt_text text not null default '' check (char_length(alt_text) <= 300),
  unique (carousel_id, position)
);
comment on table public.carousel_slides is 'The slides of a carousel, 2 to 10, replaced together by save_carousel.';

alter table public.carousels enable row level security;
alter table public.carousel_slides enable row level security;
create policy "Members can view carousels" on public.carousels
  for select to authenticated using (public.is_member(business_id));
create policy "Owners and integrators create carousels" on public.carousels
  for insert to authenticated
  with check (public.has_role(business_id, array['owner', 'integrator']::public.member_role[]) and status = 'draft');
create policy "Owners and integrators delete carousels" on public.carousels
  for delete to authenticated using (public.has_role(business_id, array['owner', 'integrator']::public.member_role[]));
create policy "Members can view carousel slides" on public.carousel_slides
  for select to authenticated using (public.is_member(business_id));
revoke all on public.carousels from anon, authenticated;
revoke all on public.carousel_slides from anon, authenticated;
grant select, delete on public.carousels to authenticated;
grant insert (business_id, title, caption, accent, event_id) on public.carousels to authenticated;
grant select on public.carousel_slides to authenticated;

/**
 * Saves a carousel and all its slides in one go. Any change to an approved
 * carousel sends it back to draft, so the owner always approves what is posted.
 * p_slides is [{kind, background, label, headline, body, stat, image_path, alt_text}] in order.
 */
create function public.save_carousel(p_carousel_id uuid, p_title text, p_caption text, p_accent text, p_slides jsonb)
returns public.carousels
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.carousels;
  v_before jsonb;
  v_after jsonb;
begin
  select * into v_row from public.carousels where id = p_carousel_id;
  if v_row.id is null or not public.has_role(v_row.business_id, array['owner', 'integrator']::public.member_role[]) then
    raise exception 'Only the owner or a marketing integrator can edit this carousel' using errcode = '42501';
  end if;
  if jsonb_typeof(p_slides) <> 'array' or jsonb_array_length(p_slides) not between 2 and 10 then
    raise exception 'A carousel has 2 to 10 slides' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_slides) as s
     where s ->> 'image_path' is not null
       and public.storage_business_id(s ->> 'image_path') is distinct from v_row.business_id
  ) then
    raise exception 'Photos must come from this business' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(to_jsonb(s) - 'id' - 'carousel_id' - 'business_id' order by s.position), '[]')
    into v_before from public.carousel_slides s where s.carousel_id = p_carousel_id;

  delete from public.carousel_slides where carousel_id = p_carousel_id;
  insert into public.carousel_slides (carousel_id, business_id, position, kind, background, label, headline, body, stat, image_path, alt_text)
  select p_carousel_id, v_row.business_id, e.ord::smallint, e.s ->> 'kind', e.s ->> 'background',
         coalesce(e.s ->> 'label', ''), coalesce(e.s ->> 'headline', ''), coalesce(e.s ->> 'body', ''), coalesce(e.s ->> 'stat', ''),
         nullif(e.s ->> 'image_path', ''), coalesce(e.s ->> 'alt_text', '')
    from jsonb_array_elements(p_slides) with ordinality as e (s, ord);

  select coalesce(jsonb_agg(to_jsonb(s) - 'id' - 'carousel_id' - 'business_id' order by s.position), '[]')
    into v_after from public.carousel_slides s where s.carousel_id = p_carousel_id;

  update public.carousels c
     set title = btrim(p_title),
         caption = coalesce(p_caption, ''),
         accent = coalesce(p_accent, c.accent),
         status = case when c.status = 'approved' and v_before = v_after and c.caption = coalesce(p_caption, '') and c.title = btrim(p_title)
                       then 'approved' else 'draft' end::public.carousel_status,
         approved_by = case when c.status = 'approved' and v_before = v_after and c.caption = coalesce(p_caption, '') and c.title = btrim(p_title)
                            then c.approved_by end,
         approved_at = case when c.status = 'approved' and v_before = v_after and c.caption = coalesce(p_caption, '') and c.title = btrim(p_title)
                            then c.approved_at end
   where c.id = p_carousel_id
  returning * into v_row;
  return v_row;
end;
$$;

/** The owner approves a carousel before it is shared or posted. */
create function public.approve_carousel(p_carousel_id uuid)
returns public.carousels
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.carousels;
begin
  select * into v_row from public.carousels where id = p_carousel_id;
  if v_row.id is null or not public.has_role(v_row.business_id, array['owner']::public.member_role[]) then
    raise exception 'Only the owner can approve a carousel' using errcode = '42501';
  end if;
  if (select count(*) from public.carousel_slides where carousel_id = p_carousel_id) < 2 then
    raise exception 'A carousel needs at least 2 slides' using errcode = '22023';
  end if;
  update public.carousels set status = 'approved', approved_by = (select auth.uid()), approved_at = now()
   where id = p_carousel_id returning * into v_row;
  return v_row;
end;
$$;

-- Carousel photos: private bucket, one folder per business ("<business_id>/<file>").
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('carousel-images', 'carousel-images', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "Members can view carousel photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'carousel-images' and public.is_member(public.storage_business_id(name)));
create policy "Owners and integrators add carousel photos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'carousel-images' and public.has_role(public.storage_business_id(name), array['owner', 'integrator']::public.member_role[]));
create policy "Owners and integrators remove carousel photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'carousel-images' and public.has_role(public.storage_business_id(name), array['owner', 'integrator']::public.member_role[]));

-- ---------------------------------------------------------------------------
-- Saved results from the Instagram writing tools
-- ---------------------------------------------------------------------------
create table public.ig_drafts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  kind text not null check (kind in ('reel', 'caption', 'human', 'plan', 'profile', 'reply', 'review', 'hook')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  input text not null default '' check (char_length(input) <= 6000),
  output text not null check (char_length(output) between 1 and 12000),
  meta jsonb not null default '{}',
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index ig_drafts_business on public.ig_drafts (business_id, created_at desc);
comment on table public.ig_drafts is 'Saved reel scripts, captions, plans and replies from the Instagram tools. Nothing here is ever posted automatically.';

alter table public.ig_drafts enable row level security;
create policy "Members can view Instagram drafts" on public.ig_drafts
  for select to authenticated using (public.is_member(business_id));
create policy "Owners and integrators save Instagram drafts" on public.ig_drafts
  for insert to authenticated
  with check (public.has_role(business_id, array['owner', 'integrator']::public.member_role[]));
create policy "Owners and integrators delete Instagram drafts" on public.ig_drafts
  for delete to authenticated using (public.has_role(business_id, array['owner', 'integrator']::public.member_role[]));
revoke all on public.ig_drafts from anon, authenticated;
grant select, delete on public.ig_drafts to authenticated;
grant insert (business_id, kind, title, input, output, meta) on public.ig_drafts to authenticated;

revoke all on function public.save_instagram_profile(uuid, text, text, text[]) from public, anon;
revoke all on function public.save_carousel(uuid, text, text, text, jsonb) from public, anon;
revoke all on function public.approve_carousel(uuid) from public, anon;
grant execute on function public.save_instagram_profile(uuid, text, text, text[]) to authenticated;
grant execute on function public.save_carousel(uuid, text, text, text, jsonb) to authenticated;
grant execute on function public.approve_carousel(uuid) to authenticated;
