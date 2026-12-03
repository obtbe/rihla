import * as XLSX from 'xlsx';
import { fr } from '../i18n/fr';
import type {
  Group,
  GroupAssignment,
  Payment,
  Pilgrim,
  Profile,
  Room,
  RoomAssignment,
  Trip,
} from '../types/rihla';
import { formatDateFR } from './format';

export interface ParsedExcelSheet {
  headers: string[];
  rows: Record<string, string>[];
}

export async function parseExcelFile(file: File): Promise<ParsedExcelSheet> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  const headers = json.length > 0 ? Object.keys(json[0]) : [];
  const rows = json.map((row) => {
    const clean: Record<string, string> = {};
    headers.forEach((h) => {
      clean[h] = String(row[h] ?? '').trim();
    });
    return clean;
  });
  return { headers, rows };
}

export function downloadSamplePilgrimTemplate() {
  const sample = [
    {
      Prenom: 'Sékou',
      Nom: 'Keïta',
      Sexe: 'M',
      Date_Naissance: '1975-06-14',
      Nationalite: 'Malienne',
      Numero_Passeport: 'ML551209',
      Expiration_Passeport: '2029-09-18',
      Telephone: '+223 76 44 12 88',
      WhatsApp: '+223 76 44 12 88',
      Contact_Urgence_Nom: 'Aminata Keïta',
      Contact_Urgence_Tel: '+223 66 44 12 88',
      Ville: 'Bamako — Badalabougou',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Pelerins');
  XLSX.writeFile(wb, 'Rihla-Modele-Import-Pelerins.xlsx');
}

export function exportManifestExcel(trip: Trip, pilgrims: Pilgrim[]) {
  const data = pilgrims.map((p, idx) => ({
    'N°': idx + 1,
    Prénom: p.first_name,
    Nom: p.last_name,
    Sexe: p.sex,
    'Date de naissance': formatDateFR(p.birth_date),
    Nationalité: p.nationality,
    'N° Passeport': p.passport_number,
    'Expiration Passeport': formatDateFR(p.passport_expiry),
    Téléphone: p.phone,
    WhatsApp: p.whatsapp,
    'Contact urgence': `${p.emergency_contact_name} (${p.emergency_contact_phone})`,
    Ville: p.city,
    Statut: fr.statuses.pilgrim[p.status],
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Manifeste');
  XLSX.writeFile(wb, `Manifeste-${trip.name.replace(/[^a-zA-Z0-9]+/g, '-')}.xlsx`);
}

export function exportRoomingExcel(
  trip: Trip,
  rooms: Room[],
  assignments: RoomAssignment[],
  pilgrims: Pilgrim[],
) {
  const rows: Record<string, string | number>[] = [];
  rooms.forEach((room) => {
    const pIds = assignments.filter((a) => a.room_id === room.id).map((a) => a.pilgrim_id);
    const occupants = pilgrims.filter((p) => pIds.includes(p.id));
    if (occupants.length === 0) {
      rows.push({
        Ville: room.city,
        Hôtel: room.hotel_name,
        Chambre: room.room_number,
        Capacité: room.capacity,
        Genre: fr.logistics.genders[room.gender],
        Pèlerin: 'Place libre',
        Téléphone: '—',
      });
    } else {
      occupants.forEach((p) => {
        rows.push({
          Ville: room.city,
          Hôtel: room.hotel_name,
          Chambre: room.room_number,
          Capacité: room.capacity,
          Genre: fr.logistics.genders[room.gender],
          Pèlerin: `${p.last_name.toUpperCase()} ${p.first_name}`,
          Téléphone: p.phone,
        });
      });
    }
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Chambres');
  XLSX.writeFile(wb, `Rooming-${trip.name.replace(/[^a-zA-Z0-9]+/g, '-')}.xlsx`);
}

export function exportGroupsExcel(
  trip: Trip,
  groups: Group[],
  assignments: GroupAssignment[],
  pilgrims: Pilgrim[],
) {
  const rows: Record<string, string>[] = [];
  groups.forEach((grp) => {
    const pIds = assignments.filter((a) => a.group_id === grp.id).map((a) => a.pilgrim_id);
    pilgrims
      .filter((p) => pIds.includes(p.id))
      .forEach((p) => {
        rows.push({
          Groupe: grp.name,
          Type: fr.logistics.groupTypes[grp.type],
          Responsable: grp.leader_name,
          'Tél Responsable': grp.leader_phone,
          Pèlerin: `${p.last_name.toUpperCase()} ${p.first_name}`,
          Passeport: p.passport_number,
          Téléphone: p.phone,
        });
      });
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Groupes');
  XLSX.writeFile(wb, `Groupes-${trip.name.replace(/[^a-zA-Z0-9]+/g, '-')}.xlsx`);
}

export function exportPaymentLedgerExcel(
  trip: Trip,
  payments: Payment[],
  pilgrims: Pilgrim[],
  profiles: Profile[],
) {
  const rows = payments.map((pay) => {
    const p = pilgrims.find((x) => x.id === pay.pilgrim_id);
    const staff = profiles.find((u) => u.id === pay.received_by);
    return {
      'N° Reçu': pay.receipt_number,
      Date: formatDateFR(pay.payment_date),
      Pèlerin: p ? `${p.last_name.toUpperCase()} ${p.first_name}` : '—',
      'Montant (FCFA)': pay.amount,
      Mode: pay.method,
      Référence: pay.reference || '—',
      'Encaissé par': staff?.full_name || '—',
      Notes: pay.notes,
    };
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Paiements');
  XLSX.writeFile(wb, `Paiements-${trip.name.replace(/[^a-zA-Z0-9]+/g, '-')}.xlsx`);
}
