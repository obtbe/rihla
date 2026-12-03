import React, { useMemo, useState } from 'react';
import { Check, Copy, MessageCircle, Play, SkipForward } from 'lucide-react';
import { fr } from '../i18n/fr';
import { formatDateFR, formatFCFA, renderWhatsAppTemplate, toWhatsAppHref } from '../lib/format';
import type { WorkspacePayload } from '../types/rihla';
import { Button, EmptyState, Modal, Select } from './ui/Primitives';

interface RemindersViewProps {
  workspace: WorkspacePayload;
}

type ReminderSegment = 'payment' | 'documents' | 'departure';

export const RemindersView: React.FC<RemindersViewProps> = ({ workspace }) => {
  const [segment, setSegment] = useState<ReminderSegment>('payment');
  const [tripId, setTripId] = useState<string>('all');
  const [templateId, setTemplateId] = useState<string>(workspace.message_templates[0]?.id || '');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkIndex, setBulkIndex] = useState(0);

  const selectedTemplate =
    workspace.message_templates.find((t) => t.id === templateId) || workspace.message_templates[0];

  const targets = useMemo(() => {
    return workspace.pilgrims
      .filter((p) => p.status !== 'annule' && (tripId === 'all' || p.trip_id === tripId))
      .map((p) => {
        const trip = workspace.trips.find((t) => t.id === p.trip_id);
        const paid = workspace.payments
          .filter((pay) => pay.pilgrim_id === p.id)
          .reduce((s, pay) => s + pay.amount, 0);
        const balance = Math.max(0, (trip?.price || 0) - paid);
        const missingDocs = workspace.pilgrim_documents
          .filter((d) => d.pilgrim_id === p.id && (d.status === 'manquant' || d.status === 'refusé'))
          .map((d) => workspace.document_types.find((dt) => dt.id === d.document_type_id)?.name || 'Pièce');

        const matchesSegment =
          segment === 'payment'
            ? balance > 0
            : segment === 'documents'
              ? missingDocs.length > 0
              : true;

        if (!matchesSegment || !trip) return null;

        const message = selectedTemplate
          ? renderWhatsAppTemplate(selectedTemplate.body, {
              prenom: p.first_name,
              nom: p.last_name,
              voyage: trip.name,
              solde: formatFCFA(balance),
              montant_paye: formatFCFA(paid),
              pieces_manquantes: missingDocs.join(', ') || 'aucune pièce manquante',
              date_depart: formatDateFR(trip.departure_date),
              agence: workspace.agency.name,
            })
          : '';

        return {
          pilgrim: p,
          trip,
          balance,
          missingDocs,
          message,
          href: toWhatsAppHref(p.whatsapp, message),
        };
      })
      .filter(Boolean) as Array<{
      pilgrim: WorkspacePayload['pilgrims'][number];
      trip: WorkspacePayload['trips'][number];
      balance: number;
      missingDocs: string[];
      message: string;
      href: string;
    }>;
  }, [workspace, segment, tripId, selectedTemplate]);

  const bulkQueue = targets.slice(0, 10);
  const currentBulk = bulkQueue[bulkIndex];

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1C1917]">{fr.reminders.title}</h1>
          <p className="mt-1 text-sm text-[#57534E]">{fr.reminders.subtitle}</p>
        </div>
        {targets.length > 0 && (
          <Button
            onClick={() => {
              setBulkIndex(0);
              setBulkOpen(true);
            }}
          >
            <Play className="h-4 w-4" />
            <span>{fr.reminders.bulkNext10}</span>
          </Button>
        )}
      </div>

      {/* Filtres et choix du modèle */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#E5DFD3] bg-white p-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <label className="mb-1.5 block text-xs font-medium text-[#57534E]">Cible</label>
          <div className="flex flex-wrap gap-1.5 rounded-lg border border-[#E5DFD3] bg-[#F4F0E8] p-1">
            {(
              [
                ['payment', fr.reminders.filterPaymentDue],
                ['documents', fr.reminders.filterMissingDocs],
                ['departure', fr.reminders.filterDeparture],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSegment(key);
                  const matchTpl = workspace.message_templates.find((t) =>
                    key === 'payment'
                      ? t.category === 'paiement'
                      : key === 'documents'
                        ? t.category === 'document'
                        : t.category === 'depart',
                  );
                  if (matchTpl) setTemplateId(matchTpl.id);
                }}
                className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  segment === key
                    ? 'bg-white text-[#1C1917] shadow-sm'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-3">
          <label className="mb-1.5 block text-xs font-medium text-[#57534E]">Voyage</label>
          <Select value={tripId} onChange={(e) => setTripId(e.target.value)}>
            <option value="all">{fr.pilgrims.allTrips}</option>
            {workspace.trips.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="lg:col-span-4">
          <label className="mb-1.5 block text-xs font-medium text-[#57534E]">
            {fr.reminders.chooseTemplate}
          </label>
          <Select value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
            {workspace.message_templates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {targets.length === 0 ? (
        <EmptyState
          icon={MessageCircle}
          title={fr.reminders.emptyTitle}
          description={fr.reminders.emptyBody}
        />
      ) : (
        <div className="divide-y divide-[#E5DFD3] rounded-xl border border-[#E5DFD3] bg-white">
          {targets.slice(0, 30).map((item) => (
            <div
              key={item.pilgrim.id}
              className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="space-y-1.5 min-w-0 lg:max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-semibold text-[#1C1917]">
                    {item.pilgrim.last_name.toUpperCase()} {item.pilgrim.first_name}
                  </span>
                  <span className="text-xs text-[#57534E] font-mono-tabular">
                    {item.pilgrim.whatsapp}
                  </span>
                  <span className="text-xs text-[#57534E]">· {item.trip.name}</span>
                </div>
                <p className="rounded-lg bg-[#FAF8F4] px-3 py-2 text-xs text-[#44403C]">
                  {item.message}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleCopy(item.pilgrim.id, item.message)}
                >
                  {copiedId === item.pilgrim.id ? (
                    <Check className="h-4 w-4 text-[#064E3B]" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span>
                    {copiedId === item.pilgrim.id ? fr.reminders.copied : fr.reminders.copyMessage}
                  </span>
                </Button>

                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#064E3B] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#04392B] whitespace-nowrap"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>{fr.reminders.openWhatsApp}</span>
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Mode rafale : les 10 prochains à relancer */}
      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title={fr.reminders.bulkNext10}
        subtitle={
          currentBulk
            ? `${fr.reminders.bulkProgress} ${bulkIndex + 1} sur ${bulkQueue.length}`
            : undefined
        }
      >
        {currentBulk && (
          <div className="space-y-4">
            <div className="rounded-lg border border-[#E5DFD3] bg-[#FAF8F4] p-4">
              <p className="text-base font-bold text-[#1C1917]">
                {currentBulk.pilgrim.last_name.toUpperCase()} {currentBulk.pilgrim.first_name}
              </p>
              <p className="mt-0.5 text-xs text-[#57534E]">
                WhatsApp : {currentBulk.pilgrim.whatsapp} · {currentBulk.trip.name}
              </p>
              <p className="mt-3 rounded-lg border border-[#E5DFD3] bg-white p-3 text-sm text-[#1C1917]">
                {currentBulk.message}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <a
                href={currentBulk.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#064E3B] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#04392B]"
              >
                <MessageCircle className="h-4 w-4" />
                <span>1. {fr.reminders.openWhatsApp}</span>
              </a>

              {bulkIndex < bulkQueue.length - 1 ? (
                <Button variant="secondary" onClick={() => setBulkIndex((i) => i + 1)}>
                  <span>2. {fr.reminders.nextPilgrim}</span>
                  <SkipForward className="h-4 w-4" />
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => setBulkOpen(false)}>
                  Terminer la série
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
