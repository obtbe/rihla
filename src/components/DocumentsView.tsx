import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Eye,
  FileCheck2,
  Lock,
  Plus,
  Settings2,
  X,
} from 'lucide-react';
import { fr } from '../i18n/fr';
import { api } from '../lib/api';
import { checkPassportValidity, formatDateFR } from '../lib/format';
import type { PilgrimDocument, WorkspacePayload } from '../types/rihla';
import { Button, EmptyState, Input, Modal, Select, StatusChip } from './ui/Primitives';

interface DocumentsViewProps {
  workspace: WorkspacePayload;
  onRefresh: () => Promise<void>;
  onOpenPilgrim: (pilgrimId: string) => void;
}

type DocFilter = 'all' | 'manquant' | 'reçu' | 'refusé' | 'passports';

export const DocumentsView: React.FC<DocumentsViewProps> = ({
  workspace,
  onRefresh,
  onOpenPilgrim,
}) => {
  const canEdit = workspace.currentUser.role !== 'comptable';
  const [tripId, setTripId] = useState<string>('all');
  const [filter, setFilter] = useState<DocFilter>('manquant');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState('');
  const [rejectTarget, setRejectTarget] = useState<PilgrimDocument | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [newDocName, setNewDocName] = useState('');
  const [checklistTripId, setChecklistTripId] = useState(workspace.trips[0]?.id || '');

  const passportAlerts = useMemo(() => {
    return workspace.pilgrims
      .filter((p) => p.status !== 'annule' && (tripId === 'all' || p.trip_id === tripId))
      .map((p) => {
        const trip = workspace.trips.find((t) => t.id === p.trip_id);
        if (!trip) return null;
        const check = checkPassportValidity(
          p.passport_expiry,
          trip.return_date,
          trip.min_passport_validity_months,
        );
        if (check.state === 'valid') return null;
        return { pilgrim: p, trip, check };
      })
      .filter(Boolean) as Array<{
      pilgrim: WorkspacePayload['pilgrims'][number];
      trip: WorkspacePayload['trips'][number];
      check: ReturnType<typeof checkPassportValidity>;
    }>;
  }, [workspace, tripId]);

  const filteredDocs = useMemo(() => {
    if (filter === 'passports') return [];
    return workspace.pilgrim_documents.filter((doc) => {
      const pilgrim = workspace.pilgrims.find((p) => p.id === doc.pilgrim_id);
      if (!pilgrim || pilgrim.status === 'annule') return false;
      if (tripId !== 'all' && pilgrim.trip_id !== tripId) return false;
      if (filter !== 'all' && doc.status !== filter) return false;
      return true;
    });
  }, [workspace, tripId, filter]);

  const handleFileUpload = async (docId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      await api.uploadDocument(docId, file.name, dataUrl);
      await onRefresh();
    };
    reader.readAsDataURL(file);
  };

  const handleOpenSignedPreview = async (doc: PilgrimDocument, label: string) => {
    const res = await api.getSignedDocumentUrl(doc.id);
    setPreviewTitle(label);
    setPreviewUrl(res.signedUrl);
  };

  const handleValidate = async (docId: string) => {
    await api.reviewDocument(docId, 'validé');
    await onRefresh();
  };

  const handleRejectConfirm = async () => {
    if (!rejectTarget) return;
    await api.reviewDocument(
      rejectTarget.id,
      'refusé',
      rejectReason.trim() || 'Document illisible ou incomplet',
    );
    setRejectTarget(null);
    setRejectReason('');
    await onRefresh();
  };

  const handleAddDocType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocName.trim() || !checklistTripId) return;
    await api.addDocumentType({
      trip_id: checklistTripId,
      name: newDocName.trim(),
      required: true,
    });
    setNewDocName('');
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1C1917]">
            {fr.documents.title}
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">{fr.documents.subtitle}</p>
        </div>
        {canEdit && (
          <Button variant="outline" onClick={() => setChecklistOpen(true)}>
            <Settings2 className="h-4 w-4 text-[#064E3B]" />
            <span>{fr.documents.checklistConfig}</span>
          </Button>
        )}
      </div>

      {/* Notice sécurité stockage privé */}
      <div className="flex items-center gap-2.5 rounded-lg border border-[#E5DFD3] bg-[#F4F0E8] px-4 py-2.5 text-xs text-[#44403C]">
        <Lock className="h-4 w-4 text-[#064E3B] shrink-0" />
        <span>{fr.documents.signedUrlNotice}</span>
      </div>

      {/* Filtres */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#E5DFD3] bg-[#F4F0E8] p-1">
          {(
            [
              ['manquant', fr.documents.filterMissing],
              ['reçu', fr.documents.filterPending],
              ['refusé', fr.documents.filterRejected],
              ['passports', `${fr.documents.filterPassportAlert} (${passportAlerts.length})`],
              ['all', fr.documents.filterAll],
            ] as Array<[DocFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`min-h-[40px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                filter === key
                  ? 'bg-white text-[#1C1917] shadow-sm'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="w-full sm:w-72">
          <Select value={tripId} onChange={(e) => setTripId(e.target.value)}>
            <option value="all">{fr.pilgrims.allTrips}</option>
            {workspace.trips.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* Vue Alertes Passeports */}
      {filter === 'passports' ? (
        passportAlerts.length === 0 ? (
          <EmptyState
            icon={FileCheck2}
            title="Aucune alerte passeport"
            description="Tous les passeports couvrent la validité minimale requise après la date de retour."
          />
        ) : (
          <div className="divide-y divide-[#E5DFD3] rounded-xl border border-[#E5DFD3] bg-white">
            {passportAlerts.map(({ pilgrim, trip, check }) => (
              <div
                key={pilgrim.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-[#B91C1C]" />
                    <button
                      type="button"
                      onClick={() => onOpenPilgrim(pilgrim.id)}
                      className="text-sm font-semibold text-[#1C1917] hover:text-[#064E3B] hover:underline cursor-pointer"
                    >
                      {pilgrim.last_name.toUpperCase()} {pilgrim.first_name}
                    </button>
                  </div>
                  <p className="text-xs text-[#57534E] tabular-nums">
                    {trip.name} · Passeport <span className="font-mono-tabular">{pilgrim.passport_number}</span> ·
                    Expire le {formatDateFR(pilgrim.passport_expiry)} (minimum requis :{' '}
                    {formatDateFR(check.requiredMinDate)})
                  </p>
                </div>
                <StatusChip
                  tone={check.state === 'expired' ? 'danger' : 'warning'}
                  label={check.label}
                />
              </div>
            ))}
          </div>
        )
      ) : filteredDocs.length === 0 ? (
        <EmptyState
          icon={FileCheck2}
          title={fr.documents.emptyTitle}
          description={fr.documents.emptyBody}
        />
      ) : (
        <div className="divide-y divide-[#E5DFD3] rounded-xl border border-[#E5DFD3] bg-white">
          {filteredDocs.slice(0, 60).map((doc) => {
            const pilgrim = workspace.pilgrims.find((p) => p.id === doc.pilgrim_id);
            const dtype = workspace.document_types.find((t) => t.id === doc.document_type_id);
            const trip = workspace.trips.find((t) => t.id === pilgrim?.trip_id);
            if (!pilgrim) return null;

            const tone =
              doc.status === 'validé'
                ? 'success'
                : doc.status === 'reçu'
                  ? 'gold'
                  : doc.status === 'refusé'
                    ? 'danger'
                    : 'warning';

            return (
              <div
                key={doc.id}
                className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenPilgrim(pilgrim.id)}
                      className="text-sm font-semibold text-[#1C1917] hover:text-[#064E3B] hover:underline cursor-pointer"
                    >
                      {pilgrim.last_name.toUpperCase()} {pilgrim.first_name}
                    </button>
                    <span className="text-xs text-[#57534E]">· {dtype?.name}</span>
                    <StatusChip tone={tone} label={fr.statuses.document[doc.status]} />
                  </div>
                  <p className="text-xs text-[#57534E]">
                    {trip?.name} · {pilgrim.phone}
                    {doc.rejection_reason ? ` · Motif : ${doc.rejection_reason}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {doc.file_url && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        handleOpenSignedPreview(
                          doc,
                          `${pilgrim.first_name} ${pilgrim.last_name} — ${dtype?.name}`,
                        )
                      }
                    >
                      <Eye className="h-4 w-4" />
                      <span>Voir</span>
                    </Button>
                  )}

                  {canEdit && (
                    <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#D3C9B7] bg-[#FAF8F4] px-3 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#EFEAE0]">
                      <Camera className="h-4 w-4 text-[#064E3B]" />
                      <span>{fr.documents.uploadFromCamera}</span>
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        capture="environment"
                        onChange={(e) => handleFileUpload(doc.id, e)}
                        className="hidden"
                      />
                    </label>
                  )}

                  {canEdit && doc.status !== 'validé' && doc.file_url && (
                    <Button size="sm" onClick={() => handleValidate(doc.id)}>
                      <Check className="h-4 w-4" />
                      <span>{fr.documents.validate}</span>
                    </Button>
                  )}

                  {canEdit && doc.status !== 'refusé' && doc.file_url && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setRejectTarget(doc);
                        setRejectReason('');
                      }}
                    >
                      <X className="h-4 w-4 text-[#B91C1C]" />
                      <span>{fr.documents.reject}</span>
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Aperçu document via URL signée */}
      <Modal
        open={Boolean(previewUrl)}
        onClose={() => setPreviewUrl(null)}
        title={previewTitle}
        subtitle="Lien signé temporaire (valide 5 minutes)"
      >
        {previewUrl && (
          <div className="space-y-4">
            <img
              src={previewUrl}
              alt={previewTitle}
              className="max-h-[65vh] w-full rounded-lg border border-[#E5DFD3] object-contain bg-[#FAF8F4]"
            />
            <div className="flex justify-end">
              <Button onClick={() => setPreviewUrl(null)}>{fr.app.close}</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Motif de refus */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Refuser ce document"
      >
        <div className="space-y-4">
          <label className="block text-xs font-medium text-[#1C1917]">
            {fr.documents.rejectionPrompt}
          </label>
          <Input
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Ex : Photo floue, page coupée, vaccin expiré…"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Annuler
            </Button>
            <Button variant="danger" onClick={handleRejectConfirm}>
              Confirmer le refus
            </Button>
          </div>
        </div>
      </Modal>

      {/* Configuration checklist par voyage */}
      <Modal
        open={checklistOpen}
        onClose={() => setChecklistOpen(false)}
        title={fr.documents.checklistConfig}
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Voyage</label>
            <Select value={checklistTripId} onChange={(e) => setChecklistTripId(e.target.value)}>
              {workspace.trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="divide-y divide-[#E5DFD3] rounded-lg border border-[#E5DFD3]">
            {workspace.document_types
              .filter((dt) => dt.trip_id === checklistTripId)
              .map((dt) => (
                <div key={dt.id} className="flex items-center justify-between px-3 py-2.5 text-sm">
                  <span>{dt.name}</span>
                  <span className="text-xs text-[#57534E]">
                    {dt.required ? 'Obligatoire' : 'Optionnel'}
                  </span>
                </div>
              ))}
          </div>

          <form onSubmit={handleAddDocType} className="flex gap-2">
            <Input
              value={newDocName}
              onChange={(e) => setNewDocName(e.target.value)}
              placeholder="Ex : Acte de mariage (mahram)…"
            />
            <Button type="submit">
              <Plus className="h-4 w-4" />
              <span>Ajouter</span>
            </Button>
          </form>
        </div>
      </Modal>
    </div>
  );
};
