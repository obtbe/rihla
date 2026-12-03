import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { createSeedDatabase } from './server/seedData.ts';
import type { RihlaDatabase } from './server/seedData.ts';
import type { Profile, UserRole } from './src/types/rihla.ts';

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_PATH = path.resolve(DATA_DIR, 'rihla-db.json');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'private-uploads');
const SIGNING_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function loadDb(): RihlaDatabase {
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as RihlaDatabase;
      if (Array.isArray(parsed.agencies) && Array.isArray(parsed.pilgrims)) {
        return parsed;
      }
    } catch {
      // fallback to fresh seed
    }
  }
  const fresh = createSeedDatabase();
  fs.writeFileSync(DB_PATH, JSON.stringify(fresh, null, 2), 'utf8');
  return fresh;
}

let db: RihlaDatabase = loadDb();

function saveDb() {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function signFileToken(docId: string, agencyId: string, expiresAt: number): string {
  const payload = `${docId}:${agencyId}:${expiresAt}`;
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('hex');
  return Buffer.from(`${payload}:${sig}`).toString('base64url');
}

function verifyFileToken(token: string): { docId: string; agencyId: string } | null {
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf8');
    const parts = decoded.split(':');
    if (parts.length !== 4) return null;
    const [docId, agencyId, expStr, sig] = parts;
    const expiresAt = Number(expStr);
    if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return null;
    const expected = crypto.createHmac('sha256', SIGNING_SECRET).update(`${docId}:${agencyId}:${expiresAt}`).digest('hex');
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    return { docId, agencyId };
  } catch {
    return null;
  }
}

interface AuthContext {
  user: Profile;
  agencyId: string;
}

interface AuthedRequest extends Request {
  auth?: AuthContext;
}

function resolveAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const requestedUserId = String(req.header('x-user-id') || 'usr-owner-01');
  const requestedAgencyId = String(req.header('x-agency-id') || 'ag-albaraka-001');

  const user = db.profiles.find(
    (p) => p.id === requestedUserId && p.agency_id === requestedAgencyId && !p.deleted_at,
  );
  if (!user) {
    res.status(401).json({ error: 'Session invalide ou accès agence refusé.' });
    return;
  }
  req.auth = { user, agencyId: user.agency_id };
  next();
}

function requireRole(allowed: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const role = req.auth?.user.role;
    if (!role || !allowed.includes(role)) {
      res.status(403).json({
        error: "Votre rôle ne permet pas d'effectuer cette action.",
      });
      return;
    }
    next();
  };
}

function logActivity(
  auth: AuthContext,
  action: string,
  entity_type: string,
  entity_id: string,
  entity_label: string,
  details: string,
) {
  db.activity_log.unshift({
    id: makeId('act'),
    agency_id: auth.agencyId,
    actor_id: auth.user.id,
    actor_name: auth.user.full_name,
    actor_role: auth.user.role,
    action,
    entity_type,
    entity_id,
    entity_label,
    details,
    created_at: new Date().toISOString(),
  });
}

function buildWorkspaceForAgency(auth: AuthContext) {
  const agency = db.agencies.find((a) => a.id === auth.agencyId && !a.deleted_at);
  if (!agency) return null;
  const ag = auth.agencyId;
  return {
    agency,
    currentUser: auth.user,
    profiles: db.profiles.filter((x) => x.agency_id === ag && !x.deleted_at),
    trips: db.trips.filter((x) => x.agency_id === ag && !x.deleted_at),
    pilgrims: db.pilgrims.filter((x) => x.agency_id === ag && !x.deleted_at),
    document_types: db.document_types.filter((x) => x.agency_id === ag && !x.deleted_at),
    pilgrim_documents: db.pilgrim_documents.filter((x) => x.agency_id === ag && !x.deleted_at),
    payment_plans: db.payment_plans.filter((x) => x.agency_id === ag && !x.deleted_at),
    payments: db.payments.filter((x) => x.agency_id === ag && !x.deleted_at),
    rooms: db.rooms.filter((x) => x.agency_id === ag && !x.deleted_at),
    room_assignments: db.room_assignments.filter((x) => x.agency_id === ag && !x.deleted_at),
    groups: db.groups.filter((x) => x.agency_id === ag && !x.deleted_at),
    group_assignments: db.group_assignments.filter((x) => x.agency_id === ag && !x.deleted_at),
    message_templates: db.message_templates.filter((x) => x.agency_id === ag && !x.deleted_at),
    activity_log: db.activity_log.filter((x) => x.agency_id === ag).slice(0, 250),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  // Lecture sécurisée de fichier via jeton signé temporaire
  app.get('/api/files/:token', (req: Request, res: Response) => {
    const parsed = verifyFileToken(String(req.params.token));
    if (!parsed) {
      res.status(403).send('Lien signé expiré ou invalide.');
      return;
    }
    const doc = db.pilgrim_documents.find(
      (d) => d.id === parsed.docId && d.agency_id === parsed.agencyId && !d.deleted_at,
    );
    if (!doc || !doc.file_url) {
      res.status(404).send('Document introuvable.');
      return;
    }
    if (doc.file_url.startsWith('data:')) {
      const match = doc.file_url.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        const mime = match[1];
        const buf = Buffer.from(match[2], 'base64');
        res.setHeader('Content-Type', mime);
        res.setHeader('Cache-Control', 'private, max-age=120');
        res.send(buf);
        return;
      }
    }
    const localPath = path.resolve(UPLOADS_DIR, `${doc.id}.bin`);
    if (fs.existsSync(localPath)) {
      res.sendFile(localPath);
      return;
    }
    // Pour les documents de démo pré-remplis, renvoyer un aperçu SVG propre
    res.setHeader('Content-Type', 'image/svg+xml');
    res.send(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="380" viewBox="0 0 600 380"><rect width="600" height="380" fill="#FAF8F4"/><rect x="24" y="24" width="552" height="332" rx="12" fill="#FFFFFF" stroke="#D3C9B7" stroke-width="2"/><text x="48" y="84" font-family="sans-serif" font-size="20" font-weight="bold" fill="#064E3B">Aperçu document sécurisé</text><text x="48" y="124" font-family="sans-serif" font-size="15" fill="#57534E">${doc.file_name || 'Piece justificative'}</text><text x="48" y="164" font-family="sans-serif" font-size="13" fill="#B4832E">Statut : ${doc.status.toUpperCase()} — Lien signé vérifié</text></svg>`);
  });

  // Routes authentifiées multi-tenant
  app.get('/api/workspace', resolveAuth, (req: AuthedRequest, res: Response) => {
    const payload = buildWorkspaceForAgency(req.auth!);
    if (!payload) {
      res.status(404).json({ error: 'Agence introuvable.' });
      return;
    }
    res.json(payload);
  });

  // Vérification d'isolation multi-tenant (test temps réel exécutable depuis Paramètres)
  app.get('/api/security/isolation-check', resolveAuth, (req: AuthedRequest, res: Response) => {
    const ag = req.auth!.agencyId;
    const otherAgencyPilgrims = db.pilgrims.filter((p) => p.agency_id !== ag && !p.deleted_at);
    const ownPayload = buildWorkspaceForAgency(req.auth!);
    const leaked = ownPayload?.pilgrims.some((p) => p.agency_id !== ag) ?? false;
    res.json({
      agencyId: ag,
      ownPilgrimsCount: ownPayload?.pilgrims.length ?? 0,
      otherAgenciesRecordsBlocked: otherAgencyPilgrims.length,
      crossTenantLeakDetected: leaked,
    });
  });

  // --- VOYAGES ---
  app.post('/api/trips', resolveAuth, requireRole(['proprietaire', 'agent']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const now = new Date().toISOString();
    const id = makeId('trip');
    const trip = {
      id,
      agency_id: auth.agencyId,
      name: String(req.body.name || '').trim(),
      type: req.body.type === 'Umrah' ? 'Umrah' : 'Hajj',
      departure_date: String(req.body.departure_date),
      return_date: String(req.body.return_date),
      price: Number(req.body.price),
      capacity: Number(req.body.capacity),
      min_passport_validity_months: Number(req.body.min_passport_validity_months || 6),
      status: req.body.status || 'ouvert',
      created_at: now,
      deleted_at: null,
    } as RihlaDatabase['trips'][number];

    db.trips.unshift(trip);
    // Checklist par défaut pour le nouveau voyage
    const defaults = [
      'Passeport biométrique',
      'Carte NINA / Biométrique',
      'Carnet de vaccination',
      "Photo d'identité (fond blanc)",
    ];
    defaults.forEach((name, idx) => {
      db.document_types.push({
        id: makeId('dtype'),
        agency_id: auth.agencyId,
        trip_id: id,
        name,
        required: true,
        description: '',
        sort_order: idx + 1,
        created_at: now,
        deleted_at: null,
      });
    });

    logActivity(auth, 'VOYAGE_CREE', 'trip', id, trip.name, `Tarif ${trip.price} FCFA · ${trip.capacity} places`);
    saveDb();
    res.status(201).json(trip);
  });

  app.patch('/api/trips/:id', resolveAuth, requireRole(['proprietaire', 'agent']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const trip = db.trips.find((t) => t.id === req.params.id && t.agency_id === auth.agencyId && !t.deleted_at);
    if (!trip) {
      res.status(404).json({ error: 'Voyage introuvable.' });
      return;
    }
    Object.assign(trip, {
      name: req.body.name ?? trip.name,
      type: req.body.type ?? trip.type,
      departure_date: req.body.departure_date ?? trip.departure_date,
      return_date: req.body.return_date ?? trip.return_date,
      price: req.body.price !== undefined ? Number(req.body.price) : trip.price,
      capacity: req.body.capacity !== undefined ? Number(req.body.capacity) : trip.capacity,
      min_passport_validity_months:
        req.body.min_passport_validity_months !== undefined
          ? Number(req.body.min_passport_validity_months)
          : trip.min_passport_validity_months,
      status: req.body.status ?? trip.status,
    });
    logActivity(auth, 'VOYAGE_MODIFIE', 'trip', trip.id, trip.name, 'Mise à jour des informations du voyage');
    saveDb();
    res.json(trip);
  });

  // --- PELERINS ---
  app.post('/api/pilgrims', resolveAuth, requireRole(['proprietaire', 'agent']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const now = new Date().toISOString();
    const trip = db.trips.find((t) => t.id === req.body.trip_id && t.agency_id === auth.agencyId && !t.deleted_at);
    if (!trip) {
      res.status(400).json({ error: 'Voyage invalide pour cette agence.' });
      return;
    }

    const id = makeId('pil');
    const pilgrim = {
      id,
      agency_id: auth.agencyId,
      trip_id: trip.id,
      first_name: String(req.body.first_name || '').trim(),
      last_name: String(req.body.last_name || '').trim(),
      sex: req.body.sex === 'F' ? 'F' : 'M',
      birth_date: String(req.body.birth_date || '1980-01-01'),
      nationality: String(req.body.nationality || 'Malienne'),
      passport_number: String(req.body.passport_number || '').trim().toUpperCase(),
      passport_expiry: String(req.body.passport_expiry || ''),
      phone: String(req.body.phone || '').trim(),
      whatsapp: String(req.body.whatsapp || req.body.phone || '').trim(),
      emergency_contact_name: String(req.body.emergency_contact_name || '').trim(),
      emergency_contact_phone: String(req.body.emergency_contact_phone || '').trim(),
      city: String(req.body.city || 'Bamako').trim(),
      notes: String(req.body.notes || ''),
      status: req.body.status || 'dossier_incomplet',
      created_at: now,
      deleted_at: null,
    } as RihlaDatabase['pilgrims'][number];

    db.pilgrims.unshift(pilgrim);

    // Créer les lignes documentaires requises pour ce voyage
    const tripDocTypes = db.document_types.filter(
      (dt) => dt.trip_id === trip.id && dt.agency_id === auth.agencyId && !dt.deleted_at,
    );
    tripDocTypes.forEach((dt) => {
      db.pilgrim_documents.push({
        id: makeId('pdoc'),
        agency_id: auth.agencyId,
        pilgrim_id: id,
        document_type_id: dt.id,
        file_url: null,
        file_name: null,
        status: 'manquant',
        expiry_date: null,
        rejection_reason: null,
        reviewed_by: null,
        reviewed_at: null,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      });
    });

    logActivity(auth, 'PELERIN_AJOUTE', 'pilgrim', id, `${pilgrim.first_name} ${pilgrim.last_name}`, `Inscrit sur ${trip.name}`);
    saveDb();
    res.status(201).json(pilgrim);
  });

  app.post('/api/pilgrims/bulk', resolveAuth, requireRole(['proprietaire', 'agent']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const now = new Date().toISOString();
    const tripId = String(req.body.trip_id || '');
    const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
    const trip = db.trips.find((t) => t.id === tripId && t.agency_id === auth.agencyId && !t.deleted_at);
    if (!trip) {
      res.status(400).json({ error: 'Voyage cible introuvable.' });
      return;
    }

    const tripDocTypes = db.document_types.filter(
      (dt) => dt.trip_id === trip.id && dt.agency_id === auth.agencyId && !dt.deleted_at,
    );

    const created: RihlaDatabase['pilgrims'] = [];
    for (const row of rows) {
      const id = makeId('pil');
      const pilgrim = {
        id,
        agency_id: auth.agencyId,
        trip_id: trip.id,
        first_name: String(row.first_name || '').trim(),
        last_name: String(row.last_name || '').trim(),
        sex: row.sex === 'F' ? 'F' : 'M',
        birth_date: String(row.birth_date || '1980-01-01'),
        nationality: String(row.nationality || 'Malienne'),
        passport_number: String(row.passport_number || '').trim().toUpperCase(),
        passport_expiry: String(row.passport_expiry || '2029-01-01'),
        phone: String(row.phone || '').trim(),
        whatsapp: String(row.whatsapp || row.phone || '').trim(),
        emergency_contact_name: String(row.emergency_contact_name || 'Famille').trim(),
        emergency_contact_phone: String(row.emergency_contact_phone || row.phone || '').trim(),
        city: String(row.city || 'Bamako').trim(),
        notes: String(row.notes || ''),
        status: 'dossier_incomplet',
        created_at: now,
        deleted_at: null,
      } as RihlaDatabase['pilgrims'][number];

      db.pilgrims.unshift(pilgrim);
      created.push(pilgrim);

      tripDocTypes.forEach((dt) => {
        db.pilgrim_documents.push({
          id: makeId('pdoc'),
          agency_id: auth.agencyId,
          pilgrim_id: id,
          document_type_id: dt.id,
          file_url: null,
          file_name: null,
          status: 'manquant',
          expiry_date: null,
          rejection_reason: null,
          reviewed_by: null,
          reviewed_at: null,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        });
      });
    }

    logActivity(auth, 'IMPORT_EXCEL', 'trip', trip.id, trip.name, `${created.length} pèlerins importés depuis Excel`);
    saveDb();
    res.status(201).json({ count: created.length });
  });

  app.patch('/api/pilgrims/:id', resolveAuth, requireRole(['proprietaire', 'agent']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const pilgrim = db.pilgrims.find((p) => p.id === req.params.id && p.agency_id === auth.agencyId && !p.deleted_at);
    if (!pilgrim) {
      res.status(404).json({ error: 'Pèlerin introuvable.' });
      return;
    }
    const fields = [
      'trip_id', 'first_name', 'last_name', 'sex', 'birth_date', 'nationality',
      'passport_number', 'passport_expiry', 'phone', 'whatsapp',
      'emergency_contact_name', 'emergency_contact_phone', 'city', 'notes', 'status',
    ] as const;
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        (pilgrim as unknown as Record<string, unknown>)[f] = req.body[f];
      }
    }
    logActivity(auth, 'PELERIN_MODIFIE', 'pilgrim', pilgrim.id, `${pilgrim.first_name} ${pilgrim.last_name}`, 'Mise à jour de la fiche pèlerin');
    saveDb();
    res.json(pilgrim);
  });

  // --- DOCUMENTS ---
  app.post('/api/document-types', resolveAuth, requireRole(['proprietaire', 'agent']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const now = new Date().toISOString();
    const tripId = String(req.body.trip_id);
    const dt = {
      id: makeId('dtype'),
      agency_id: auth.agencyId,
      trip_id: tripId,
      name: String(req.body.name || '').trim(),
      required: Boolean(req.body.required ?? true),
      description: String(req.body.description || ''),
      sort_order: db.document_types.filter((d) => d.trip_id === tripId).length + 1,
      created_at: now,
      deleted_at: null,
    };
    db.document_types.push(dt);

    // Ajouter ce type de document aux pèlerins du voyage
    const tripPilgrims = db.pilgrims.filter((p) => p.trip_id === tripId && p.agency_id === auth.agencyId && !p.deleted_at);
    tripPilgrims.forEach((p) => {
      db.pilgrim_documents.push({
        id: makeId('pdoc'),
        agency_id: auth.agencyId,
        pilgrim_id: p.id,
        document_type_id: dt.id,
        file_url: null,
        file_name: null,
        status: 'manquant',
        expiry_date: null,
        rejection_reason: null,
        reviewed_by: null,
        reviewed_at: null,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      });
    });

    logActivity(auth, 'CHECKLIST_AJOUT', 'document_type', dt.id, dt.name, 'Nouvelle pièce ajoutée à la checklist');
    saveDb();
    res.status(201).json(dt);
  });

  app.post('/api/documents/:id/upload', resolveAuth, requireRole(['proprietaire', 'agent']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const doc = db.pilgrim_documents.find((d) => d.id === req.params.id && d.agency_id === auth.agencyId && !d.deleted_at);
    if (!doc) {
      res.status(404).json({ error: 'Document introuvable.' });
      return;
    }
    const now = new Date().toISOString();
    const dataUrl = String(req.body.data_url || '');
    const fileName = String(req.body.file_name || 'scan_document.jpg');

    doc.file_url = dataUrl || `local://signed/${auth.agencyId}/${doc.pilgrim_id}/${doc.id}`;
    doc.file_name = fileName;
    doc.status = 'reçu';
    doc.rejection_reason = null;
    doc.updated_at = now;

    const pilgrim = db.pilgrims.find((p) => p.id === doc.pilgrim_id);
    const dtype = db.document_types.find((t) => t.id === doc.document_type_id);
    logActivity(
      auth,
      'DOCUMENT_IMPORTE',
      'document',
      doc.id,
      `${pilgrim?.first_name || ''} ${pilgrim?.last_name || ''} — ${dtype?.name || 'Pièce'}`,
      `Fichier déposé : ${fileName}`,
    );
    saveDb();
    res.json(doc);
  });

  app.patch('/api/documents/:id/review', resolveAuth, requireRole(['proprietaire', 'agent']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const doc = db.pilgrim_documents.find((d) => d.id === req.params.id && d.agency_id === auth.agencyId && !d.deleted_at);
    if (!doc) {
      res.status(404).json({ error: 'Document introuvable.' });
      return;
    }
    const now = new Date().toISOString();
    const status = req.body.status === 'validé' ? 'validé' : 'refusé';
    doc.status = status;
    doc.rejection_reason = status === 'refusé' ? String(req.body.rejection_reason || 'Document illisible') : null;
    doc.reviewed_by = auth.user.id;
    doc.reviewed_at = now;
    doc.updated_at = now;

    const pilgrim = db.pilgrims.find((p) => p.id === doc.pilgrim_id);
    const dtype = db.document_types.find((t) => t.id === doc.document_type_id);
    logActivity(
      auth,
      status === 'validé' ? 'DOCUMENT_VALIDE' : 'DOCUMENT_REFUSE',
      'document',
      doc.id,
      `${pilgrim?.first_name || ''} ${pilgrim?.last_name || ''} — ${dtype?.name || 'Pièce'}`,
      status === 'validé' ? 'Pièce validée' : `Refusé : ${doc.rejection_reason}`,
    );
    saveDb();
    res.json(doc);
  });

  app.get('/api/documents/:id/signed-url', resolveAuth, (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const doc = db.pilgrim_documents.find((d) => d.id === req.params.id && d.agency_id === auth.agencyId && !d.deleted_at);
    if (!doc || !doc.file_url) {
      res.status(404).json({ error: 'Aucun fichier associé à ce document.' });
      return;
    }
    const expiresAt = Date.now() + 5 * 60 * 1000;
    const token = signFileToken(doc.id, auth.agencyId, expiresAt);
    res.json({
      signedUrl: `/api/files/${token}`,
      expiresInSeconds: 300,
    });
  });

  // --- PAIEMENTS & ECHEANCIERS ---
  app.post('/api/payments', resolveAuth, requireRole(['proprietaire', 'agent', 'comptable']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const agency = db.agencies.find((a) => a.id === auth.agencyId)!;
    const pilgrim = db.pilgrims.find((p) => p.id === req.body.pilgrim_id && p.agency_id === auth.agencyId && !p.deleted_at);
    if (!pilgrim) {
      res.status(404).json({ error: 'Pèlerin introuvable.' });
      return;
    }
    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Le montant doit être positif.' });
      return;
    }

    const existingCount = db.payments.filter((p) => p.agency_id === auth.agencyId).length;
    const year = new Date().getFullYear();
    const receiptNumber = `${agency.receipt_prefix || 'REC'}-${year}-${String(existingCount + 101).padStart(4, '0')}`;
    const now = new Date().toISOString();

    const payment = {
      id: makeId('pay'),
      agency_id: auth.agencyId,
      pilgrim_id: pilgrim.id,
      amount,
      payment_date: String(req.body.payment_date || now.slice(0, 10)),
      method: req.body.method || 'espèces',
      reference: String(req.body.reference || ''),
      received_by: auth.user.id,
      receipt_number: receiptNumber,
      notes: String(req.body.notes || ''),
      created_at: now,
      deleted_at: null,
    };
    db.payments.unshift(payment);

    logActivity(
      auth,
      'PAIEMENT_ENREGISTRE',
      'payment',
      payment.id,
      `${pilgrim.first_name} ${pilgrim.last_name}`,
      `Versement de ${amount} FCFA (${payment.method}) · Reçu ${receiptNumber}`,
    );
    saveDb();
    res.status(201).json(payment);
  });

  app.post('/api/payment-plans', resolveAuth, requireRole(['proprietaire', 'agent', 'comptable']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const pilgrim = db.pilgrims.find((p) => p.id === req.body.pilgrim_id && p.agency_id === auth.agencyId && !p.deleted_at);
    if (!pilgrim) {
      res.status(404).json({ error: 'Pèlerin introuvable.' });
      return;
    }
    const plan = {
      id: makeId('plan'),
      agency_id: auth.agencyId,
      pilgrim_id: pilgrim.id,
      label: String(req.body.label || 'Échéance'),
      amount: Number(req.body.amount),
      due_date: String(req.body.due_date),
      created_at: new Date().toISOString(),
      deleted_at: null,
    };
    db.payment_plans.push(plan);
    logActivity(auth, 'ECHEANCE_AJOUTEE', 'payment_plan', plan.id, `${pilgrim.first_name} ${pilgrim.last_name}`, `${plan.label} : ${plan.amount} FCFA`);
    saveDb();
    res.status(201).json(plan);
  });

  // --- HEBERGEMENT & GROUPES ---
  app.post('/api/rooms', resolveAuth, requireRole(['proprietaire', 'agent']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const room = {
      id: makeId('room'),
      agency_id: auth.agencyId,
      trip_id: String(req.body.trip_id),
      hotel_name: String(req.body.hotel_name),
      city: req.body.city === 'Médine' ? 'Médine' : 'La Mecque',
      room_number: String(req.body.room_number),
      capacity: Number(req.body.capacity || 4),
      gender: req.body.gender || 'mixte',
      created_at: new Date().toISOString(),
      deleted_at: null,
    } as RihlaDatabase['rooms'][number];
    db.rooms.push(room);
    logActivity(auth, 'CHAMBRE_CREEE', 'room', room.id, `${room.hotel_name} #${room.room_number}`, `${room.city} · ${room.capacity} lits`);
    saveDb();
    res.status(201).json(room);
  });

  app.post('/api/room-assignments', resolveAuth, requireRole(['proprietaire', 'agent']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const room = db.rooms.find((r) => r.id === req.body.room_id && r.agency_id === auth.agencyId && !r.deleted_at);
    const pilgrim = db.pilgrims.find((p) => p.id === req.body.pilgrim_id && p.agency_id === auth.agencyId && !p.deleted_at);
    if (!room || !pilgrim) {
      res.status(404).json({ error: 'Chambre ou pèlerin introuvable.' });
      return;
    }
    const existingInRoom = db.room_assignments.filter((a) => a.room_id === room.id && !a.deleted_at);
    if (existingInRoom.length >= room.capacity) {
      res.status(400).json({ error: 'Cette chambre a atteint sa capacité maximale.' });
      return;
    }
    // Retirer l'affectation précédente dans la même ville pour ce pèlerin
    db.room_assignments.forEach((a) => {
      if (a.pilgrim_id === pilgrim.id && !a.deleted_at) {
        const otherRoom = db.rooms.find((r) => r.id === a.room_id);
        if (otherRoom && otherRoom.city === room.city) {
          a.deleted_at = new Date().toISOString();
        }
      }
    });
    const assignment = {
      id: makeId('ra'),
      agency_id: auth.agencyId,
      room_id: room.id,
      pilgrim_id: pilgrim.id,
      created_at: new Date().toISOString(),
      deleted_at: null,
    };
    db.room_assignments.push(assignment);
    logActivity(auth, 'CHAMBRE_AFFECTEE', 'room_assignment', assignment.id, `${pilgrim.first_name} ${pilgrim.last_name}`, `${room.hotel_name} Ch. ${room.room_number} (${room.city})`);
    saveDb();
    res.status(201).json(assignment);
  });

  app.post('/api/groups', resolveAuth, requireRole(['proprietaire', 'agent']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const group = {
      id: makeId('grp'),
      agency_id: auth.agencyId,
      trip_id: String(req.body.trip_id),
      name: String(req.body.name),
      type: req.body.type || 'bus',
      leader_name: String(req.body.leader_name),
      leader_phone: String(req.body.leader_phone),
      capacity: Number(req.body.capacity || 45),
      departure_info: String(req.body.departure_info || ''),
      created_at: new Date().toISOString(),
      deleted_at: null,
    } as RihlaDatabase['groups'][number];
    db.groups.push(group);
    logActivity(auth, 'GROUPE_CREE', 'group', group.id, group.name, `Responsable : ${group.leader_name}`);
    saveDb();
    res.status(201).json(group);
  });

  app.post('/api/group-assignments', resolveAuth, requireRole(['proprietaire', 'agent']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const group = db.groups.find((g) => g.id === req.body.group_id && g.agency_id === auth.agencyId && !g.deleted_at);
    const pilgrim = db.pilgrims.find((p) => p.id === req.body.pilgrim_id && p.agency_id === auth.agencyId && !p.deleted_at);
    if (!group || !pilgrim) {
      res.status(404).json({ error: 'Groupe ou pèlerin introuvable.' });
      return;
    }
    const dup = db.group_assignments.find(
      (ga) => ga.group_id === group.id && ga.pilgrim_id === pilgrim.id && !ga.deleted_at,
    );
    if (dup) {
      res.json(dup);
      return;
    }
    const assignment = {
      id: makeId('ga'),
      agency_id: auth.agencyId,
      group_id: group.id,
      pilgrim_id: pilgrim.id,
      created_at: new Date().toISOString(),
      deleted_at: null,
    };
    db.group_assignments.push(assignment);
    logActivity(auth, 'GROUPE_AFFECTE', 'group_assignment', assignment.id, `${pilgrim.first_name} ${pilgrim.last_name}`, `Affecté à ${group.name}`);
    saveDb();
    res.status(201).json(assignment);
  });

  // --- PARAMETRES, MODELES, UTILISATEURS ---
  app.patch('/api/agency', resolveAuth, requireRole(['proprietaire']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const agency = db.agencies.find((a) => a.id === auth.agencyId && !a.deleted_at);
    if (!agency) {
      res.status(404).json({ error: 'Agence introuvable.' });
      return;
    }
    Object.assign(agency, {
      name: req.body.name ?? agency.name,
      address: req.body.address ?? agency.address,
      phone: req.body.phone ?? agency.phone,
      email: req.body.email ?? agency.email,
      receipt_prefix: req.body.receipt_prefix ?? agency.receipt_prefix,
      primary_color: req.body.primary_color ?? agency.primary_color,
      accent_color: req.body.accent_color ?? agency.accent_color,
      logo_url: req.body.logo_url ?? agency.logo_url,
    });
    logActivity(auth, 'AGENCE_MODIFIEE', 'agency', agency.id, agency.name, 'Mise à jour des paramètres de l’agence');
    saveDb();
    res.json(agency);
  });

  app.post('/api/users', resolveAuth, requireRole(['proprietaire']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const user: Profile = {
      id: makeId('usr'),
      agency_id: auth.agencyId,
      full_name: String(req.body.full_name || '').trim(),
      email: String(req.body.email || '').trim(),
      phone: String(req.body.phone || '').trim(),
      role: req.body.role || 'agent',
      two_factor_enabled: false,
      created_at: new Date().toISOString(),
      deleted_at: null,
    };
    db.profiles.push(user);
    logActivity(auth, 'UTILISATEUR_AJOUTE', 'profile', user.id, user.full_name, `Rôle attribué : ${user.role}`);
    saveDb();
    res.status(201).json(user);
  });

  app.patch('/api/users/:id/2fa', resolveAuth, (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    if (auth.user.role !== 'proprietaire' && auth.user.id !== req.params.id) {
      res.status(403).json({ error: "Votre rôle ne permet pas d'effectuer cette action." });
      return;
    }
    const target = db.profiles.find((p) => p.id === req.params.id && p.agency_id === auth.agencyId && !p.deleted_at);
    if (!target) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    target.two_factor_enabled = Boolean(req.body.enabled);
    logActivity(auth, 'SECURITE_2FA', 'profile', target.id, target.full_name, target.two_factor_enabled ? '2FA activée' : '2FA désactivée');
    saveDb();
    res.json(target);
  });

  app.post('/api/templates', resolveAuth, requireRole(['proprietaire', 'agent']), (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const tpl = {
      id: makeId('tpl'),
      agency_id: auth.agencyId,
      name: String(req.body.name),
      category: req.body.category || 'general',
      body: String(req.body.body),
      created_at: new Date().toISOString(),
      deleted_at: null,
    } as RihlaDatabase['message_templates'][number];
    db.message_templates.push(tpl);
    logActivity(auth, 'MODELE_CREE', 'message_template', tpl.id, tpl.name, 'Modèle WhatsApp enregistré');
    saveDb();
    res.status(201).json(tpl);
  });

  // --- SOFT DELETE & RESTORE (ANNULER) ---
  app.delete('/api/entities/:entityType/:id', resolveAuth, (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const entityType = String(req.params.entityType);
    const id = String(req.params.id);

    const financeTypes = ['payment', 'payment_plan'];
    if (financeTypes.includes(entityType)) {
      if (!['proprietaire', 'agent', 'comptable'].includes(auth.user.role)) {
        res.status(403).json({ error: "Votre rôle ne permet pas d'archiver cet élément." });
        return;
      }
    } else if (!['proprietaire', 'agent'].includes(auth.user.role)) {
      res.status(403).json({ error: "Votre rôle ne permet pas d'archiver cet élément." });
      return;
    }

    const tableMap: Record<string, Array<{ id: string; agency_id: string; deleted_at: string | null }>> = {
      trip: db.trips,
      pilgrim: db.pilgrims,
      payment: db.payments,
      payment_plan: db.payment_plans,
      room: db.rooms,
      room_assignment: db.room_assignments,
      group: db.groups,
      group_assignment: db.group_assignments,
      message_template: db.message_templates,
      document_type: db.document_types,
    };

    const list = tableMap[entityType];
    if (!list) {
      res.status(400).json({ error: 'Type non supporté.' });
      return;
    }
    const item = list.find((x) => x.id === id && x.agency_id === auth.agencyId && !x.deleted_at);
    if (!item) {
      res.status(404).json({ error: 'Élément introuvable.' });
      return;
    }
    item.deleted_at = new Date().toISOString();
    logActivity(auth, 'ARCHIVAGE', entityType, id, id, 'Archivage logique (soft delete)');
    saveDb();
    res.json({ ok: true, entityType, id });
  });

  app.post('/api/restore', resolveAuth, (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const entityType = String(req.body.entityType || '');
    const id = String(req.body.id || '');
    const tableMap: Record<string, Array<{ id: string; agency_id: string; deleted_at: string | null }>> = {
      trip: db.trips,
      pilgrim: db.pilgrims,
      payment: db.payments,
      payment_plan: db.payment_plans,
      room: db.rooms,
      room_assignment: db.room_assignments,
      group: db.groups,
      group_assignment: db.group_assignments,
      message_template: db.message_templates,
      document_type: db.document_types,
    };
    const list = tableMap[entityType];
    const item = list?.find((x) => x.id === id && x.agency_id === auth.agencyId);
    if (!item) {
      res.status(404).json({ error: 'Élément à restaurer introuvable.' });
      return;
    }
    item.deleted_at = null;
    logActivity(auth, 'RESTAURATION', entityType, id, id, 'Restauré via Annuler');
    saveDb();
    res.json({ ok: true });
  });

  // Export sauvegarde complète de l'agence (conformité & portabilité)
  app.get('/api/export/agency-backup', resolveAuth, requireRole(['proprietaire']), (req: AuthedRequest, res: Response) => {
    const payload = buildWorkspaceForAgency(req.auth!);
    res.setHeader('Content-Disposition', `attachment; filename="rihla-sauvegarde-${req.auth!.agencyId}.json"`);
    res.json(payload);
  });

  // Réinitialiser les données de démo
  app.post('/api/demo/reset', resolveAuth, requireRole(['proprietaire']), (_req: AuthedRequest, res: Response) => {
    db = createSeedDatabase();
    saveDb();
    res.json({ ok: true });
  });

  // Montage Vite en dev ou fichiers statiques en production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Rihla serveur actif sur http://0.0.0.0:${PORT}`);
  });
}

startServer();
