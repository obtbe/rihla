import React, { useMemo, useState } from 'react';
import {
  createColumnHelper,
  createPaginatedRowModel,
  flexRender,
  rowPaginationFeature,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FileSpreadsheet,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { fr } from '../i18n/fr';
import { api } from '../lib/api';
import { downloadSamplePilgrimTemplate, exportManifestExcel, parseExcelFile } from '../lib/excel';
import {
  checkPassportValidity,
  formatDateFR,
  formatFCFA,
  isValidMaliPhone,
  normalizeMaliPhone,
  toWhatsAppHref,
} from '../lib/format';
import { pilgrimSchema } from '../lib/validators';
import type { Pilgrim, PilgrimStatus, WorkspacePayload } from '../types/rihla';
import {
  Button,
  EmptyState,
  FieldError,
  Input,
  Modal,
  ProgressBar,
  Select,
  StatusChip,
  Textarea,
} from './ui/Primitives';

interface PilgrimsViewProps {
  workspace: WorkspacePayload;
  selectedTripFilter: string;
  onTripFilterChange: (tripId: string) => void;
  selectedPilgrimId: string | null;
  onSelectPilgrim: (id: string | null) => void;
  onRefresh: () => Promise<void>;
  onSoftDelete: (entityType: string, id: string, label: string) => Promise<void>;
  onRecordPaymentFor: (pilgrimId: string) => void;
  openCreateSignal: number;
}

interface EnrichedPilgrim {
  pilgrim: Pilgrim;
  tripName: string;
  tripPrice: number;
  docsValidated: number;
  docsTotal: number;
  paidAmount: number;
  passportAlert: ReturnType<typeof checkPassportValidity>;
}

const features = tableFeatures({
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
});

const columnHelper = createColumnHelper<typeof features, EnrichedPilgrim>();

type PilgrimFormValues = {
  trip_id: string;
  first_name: string;
  last_name: string;
  sex: 'M' | 'F';
  birth_date: string;
  nationality: string;
  passport_number: string;
  passport_expiry: string;
  phone: string;
  whatsapp: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  city: string;
  status: PilgrimStatus;
  notes: string;
};

export const PilgrimsView: React.FC<PilgrimsViewProps> = ({
  workspace,
  selectedTripFilter,
  onTripFilterChange,
  selectedPilgrimId,
  onSelectPilgrim,
  onRefresh,
  onSoftDelete,
  onRecordPaymentFor,
  openCreateSignal,
}) => {
  const canEdit = workspace.currentUser.role !== 'comptable';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingPilgrim, setEditingPilgrim] = useState<Pilgrim | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // État import Excel
  const [importTripId, setImportTripId] = useState(workspace.trips[0]?.id || '');
  const [excelHeaders, setExcelHeaders] = useState<string[]>([]);
  const [excelRows, setExcelRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [importDoneCount, setImportDoneCount] = useState<number | null>(null);

  React.useEffect(() => {
    if (openCreateSignal > 0 && canEdit) {
      openCreateModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreateSignal]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PilgrimFormValues>({
    resolver: zodResolver(pilgrimSchema) as never,
  });

  const openCreateModal = () => {
    setEditingPilgrim(null);
    setFormError('');
    reset({
      trip_id: selectedTripFilter !== 'all' ? selectedTripFilter : workspace.trips[0]?.id || '',
      first_name: '',
      last_name: '',
      sex: 'M',
      birth_date: '1978-01-01',
      nationality: 'Malienne',
      passport_number: '',
      passport_expiry: '2029-06-01',
      phone: '+223 ',
      whatsapp: '+223 ',
      emergency_contact_name: '',
      emergency_contact_phone: '+223 ',
      city: 'Bamako',
      status: 'dossier_incomplet',
      notes: '',
    });
    setFormOpen(true);
  };

  const openEditModal = (p: Pilgrim) => {
    setEditingPilgrim(p);
    setFormError('');
    reset({
      trip_id: p.trip_id,
      first_name: p.first_name,
      last_name: p.last_name,
      sex: p.sex,
      birth_date: p.birth_date,
      nationality: p.nationality,
      passport_number: p.passport_number,
      passport_expiry: p.passport_expiry,
      phone: p.phone,
      whatsapp: p.whatsapp,
      emergency_contact_name: p.emergency_contact_name,
      emergency_contact_phone: p.emergency_contact_phone,
      city: p.city,
      status: p.status,
      notes: p.notes,
    });
    setFormOpen(true);
  };

  const onSavePilgrim = async (values: PilgrimFormValues) => {
    setSaving(true);
    setFormError('');
    try {
      const normalized = {
        ...values,
        phone: normalizeMaliPhone(values.phone),
        whatsapp: normalizeMaliPhone(values.whatsapp),
        emergency_contact_phone: normalizeMaliPhone(values.emergency_contact_phone),
      };
      if (editingPilgrim) {
        await api.updatePilgrim(editingPilgrim.id, normalized);
      } else {
        await api.createPilgrim(normalized);
      }
      await onRefresh();
      setFormOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : fr.errors.generic);
    } finally {
      setSaving(false);
    }
  };

  const enriched = useMemo<EnrichedPilgrim[]>(() => {
    const q = search.trim().toLowerCase();
    return workspace.pilgrims
      .filter((p) => {
        if (selectedTripFilter !== 'all' && p.trip_id !== selectedTripFilter) return false;
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (!q) return true;
        return (
          `${p.first_name} ${p.last_name}`.toLowerCase().includes(q) ||
          p.passport_number.toLowerCase().includes(q) ||
          p.phone.toLowerCase().includes(q) ||
          p.city.toLowerCase().includes(q)
        );
      })
      .map((pilgrim) => {
        const trip = workspace.trips.find((t) => t.id === pilgrim.trip_id);
        const docs = workspace.pilgrim_documents.filter((d) => d.pilgrim_id === pilgrim.id);
        const docsValidated = docs.filter((d) => d.status === 'validé').length;
        const paidAmount = workspace.payments
          .filter((pay) => pay.pilgrim_id === pilgrim.id)
          .reduce((s, pay) => s + pay.amount, 0);
        const passportAlert = checkPassportValidity(
          pilgrim.passport_expiry,
          trip?.return_date || '2027-06-20',
          trip?.min_passport_validity_months ?? 6,
        );
        return {
          pilgrim,
          tripName: trip?.name || '—',
          tripPrice: trip?.price || 0,
          docsValidated,
          docsTotal: docs.length || 1,
          paidAmount,
          passportAlert,
        };
      });
  }, [workspace, search, selectedTripFilter, statusFilter]);

  const statusTone = (s: PilgrimStatus) =>
    s === 'pret' || s === 'parti'
      ? 'success'
      : s === 'dossier_incomplet'
        ? 'warning'
        : s === 'annule'
          ? 'danger'
          : 'neutral';

  const columns = useMemo(
    () => columnHelper.columns([
      columnHelper.accessor((row) => `${row.pilgrim.last_name} ${row.pilgrim.first_name}`, {
        id: 'name',
        header: fr.pilgrims.columns.name,
        cell: (info) => {
          const { pilgrim } = info.row.original;
          return (
            <button
              type="button"
              onClick={() => onSelectPilgrim(pilgrim.id)}
              className="text-left group cursor-pointer"
            >
              <p className="font-semibold text-[#1C1917] group-hover:text-[#064E3B] group-hover:underline">
                {pilgrim.last_name.toUpperCase()} {pilgrim.first_name}
              </p>
              <p className="text-xs text-[#57534E]">
                {pilgrim.phone} · {pilgrim.city}
              </p>
            </button>
          );
        },
      }),
      columnHelper.accessor('tripName', {
        header: fr.pilgrims.columns.trip,
        cell: (info) => <span className="text-xs text-[#44403C]">{info.getValue()}</span>,
      }),
      columnHelper.accessor((row) => row.pilgrim.passport_number, {
        id: 'passport',
        header: fr.pilgrims.columns.passport,
        cell: (info) => {
          const { pilgrim, passportAlert } = info.row.original;
          return (
            <div>
              <p className="text-xs font-medium text-[#1C1917] font-mono-tabular">
                {pilgrim.passport_number}
              </p>
              <p
                className={`text-xs tabular-nums ${
                  passportAlert.state === 'valid' ? 'text-[#57534E]' : 'font-medium text-[#B91C1C]'
                }`}
              >
                Exp. {formatDateFR(pilgrim.passport_expiry)}
                {passportAlert.state !== 'valid' ? ' (Alerte)' : ''}
              </p>
            </div>
          );
        },
      }),
      columnHelper.accessor('docsValidated', {
        header: fr.pilgrims.columns.docsProgress,
        cell: (info) => {
          const { docsValidated, docsTotal } = info.row.original;
          return (
            <div className="w-28">
              <ProgressBar
                value={docsValidated}
                max={docsTotal}
                label={`${docsValidated}/${docsTotal}`}
              />
            </div>
          );
        },
      }),
      columnHelper.accessor('paidAmount', {
        header: fr.pilgrims.columns.paymentProgress,
        cell: (info) => {
          const { paidAmount, tripPrice } = info.row.original;
          return (
            <div className="w-36">
              <ProgressBar
                value={paidAmount}
                max={tripPrice}
                colorClass="bg-[#B4832E]"
                label={formatFCFA(paidAmount)}
              />
            </div>
          );
        },
      }),
      columnHelper.accessor((row) => row.pilgrim.status, {
        id: 'status',
        header: fr.pilgrims.columns.status,
        cell: (info) => (
          <StatusChip
            tone={statusTone(info.getValue())}
            label={fr.statuses.pilgrim[info.getValue()]}
          />
        ),
      }),
      columnHelper.display({
        id: 'actions',
        header: fr.pilgrims.columns.actions,
        cell: (info) => {
          const { pilgrim } = info.row.original;
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onSelectPilgrim(pilgrim.id)}
              >
                Ouvrir
              </Button>
            </div>
          );
        },
      }),
    ]),
    [onSelectPilgrim],
  );

  const table = useTable({
    features,
    data: enriched,
    columns,
    initialState: { pagination: { pageIndex: 0, pageSize: 12 } },
  });

  // Import Excel handlers
  const handleExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportDoneCount(null);
    const parsed = await parseExcelFile(file);
    setExcelHeaders(parsed.headers);
    setExcelRows(parsed.rows);
    const autoMap: Record<string, string> = {};
    const findHeader = (keys: string[]) =>
      parsed.headers.find((h) => keys.some((k) => h.toLowerCase().includes(k))) || '';
    autoMap.first_name = findHeader(['prenom', 'prénom', 'first']);
    autoMap.last_name = findHeader(['nom', 'last']);
    autoMap.sex = findHeader(['sexe', 'sex', 'genre']);
    autoMap.birth_date = findHeader(['naissance', 'birth']);
    autoMap.nationality = findHeader(['national', 'pays']);
    autoMap.passport_number = findHeader(['passeport', 'passport']);
    autoMap.passport_expiry = findHeader(['expir']);
    autoMap.phone = findHeader(['tel', 'tél', 'phone']);
    autoMap.whatsapp = findHeader(['whatsapp']);
    autoMap.emergency_contact_name = findHeader(['urgence_nom', 'contact']);
    autoMap.emergency_contact_phone = findHeader(['urgence_tel']);
    autoMap.city = findHeader(['ville', 'city', 'quartier']);
    setMapping(autoMap);
  };

  const importValidation = useMemo(() => {
    const valid: Record<string, unknown>[] = [];
    const errorsList: Array<{ line: number; reason: string }> = [];
    excelRows.forEach((r, idx) => {
      const first_name = r[mapping.first_name] || '';
      const last_name = r[mapping.last_name] || '';
      const passport_number = r[mapping.passport_number] || '';
      const phone = r[mapping.phone] || '';
      if (!first_name || !last_name) {
        errorsList.push({ line: idx + 2, reason: 'Prénom ou Nom manquant' });
        return;
      }
      if (!passport_number) {
        errorsList.push({ line: idx + 2, reason: 'Numéro de passeport manquant' });
        return;
      }
      if (!isValidMaliPhone(phone)) {
        errorsList.push({ line: idx + 2, reason: `Téléphone malien invalide (${phone || 'vide'})` });
        return;
      }
      valid.push({
        first_name,
        last_name,
        sex: (r[mapping.sex] || 'M').toUpperCase().startsWith('F') ? 'F' : 'M',
        birth_date: r[mapping.birth_date] || '1980-01-01',
        nationality: r[mapping.nationality] || 'Malienne',
        passport_number,
        passport_expiry: r[mapping.passport_expiry] || '2029-01-01',
        phone: normalizeMaliPhone(phone),
        whatsapp: normalizeMaliPhone(r[mapping.whatsapp] || phone),
        emergency_contact_name: r[mapping.emergency_contact_name] || `Famille ${last_name}`,
        emergency_contact_phone: normalizeMaliPhone(r[mapping.emergency_contact_phone] || phone),
        city: r[mapping.city] || 'Bamako',
      });
    });
    return { valid, errorsList };
  }, [excelRows, mapping]);

  const executeExcelImport = async () => {
    if (!importTripId || importValidation.valid.length === 0) return;
    setSaving(true);
    try {
      const res = await api.bulkImportPilgrims(importTripId, importValidation.valid);
      setImportDoneCount(res.count);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  // Vue fiche détaillée du pèlerin
  if (selectedPilgrimId) {
    const item = enriched.find((x) => x.pilgrim.id === selectedPilgrimId) ||
      (() => {
        const p = workspace.pilgrims.find((x) => x.id === selectedPilgrimId);
        if (!p) return null;
        const t = workspace.trips.find((tr) => tr.id === p.trip_id);
        const docs = workspace.pilgrim_documents.filter((d) => d.pilgrim_id === p.id);
        const paid = workspace.payments
          .filter((pay) => pay.pilgrim_id === p.id)
          .reduce((s, pay) => s + pay.amount, 0);
        return {
          pilgrim: p,
          tripName: t?.name || '—',
          tripPrice: t?.price || 0,
          docsValidated: docs.filter((d) => d.status === 'validé').length,
          docsTotal: docs.length || 1,
          paidAmount: paid,
          passportAlert: checkPassportValidity(
            p.passport_expiry,
            t?.return_date || '2027-06-20',
            t?.min_passport_validity_months ?? 6,
          ),
        };
      })();

    if (item) {
      const { pilgrim } = item;
      const pDocs = workspace.pilgrim_documents.filter((d) => d.pilgrim_id === pilgrim.id);
      const pPlans = workspace.payment_plans.filter((pl) => pl.pilgrim_id === pilgrim.id);
      const pPays = workspace.payments.filter((pay) => pay.pilgrim_id === pilgrim.id);
      const pRooms = workspace.room_assignments
        .filter((ra) => ra.pilgrim_id === pilgrim.id)
        .map((ra) => workspace.rooms.find((r) => r.id === ra.room_id))
        .filter(Boolean);
      const pGroups = workspace.group_assignments
        .filter((ga) => ga.pilgrim_id === pilgrim.id)
        .map((ga) => workspace.groups.find((g) => g.id === ga.group_id))
        .filter(Boolean);
      const remaining = Math.max(0, item.tripPrice - item.paidAmount);

      return (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="ghost" onClick={() => onSelectPilgrim(null)}>
              <ArrowLeft className="h-4 w-4" />
              <span>{fr.pilgrims.profile.backToList}</span>
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={toWhatsAppHref(
                  pilgrim.whatsapp,
                  `As-salam alaykum ${pilgrim.first_name} ${pilgrim.last_name}, ici ${workspace.agency.name}.`,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#D3C9B7] bg-white px-4 py-2 text-sm font-medium text-[#064E3B] hover:bg-[#FAF8F4]"
              >
                <MessageCircle className="h-4 w-4" />
                <span>WhatsApp</span>
              </a>
              <Button variant="secondary" onClick={() => onRecordPaymentFor(pilgrim.id)}>
                <span>{fr.payments.recordPayment}</span>
              </Button>
              {canEdit && (
                <>
                  <Button variant="outline" onClick={() => openEditModal(pilgrim)}>
                    <Edit3 className="h-4 w-4" />
                    <span>{fr.pilgrims.profile.editProfile}</span>
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      onSoftDelete('pilgrim', pilgrim.id, `${pilgrim.first_name} ${pilgrim.last_name}`);
                      onSelectPilgrim(null);
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-[#B91C1C]" />
                  </Button>
                </>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#E5DFD3] bg-white p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs text-[#57534E]">
                  {item.tripName} · {pilgrim.city} · Né(e) le {formatDateFR(pilgrim.birth_date)}
                </p>
                <h1 className="mt-1 text-2xl font-bold text-[#1C1917]">
                  {pilgrim.last_name.toUpperCase()} {pilgrim.first_name}
                </h1>
              </div>
              <StatusChip tone={statusTone(pilgrim.status)} label={fr.statuses.pilgrim[pilgrim.status]} />
            </div>

            {item.passportAlert.state !== 'valid' && (
              <div className="mt-4 flex items-center gap-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#991B1B]">
                <AlertTriangle className="h-5 w-5 shrink-0" />
                <span>
                  {item.passportAlert.state === 'expired'
                    ? fr.pilgrims.profile.passportAlertExpired
                    : fr.pilgrims.profile.passportAlertExpiring}{' '}
                  ({formatDateFR(pilgrim.passport_expiry)} · requis après le{' '}
                  {formatDateFR(item.passportAlert.requiredMinDate)})
                </span>
              </div>
            )}

            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="space-y-3">
                <h2 className="text-sm font-semibold text-[#1C1917]">
                  {fr.pilgrims.profile.personalInfo}
                </h2>
                <dl className="grid grid-cols-2 gap-y-2 text-sm">
                  <dt className="text-[#57534E]">Passeport</dt>
                  <dd className="font-medium font-mono-tabular">{pilgrim.passport_number}</dd>
                  <dt className="text-[#57534E]">Expiration</dt>
                  <dd className="font-medium tabular-nums">{formatDateFR(pilgrim.passport_expiry)}</dd>
                  <dt className="text-[#57534E]">Nationalité</dt>
                  <dd>{pilgrim.nationality}</dd>
                  <dt className="text-[#57534E]">Sexe</dt>
                  <dd>{pilgrim.sex === 'M' ? 'Homme' : 'Femme'}</dd>
                </dl>
              </div>

              <div className="space-y-3">
                <h2 className="text-sm font-semibold text-[#1C1917]">
                  {fr.pilgrims.profile.contactInfo}
                </h2>
                <dl className="grid grid-cols-2 gap-y-2 text-sm">
                  <dt className="text-[#57534E]">Téléphone</dt>
                  <dd className="font-medium tabular-nums">{pilgrim.phone}</dd>
                  <dt className="text-[#57534E]">WhatsApp</dt>
                  <dd className="font-medium tabular-nums">{pilgrim.whatsapp}</dd>
                  <dt className="text-[#57534E]">Urgence</dt>
                  <dd>{pilgrim.emergency_contact_name}</dd>
                  <dt className="text-[#57534E]">Tél. urgence</dt>
                  <dd className="tabular-nums">{pilgrim.emergency_contact_phone}</dd>
                </dl>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Documents du pèlerin */}
            <section className="rounded-xl border border-[#E5DFD3] bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#1C1917]">
                  {fr.pilgrims.profile.documentsTab}
                </h2>
                <span className="text-xs font-medium text-[#57534E] tabular-nums">
                  {item.docsValidated}/{item.docsTotal} validés
                </span>
              </div>
              <div className="divide-y divide-[#E5DFD3]">
                {pDocs.map((doc) => {
                  const dt = workspace.document_types.find((t) => t.id === doc.document_type_id);
                  const tone =
                    doc.status === 'validé'
                      ? 'success'
                      : doc.status === 'reçu'
                        ? 'gold'
                        : doc.status === 'refusé'
                          ? 'danger'
                          : 'warning';
                  return (
                    <div key={doc.id} className="flex items-center justify-between gap-3 py-3">
                      <div>
                        <p className="text-sm font-medium text-[#1C1917]">{dt?.name || 'Pièce'}</p>
                        {doc.rejection_reason && (
                          <p className="text-xs text-[#B91C1C]">{doc.rejection_reason}</p>
                        )}
                      </div>
                      <StatusChip tone={tone} label={fr.statuses.document[doc.status]} />
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Paiements & Hébergement */}
            <div className="space-y-6">
              <section className="rounded-xl border border-[#E5DFD3] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-[#1C1917]">
                    {fr.pilgrims.profile.paymentsTab}
                  </h2>
                  <span className="text-sm font-bold text-[#064E3B] font-mono-tabular">
                    Reste : {formatFCFA(remaining)}
                  </span>
                </div>
                <ProgressBar
                  value={item.paidAmount}
                  max={item.tripPrice}
                  colorClass="bg-[#B4832E]"
                  label={`Versé : ${formatFCFA(item.paidAmount)} / ${formatFCFA(item.tripPrice)}`}
                />
                <div className="divide-y divide-[#E5DFD3]">
                  {pPays.map((pay) => (
                    <div key={pay.id} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <p className="font-medium font-mono-tabular">{pay.receipt_number}</p>
                        <p className="text-xs text-[#57534E]">
                          {formatDateFR(pay.payment_date)} · {pay.method}
                        </p>
                      </div>
                      <span className="font-semibold text-[#064E3B] font-mono-tabular">
                        {formatFCFA(pay.amount)}
                      </span>
                    </div>
                  ))}
                  {pPays.length === 0 && (
                    <p className="py-3 text-xs text-[#57534E]">Aucun versement enregistré.</p>
                  )}
                </div>
                {pPlans.length > 0 && (
                  <div className="border-t border-[#E5DFD3] pt-3">
                    <p className="mb-2 text-xs font-semibold text-[#57534E]">Échéancier prévu</p>
                    <div className="space-y-1.5 text-xs">
                      {pPlans.map((pl) => (
                        <div key={pl.id} className="flex justify-between text-[#44403C]">
                          <span>
                            {pl.label} ({formatDateFR(pl.due_date)})
                          </span>
                          <span className="font-mono-tabular font-medium">{formatFCFA(pl.amount)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              <section className="rounded-xl border border-[#E5DFD3] bg-white p-5 space-y-3">
                <h2 className="text-base font-semibold text-[#1C1917]">
                  {fr.pilgrims.profile.logisticsTab}
                </h2>
                <div className="text-sm text-[#44403C] space-y-1.5">
                  <p>
                    <span className="font-medium text-[#1C1917]">Chambres : </span>
                    {pRooms.length > 0
                      ? pRooms.map((r) => `${r!.city} · ${r!.hotel_name} Ch. ${r!.room_number}`).join(' / ')
                      : 'Non affecté'}
                  </p>
                  <p>
                    <span className="font-medium text-[#1C1917]">Groupes / Bus / Vol : </span>
                    {pGroups.length > 0
                      ? pGroups.map((g) => g!.name).join(' · ')
                      : 'Non affecté'}
                  </p>
                </div>
              </section>
            </div>
          </div>
        </div>
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1C1917]">{fr.pilgrims.title}</h1>
          <p className="mt-1 text-sm text-[#57534E]">{fr.pilgrims.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <>
              <Button variant="outline" onClick={() => { setImportDoneCount(null); setImportOpen(true); }}>
                <FileSpreadsheet className="h-4 w-4 text-[#064E3B]" />
                <span>{fr.pilgrims.importExcel}</span>
              </Button>
              <Button onClick={openCreateModal}>
                <Plus className="h-4 w-4" />
                <span>{fr.pilgrims.newPilgrim}</span>
              </Button>
            </>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              const trip =
                workspace.trips.find((t) => t.id === selectedTripFilter) || workspace.trips[0];
              if (trip) exportManifestExcel(trip, enriched.map((e) => e.pilgrim));
            }}
          >
            <Download className="h-4 w-4" />
            <span>{fr.pilgrims.exportExcel}</span>
          </Button>
        </div>
      </div>

      {/* Barre de recherche et filtres */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="relative sm:col-span-6">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par nom, passeport, téléphone ou ville…"
            className="pl-10"
          />
        </div>
        <div className="sm:col-span-3">
          <Select value={selectedTripFilter} onChange={(e) => onTripFilterChange(e.target.value)}>
            <option value="all">{fr.pilgrims.allTrips}</option>
            {workspace.trips.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="sm:col-span-3">
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">{fr.pilgrims.allStatuses}</option>
            <option value="inscrit">Inscrit</option>
            <option value="dossier_incomplet">Dossier incomplet</option>
            <option value="pret">Prêt au départ</option>
            <option value="parti">Parti</option>
            <option value="annule">Annulé</option>
          </Select>
        </div>
      </div>

      {enriched.length === 0 ? (
        <EmptyState
          icon={Users}
          title={fr.pilgrims.emptyTitle}
          description={fr.pilgrims.emptyBody}
          actionLabel={canEdit ? fr.pilgrims.newPilgrim : undefined}
          onAction={canEdit ? openCreateModal : undefined}
        />
      ) : (
        <>
          {/* Vue mobile en cartes tactiles */}
          <div className="space-y-3 lg:hidden">
            {table.getRowModel().rows.map((row) => {
              const { pilgrim, tripName, tripPrice, docsValidated, docsTotal, paidAmount } =
                row.original;
              return (
                <div
                  key={pilgrim.id}
                  onClick={() => onSelectPilgrim(pilgrim.id)}
                  className="rounded-xl border border-[#E5DFD3] bg-white p-4 space-y-3 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#1C1917]">
                        {pilgrim.last_name.toUpperCase()} {pilgrim.first_name}
                      </p>
                      <p className="text-xs text-[#57534E]">
                        {tripName} · {pilgrim.passport_number}
                      </p>
                    </div>
                    <StatusChip
                      tone={statusTone(pilgrim.status)}
                      label={fr.statuses.pilgrim[pilgrim.status]}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <ProgressBar
                      value={docsValidated}
                      max={docsTotal}
                      label={`Docs ${docsValidated}/${docsTotal}`}
                    />
                    <ProgressBar
                      value={paidAmount}
                      max={tripPrice}
                      colorClass="bg-[#B4832E]"
                      label={formatFCFA(paidAmount)}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Vue bureau TanStack Table */}
          <div className="hidden lg:block overflow-hidden rounded-xl border border-[#E5DFD3] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-[#E5DFD3] bg-[#FAF8F4] text-xs font-semibold text-[#57534E]">
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id}>
                      {hg.headers.map((header) => (
                        <th key={header.id} className="px-4 py-3">
                          {flexRender(header.column.columnDef.header, header.getContext())}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody className="divide-y divide-[#E5DFD3]">
                  {table.getRowModel().rows.map((row) => (
                    <tr key={row.id} className="hover:bg-[#FAF8F4]/70 transition-colors">
                      {row.getAllCells().map((cell) => (
                        <td key={cell.id} className="px-4 py-3 align-middle">
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between text-xs text-[#57534E]">
            <span className="tabular-nums">
              {enriched.length} pèlerins · Page {table.state.pagination.pageIndex + 1} sur{' '}
              {table.getPageCount()}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Précédent</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
              >
                <span>Suivant</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </>
      )}

      {/* Modal Création / Édition Pèlerin */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingPilgrim ? fr.pilgrims.profile.editProfile : fr.pilgrims.newPilgrim}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit(onSavePilgrim)} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.pilgrims.fields.trip}</label>
              <Select {...register('trip_id')}>
                {workspace.trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
              <FieldError message={errors.trip_id?.message} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.pilgrims.fields.status}</label>
              <Select {...register('status')}>
                <option value="inscrit">Inscrit</option>
                <option value="dossier_incomplet">Dossier incomplet</option>
                <option value="pret">Prêt au départ</option>
                <option value="parti">Parti</option>
                <option value="annule">Annulé</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.pilgrims.fields.firstName}</label>
              <Input {...register('first_name')} />
              <FieldError message={errors.first_name?.message} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.pilgrims.fields.lastName}</label>
              <Input {...register('last_name')} />
              <FieldError message={errors.last_name?.message} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.pilgrims.fields.sex}</label>
              <Select {...register('sex')}>
                <option value="M">{fr.pilgrims.fields.male}</option>
                <option value="F">{fr.pilgrims.fields.female}</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.pilgrims.fields.birthDate}</label>
              <Input type="date" {...register('birth_date')} />
              <FieldError message={errors.birth_date?.message} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.pilgrims.fields.nationality}</label>
              <Input {...register('nationality')} />
              <FieldError message={errors.nationality?.message} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.pilgrims.fields.passportNumber}</label>
              <Input {...register('passport_number')} placeholder="Ex : ML402918" />
              <FieldError message={errors.passport_number?.message} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.pilgrims.fields.passportExpiry}</label>
              <Input type="date" {...register('passport_expiry')} />
              <FieldError message={errors.passport_expiry?.message} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.pilgrims.fields.phone}</label>
              <Input {...register('phone')} placeholder="+223 76 12 34 56" />
              <FieldError message={errors.phone?.message} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.pilgrims.fields.whatsapp}</label>
              <Input {...register('whatsapp')} placeholder="+223 76 12 34 56" />
              <FieldError message={errors.whatsapp?.message} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.pilgrims.fields.emergencyName}</label>
              <Input {...register('emergency_contact_name')} />
              <FieldError message={errors.emergency_contact_name?.message} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.pilgrims.fields.emergencyPhone}</label>
              <Input {...register('emergency_contact_phone')} placeholder="+223 66 00 11 22" />
              <FieldError message={errors.emergency_contact_phone?.message} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.pilgrims.fields.city}</label>
              <Input {...register('city')} placeholder="Bamako" />
              <FieldError message={errors.city?.message} />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">{fr.pilgrims.fields.notes}</label>
            <Textarea {...register('notes')} />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Enregistrement…' : 'Enregistrer le pèlerin'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Import Excel avec mapping et rapport d'erreurs */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title={fr.pilgrims.import.title}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] bg-[#FAF8F4] p-3">
            <span className="text-xs text-[#57534E]">
              Utilisez le modèle officiel ou importez votre propre tableau Excel.
            </span>
            <Button variant="outline" size="sm" onClick={downloadSamplePilgrimTemplate}>
              <Download className="h-3.5 w-3.5" />
              <span>{fr.pilgrims.import.downloadSample}</span>
            </Button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">{fr.pilgrims.import.selectTrip}</label>
            <Select value={importTripId} onChange={(e) => setImportTripId(e.target.value)}>
              {workspace.trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">{fr.pilgrims.import.step1}</label>
            <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#B4832E] bg-[#FDF8EC] px-4 py-3 text-sm font-medium text-[#855B18] hover:bg-[#FAF0D7]">
              <Upload className="h-4 w-4" />
              <span>Choisir un fichier .xlsx ou .csv</span>
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleExcelFile} className="hidden" />
            </label>
          </div>

          {excelHeaders.length > 0 && (
            <>
              <div className="space-y-3">
                <p className="text-xs font-semibold text-[#1C1917]">{fr.pilgrims.import.step2}</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    ['first_name', 'Prénom *'],
                    ['last_name', 'Nom *'],
                    ['passport_number', 'N° Passeport *'],
                    ['passport_expiry', 'Expiration passeport'],
                    ['phone', 'Téléphone (+223) *'],
                    ['city', 'Ville'],
                  ].map(([field, label]) => (
                    <div key={field}>
                      <label className="mb-1 block text-xs text-[#57534E]">{label}</label>
                      <Select
                        value={mapping[field] || ''}
                        onChange={(e) => setMapping({ ...mapping, [field]: e.target.value })}
                      >
                        <option value="">— Ignorer —</option>
                        {excelHeaders.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </Select>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-[#E5DFD3] bg-[#FAF8F4] p-4 space-y-2">
                <p className="text-xs font-semibold text-[#1C1917]">{fr.pilgrims.import.step3}</p>
                <p className="text-xs text-[#57534E] tabular-nums">
                  {excelRows.length} {fr.pilgrims.import.rowsDetected} ·{' '}
                  <span className="font-semibold text-[#064E3B]">
                    {importValidation.valid.length} {fr.pilgrims.import.validRows}
                  </span>{' '}
                  ·{' '}
                  <span className="font-semibold text-[#B91C1C]">
                    {importValidation.errorsList.length} {fr.pilgrims.import.errorRows}
                  </span>
                </p>
                {importValidation.errorsList.length > 0 && (
                  <ul className="max-h-28 overflow-y-auto space-y-1 text-xs text-[#991B1B]">
                    {importValidation.errorsList.map((e, i) => (
                      <li key={i}>
                        Ligne {e.line} : {e.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}

          {importDoneCount !== null && (
            <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-sm font-medium text-[#065F46]">
              {importDoneCount} pèlerins importés avec succès.
            </div>
          )}

          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              Fermer
            </Button>
            <Button
              onClick={executeExcelImport}
              disabled={saving || importValidation.valid.length === 0}
            >
              {saving ? 'Importation…' : fr.pilgrims.import.confirmImport}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
