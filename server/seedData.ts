import type {
  ActivityLog,
  Agency,
  DocumentType,
  Group,
  GroupAssignment,
  MessageTemplate,
  Payment,
  PaymentMethod,
  PaymentPlan,
  Pilgrim,
  PilgrimDocument,
  PilgrimStatus,
  Profile,
  Room,
  RoomAssignment,
  Trip,
} from '../src/types/rihla.ts';

export interface RihlaDatabase {
  agencies: Agency[];
  profiles: Profile[];
  trips: Trip[];
  pilgrims: Pilgrim[];
  document_types: DocumentType[];
  pilgrim_documents: PilgrimDocument[];
  payment_plans: PaymentPlan[];
  payments: Payment[];
  rooms: Room[];
  room_assignments: RoomAssignment[];
  groups: Group[];
  group_assignments: GroupAssignment[];
  message_templates: MessageTemplate[];
  activity_log: ActivityLog[];
}

const MALIAN_FIRST_NAMES_M = [
  'Mamadou', 'Sékou', 'Oumar', 'Boubacar', 'Ibrahima', 'Amadou', 'Modibo', 'Bakary',
  'Moussa', 'Abdoulaye', 'Lassana', 'Souleymane', 'Drissa', 'Youssouf', 'Mahamadou',
  'Adama', 'Kassim', 'Cheickna', 'Sidi', 'Fousseyni', 'Balla', 'Kalifa', 'Salif',
  'Daouda', 'Harouna', 'Issa', 'Seydou', 'Tidiane', 'Bréhima', 'Tidiani',
];

const MALIAN_FIRST_NAMES_F = [
  'Aminata', 'Fatoumata', 'Kadiatou', 'Mariam', 'Aïssata', 'Oumou', 'Djénéba', 'Rokia',
  'Salimata', 'Hawa', 'Fanta', 'Bintou', 'Assitan', 'Nana', 'Ramata', 'Kadia',
  'Maimouna', 'Sitan', 'Korotoumou', 'Awa', 'Sanata', 'Massaran', 'Nafissatou',
  'Safiatou', 'Sadia', 'Ténin', 'Alima', 'Coumba', 'Haby', 'Balkissa',
];

const MALIAN_LAST_NAMES = [
  'Traoré', 'Diallo', 'Coulibaly', 'Keïta', 'Sidibé', 'Konaté', 'Sangaré', 'Maïga',
  'Touré', 'Diakité', 'Cissé', 'Camara', 'Bagayoko', 'Doumbia', 'Dembélé', 'Kébé',
  'Diarra', 'Fofana', 'Koné', 'Samaké', 'Sissoko', 'Tounkara', 'Kouyaté', 'Kanté',
  'Berthe', 'Tangara', 'Goïta', 'Guindo', 'Bocoum', 'Niang',
];

const MALIAN_CITIES = [
  'Bamako — Hamdallaye', 'Bamako — Badalabougou', 'Bamako — Kalaban Coura',
  'Bamako — Magnambougou', 'Bamako — Sebenikoro', 'Bamako — Lafiabougou',
  'Bamako — ACI 2000', 'Sikasso', 'Ségou', 'Koutiala', 'Mopti', 'Kayes',
];

const PAYMENT_METHODS: PaymentMethod[] = [
  'espèces',
  'Orange Money',
  'Moov Money',
  'virement',
  'chèque',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function makePhone(seed: number): string {
  const prefixes = ['76', '78', '79', '66', '65', '91', '92'];
  const p = prefixes[seed % prefixes.length];
  const a = pad2((seed * 17 + 13) % 90 + 10);
  const b = pad2((seed * 29 + 21) % 90 + 10);
  const c = pad2((seed * 43 + 37) % 90 + 10);
  return `+223 ${p} ${a} ${b} ${c}`;
}

export function createSeedDatabase(): RihlaDatabase {
  const now = '2026-12-03T08:00:00.000Z';
  const agency1Id = 'ag-albaraka-001';
  const agency2Id = 'ag-safar-002';

  const agencies: Agency[] = [
    {
      id: agency1Id,
      name: 'Al-Baraka Voyages Bamako',
      logo_url: '/src/assets/images/agency_logo_albaraka_1796295716185.jpg',
      primary_color: '#064E3B',
      accent_color: '#B4832E',
      address: 'Avenue du Mali, Immeuble Kankou Moussa, ACI 2000, Bamako',
      phone: '+223 20 29 44 10',
      email: 'contact@albarakavoyages.ml',
      receipt_prefix: 'ALB',
      created_at: now,
      deleted_at: null,
    },
    {
      id: agency2Id,
      name: 'Safar Sahel Voyages',
      logo_url: '',
      primary_color: '#064E3B',
      accent_color: '#B4832E',
      address: 'Quartier Commercial, Route de Markala, Ségou',
      phone: '+223 21 32 18 05',
      email: 'info@safarsahel.ml',
      receipt_prefix: 'SAF',
      created_at: now,
      deleted_at: null,
    },
  ];

  const profiles: Profile[] = [
    {
      id: 'usr-owner-01',
      agency_id: agency1Id,
      full_name: 'Moussa Traoré',
      email: 'moussa.traore@albarakavoyages.ml',
      phone: '+223 76 14 22 09',
      role: 'proprietaire',
      two_factor_enabled: true,
      created_at: now,
      deleted_at: null,
    },
    {
      id: 'usr-agent-01',
      agency_id: agency1Id,
      full_name: 'Aïssata Diallo',
      email: 'aissata.diallo@albarakavoyages.ml',
      phone: '+223 78 45 19 30',
      role: 'agent',
      two_factor_enabled: false,
      created_at: now,
      deleted_at: null,
    },
    {
      id: 'usr-compta-01',
      agency_id: agency1Id,
      full_name: 'Ibrahim Coulibaly',
      email: 'ibrahim.coulibaly@albarakavoyages.ml',
      phone: '+223 66 80 11 45',
      role: 'comptable',
      two_factor_enabled: true,
      created_at: now,
      deleted_at: null,
    },
    {
      id: 'usr-ag2-owner',
      agency_id: agency2Id,
      full_name: 'Oumar Konaté',
      email: 'oumar.konate@safarsahel.ml',
      phone: '+223 79 33 44 55',
      role: 'proprietaire',
      two_factor_enabled: false,
      created_at: now,
      deleted_at: null,
    },
  ];

  const tripHajjId = 'trip-hajj-2027';
  const tripUmrahId = 'trip-umrah-2027';
  const tripAg2Id = 'trip-ag2-umrah';

  const trips: Trip[] = [
    {
      id: tripHajjId,
      agency_id: agency1Id,
      name: 'Hajj 2027 — Confort Bamako',
      type: 'Hajj',
      departure_date: '2027-05-15',
      return_date: '2027-06-20',
      price: 4250000,
      capacity: 45,
      min_passport_validity_months: 6,
      status: 'ouvert',
      created_at: now,
      deleted_at: null,
    },
    {
      id: tripUmrahId,
      agency_id: agency1Id,
      name: 'Umrah Ramadan 2027',
      type: 'Umrah',
      departure_date: '2027-03-05',
      return_date: '2027-03-20',
      price: 1650000,
      capacity: 30,
      min_passport_validity_months: 6,
      status: 'ouvert',
      created_at: now,
      deleted_at: null,
    },
    {
      id: tripAg2Id,
      agency_id: agency2Id,
      name: 'Umrah Ségou 2027',
      type: 'Umrah',
      departure_date: '2027-04-02',
      return_date: '2027-04-16',
      price: 1580000,
      capacity: 25,
      min_passport_validity_months: 6,
      status: 'ouvert',
      created_at: now,
      deleted_at: null,
    },
  ];

  const docNames = [
    { name: 'Passeport biométrique', required: true, description: 'Page identité nette en couleur, validité 6 mois après retour' },
    { name: 'Carte NINA / Biométrique', required: true, description: 'Copie recto-verso lisible de la carte nationale' },
    { name: 'Carnet de vaccination', required: true, description: 'Fièvre jaune + méningite ACYW135 à jour' },
    { name: "Photo d'identité (fond blanc)", required: true, description: 'Format 4x4 récent sans lunettes' },
    { name: "Fiche d'engagement signée", required: false, description: 'Contrat voyage signé par le pèlerin' },
  ];

  const document_types: DocumentType[] = [];
  for (const tId of [tripHajjId, tripUmrahId]) {
    docNames.forEach((d, idx) => {
      document_types.push({
        id: `dtype-${tId}-${idx + 1}`,
        agency_id: agency1Id,
        trip_id: tId,
        name: d.name,
        required: d.required,
        description: d.description,
        sort_order: idx + 1,
        created_at: now,
        deleted_at: null,
      });
    });
  }

  const pilgrims: Pilgrim[] = [];
  const pilgrim_documents: PilgrimDocument[] = [];
  const payment_plans: PaymentPlan[] = [];
  const payments: Payment[] = [];

  let receiptCounter = 101;

  // 60 pèlerins réalistes pour Al-Baraka Voyages Bamako (36 en Hajj, 24 en Umrah)
  for (let i = 0; i < 60; i++) {
    const isMale = i % 2 === 0;
    const firstName = isMale
      ? MALIAN_FIRST_NAMES_M[i % MALIAN_FIRST_NAMES_M.length]
      : MALIAN_FIRST_NAMES_F[i % MALIAN_FIRST_NAMES_F.length];
    const lastName = MALIAN_LAST_NAMES[(i * 3 + 5) % MALIAN_LAST_NAMES.length];
    const isHajj = i < 36;
    const trip = isHajj ? trips[0] : trips[1];

    // Plusieurs passeports expirés ou expirant dans la fenêtre critique (< 6 mois après retour)
    let passportExpiry = '2029-08-14';
    if (i === 1 || i === 18) {
      passportExpiry = '2026-09-12'; // Déjà expiré
    } else if (i === 4 || i === 9 || i === 23 || i === 41 || i === 52) {
      passportExpiry = isHajj ? '2027-09-10' : '2027-06-15'; // Expire moins de 6 mois après retour
    } else {
      const year = 2028 + (i % 3);
      const month = pad2(((i * 5) % 12) + 1);
      const day = pad2(((i * 7) % 27) + 1);
      passportExpiry = `${year}-${month}-${day}`;
    }

    const birthYear = 1954 + ((i * 3) % 40);
    const birthMonth = pad2(((i * 2) % 12) + 1);
    const birthDay = pad2(((i * 5) % 27) + 1);

    const pId = `pil-${String(i + 1).padStart(3, '0')}`;
    const phone = makePhone(i + 10);
    const emergencyPhone = makePhone(i + 80);
    const emergencyName = `${isMale ? 'Mariam' : 'Moussa'} ${lastName}`;

    // Statut varié
    let status: PilgrimStatus = 'dossier_incomplet';
    if (i % 7 === 0) status = 'pret';
    else if (i % 15 === 14) status = 'inscrit';
    else if (i === 59) status = 'annule';

    pilgrims.push({
      id: pId,
      agency_id: agency1Id,
      trip_id: trip.id,
      first_name: firstName,
      last_name: lastName,
      sex: isMale ? 'M' : 'F',
      birth_date: `${birthYear}-${birthMonth}-${birthDay}`,
      nationality: i % 19 === 0 ? 'Sénégalaise' : 'Malienne',
      passport_number: `ML${String(401200 + i * 137)}`,
      passport_expiry: passportExpiry,
      phone,
      whatsapp: phone,
      emergency_contact_name: emergencyName,
      emergency_contact_phone: emergencyPhone,
      city: MALIAN_CITIES[i % MALIAN_CITIES.length],
      notes: i % 6 === 0 ? 'Voyage en famille, préfère chambre au rez-de-chaussée.' : '',
      status,
      created_at: now,
      deleted_at: null,
    });

    // Documents pour ce pèlerin
    const tripDocTypes = document_types.filter((d) => d.trip_id === trip.id);
    tripDocTypes.forEach((dt, dIdx) => {
      let docStatus: PilgrimDocument['status'] = 'validé';
      let rejectionReason: string | null = null;
      let fileUrl: string | null = `local://signed/${agency1Id}/${pId}/${dt.id}.jpg`;
      let fileName: string | null = `${dt.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${lastName.toLowerCase()}.jpg`;

      if (status === 'inscrit' && dIdx > 0) {
        docStatus = 'manquant';
        fileUrl = null;
        fileName = null;
      } else if (status === 'dossier_incomplet') {
        if ((i + dIdx) % 4 === 0) {
          docStatus = 'manquant';
          fileUrl = null;
          fileName = null;
        } else if ((i + dIdx) % 7 === 0) {
          docStatus = 'reçu';
        } else if (i % 11 === 0 && dIdx === 2) {
          docStatus = 'refusé';
          rejectionReason = 'Cachet de vaccination méningite illisible sur la photo.';
        }
      }

      pilgrim_documents.push({
        id: `pdoc-${pId}-${dIdx + 1}`,
        agency_id: agency1Id,
        pilgrim_id: pId,
        document_type_id: dt.id,
        file_url: fileUrl,
        file_name: fileName,
        status: docStatus,
        expiry_date: dIdx === 0 ? passportExpiry : null,
        rejection_reason: rejectionReason,
        reviewed_by: docStatus === 'validé' || docStatus === 'refusé' ? 'usr-agent-01' : null,
        reviewed_at: docStatus === 'validé' || docStatus === 'refusé' ? now : null,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      });
    });

    // Échéancier en 3 tranches
    const t1 = Math.round(trip.price * 0.4);
    const t2 = Math.round(trip.price * 0.35);
    const t3 = trip.price - t1 - t2;
    payment_plans.push(
      {
        id: `plan-${pId}-1`,
        agency_id: agency1Id,
        pilgrim_id: pId,
        label: 'Acompte d’inscription',
        amount: t1,
        due_date: '2026-11-15',
        created_at: now,
        deleted_at: null,
      },
      {
        id: `plan-${pId}-2`,
        agency_id: agency1Id,
        pilgrim_id: pId,
        label: 'Deuxième tranche (visa & vol)',
        amount: t2,
        due_date: '2026-12-10',
        created_at: now,
        deleted_at: null,
      },
      {
        id: `plan-${pId}-3`,
        agency_id: agency1Id,
        pilgrim_id: pId,
        label: 'Solde final avant départ',
        amount: t3,
        due_date: isHajj ? '2027-04-01' : '2027-02-01',
        created_at: now,
        deleted_at: null,
      },
    );

    // Paiements réalistes (certains soldés, certains en retard sur échéance 1 ou 2)
    if (status !== 'annule') {
      const paidRatio = i % 7 === 0 ? 1 : i % 4 === 0 ? 0.75 : i % 3 === 0 ? 0.4 : 0.6;
      const firstPay = Math.round(trip.price * Math.min(paidRatio, 0.4));
      if (firstPay > 0) {
        const recNo = `ALB-2026-${String(receiptCounter++).padStart(4, '0')}`;
        payments.push({
          id: `pay-${pId}-1`,
          agency_id: agency1Id,
          pilgrim_id: pId,
          amount: firstPay,
          payment_date: i % 5 === 0 ? '2026-12-03' : `2026-11-${pad2((i % 20) + 5)}`,
          method: PAYMENT_METHODS[i % PAYMENT_METHODS.length],
          reference: i % 5 === 1 ? `OM2611.${1000 + i}` : i % 5 === 2 ? `MV2611.${2000 + i}` : `CAISSE-${i + 1}`,
          received_by: i % 2 === 0 ? 'usr-compta-01' : 'usr-agent-01',
          receipt_number: recNo,
          notes: 'Premier versement reçu à l’agence.',
          created_at: now,
          deleted_at: null,
        });
      }
      if (paidRatio > 0.45) {
        const secondPay = Math.round(trip.price * (paidRatio - 0.4));
        const recNo = `ALB-2026-${String(receiptCounter++).padStart(4, '0')}`;
        payments.push({
          id: `pay-${pId}-2`,
          agency_id: agency1Id,
          pilgrim_id: pId,
          amount: secondPay,
          payment_date: i < 8 ? '2026-12-03' : `2026-11-${pad2((i % 15) + 12)}`,
          method: PAYMENT_METHODS[(i + 1) % PAYMENT_METHODS.length],
          reference: `VIR-${3000 + i}`,
          received_by: 'usr-compta-01',
          receipt_number: recNo,
          notes: 'Versement intermédiaire.',
          created_at: now,
          deleted_at: null,
        });
      }
    }
  }

  // 1 pèlerin isolé dans Agence 2 (prouve l'isolation multi-tenant)
  pilgrims.push({
    id: 'pil-ag2-001',
    agency_id: agency2Id,
    trip_id: tripAg2Id,
    first_name: 'Kandia',
    last_name: 'Bocoum',
    sex: 'F',
    birth_date: '1972-06-15',
    nationality: 'Malienne',
    passport_number: 'ML998877',
    passport_expiry: '2029-05-01',
    phone: '+223 76 99 88 77',
    whatsapp: '+223 76 99 88 77',
    emergency_contact_name: 'Modibo Bocoum',
    emergency_contact_phone: '+223 66 99 88 77',
    city: 'Ségou',
    notes: 'Confidentiel agence 2',
    status: 'pret',
    created_at: now,
    deleted_at: null,
  });

  // Chambres d'hôtel
  const rooms: Room[] = [
    {
      id: 'room-mk-101',
      agency_id: agency1Id,
      trip_id: tripHajjId,
      hotel_name: 'Hôtel Al-Ebaa Makkah',
      city: 'La Mecque',
      room_number: '402',
      capacity: 4,
      gender: 'M',
      created_at: now,
      deleted_at: null,
    },
    {
      id: 'room-mk-102',
      agency_id: agency1Id,
      trip_id: tripHajjId,
      hotel_name: 'Hôtel Al-Ebaa Makkah',
      city: 'La Mecque',
      room_number: '404',
      capacity: 4,
      gender: 'F',
      created_at: now,
      deleted_at: null,
    },
    {
      id: 'room-md-201',
      agency_id: agency1Id,
      trip_id: tripHajjId,
      hotel_name: 'Hôtel Anwar Al-Madinah',
      city: 'Médine',
      room_number: '215',
      capacity: 4,
      gender: 'M',
      created_at: now,
      deleted_at: null,
    },
    {
      id: 'room-md-202',
      agency_id: agency1Id,
      trip_id: tripHajjId,
      hotel_name: 'Hôtel Anwar Al-Madinah',
      city: 'Médine',
      room_number: '218',
      capacity: 4,
      gender: 'F',
      created_at: now,
      deleted_at: null,
    },
    {
      id: 'room-um-301',
      agency_id: agency1Id,
      trip_id: tripUmrahId,
      hotel_name: 'Swissôtel Al Maqam',
      city: 'La Mecque',
      room_number: '812',
      capacity: 4,
      gender: 'mixte',
      created_at: now,
      deleted_at: null,
    },
  ];

  const room_assignments: RoomAssignment[] = [
    { id: 'ra-1', agency_id: agency1Id, room_id: 'room-mk-101', pilgrim_id: 'pil-001', created_at: now, deleted_at: null },
    { id: 'ra-2', agency_id: agency1Id, room_id: 'room-mk-101', pilgrim_id: 'pil-003', created_at: now, deleted_at: null },
    { id: 'ra-3', agency_id: agency1Id, room_id: 'room-mk-101', pilgrim_id: 'pil-005', created_at: now, deleted_at: null },
    { id: 'ra-4', agency_id: agency1Id, room_id: 'room-mk-102', pilgrim_id: 'pil-002', created_at: now, deleted_at: null },
    { id: 'ra-5', agency_id: agency1Id, room_id: 'room-mk-102', pilgrim_id: 'pil-004', created_at: now, deleted_at: null },
    { id: 'ra-6', agency_id: agency1Id, room_id: 'room-md-201', pilgrim_id: 'pil-001', created_at: now, deleted_at: null },
    { id: 'ra-7', agency_id: agency1Id, room_id: 'room-md-202', pilgrim_id: 'pil-002', created_at: now, deleted_at: null },
    { id: 'ra-8', agency_id: agency1Id, room_id: 'room-um-301', pilgrim_id: 'pil-037', created_at: now, deleted_at: null },
    { id: 'ra-9', agency_id: agency1Id, room_id: 'room-um-301', pilgrim_id: 'pil-038', created_at: now, deleted_at: null },
  ];

  const groups: Group[] = [
    {
      id: 'grp-vol-1',
      agency_id: agency1Id,
      trip_id: tripHajjId,
      name: 'Vol AT-521 Bamako → Djeddah',
      type: 'vol',
      leader_name: 'Moussa Traoré',
      leader_phone: '+223 76 14 22 09',
      capacity: 45,
      departure_info: 'Départ Sénou 15/05/2027 à 02h15 (convocation 22h30)',
      created_at: now,
      deleted_at: null,
    },
    {
      id: 'grp-bus-1',
      agency_id: agency1Id,
      trip_id: tripHajjId,
      name: 'Car 1 — Djeddah → La Mecque',
      type: 'bus',
      leader_name: 'Amadou Touré',
      leader_phone: '+223 79 20 31 44',
      capacity: 45,
      departure_info: 'Bus climatisé VIP N°12',
      created_at: now,
      deleted_at: null,
    },
    {
      id: 'grp-guide-1',
      agency_id: agency1Id,
      trip_id: tripHajjId,
      name: 'Encadrement Imam Oumar Sissoko',
      type: 'guide',
      leader_name: 'Imam Oumar Sissoko',
      leader_phone: '+223 66 44 10 88',
      capacity: 25,
      departure_info: 'Séances de rites tous les matins après Fajr',
      created_at: now,
      deleted_at: null,
    },
    {
      id: 'grp-vol-umrah',
      agency_id: agency1Id,
      trip_id: tripUmrahId,
      name: 'Vol TK-580 Bamako → Médine',
      type: 'vol',
      leader_name: 'Aïssata Diallo',
      leader_phone: '+223 78 45 19 30',
      capacity: 30,
      departure_info: 'Turkish Airlines — Bagage 2x23kg inclus',
      created_at: now,
      deleted_at: null,
    },
  ];

  const group_assignments: GroupAssignment[] = [];
  for (let i = 0; i < 20; i++) {
    group_assignments.push({
      id: `ga-vol-${i + 1}`,
      agency_id: agency1Id,
      group_id: 'grp-vol-1',
      pilgrim_id: `pil-${String(i + 1).padStart(3, '0')}`,
      created_at: now,
      deleted_at: null,
    });
    group_assignments.push({
      id: `ga-bus-${i + 1}`,
      agency_id: agency1Id,
      group_id: 'grp-bus-1',
      pilgrim_id: `pil-${String(i + 1).padStart(3, '0')}`,
      created_at: now,
      deleted_at: null,
    });
  }
  for (let i = 0; i < 12; i++) {
    group_assignments.push({
      id: `ga-guide-${i + 1}`,
      agency_id: agency1Id,
      group_id: 'grp-guide-1',
      pilgrim_id: `pil-${String(i + 1).padStart(3, '0')}`,
      created_at: now,
      deleted_at: null,
    });
  }
  for (let i = 36; i < 48; i++) {
    group_assignments.push({
      id: `ga-umrah-${i + 1}`,
      agency_id: agency1Id,
      group_id: 'grp-vol-umrah',
      pilgrim_id: `pil-${String(i + 1).padStart(3, '0')}`,
      created_at: now,
      deleted_at: null,
    });
  }

  const message_templates: MessageTemplate[] = [
    {
      id: 'tpl-pay-1',
      agency_id: agency1Id,
      name: 'Relance paiement échéance',
      category: 'paiement',
      body: "As-salam alaykum {{prenom}} {{nom}}, ici l'agence {{agence}}. Pour votre voyage {{voyage}}, il reste un solde de {{solde}} (déjà versé : {{montant_paye}}). Vous pouvez régler par Orange Money, Moov Money ou à l'agence à ACI 2000. BarakAllahu fikum.",
      created_at: now,
      deleted_at: null,
    },
    {
      id: 'tpl-doc-1',
      agency_id: agency1Id,
      name: 'Pièces manquantes au dossier',
      category: 'document',
      body: "As-salam alaykum {{prenom}} {{nom}}, votre dossier pour {{voyage}} est presque complet. Merci de nous envoyer par WhatsApp ou de déposer à l'agence : {{pieces_manquantes}}. {{agence}}.",
      created_at: now,
      deleted_at: null,
    },
    {
      id: 'tpl-pass-1',
      agency_id: agency1Id,
      name: 'Alerte validité passeport',
      category: 'document',
      body: "As-salam alaykum {{prenom}} {{nom}}, attention : votre passeport expire bientôt et ne couvre pas les 6 mois exigés après le retour de {{voyage}}. Merci de lancer le renouvellement au plus vite et de nous contacter. {{agence}}.",
      created_at: now,
      deleted_at: null,
    },
    {
      id: 'tpl-dep-1',
      agency_id: agency1Id,
      name: 'Briefing et préparation au départ',
      category: 'depart',
      body: "As-salam alaykum {{prenom}} {{nom}}, votre départ pour {{voyage}} est prévu le {{date_depart}}. Nous vous invitons à la séance de préparation des rites ce samedi à 10h00 au siège de {{agence}} (ACI 2000). Qu'Allah facilite votre voyage.",
      created_at: now,
      deleted_at: null,
    },
  ];

  const activity_log: ActivityLog[] = [
    {
      id: 'act-1',
      agency_id: agency1Id,
      actor_id: 'usr-compta-01',
      actor_name: 'Ibrahim Coulibaly',
      actor_role: 'comptable',
      action: 'PAIEMENT_ENREGISTRE',
      entity_type: 'payment',
      entity_id: 'pay-pil-001-2',
      entity_label: 'Mamadou Traoré',
      details: 'Versement de 1 487 500 FCFA par Orange Money (Reçu ALB-2026-0102)',
      created_at: '2026-12-03T07:45:00.000Z',
    },
    {
      id: 'act-2',
      agency_id: agency1Id,
      actor_id: 'usr-agent-01',
      actor_name: 'Aïssata Diallo',
      actor_role: 'agent',
      action: 'DOCUMENT_VALIDE',
      entity_type: 'document',
      entity_id: 'pdoc-pil-008-1',
      entity_label: 'Rokia Maïga — Passeport biométrique',
      details: 'Document validé après vérification visuelle',
      created_at: '2026-12-03T07:15:00.000Z',
    },
    {
      id: 'act-3',
      agency_id: agency1Id,
      actor_id: 'usr-owner-01',
      actor_name: 'Moussa Traoré',
      actor_role: 'proprietaire',
      action: 'VOYAGE_OUVERT',
      entity_type: 'trip',
      entity_id: tripHajjId,
      entity_label: 'Hajj 2027 — Confort Bamako',
      details: 'Ouverture des inscriptions (45 places, validité passeport 6 mois)',
      created_at: '2026-12-02T16:30:00.000Z',
    },
  ];

  return {
    agencies,
    profiles,
    trips,
    pilgrims,
    document_types,
    pilgrim_documents,
    payment_plans,
    payments,
    rooms,
    room_assignments,
    groups,
    group_assignments,
    message_templates,
    activity_log,
  };
}
