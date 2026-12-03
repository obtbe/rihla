import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { fr } from '../i18n/fr';
import type {
  Agency,
  Group,
  GroupAssignment,
  Payment,
  Pilgrim,
  Profile,
  Room,
  RoomAssignment,
  Trip,
} from '../types/rihla';
import { formatDateFR, formatFCFA } from './format';

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:image')) return url;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function generatePaymentReceiptPDF(params: {
  agency: Agency;
  payment: Payment;
  pilgrim: Pilgrim;
  trip: Trip;
  totalPaidForPilgrim: number;
  receivedByName: string;
}) {
  const { agency, payment, pilgrim, trip, totalPaidForPilgrim, receivedByName } = params;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const primaryHex = agency.primary_color || '#064E3B';

  // Bande supérieure émeraude
  doc.setFillColor(primaryHex);
  doc.rect(0, 0, 210, 6, 'F');

  // Logo agence si disponible
  const logoData = await loadImageAsDataUrl(agency.logo_url);
  if (logoData) {
    try {
      doc.addImage(logoData, 'JPEG', 16, 14, 20, 20);
    } catch {
      // ignore bad image format
    }
  }

  const headerX = logoData ? 42 : 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(28, 25, 23);
  doc.text(agency.name, headerX, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(87, 83, 78);
  doc.text(agency.address, headerX, 26);
  doc.text(`Tél : ${agency.phone}  ·  ${agency.email}`, headerX, 31.5);

  // Encadré numéro de reçu
  doc.setDrawColor(211, 201, 183);
  doc.setFillColor(250, 248, 244);
  doc.roundedRect(138, 14, 56, 22, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(6, 78, 59);
  doc.text(fr.payments.receipt.title, 166, 21, { align: 'center' });
  doc.setFontSize(11);
  doc.setTextColor(28, 25, 23);
  doc.text(payment.receipt_number, 166, 28, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(87, 83, 78);
  doc.text(`${fr.payments.receipt.date} : ${formatDateFR(payment.payment_date)}`, 166, 33, { align: 'center' });

  doc.setDrawColor(229, 223, 211);
  doc.line(16, 42, 194, 42);

  // Informations Pèlerin & Paiement
  autoTable(doc, {
    startY: 48,
    margin: { left: 16, right: 16 },
    theme: 'plain',
    styles: { fontSize: 10, cellPadding: 3.5, textColor: [28, 25, 23] },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 58, textColor: [87, 83, 78] },
      1: { cellWidth: 120 },
    },
    body: [
      [fr.payments.receipt.pilgrim, `${pilgrim.first_name} ${pilgrim.last_name} (Passeport : ${pilgrim.passport_number})`],
      ['Téléphone', pilgrim.phone],
      [fr.payments.receipt.trip, `${trip.name} (${formatDateFR(trip.departure_date)} au ${formatDateFR(trip.return_date)})`],
      [fr.payments.receipt.amountPaid, formatFCFA(payment.amount)],
      [fr.payments.receipt.method, payment.method],
      [fr.payments.receipt.reference, payment.reference || '—'],
      [fr.payments.receipt.receivedBy, receivedByName],
    ],
  });

  const afterTableY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  // Situation financière du pèlerin
  const remaining = Math.max(0, trip.price - totalPaidForPilgrim);
  doc.setFillColor(244, 240, 232);
  doc.roundedRect(16, afterTableY, 178, 28, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(6, 78, 59);
  doc.text('Situation financière du dossier', 22, afterTableY + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(28, 25, 23);
  doc.text(`${fr.payments.receipt.totalPrice} : ${formatFCFA(trip.price)}`, 22, afterTableY + 16);
  doc.text(`${fr.payments.receipt.totalPaid} : ${formatFCFA(totalPaidForPilgrim)}`, 22, afterTableY + 22);

  doc.setFont('helvetica', 'bold');
  doc.text(`${fr.payments.receipt.remainingBalance} : ${formatFCFA(remaining)}`, 122, afterTableY + 22);

  // Zone Signature & Cachet
  const sigY = afterTableY + 42;
  doc.setDrawColor(211, 201, 183);
  doc.roundedRect(116, sigY, 78, 36, 2, 2, 'S');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(87, 83, 78);
  doc.text(fr.payments.receipt.signatureArea, 155, sigY + 7, { align: 'center' });

  doc.setFontSize(9.5);
  doc.setTextColor(6, 78, 59);
  doc.text(fr.payments.receipt.thankYou, 16, sigY + 20);

  doc.setFontSize(8);
  doc.setTextColor(120, 113, 108);
  doc.text(`Document émis par Rihla pour ${agency.name}`, 16, 282);

  doc.save(`Recu-${payment.receipt_number}.pdf`);
}

export function generateManifestPDF(agency: Agency, trip: Trip, pilgrims: Pilgrim[]) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(6, 78, 59);
  doc.text(`${agency.name} — Manifeste Pèlerins`, 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(87, 83, 78);
  doc.text(
    `${trip.name} · Départ : ${formatDateFR(trip.departure_date)} · Retour : ${formatDateFR(trip.return_date)} · ${pilgrims.length} pèlerins`,
    14,
    21,
  );

  autoTable(doc, {
    startY: 26,
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [6, 78, 59], textColor: 255 },
    head: [['N°', 'Nom & Prénom', 'Sexe', 'Naissance', 'Nationalité', 'Passeport', 'Expiration', 'Téléphone', 'Ville', 'Statut']],
    body: pilgrims.map((p, idx) => [
      idx + 1,
      `${p.last_name.toUpperCase()} ${p.first_name}`,
      p.sex,
      formatDateFR(p.birth_date),
      p.nationality,
      p.passport_number,
      formatDateFR(p.passport_expiry),
      p.phone,
      p.city,
      fr.statuses.pilgrim[p.status],
    ]),
  });

  doc.save(`Manifeste-${trip.name.replace(/[^a-zA-Z0-9]+/g, '-')}.pdf`);
}

export function generateRoomingListPDF(
  agency: Agency,
  trip: Trip,
  rooms: Room[],
  assignments: RoomAssignment[],
  pilgrims: Pilgrim[],
) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(6, 78, 59);
  doc.text(`${agency.name} — Liste des chambres`, 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(87, 83, 78);
  doc.text(`${trip.name} · La Mecque & Médine`, 14, 21);

  const rows: (string | number)[][] = [];
  rooms.forEach((room) => {
    const assignedIds = assignments.filter((a) => a.room_id === room.id).map((a) => a.pilgrim_id);
    const assignedPilgrims = pilgrims.filter((p) => assignedIds.includes(p.id));
    if (assignedPilgrims.length === 0) {
      rows.push([room.city, room.hotel_name, room.room_number, `${room.capacity} lits`, 'Non affectée', '—']);
    } else {
      assignedPilgrims.forEach((p) => {
        rows.push([
          room.city,
          room.hotel_name,
          room.room_number,
          `${assignedPilgrims.length}/${room.capacity}`,
          `${p.last_name.toUpperCase()} ${p.first_name}`,
          p.phone,
        ]);
      });
    }
  });

  autoTable(doc, {
    startY: 26,
    styles: { fontSize: 9, cellPadding: 2.5 },
    headStyles: { fillColor: [6, 78, 59], textColor: 255 },
    head: [['Ville', 'Hôtel', 'Chambre', 'Occupation', 'Pèlerin', 'Téléphone']],
    body: rows,
  });

  doc.save(`Rooming-${trip.name.replace(/[^a-zA-Z0-9]+/g, '-')}.pdf`);
}

export function generateGroupsPDF(
  agency: Agency,
  trip: Trip,
  groups: Group[],
  assignments: GroupAssignment[],
  pilgrims: Pilgrim[],
) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(6, 78, 59);
  doc.text(`${agency.name} — Groupes, Bus & Vols`, 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(87, 83, 78);
  doc.text(trip.name, 14, 21);

  const rows: string[][] = [];
  groups.forEach((grp) => {
    const pIds = assignments.filter((a) => a.group_id === grp.id).map((a) => a.pilgrim_id);
    const members = pilgrims.filter((p) => pIds.includes(p.id));
    members.forEach((p, idx) => {
      rows.push([
        grp.name,
        fr.logistics.groupTypes[grp.type],
        grp.leader_name,
        String(idx + 1),
        `${p.last_name.toUpperCase()} ${p.first_name}`,
        p.passport_number,
        p.phone,
      ]);
    });
  });

  autoTable(doc, {
    startY: 26,
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [6, 78, 59], textColor: 255 },
    head: [['Groupe', 'Type', 'Responsable', 'N°', 'Pèlerin', 'Passeport', 'Téléphone']],
    body: rows,
  });

  doc.save(`Groupes-${trip.name.replace(/[^a-zA-Z0-9]+/g, '-')}.pdf`);
}

export function generatePaymentLedgerPDF(
  agency: Agency,
  trip: Trip,
  payments: Payment[],
  pilgrims: Pilgrim[],
  profiles: Profile[],
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(6, 78, 59);
  doc.text(`${agency.name} — Journal des Paiements`, 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(87, 83, 78);
  const total = payments.reduce((sum, p) => sum + p.amount, 0);
  doc.text(`${trip.name} · Total encaissé : ${formatFCFA(total)}`, 14, 21);

  autoTable(doc, {
    startY: 26,
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [6, 78, 59], textColor: 255 },
    head: [['N° Reçu', 'Date', 'Pèlerin', 'Montant', 'Mode', 'Référence', 'Encaissé par']],
    body: payments.map((pay) => {
      const p = pilgrims.find((x) => x.id === pay.pilgrim_id);
      const staff = profiles.find((u) => u.id === pay.received_by);
      return [
        pay.receipt_number,
        formatDateFR(pay.payment_date),
        p ? `${p.last_name.toUpperCase()} ${p.first_name}` : '—',
        formatFCFA(pay.amount),
        pay.method,
        pay.reference || '—',
        staff?.full_name || '—',
      ];
    }),
  });

  doc.save(`Journal-Paiements-${trip.name.replace(/[^a-zA-Z0-9]+/g, '-')}.pdf`);
}
