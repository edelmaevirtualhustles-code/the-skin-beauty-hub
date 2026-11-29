-- The Skin & Beauty Hub: brand settings (font style, logo), invoices and purchases.

-- ---------------------------------------------------------------------------
-- Brand and invoice details on the business profile
-- ---------------------------------------------------------------------------
alter table public.business_profile
  add column font_style text not null default 'elegant' check (font_style in ('elegant', 'modern')),
  add column logo_path text check (logo_path is null or char_length(logo_path) <= 300),
  add column address text check (address is null or char_length(address) <= 300),
  add column business_number text check (business_number is null or char_length(business_number) <= 40),
  add column tax_name text not null default 'Tax' check (char_length(tax_name) between 1 and 20),
  add column tax_rate numeric(5, 2) not null default 0 check (tax_rate >= 0 and tax_rate <= 100);

comment on column public.business_profile.font_style is 'Elegant: Libre Baskerville headings. Modern: Poppins Bold headings. Body is Poppins.';
comment on column public.business_profile.tax_rate is 'Prices are entered tax-inclusive; invoices show the tax portion.';

grant update (font_style, logo_path, address, business_number, tax_name, tax_rate)
  on public.business_profile to authenticated;

-- ---------------------------------------------------------------------------
-- Logo storage: private bucket, one folder per business ("<business_id>/logo.png").
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('business-logos', 'business-logos', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create function public.storage_business_id(p_name text) returns uuid
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_first text := split_part(p_name, '/', 1);
begin
  if v_first ~ '^[0-9a-fA-F-]{36}$' then
    return v_first::uuid;
  end if;
  return null;
end;
$$;

create policy "Members can view their business logo"
  on storage.objects for select to authenticated
  using (bucket_id = 'business-logos' and public.is_member(public.storage_business_id(name)));

create policy "Owners can upload their business logo"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'business-logos' and public.has_role(public.storage_business_id(name), array['owner']::public.member_role[]));

create policy "Owners can replace their business logo"
  on storage.objects for update to authenticated
  using (bucket_id = 'business-logos' and public.has_role(public.storage_business_id(name), array['owner']::public.member_role[]))
  with check (bucket_id = 'business-logos' and public.has_role(public.storage_business_id(name), array['owner']::public.member_role[]));

create policy "Owners can remove their business logo"
  on storage.objects for delete to authenticated
  using (bucket_id = 'business-logos' and public.has_role(public.storage_business_id(name), array['owner']::public.member_role[]));

-- ---------------------------------------------------------------------------
-- Invoices
-- ---------------------------------------------------------------------------
create type public.invoice_status as enum ('draft', 'sent', 'paid', 'void');
create type public.purchase_status as enum ('paid', 'unpaid');

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  number text not null check (char_length(number) between 1 and 30),
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 120),
  customer_email text check (customer_email is null or char_length(customer_email) <= 254),
  issue_date date not null default current_date,
  due_date date,
  status public.invoice_status not null default 'draft',
  paid_on date,
  payment_method text check (payment_method is null or char_length(payment_method) <= 40),
  discount numeric(12, 2) not null default 0 check (discount >= 0),
  notes text check (notes is null or char_length(notes) <= 2000),
  accent text not null default '#650D28' check (accent ~ '^#[0-9A-Fa-f]{6}$'),
  font_style text not null default 'business' check (font_style in ('business', 'elegant', 'modern')),
  -- Snapshot of the business settings when the invoice was saved, so later
  -- changes to tax or currency never alter an issued invoice.
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  tax_name text not null,
  tax_rate numeric(5, 2) not null check (tax_rate >= 0 and tax_rate <= 100),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, number),
  check (due_date is null or due_date >= issue_date),
  check ((status = 'paid') = (paid_on is not null))
);
create index invoices_business_idx on public.invoices (business_id, issue_date desc);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  position int not null check (position >= 0),
  kind text not null default 'service' check (kind in ('service', 'product')),
  description text not null check (char_length(btrim(description)) between 1 and 200),
  quantity numeric(10, 2) not null check (quantity > 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0)
);
create index invoice_items_invoice_idx on public.invoice_items (invoice_id, position);

create table public.invoice_counters (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  last_number int not null default 0
);

create trigger invoices_updated_at before update on public.invoices
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Purchases (stock, equipment, marketing and other spending)
-- ---------------------------------------------------------------------------
create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  supplier text not null check (char_length(btrim(supplier)) between 1 and 120),
  description text check (description is null or char_length(description) <= 300),
  category text not null default 'Other' check (category in ('Stock', 'Equipment', 'Marketing', 'Rent and utilities', 'Other')),
  purchase_date date not null default current_date,
  amount numeric(12, 2) not null check (amount > 0),
  status public.purchase_status not null default 'paid',
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index purchases_business_idx on public.purchases (business_id, purchase_date desc);
create trigger purchases_updated_at before update on public.purchases
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- Invoices: every member can view; owners and front of house can create and
-- update; only owners can delete. Purchases: owners only.
-- ---------------------------------------------------------------------------
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.invoice_counters enable row level security;
alter table public.purchases enable row level security;

create policy "Members can view invoices" on public.invoices for select to authenticated
  using (public.is_member(business_id));
create policy "Owners and front of house can update invoices" on public.invoices for update to authenticated
  using (public.has_role(business_id, array['owner', 'front_of_house']::public.member_role[]))
  with check (public.has_role(business_id, array['owner', 'front_of_house']::public.member_role[]));
create policy "Owners can delete invoices" on public.invoices for delete to authenticated
  using (public.has_role(business_id, array['owner']::public.member_role[]));

create policy "Members can view invoice items" on public.invoice_items for select to authenticated
  using (public.is_member(business_id));

create policy "Owners can view purchases" on public.purchases for select to authenticated
  using (public.has_role(business_id, array['owner']::public.member_role[]));
create policy "Owners can add purchases" on public.purchases for insert to authenticated
  with check (public.has_role(business_id, array['owner']::public.member_role[]));
create policy "Owners can update purchases" on public.purchases for update to authenticated
  using (public.has_role(business_id, array['owner']::public.member_role[]))
  with check (public.has_role(business_id, array['owner']::public.member_role[]));
create policy "Owners can delete purchases" on public.purchases for delete to authenticated
  using (public.has_role(business_id, array['owner']::public.member_role[]));

revoke all on public.invoices, public.invoice_items, public.invoice_counters, public.purchases from anon, authenticated;
grant select on public.invoices, public.invoice_items to authenticated;
-- Status changes go through the table; content changes go through save_invoice().
grant update (status, paid_on, payment_method) on public.invoices to authenticated;
grant delete on public.invoices to authenticated;
grant select, insert, delete on public.purchases to authenticated;
grant update (supplier, description, category, purchase_date, amount, status) on public.purchases to authenticated;

-- ---------------------------------------------------------------------------
-- save_invoice: creates or updates an invoice and replaces its lines in one
-- transaction. New invoices get the next number for the business (INV-0001).
-- ---------------------------------------------------------------------------
create function public.save_invoice(
  p_business_id uuid,
  p_invoice_id uuid,
  p_invoice jsonb,
  p_items jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_number int;
  v_profile public.business_profile;
  v_item jsonb;
  v_pos int := 0;
  v_status public.invoice_status := coalesce((p_invoice ->> 'status')::public.invoice_status, 'draft');
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if not public.has_role(p_business_id, array['owner', 'front_of_house']::public.member_role[]) then
    raise exception 'Only owners and front of house can save invoices' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one line' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'An invoice can have up to 100 lines' using errcode = '22023';
  end if;

  select * into v_profile from public.business_profile where business_id = p_business_id;

  if p_invoice_id is null then
    insert into public.invoice_counters (business_id, last_number) values (p_business_id, 1)
    on conflict (business_id) do update set last_number = public.invoice_counters.last_number + 1
    returning last_number into v_number;

    insert into public.invoices (
      business_id, number, customer_name, customer_email, issue_date, due_date, status, paid_on,
      payment_method, discount, notes, accent, font_style, currency, tax_name, tax_rate
    ) values (
      p_business_id,
      'INV-' || lpad(v_number::text, 4, '0'),
      btrim(p_invoice ->> 'customer_name'),
      nullif(btrim(p_invoice ->> 'customer_email'), ''),
      coalesce((p_invoice ->> 'issue_date')::date, current_date),
      (p_invoice ->> 'due_date')::date,
      v_status,
      case when v_status = 'paid' then coalesce((p_invoice ->> 'paid_on')::date, current_date) end,
      nullif(p_invoice ->> 'payment_method', ''),
      coalesce((p_invoice ->> 'discount')::numeric, 0),
      nullif(btrim(p_invoice ->> 'notes'), ''),
      coalesce(p_invoice ->> 'accent', '#650D28'),
      coalesce(p_invoice ->> 'font_style', 'business'),
      coalesce(v_profile.currency, 'USD'),
      coalesce(v_profile.tax_name, 'Tax'),
      coalesce(v_profile.tax_rate, 0)
    ) returning id into v_id;
  else
    update public.invoices set
      customer_name = btrim(p_invoice ->> 'customer_name'),
      customer_email = nullif(btrim(p_invoice ->> 'customer_email'), ''),
      issue_date = coalesce((p_invoice ->> 'issue_date')::date, issue_date),
      due_date = (p_invoice ->> 'due_date')::date,
      status = v_status,
      paid_on = case when v_status = 'paid' then coalesce((p_invoice ->> 'paid_on')::date, paid_on, current_date) end,
      payment_method = case when v_status = 'paid' then nullif(p_invoice ->> 'payment_method', '') end,
      discount = coalesce((p_invoice ->> 'discount')::numeric, 0),
      notes = nullif(btrim(p_invoice ->> 'notes'), ''),
      accent = coalesce(p_invoice ->> 'accent', accent),
      font_style = coalesce(p_invoice ->> 'font_style', font_style)
    where id = p_invoice_id and business_id = p_business_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Invoice not found' using errcode = 'P0002';
    end if;
    delete from public.invoice_items where invoice_id = v_id;
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    insert into public.invoice_items (invoice_id, business_id, position, kind, description, quantity, unit_price)
    values (
      v_id, p_business_id, v_pos,
      coalesce(v_item ->> 'kind', 'service'),
      btrim(v_item ->> 'description'),
      (v_item ->> 'quantity')::numeric,
      (v_item ->> 'unit_price')::numeric
    );
    v_pos := v_pos + 1;
  end loop;

  return v_id;
end;
$$;

revoke all on function public.save_invoice(uuid, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_invoice(uuid, uuid, jsonb, jsonb) to authenticated;
