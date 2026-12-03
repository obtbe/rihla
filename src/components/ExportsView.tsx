import React, { useState } from 'react';
import {
  BedDouble,
  Bus,
  CreditCard,
  DatabaseBackup,
  FileDown,
  FileSpreadsheet,
  Users,
} from 'lucide-react';
import { fr } from '../i18n/fr';
import { getActiveSession } from '../lib/api';
import {
  exportGroupsExcel,
  exportManifestExcel,
  exportPaymentLedgerExcel,
  exportRoomingExcel,
} from '../lib/excel';
import {
  generateGroupsPDF,
  generateManifestPDF,
  generatePaymentLedgerPDF,
  generateRoomingListPDF,
} from '../lib/pdf';
import type { WorkspacePayload } from '../types/rihla';
import { Button, Select } from './ui/Primitives';

interface ExportsViewProps {
  workspace: WorkspacePayload;
}

export const ExportsView: React.FC<ExportsViewProps> = ({ workspace }) => {
  const [tripId, setTripId] = useState(workspace.trips[0]?.id || '');
  const trip = workspace.trips.find((t) => t.id === tripId) || workspace.trips[0];

  const tripPilgrims = trip
    ? workspace.pilgrims.filter((p) => p.trip_id === trip.id && p.status !== 'annule')
    : [];
  const tripRooms = trip ? workspace.rooms.filter((r) => r.trip_id === trip.id) : [];
  const tripGroups = trip ? workspace.groups.filter((g) => g.trip_id === trip.id) : [];
  const tripPayments = trip
    ? workspace.payments.filter((pay) => tripPilgrims.some((p) => p.id === pay.pilgrim_id))
    : [];

  const handleAgencyBackup = async () => {
    const { userId, agencyId } = getActiveSession();
    const res = await fetch('/api/export/agency-backup', {
      headers: {
        'x-user-id': userId,
        'x-agency-id': agencyId,
      },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rihla-sauvegarde-${workspace.agency.receipt_prefix.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const cards = [
    {
      title: fr.exports.manifestTitle,
      desc: fr.exports.manifestDesc,
      count: `${tripPilgrims.length} pèlerins`,
      icon: Users,
      onExcel: () => trip && exportManifestExcel(trip, tripPilgrims),
      onPDF: () => trip && generateManifestPDF(workspace.agency, trip, tripPilgrims),
    },
    {
      title: fr.exports.roomingTitle,
      desc: fr.exports.roomingDesc,
      count: `${tripRooms.length} chambres`,
      icon: BedDouble,
      onExcel: () =>
        trip && exportRoomingExcel(trip, tripRooms, workspace.room_assignments, tripPilgrims),
      onPDF: () =>
        trip &&
        generateRoomingListPDF(
          workspace.agency,
          trip,
          tripRooms,
          workspace.room_assignments,
          tripPilgrims,
        ),
    },
    {
      title: fr.exports.groupsTitle,
      desc: fr.exports.groupsDesc,
      count: `${tripGroups.length} groupes`,
      icon: Bus,
      onExcel: () =>
        trip && exportGroupsExcel(trip, tripGroups, workspace.group_assignments, tripPilgrims),
      onPDF: () =>
        trip &&
        generateGroupsPDF(
          workspace.agency,
          trip,
          tripGroups,
          workspace.group_assignments,
          tripPilgrims,
        ),
    },
    {
      title: fr.exports.ledgerTitle,
      desc: fr.exports.ledgerDesc,
      count: `${tripPayments.length} versements`,
      icon: CreditCard,
      onExcel: () =>
        trip && exportPaymentLedgerExcel(trip, tripPayments, tripPilgrims, workspace.profiles),
      onPDF: () =>
        trip &&
        generatePaymentLedgerPDF(
          workspace.agency,
          trip,
          tripPayments,
          tripPilgrims,
          workspace.profiles,
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1C1917]">{fr.exports.title}</h1>
          <p className="mt-1 text-sm text-[#57534E]">{fr.exports.subtitle}</p>
        </div>
        <div className="w-full sm:w-80">
          <Select value={tripId} onChange={(e) => setTripId(e.target.value)}>
            {workspace.trips.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              className="flex flex-col justify-between rounded-xl border border-[#E5DFD3] bg-white p-5 space-y-5"
            >
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#064E3B] shrink-0">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-[#57534E] tabular-nums">{card.count}</p>
                  <h2 className="mt-0.5 text-base font-bold text-[#1C1917]">{card.title}</h2>
                  <p className="mt-1 text-sm text-[#57534E]">{card.desc}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <Button variant="outline" onClick={card.onExcel} disabled={!trip}>
                  <FileSpreadsheet className="h-4 w-4 text-[#064E3B]" />
                  <span>{fr.exports.exportExcel}</span>
                </Button>
                <Button onClick={card.onPDF} disabled={!trip}>
                  <FileDown className="h-4 w-4" />
                  <span>{fr.exports.exportPDF}</span>
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {workspace.currentUser.role === 'proprietaire' && (
        <div className="flex flex-col gap-4 rounded-xl border border-[#E5DFD3] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#FDF8EC] text-[#B4832E] shrink-0">
              <DatabaseBackup className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1C1917]">{fr.exports.agencyBackupTitle}</h2>
              <p className="mt-1 text-sm text-[#57534E]">{fr.exports.agencyBackupDesc}</p>
            </div>
          </div>
          <Button variant="secondary" onClick={handleAgencyBackup}>
            <FileDown className="h-4 w-4 text-[#064E3B]" />
            <span>{fr.exports.exportJSON}</span>
          </Button>
        </div>
      )}
    </div>
  );
};
