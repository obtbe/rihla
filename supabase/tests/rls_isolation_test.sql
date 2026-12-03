-- Tests d'isolation multi-tenant RLS pour Rihla
-- À exécuter dans Supabase SQL Editor ou via psql / pgTAP pour prouver qu'une agence ne peut jamais lire ni modifier les données d'une autre agence.

begin;

-- 1. Création de deux agences distinctes et de deux utilisateurs simulés
insert into public.agencies (id, name, phone) values
  ('11111111-1111-1111-1111-111111111111', 'Agence Al-Baraka Bamako', '+223 20 29 44 10'),
  ('22222222-2222-2222-2222-222222222222', 'Safar Sahel Ségou', '+223 21 32 18 05')
on conflict (id) do nothing;

insert into auth.users (id, email) values
  ('aaaa1111-1111-1111-1111-111111111111', 'owner@albaraka.ml'),
  ('bbbb2222-2222-2222-2222-222222222222', 'owner@safarsahel.ml'),
  ('cccc1111-1111-1111-1111-111111111111', 'compta@albaraka.ml')
on conflict (id) do nothing;

insert into public.profiles (id, agency_id, full_name, email, phone, role) values
  ('aaaa1111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'Moussa Traoré', 'owner@albaraka.ml', '+223 76 11 22 33', 'proprietaire'),
  ('bbbb2222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222', 'Oumar Konaté', 'owner@safarsahel.ml', '+223 78 44 55 66', 'proprietaire'),
  ('cccc1111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'Ibrahim Coulibaly', 'compta@albaraka.ml', '+223 66 77 88 99', 'comptable')
on conflict (id) do nothing;

-- Données test Agence A
insert into public.trips (id, agency_id, name, type, departure_date, return_date, price, capacity) values
  ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'Hajj 2027 Bamako', 'Hajj', '2027-05-15', '2027-06-20', 4250000, 50)
on conflict (id) do nothing;

insert into public.pilgrims (id, agency_id, trip_id, first_name, last_name, sex, birth_date, passport_number, passport_expiry, phone, whatsapp, emergency_contact_name, emergency_contact_phone) values
  ('44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 'Aminata', 'Diallo', 'F', '1978-04-12', 'ML9928371', '2029-01-10', '+223 76 12 34 56', '+223 76 12 34 56', 'Bakary Diallo', '+223 66 12 34 56')
on conflict (id) do nothing;

-- 2. Simulation de session : Utilisateur de l'Agence B (Safar Sahel)
set local role authenticated;
set local request.jwt.claims = '{"sub": "bbbb2222-2222-2222-2222-222222222222", "role": "authenticated"}';

do $$
declare
  leaked_count integer;
begin
  select count(*) into leaked_count
  from public.pilgrims
  where id = '44444444-4444-4444-4444-444444444444';

  if leaked_count <> 0 then
    raise exception 'ECHEC ISOLATION RLS : Agence B a pu lire un pèlerin de Agence A';
  end if;

  -- Tentative d'insertion frauduleuse dans Agence A par Agence B
  begin
    insert into public.pilgrims (agency_id, trip_id, first_name, last_name, sex, birth_date, passport_number, passport_expiry, phone, whatsapp, emergency_contact_name, emergency_contact_phone)
    values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 'Intrus', 'Test', 'M', '1980-01-01', 'ML00000', '2030-01-01', '+223 70 00 00 00', '+223 70 00 00 00', 'Contact', '+223 70 00 00 01');
    raise exception 'ECHEC ISOLATION RLS : Agence B a pu insérer dans Agence A';
  exception when insufficient_privilege then
    null; -- Comportement attendu
  end;
end $$;

-- 3. Simulation de session : Comptable de l'Agence A (lecture seule sur pèlerins)
set local request.jwt.claims = '{"sub": "cccc1111-1111-1111-1111-111111111111", "role": "authenticated"}';

do $$
declare
  visible_count integer;
begin
  select count(*) into visible_count
  from public.pilgrims
  where id = '44444444-4444-4444-4444-444444444444';

  if visible_count <> 1 then
    raise exception 'ECHEC LECTURE : Le comptable doit pouvoir consulter les pèlerins de son agence';
  end if;

  -- Tentative de création d'un pèlerin par le comptable (doit échouer)
  begin
    insert into public.pilgrims (agency_id, trip_id, first_name, last_name, sex, birth_date, passport_number, passport_expiry, phone, whatsapp, emergency_contact_name, emergency_contact_phone)
    values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 'Blocage', 'Compta', 'M', '1985-01-01', 'ML11111', '2030-01-01', '+223 70 00 00 02', '+223 70 00 00 02', 'Contact', '+223 70 00 00 03');
    raise exception 'ECHEC RBAC : Le comptable ne doit pas pouvoir créer de pèlerin';
  exception when insufficient_privilege then
    null; -- Comportement attendu
  end;
end $$;

rollback;
