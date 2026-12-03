-- Rihla : Politiques Row Level Security (RLS) multi-tenant et contrôle d'accès par rôle
-- Fonctions utilitaires sécurisées
create or replace function public.current_agency_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select agency_id from public.profiles
  where id = auth.uid() and deleted_at is null
  limit 1;
$$;

create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles
  where id = auth.uid() and deleted_at is null
  limit 1;
$$;

-- Activation stricte de RLS sur toutes les tables
alter table public.agencies enable row level security;
alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.pilgrims enable row level security;
alter table public.document_types enable row level security;
alter table public.pilgrim_documents enable row level security;
alter table public.payment_plans enable row level security;
alter table public.payments enable row level security;
alter table public.rooms enable row level security;
alter table public.room_assignments enable row level security;
alter table public.groups enable row level security;
alter table public.group_assignments enable row level security;
alter table public.message_templates enable row level security;
alter table public.activity_log enable row level security;

-- AGENCIES : lecture pour son agence uniquement, modification par le propriétaire
create policy "agencies_select_own" on public.agencies
  for select using (id = public.current_agency_id() and deleted_at is null);
create policy "agencies_update_owner" on public.agencies
  for update using (id = public.current_agency_id() and public.current_user_role() = 'proprietaire');

-- PROFILES : lecture de l'équipe de l'agence, gestion par le propriétaire
create policy "profiles_select_agency" on public.profiles
  for select using (agency_id = public.current_agency_id() and deleted_at is null);
create policy "profiles_manage_owner" on public.profiles
  for all using (agency_id = public.current_agency_id() and public.current_user_role() = 'proprietaire')
  with check (agency_id = public.current_agency_id() and public.current_user_role() = 'proprietaire');

-- TRIPS : lecture pour tous les rôles de l'agence ; écriture par propriétaire et agent
create policy "trips_select_agency" on public.trips
  for select using (agency_id = public.current_agency_id() and deleted_at is null);
create policy "trips_insert_staff" on public.trips
  for insert with check (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'));
create policy "trips_update_staff" on public.trips
  for update using (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'));

-- PILGRIMS : lecture agence ; écriture propriétaire et agent (comptable en lecture seule)
create policy "pilgrims_select_agency" on public.pilgrims
  for select using (agency_id = public.current_agency_id() and deleted_at is null);
create policy "pilgrims_insert_staff" on public.pilgrims
  for insert with check (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'));
create policy "pilgrims_update_staff" on public.pilgrims
  for update using (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'));

-- DOCUMENT TYPES & PILGRIM DOCUMENTS
create policy "doc_types_select_agency" on public.document_types
  for select using (agency_id = public.current_agency_id() and deleted_at is null);
create policy "doc_types_write_staff" on public.document_types
  for all using (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'))
  with check (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'));

create policy "pilgrim_docs_select_agency" on public.pilgrim_documents
  for select using (agency_id = public.current_agency_id() and deleted_at is null);
create policy "pilgrim_docs_write_staff" on public.pilgrim_documents
  for all using (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'))
  with check (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'));

-- PAYMENTS & PAYMENT PLANS : écriture autorisée pour propriétaire, agent et comptable
create policy "payment_plans_select_agency" on public.payment_plans
  for select using (agency_id = public.current_agency_id() and deleted_at is null);
create policy "payment_plans_write_finance" on public.payment_plans
  for all using (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent', 'comptable'))
  with check (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent', 'comptable'));

create policy "payments_select_agency" on public.payments
  for select using (agency_id = public.current_agency_id() and deleted_at is null);
create policy "payments_write_finance" on public.payments
  for all using (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent', 'comptable'))
  with check (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent', 'comptable'));

-- ROOMS, ROOM ASSIGNMENTS, GROUPS, GROUP ASSIGNMENTS
create policy "rooms_select_agency" on public.rooms
  for select using (agency_id = public.current_agency_id() and deleted_at is null);
create policy "rooms_write_staff" on public.rooms
  for all using (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'))
  with check (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'));

create policy "room_assignments_select_agency" on public.room_assignments
  for select using (agency_id = public.current_agency_id() and deleted_at is null);
create policy "room_assignments_write_staff" on public.room_assignments
  for all using (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'))
  with check (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'));

create policy "groups_select_agency" on public.groups
  for select using (agency_id = public.current_agency_id() and deleted_at is null);
create policy "groups_write_staff" on public.groups
  for all using (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'))
  with check (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'));

create policy "group_assignments_select_agency" on public.group_assignments
  for select using (agency_id = public.current_agency_id() and deleted_at is null);
create policy "group_assignments_write_staff" on public.group_assignments
  for all using (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'))
  with check (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'));

-- MESSAGE TEMPLATES & ACTIVITY LOG
create policy "templates_select_agency" on public.message_templates
  for select using (agency_id = public.current_agency_id() and deleted_at is null);
create policy "templates_write_owner_agent" on public.message_templates
  for all using (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'))
  with check (agency_id = public.current_agency_id() and public.current_user_role() in ('proprietaire', 'agent'));

create policy "activity_select_agency" on public.activity_log
  for select using (agency_id = public.current_agency_id());
create policy "activity_insert_agency" on public.activity_log
  for insert with check (agency_id = public.current_agency_id());

-- Politiques Storage privé : chemin obligatoirement préfixé par <agency_id>/...
create policy "storage_docs_select_own_agency" on storage.objects
  for select using (
    bucket_id = 'pilgrim-documents'
    and (storage.foldername(name))[1] = public.current_agency_id()::text
  );
create policy "storage_docs_insert_staff" on storage.objects
  for insert with check (
    bucket_id = 'pilgrim-documents'
    and (storage.foldername(name))[1] = public.current_agency_id()::text
    and public.current_user_role() in ('proprietaire', 'agent')
  );
