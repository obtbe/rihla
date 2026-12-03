import { createSeedDatabase, type RihlaDatabase } from '../../server/seedData';
import type { Profile, UserRole, WorkspacePayload } from '../types/rihla';

const STORAGE_KEY = 'rihla_local_db_v1';

function loadLocalDb(): RihlaDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as RihlaDatabase;
      if (Array.isArray(parsed.agencies) && Array.isArray(parsed.pilgrims)) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted local storage
  }
  const fresh = createSeedDatabase();
  saveLocalDb(fresh);
  return fresh;
}

function saveLocalDb(db: RihlaDatabase) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore storage quota errors
  }
}

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rand}`;
}

function getAuth(db: RihlaDatabase, userId: string, agencyId: string): { user: Profile; agencyId: string } {
  const user = db.profiles.find(
    (p) => p.id === userId && p.agency_id === agencyId && !p.deleted_at,
  );
  if (!user) {
    throw new Error('Session invalide ou accès agence refusé.');
  }
  return { user, agencyId: user.agency_id };
}

function assertRole(role: UserRole, allowed: UserRole[]) {
  if (!allowed.includes(role)) {
    throw new Error("Votre rôle ne permet pas d'effectuer cette action.");
  }
}

function addLog(
  db: RihlaDatabase,
  auth: { user: Profile; agencyId: string },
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

function buildPayload(db: RihlaDatabase, auth: { user: Profile; agencyId: string }): WorkspacePayload {
  const ag = auth.agencyId;
  const agency = db.agencies.find((a) => a.id === ag && !a.deleted_at);
  if (!agency) throw new Error('Agence introuvable.');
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

export const localEngine = {
  getWorkspace(userId: string, agencyId: string): WorkspacePayload {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    return buildPayload(db, auth);
  },

  checkIsolation(userId: string, agencyId: string) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    const otherCount = db.pilgrims.filter((p) => p.agency_id !== auth.agencyId && !p.deleted_at).length;
    const payload = buildPayload(db, auth);
    return {
      agencyId: auth.agencyId,
      ownPilgrimsCount: payload.pilgrims.length,
      otherAgenciesRecordsBlocked: otherCount,
      crossTenantLeakDetected: payload.pilgrims.some((p) => p.agency_id !== auth.agencyId),
    };
  },

  createTrip(userId: string, agencyId: string, body: Record<string, unknown>) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire', 'agent']);
    const now = new Date().toISOString();
    const id = makeId('trip');
    const trip = {
      id,
      agency_id: auth.agencyId,
      name: String(body.name || '').trim(),
      type: body.type === 'Umrah' ? 'Umrah' : 'Hajj',
      departure_date: String(body.departure_date),
      return_date: String(body.return_date),
      price: Number(body.price),
      capacity: Number(body.capacity),
      min_passport_validity_months: Number(body.min_passport_validity_months || 6),
      status: (body.status || 'ouvert') as RihlaDatabase['trips'][number]['status'],
      created_at: now,
      deleted_at: null,
    } as RihlaDatabase['trips'][number];
    db.trips.unshift(trip);
    ['Passeport biométrique', 'Carte NINA / Biométrique', 'Carnet de vaccination', "Photo d'identité (fond blanc)"].forEach(
      (name, idx) => {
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
      },
    );
    addLog(db, auth, 'VOYAGE_CREE', 'trip', id, trip.name, `Tarif ${trip.price} FCFA · ${trip.capacity} places`);
    saveLocalDb(db);
    return trip;
  },

  updateTrip(userId: string, agencyId: string, id: string, body: Record<string, unknown>) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire', 'agent']);
    const trip = db.trips.find((t) => t.id === id && t.agency_id === auth.agencyId && !t.deleted_at);
    if (!trip) throw new Error('Voyage introuvable.');
    Object.assign(trip, {
      name: body.name ?? trip.name,
      type: body.type ?? trip.type,
      departure_date: body.departure_date ?? trip.departure_date,
      return_date: body.return_date ?? trip.return_date,
      price: body.price !== undefined ? Number(body.price) : trip.price,
      capacity: body.capacity !== undefined ? Number(body.capacity) : trip.capacity,
      min_passport_validity_months:
        body.min_passport_validity_months !== undefined
          ? Number(body.min_passport_validity_months)
          : trip.min_passport_validity_months,
      status: body.status ?? trip.status,
    });
    addLog(db, auth, 'VOYAGE_MODIFIE', 'trip', trip.id, trip.name, 'Mise à jour des informations du voyage');
    saveLocalDb(db);
    return trip;
  },

  createPilgrim(userId: string, agencyId: string, body: Record<string, unknown>) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire', 'agent']);
    const now = new Date().toISOString();
    const trip = db.trips.find((t) => t.id === body.trip_id && t.agency_id === auth.agencyId && !t.deleted_at);
    if (!trip) throw new Error('Voyage invalide pour cette agence.');
    const id = makeId('pil');
    const pilgrim = {
      id,
      agency_id: auth.agencyId,
      trip_id: trip.id,
      first_name: String(body.first_name || '').trim(),
      last_name: String(body.last_name || '').trim(),
      sex: body.sex === 'F' ? 'F' : 'M',
      birth_date: String(body.birth_date || '1980-01-01'),
      nationality: String(body.nationality || 'Malienne'),
      passport_number: String(body.passport_number || '').trim().toUpperCase(),
      passport_expiry: String(body.passport_expiry || ''),
      phone: String(body.phone || '').trim(),
      whatsapp: String(body.whatsapp || body.phone || '').trim(),
      emergency_contact_name: String(body.emergency_contact_name || '').trim(),
      emergency_contact_phone: String(body.emergency_contact_phone || '').trim(),
      city: String(body.city || 'Bamako').trim(),
      notes: String(body.notes || ''),
      status: (body.status || 'dossier_incomplet') as RihlaDatabase['pilgrims'][number]['status'],
      created_at: now,
      deleted_at: null,
    } as RihlaDatabase['pilgrims'][number];
    db.pilgrims.unshift(pilgrim);
    db.document_types
      .filter((dt) => dt.trip_id === trip.id && dt.agency_id === auth.agencyId && !dt.deleted_at)
      .forEach((dt) => {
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
    addLog(db, auth, 'PELERIN_AJOUTE', 'pilgrim', id, `${pilgrim.first_name} ${pilgrim.last_name}`, `Inscrit sur ${trip.name}`);
    saveLocalDb(db);
    return pilgrim;
  },

  bulkImportPilgrims(userId: string, agencyId: string, trip_id: string, rows: Record<string, unknown>[]) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire', 'agent']);
    const now = new Date().toISOString();
    const trip = db.trips.find((t) => t.id === trip_id && t.agency_id === auth.agencyId && !t.deleted_at);
    if (!trip) throw new Error('Voyage cible introuvable.');
    const dtypes = db.document_types.filter(
      (dt) => dt.trip_id === trip.id && dt.agency_id === auth.agencyId && !dt.deleted_at,
    );
    let count = 0;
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
      count++;
      dtypes.forEach((dt) => {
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
    addLog(db, auth, 'IMPORT_EXCEL', 'trip', trip.id, trip.name, `${count} pèlerins importés depuis Excel`);
    saveLocalDb(db);
    return { count };
  },

  updatePilgrim(userId: string, agencyId: string, id: string, body: Record<string, unknown>) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire', 'agent']);
    const pilgrim = db.pilgrims.find((p) => p.id === id && p.agency_id === auth.agencyId && !p.deleted_at);
    if (!pilgrim) throw new Error('Pèlerin introuvable.');
    Object.assign(pilgrim, body);
    addLog(db, auth, 'PELERIN_MODIFIE', 'pilgrim', pilgrim.id, `${pilgrim.first_name} ${pilgrim.last_name}`, 'Mise à jour de la fiche pèlerin');
    saveLocalDb(db);
    return pilgrim;
  },

  addDocumentType(userId: string, agencyId: string, body: Record<string, unknown>) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire', 'agent']);
    const now = new Date().toISOString();
    const tripId = String(body.trip_id);
    const dt = {
      id: makeId('dtype'),
      agency_id: auth.agencyId,
      trip_id: tripId,
      name: String(body.name || '').trim(),
      required: Boolean(body.required ?? true),
      description: String(body.description || ''),
      sort_order: db.document_types.filter((d) => d.trip_id === tripId).length + 1,
      created_at: now,
      deleted_at: null,
    };
    db.document_types.push(dt);
    db.pilgrims
      .filter((p) => p.trip_id === tripId && p.agency_id === auth.agencyId && !p.deleted_at)
      .forEach((p) => {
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
    addLog(db, auth, 'CHECKLIST_AJOUT', 'document_type', dt.id, dt.name, 'Nouvelle pièce ajoutée à la checklist');
    saveLocalDb(db);
    return dt;
  },

  uploadDocument(userId: string, agencyId: string, id: string, file_name: string, data_url: string) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire', 'agent']);
    const doc = db.pilgrim_documents.find((d) => d.id === id && d.agency_id === auth.agencyId && !d.deleted_at);
    if (!doc) throw new Error('Document introuvable.');
    const now = new Date().toISOString();
    doc.file_url = data_url || `local://signed/${auth.agencyId}/${doc.pilgrim_id}/${doc.id}`;
    doc.file_name = file_name;
    doc.status = 'reçu';
    doc.rejection_reason = null;
    doc.updated_at = now;
    const pilgrim = db.pilgrims.find((p) => p.id === doc.pilgrim_id);
    const dtype = db.document_types.find((t) => t.id === doc.document_type_id);
    addLog(
      db,
      auth,
      'DOCUMENT_IMPORTE',
      'document',
      doc.id,
      `${pilgrim?.first_name || ''} ${pilgrim?.last_name || ''} — ${dtype?.name || 'Pièce'}`,
      `Fichier déposé : ${file_name}`,
    );
    saveLocalDb(db);
    return doc;
  },

  reviewDocument(userId: string, agencyId: string, id: string, status: 'validé' | 'refusé', rejection_reason?: string) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire', 'agent']);
    const doc = db.pilgrim_documents.find((d) => d.id === id && d.agency_id === auth.agencyId && !d.deleted_at);
    if (!doc) throw new Error('Document introuvable.');
    const now = new Date().toISOString();
    doc.status = status;
    doc.rejection_reason = status === 'refusé' ? rejection_reason || 'Document illisible' : null;
    doc.reviewed_by = auth.user.id;
    doc.reviewed_at = now;
    doc.updated_at = now;
    const pilgrim = db.pilgrims.find((p) => p.id === doc.pilgrim_id);
    const dtype = db.document_types.find((t) => t.id === doc.document_type_id);
    addLog(
      db,
      auth,
      status === 'validé' ? 'DOCUMENT_VALIDE' : 'DOCUMENT_REFUSE',
      'document',
      doc.id,
      `${pilgrim?.first_name || ''} ${pilgrim?.last_name || ''} — ${dtype?.name || 'Pièce'}`,
      status === 'validé' ? 'Pièce validée' : `Refusé : ${doc.rejection_reason}`,
    );
    saveLocalDb(db);
    return doc;
  },

  getSignedDocumentUrl(userId: string, agencyId: string, id: string) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    const doc = db.pilgrim_documents.find((d) => d.id === id && d.agency_id === auth.agencyId && !d.deleted_at);
    if (!doc || !doc.file_url) throw new Error('Aucun fichier associé à ce document.');
    if (doc.file_url.startsWith('data:')) {
      return { signedUrl: doc.file_url, expiresInSeconds: 300 };
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="380" viewBox="0 0 600 380"><rect width="600" height="380" fill="#FAF8F4"/><rect x="24" y="24" width="552" height="332" rx="12" fill="#FFFFFF" stroke="#D3C9B7" stroke-width="2"/><text x="48" y="84" font-family="sans-serif" font-size="20" font-weight="bold" fill="#064E3B">Aperçu document sécurisé</text><text x="48" y="124" font-family="sans-serif" font-size="15" fill="#57534E">${doc.file_name || 'Piece justificative'}</text><text x="48" y="164" font-family="sans-serif" font-size="13" fill="#B4832E">Statut : ${doc.status.toUpperCase()} — Accès restreint vérifié</text></svg>`;
    return {
      signedUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
      expiresInSeconds: 300,
    };
  },

  recordPayment(userId: string, agencyId: string, body: Record<string, unknown>) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire', 'agent', 'comptable']);
    const agency = db.agencies.find((a) => a.id === auth.agencyId)!;
    const pilgrim = db.pilgrims.find((p) => p.id === body.pilgrim_id && p.agency_id === auth.agencyId && !p.deleted_at);
    if (!pilgrim) throw new Error('Pèlerin introuvable.');
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Le montant doit être positif.');
    const count = db.payments.filter((p) => p.agency_id === auth.agencyId).length;
    const receiptNumber = `${agency.receipt_prefix || 'REC'}-${new Date().getFullYear()}-${String(count + 101).padStart(4, '0')}`;
    const now = new Date().toISOString();
    const payment = {
      id: makeId('pay'),
      agency_id: auth.agencyId,
      pilgrim_id: pilgrim.id,
      amount,
      payment_date: String(body.payment_date || now.slice(0, 10)),
      method: (body.method || 'espèces') as RihlaDatabase['payments'][number]['method'],
      reference: String(body.reference || ''),
      received_by: auth.user.id,
      receipt_number: receiptNumber,
      notes: String(body.notes || ''),
      created_at: now,
      deleted_at: null,
    };
    db.payments.unshift(payment);
    addLog(db, auth, 'PAIEMENT_ENREGISTRE', 'payment', payment.id, `${pilgrim.first_name} ${pilgrim.last_name}`, `Versement de ${amount} FCFA (${payment.method}) · Reçu ${receiptNumber}`);
    saveLocalDb(db);
    return payment;
  },

  addPaymentPlan(userId: string, agencyId: string, body: Record<string, unknown>) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire', 'agent', 'comptable']);
    const pilgrim = db.pilgrims.find((p) => p.id === body.pilgrim_id && p.agency_id === auth.agencyId && !p.deleted_at);
    if (!pilgrim) throw new Error('Pèlerin introuvable.');
    const plan = {
      id: makeId('plan'),
      agency_id: auth.agencyId,
      pilgrim_id: pilgrim.id,
      label: String(body.label || 'Échéance'),
      amount: Number(body.amount),
      due_date: String(body.due_date),
      created_at: new Date().toISOString(),
      deleted_at: null,
    };
    db.payment_plans.push(plan);
    addLog(db, auth, 'ECHEANCE_AJOUTEE', 'payment_plan', plan.id, `${pilgrim.first_name} ${pilgrim.last_name}`, `${plan.label} : ${plan.amount} FCFA`);
    saveLocalDb(db);
    return plan;
  },

  createRoom(userId: string, agencyId: string, body: Record<string, unknown>) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire', 'agent']);
    const room = {
      id: makeId('room'),
      agency_id: auth.agencyId,
      trip_id: String(body.trip_id),
      hotel_name: String(body.hotel_name),
      city: body.city === 'Médine' ? 'Médine' : 'La Mecque',
      room_number: String(body.room_number),
      capacity: Number(body.capacity || 4),
      gender: (body.gender || 'mixte') as RihlaDatabase['rooms'][number]['gender'],
      created_at: new Date().toISOString(),
      deleted_at: null,
    } as RihlaDatabase['rooms'][number];
    db.rooms.push(room);
    addLog(db, auth, 'CHAMBRE_CREEE', 'room', room.id, `${room.hotel_name} #${room.room_number}`, `${room.city} · ${room.capacity} lits`);
    saveLocalDb(db);
    return room;
  },

  assignRoom(userId: string, agencyId: string, room_id: string, pilgrim_id: string) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire', 'agent']);
    const room = db.rooms.find((r) => r.id === room_id && r.agency_id === auth.agencyId && !r.deleted_at);
    const pilgrim = db.pilgrims.find((p) => p.id === pilgrim_id && p.agency_id === auth.agencyId && !p.deleted_at);
    if (!room || !pilgrim) throw new Error('Chambre ou pèlerin introuvable.');
    if (db.room_assignments.filter((a) => a.room_id === room.id && !a.deleted_at).length >= room.capacity) {
      throw new Error('Cette chambre a atteint sa capacité maximale.');
    }
    db.room_assignments.forEach((a) => {
      if (a.pilgrim_id === pilgrim.id && !a.deleted_at) {
        const other = db.rooms.find((r) => r.id === a.room_id);
        if (other && other.city === room.city) a.deleted_at = new Date().toISOString();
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
    addLog(db, auth, 'CHAMBRE_AFFECTEE', 'room_assignment', assignment.id, `${pilgrim.first_name} ${pilgrim.last_name}`, `${room.hotel_name} Ch. ${room.room_number} (${room.city})`);
    saveLocalDb(db);
    return assignment;
  },

  createGroup(userId: string, agencyId: string, body: Record<string, unknown>) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire', 'agent']);
    const group = {
      id: makeId('grp'),
      agency_id: auth.agencyId,
      trip_id: String(body.trip_id),
      name: String(body.name),
      type: (body.type || 'bus') as RihlaDatabase['groups'][number]['type'],
      leader_name: String(body.leader_name),
      leader_phone: String(body.leader_phone),
      capacity: Number(body.capacity || 45),
      departure_info: String(body.departure_info || ''),
      created_at: new Date().toISOString(),
      deleted_at: null,
    };
    db.groups.push(group);
    addLog(db, auth, 'GROUPE_CREE', 'group', group.id, group.name, `Responsable : ${group.leader_name}`);
    saveLocalDb(db);
    return group;
  },

  assignGroup(userId: string, agencyId: string, group_id: string, pilgrim_id: string) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire', 'agent']);
    const group = db.groups.find((g) => g.id === group_id && g.agency_id === auth.agencyId && !g.deleted_at);
    const pilgrim = db.pilgrims.find((p) => p.id === pilgrim_id && p.agency_id === auth.agencyId && !p.deleted_at);
    if (!group || !pilgrim) throw new Error('Groupe ou pèlerin introuvable.');
    const existing = db.group_assignments.find(
      (ga) => ga.group_id === group.id && ga.pilgrim_id === pilgrim.id && !ga.deleted_at,
    );
    if (existing) return existing;
    const assignment = {
      id: makeId('ga'),
      agency_id: auth.agencyId,
      group_id: group.id,
      pilgrim_id: pilgrim.id,
      created_at: new Date().toISOString(),
      deleted_at: null,
    };
    db.group_assignments.push(assignment);
    addLog(db, auth, 'GROUPE_AFFECTE', 'group_assignment', assignment.id, `${pilgrim.first_name} ${pilgrim.last_name}`, `Affecté à ${group.name}`);
    saveLocalDb(db);
    return assignment;
  },

  updateAgency(userId: string, agencyId: string, body: Record<string, unknown>) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire']);
    const agency = db.agencies.find((a) => a.id === auth.agencyId && !a.deleted_at);
    if (!agency) throw new Error('Agence introuvable.');
    Object.assign(agency, body);
    addLog(db, auth, 'AGENCE_MODIFIEE', 'agency', agency.id, agency.name, 'Mise à jour des paramètres de l’agence');
    saveLocalDb(db);
    return agency;
  },

  addUser(userId: string, agencyId: string, body: Record<string, unknown>) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire']);
    const user: Profile = {
      id: makeId('usr'),
      agency_id: auth.agencyId,
      full_name: String(body.full_name || '').trim(),
      email: String(body.email || '').trim(),
      phone: String(body.phone || '').trim(),
      role: (body.role || 'agent') as UserRole,
      two_factor_enabled: false,
      created_at: new Date().toISOString(),
      deleted_at: null,
    };
    db.profiles.push(user);
    addLog(db, auth, 'UTILISATEUR_AJOUTE', 'profile', user.id, user.full_name, `Rôle attribué : ${user.role}`);
    saveLocalDb(db);
    return user;
  },

  toggle2FA(userId: string, agencyId: string, id: string, enabled: boolean) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    if (auth.user.role !== 'proprietaire' && auth.user.id !== id) {
      throw new Error("Votre rôle ne permet pas d'effectuer cette action.");
    }
    const target = db.profiles.find((p) => p.id === id && p.agency_id === auth.agencyId && !p.deleted_at);
    if (!target) throw new Error('Utilisateur introuvable.');
    target.two_factor_enabled = enabled;
    addLog(db, auth, 'SECURITE_2FA', 'profile', target.id, target.full_name, enabled ? '2FA activée' : '2FA désactivée');
    saveLocalDb(db);
    return target;
  },

  createTemplate(userId: string, agencyId: string, body: Record<string, unknown>) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire', 'agent']);
    const tpl = {
      id: makeId('tpl'),
      agency_id: auth.agencyId,
      name: String(body.name),
      category: (body.category || 'general') as RihlaDatabase['message_templates'][number]['category'],
      body: String(body.body),
      created_at: new Date().toISOString(),
      deleted_at: null,
    };
    db.message_templates.push(tpl);
    addLog(db, auth, 'MODELE_CREE', 'message_template', tpl.id, tpl.name, 'Modèle WhatsApp enregistré');
    saveLocalDb(db);
    return tpl;
  },

  softDelete(userId: string, agencyId: string, entityType: string, id: string) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    const financeTypes = ['payment', 'payment_plan'];
    assertRole(auth.user.role, financeTypes.includes(entityType) ? ['proprietaire', 'agent', 'comptable'] : ['proprietaire', 'agent']);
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
    const item = tableMap[entityType]?.find((x) => x.id === id && x.agency_id === auth.agencyId && !x.deleted_at);
    if (!item) throw new Error('Élément introuvable.');
    item.deleted_at = new Date().toISOString();
    addLog(db, auth, 'ARCHIVAGE', entityType, id, id, 'Archivage logique (soft delete)');
    saveLocalDb(db);
    return { ok: true, entityType, id };
  },

  restoreEntity(userId: string, agencyId: string, entityType: string, id: string) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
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
    const item = tableMap[entityType]?.find((x) => x.id === id && x.agency_id === auth.agencyId);
    if (!item) throw new Error('Élément à restaurer introuvable.');
    item.deleted_at = null;
    addLog(db, auth, 'RESTAURATION', entityType, id, id, 'Restauré via Annuler');
    saveLocalDb(db);
    return { ok: true };
  },

  resetDemo(userId: string, agencyId: string) {
    const db = loadLocalDb();
    const auth = getAuth(db, userId, agencyId);
    assertRole(auth.user.role, ['proprietaire']);
    const fresh = createSeedDatabase();
    saveLocalDb(fresh);
    return { ok: true };
  },
};
