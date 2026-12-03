# Rihla — Gestion Hajj & Umrah pour Agences (Mali & Afrique de l'Ouest)

Application SaaS francophone (PWA installable) conçue pour les agences de voyages organisant le Hajj et la Umrah.

## Fonctionnalités principales

1. **Tableau de bord** : indicateurs clés (pèlerins, encaissements FCFA, reste à encaisser, pièces manquantes, passeports à vérifier) et liste prioritaire **À faire aujourd'hui**.
2. **Voyages** : gestion des programmes Hajj & Umrah, tarifs FCFA, capacité et validité minimale des passeports.
3. **Pèlerins** : table filtrable (TanStack Table), fiche détaillée, barres de progression (documents & paiements), validation des numéros maliens `+223` et import Excel avec mapping de colonnes et rapport d'erreurs.
4. **Documents** : checklist configurable par voyage, capture photo depuis téléphone, validation/refus avec motif, liens signés temporaires et alertes d'expiration passeport.
5. **Paiements** : échéanciers, encaissements (Espèces, Orange Money, Moov Money, Virement, Chèque), soldes par pèlerin, rapport de caisse journalier et reçus PDF numérotés avec logo, cachet et signature.
6. **Relances WhatsApp** : liens `wa.me` pré-remplis en français et mode rafale « les 10 prochains à relancer ».
7. **Hébergement & groupes** : affectation aux chambres (La Mecque / Médine), bus, vols et groupes de guides.
8. **Exports** : manifeste, rooming list, listes des groupes et journal des paiements en Excel (`.xlsx`) et PDF (`.pdf`), plus sauvegarde complète JSON de l'agence.
9. **Paramètres & Sécurité** : personnalisation de l'agence, gestion d'équipe (`Propriétaire`, `Agent`, `Comptable`), 2FA, modèles WhatsApp et test d'isolation multi-tenant.
10. **Journal d'activité** : traçabilité complète des actions et archivage logique (soft delete) avec fonction « Annuler ».

## Lancer en local

```bash
npm install
npm run dev
```

L'application démarre sur `http://localhost:3000` avec 60 pèlerins maliens de démonstration pré-chargés (données persistées dans `.data/rihla-db.json`).

## Base de données Supabase & Tests RLS

Les scripts SQL complets sont disponibles dans `/supabase` :
- `supabase/migrations/001_initial_schema.sql` : schéma complet multi-tenant avec `deleted_at` et bucket privé `pilgrim-documents`.
- `supabase/migrations/002_rls_policies.sql` : politiques Row Level Security strictes par `agency_id` et contrôle par rôle.
- `supabase/tests/rls_isolation_test.sql` : tests SQL prouvant l'isolation entre agences et le mode lecture seule du comptable.

## Build & Déploiement

```bash
npm run lint
npm run build
npm run start
```
