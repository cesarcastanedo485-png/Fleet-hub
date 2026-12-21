create table if not exists companies (
  id text primary key,
  name text not null,
  mark text not null,
  created_at timestamptz not null default now()
);

create table if not exists makes (
  id text primary key,
  name text not null unique
);

create table if not exists models (
  id text primary key,
  make_id text not null references makes(id),
  name text not null,
  unique (make_id, name)
);

create table if not exists expense_categories (
  id text primary key,
  name text not null unique
);

create table if not exists vehicles (
  id text primary key,
  company_id text not null references companies(id),
  year integer not null default 0,
  make text not null default '',
  model text not null default '',
  plate text not null default '',
  vin text not null default '',
  weekly_rate numeric not null default 0,
  status text not null default 'available',
  sample boolean not null default false
);

create table if not exists renters (
  id text primary key,
  company_id text not null references companies(id),
  vehicle_id text references vehicles(id),
  name text not null,
  phone text not null default '',
  email text not null default '',
  preferred_contact text not null default 'text',
  weekly_rate numeric not null default 0,
  lease_start text not null default '',
  lease_end text not null default '',
  notes text not null default '',
  insurance_name text not null default '',
  insurance_price numeric not null default 0,
  tolls_none boolean not null default false,
  archived boolean not null default false,
  sample boolean not null default false
);

create table if not exists payments (
  id text primary key,
  company_id text not null,
  vehicle_id text not null default '',
  renter_id text not null references renters(id),
  year integer not null,
  month integer not null,
  week integer not null,
  amount numeric not null,
  paid_on text not null default '',
  note text not null default '',
  unique (renter_id, year, month, week)
);

create table if not exists expenses (
  id text primary key,
  company_id text not null,
  vehicle_id text not null default '',
  date text not null,
  category text not null default 'Other',
  amount numeric not null,
  note text not null default '',
  sample boolean not null default false
);

create table if not exists charges (
  id text primary key,
  kind text not null,
  company_id text not null,
  vehicle_id text not null default '',
  renter_id text not null,
  issued_on text not null default '',
  amount numeric not null default 0,
  description text not null default '',
  owner_paid_amount numeric not null default 0,
  owner_paid_on text not null default '',
  owner_receipt_id text not null default '',
  renter_paid_amount numeric not null default 0,
  renter_paid_on text not null default '',
  renter_receipt_id text not null default '',
  renter_owes boolean not null default true,
  sample boolean not null default false
);

create table if not exists documents (
  id text primary key,
  company_id text not null,
  renter_id text not null,
  kind text not null,
  name text not null,
  mime text not null,
  content_base64 text not null,
  added_at timestamptz not null default now()
);

create table if not exists sessions (
  token_hash text primary key,
  expires_at timestamptz not null
);

create table if not exists settings (
  key text primary key,
  value text not null
);

insert into companies (id, name, mark) values
  ('llc-247', '247 Rents', '247'),
  ('llc-nex', 'Nexius', 'NX')
on conflict (id) do nothing;

insert into expense_categories (id, name) values
  ('cat-maint', 'Maintenance'),
  ('cat-ins', 'Insurance'),
  ('cat-reg', 'Registration'),
  ('cat-clean', 'Cleaning'),
  ('cat-fuel', 'Fuel'),
  ('cat-other', 'Other')
on conflict (id) do nothing;

insert into settings (key, value) values
  ('sample', 'pending')
on conflict (key) do nothing;
