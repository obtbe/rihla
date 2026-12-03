-- Rihla : Schéma initial PostgreSQL / Supabase (Multi-tenant avec soft delete)
create extension if not exists "pgcrypto";

create type public.user_role as enum ('proprietaire', 'agent', 'comptable');
create type public.trip_type as enum ('Hajj', 'Umrah');
create type public.trip_status as enum ('brouillon', 'ouvert', 'complet', 'en_cours', 'termine');
create type public.pilgrim_sex as enum ('M', 'F');
create type public.pilgrim_status as enum ('inscrit', 'dossier_incomplet', 'pret', 'parti', 'annule');
create type public.document_status as enum ('manquant', 'reçu', 'validé', 'refusé');
create type public.payment_method as enum ('espèces', 'Orange Money', 'Moov Money', 'virement', 'chèque');
create type public.hotel_city as enum ('La Mecque', 'Médine');
create type public.room_gender as enum ('M', 'F', 'mixte');
create type public.group_type as enum ('bus', 'vol', 'guide');
create type public.template_category as enum ('paiement', 'document', 'depart', 'general');

create table public.agencies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  logo_url text not null default '',
  primary_color text not null default '#064E3B',
  accent_color text not null default '#B4832E',
  address text not null default '',
  phone text not null,
  email text not null default '',
  receipt_prefix text not null default 'REC',
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  agency_id uuid not null references public.agencies(id),
  full_name text not null,
  email text not null,
  phone text not null,
  role public.user_role not null default 'agent',
  two_factor_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id),
  name text not null,
  type public.trip_type not null,
  departure_date date not null,
  return_date date not null,
  price integer not null check (price > 0),
  capacity integer not null check (capacity > 0),
  min_passport_validity_months integer not null default 6,
  status public.trip_status not null default 'ouvert',
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.pilgrims (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id),
  trip_id uuid not null references public.trips(id),
  first_name text not null,
  last_name text not null,
  sex public.pilgrim_sex not null,
  birth_date date not null,
  nationality text not null default 'Malienne',
  passport_number text not null,
  passport_expiry date not null,
  phone text not null,
  whatsapp text not null,
  emergency_contact_name text not null,
  emergency_contact_phone text not null,
  city text not null default 'Bamako',
  notes text not null default '',
  status public.pilgrim_status not null default 'inscrit',
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.document_types (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id),
  trip_id uuid not null references public.trips(id),
  name text not null,
  required boolean not null default true,
  description text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.pilgrim_documents (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id),
  pilgrim_id uuid not null references public.pilgrims(id),
  document_type_id uuid not null references public.document_types(id),
  file_url text,
  file_name text,
  status public.document_status not null default 'manquant',
  expiry_date date,
  rejection_reason text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.payment_plans (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id),
  pilgrim_id uuid not null references public.pilgrims(id),
  label text not null,
  amount integer not null check (amount > 0),
  due_date date not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id),
  pilgrim_id uuid not null references public.pilgrims(id),
  amount integer not null check (amount > 0),
  payment_date date not null default current_date,
  method public.payment_method not null,
  reference text not null default '',
  received_by uuid not null references public.profiles(id),
  receipt_number text not null,
  notes text not null default '',
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (agency_id, receipt_number)
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id),
  trip_id uuid not null references public.trips(id),
  hotel_name text not null,
  city public.hotel_city not null,
  room_number text not null,
  capacity integer not null check (capacity > 0),
  gender public.room_gender not null default 'mixte',
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.room_assignments (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id),
  room_id uuid not null references public.rooms(id),
  pilgrim_id uuid not null references public.pilgrims(id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id),
  trip_id uuid not null references public.trips(id),
  name text not null,
  type public.group_type not null,
  leader_name text not null,
  leader_phone text not null,
  capacity integer not null check (capacity > 0),
  departure_info text not null default '',
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.group_assignments (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id),
  group_id uuid not null references public.groups(id),
  pilgrim_id uuid not null references public.pilgrims(id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.message_templates (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id),
  name text not null,
  category public.template_category not null,
  body text not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id),
  actor_id uuid not null,
  actor_name text not null,
  actor_role public.user_role not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  entity_label text not null,
  details text not null default '',
  created_at timestamptz not null default now()
);

-- Index multi-tenant et soft delete
create index idx_trips_agency on public.trips(agency_id) where deleted_at is null;
create index idx_pilgrims_agency_trip on public.pilgrims(agency_id, trip_id) where deleted_at is null;
create index idx_pilgrim_docs_agency on public.pilgrim_documents(agency_id, pilgrim_id) where deleted_at is null;
create index idx_payments_agency on public.payments(agency_id, pilgrim_id) where deleted_at is null;
create index idx_activity_agency on public.activity_log(agency_id, created_at desc);

-- Bucket privé Supabase Storage pour les pièces d'identité / passeports (accès par URL signée uniquement)
insert into storage.buckets (id, name, public)
values ('pilgrim-documents', 'pilgrim-documents', false)
on conflict (id) do nothing;
