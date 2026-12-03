import React, { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarClock, CreditCard, FileDown, Plus, Trash2 } from 'lucide-react';
import { fr } from '../i18n/fr';
import { api } from '../lib/api';
import { formatDateFR, formatFCFA } from '../lib/format';
import { generatePaymentReceiptPDF } from '../lib/pdf';
import { paymentPlanSchema, paymentSchema } from '../lib/validators';
import type { PaymentMethod, WorkspacePayload } from '../types/rihla';
import {
  Button,
  EmptyState,
  FieldError,
  Input,
  Modal,
  ProgressBar,
  Select,
  StatusChip,
} from './ui/Primitives';

interface PaymentsViewProps {
  workspace: WorkspacePayload;
  onRefresh: () => Promise<void>;
  onSoftDelete: (entityType: string, id: string, label: string) => Promise<void>;
  preselectedPilgrimId: string | null;
  onClearPreselected: () => void;
  onOpenPilgrim: (id: string) => void;
}

type PaymentFormValues = {
  pilgrim_id: string;
  amount: number;
  payment_date: string;
  method: PaymentMethod;
  reference: string;
  notes: string;
};

type PlanFormValues = {
  pilgrim_id: string;
  label: string;
  amount: number;
  due_date: string;
};

export const PaymentsView: React.FC<PaymentsViewProps> = ({
  workspace,
  onRefresh,
  onSoftDelete,
  preselectedPilgrimId,
  onClearPreselected,
  onOpenPilgrim,
}) => {
  const [tab, setTab] = useState<'ledger' | 'balances' | 'cash'>('ledger');
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [cashDate, setCashDate] = useState('2026-12-03');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const payForm = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema) as never,
    defaultValues: {
      pilgrim_id: workspace.pilgrims[0]?.id || '',
      amount: 500000,
      payment_date: new Date().toISOString().slice(0, 10),
      method: 'Orange Money',
      reference: '',
      notes: '',
    },
  });

  const planForm = useForm<PlanFormValues>({
    resolver: zodResolver(paymentPlanSchema) as never,
    defaultValues: {
      pilgrim_id: workspace.pilgrims[0]?.id || '',
      label: 'Tranche complémentaire',
      amount: 500000,
      due_date: '2027-01-15',
    },
  });

  React.useEffect(() => {
    if (preselectedPilgrimId) {
      payForm.reset({
        pilgrim_id: preselectedPilgrimId,
        amount: 500000,
        payment_date: new Date().toISOString().slice(0, 10),
        method: 'Orange Money',
        reference: '',
        notes: '',
      });
      setPayModalOpen(true);
      onClearPreselected();
    }
  }, [preselectedPilgrimId, onClearPreselected, payForm]);

  const onRecordPayment = async (values: PaymentFormValues) => {
    setSaving(true);
    setFormError('');
    try {
      await api.recordPayment(values);
      await onRefresh();
      setPayModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : fr.errors.generic);
    } finally {
      setSaving(false);
    }
  };

  const onAddPlan = async (values: PlanFormValues) => {
    setSaving(true);
    try {
      await api.addPaymentPlan(values);
      await onRefresh();
      setPlanModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const balances = useMemo(() => {
    return workspace.pilgrims
      .filter((p) => p.status !== 'annule')
      .map((p) => {
        const trip = workspace.trips.find((t) => t.id === p.trip_id);
        const total = trip?.price || 0;
        const paid = workspace.payments
          .filter((pay) => pay.pilgrim_id === p.id)
          .reduce((s, pay) => s + pay.amount, 0);
        const remaining = Math.max(0, total - paid);
        const nextDue = workspace.payment_plans
          .filter((pl) => pl.pilgrim_id === p.id)
          .sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
        return { pilgrim: p, trip, total, paid, remaining, nextDue };
      })
      .sort((a, b) => b.remaining - a.remaining);
  }, [workspace]);

  const dailyReport = useMemo(() => {
    const dayPayments = workspace.payments.filter((p) => p.payment_date === cashDate);
    const byMethod: Record<string, number> = {
      espèces: 0,
      'Orange Money': 0,
      'Moov Money': 0,
      virement: 0,
      chèque: 0,
    };
    dayPayments.forEach((p) => {
      byMethod[p.method] = (byMethod[p.method] || 0) + p.amount;
    });
    const total = dayPayments.reduce((s, p) => s + p.amount, 0);
    return { dayPayments, byMethod, total };
  }, [workspace.payments, cashDate]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1C1917]">{fr.payments.title}</h1>
          <p className="mt-1 text-sm text-[#57534E]">{fr.payments.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setPlanModalOpen(true)}>
            <CalendarClock className="h-4 w-4 text-[#064E3B]" />
            <span>{fr.payments.addInstallment}</span>
          </Button>
          <Button
            onClick={() => {
              setFormError('');
              setPayModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            <span>{fr.payments.recordPayment}</span>
          </Button>
        </div>
      </div>

      {/* Onglets Paiements */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#E5DFD3] bg-[#F4F0E8] p-1 w-fit">
        {(
          [
            ['ledger', 'Reçus & versements'],
            ['balances', 'Soldes par pèlerin'],
            ['cash', fr.payments.dailyCashReport],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`min-h-[40px] rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === key ? 'bg-white text-[#1C1917] shadow-sm' : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'ledger' && (
        workspace.payments.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            title={fr.payments.emptyTitle}
            description={fr.payments.emptyBody}
            actionLabel={fr.payments.recordPayment}
            onAction={() => setPayModalOpen(true)}
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-[#E5DFD3] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-[#E5DFD3] bg-[#FAF8F4] text-xs font-semibold text-[#57534E]">
                  <tr>
                    <th className="px-4 py-3">N° Reçu</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Pèlerin</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3 text-right">Montant</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFD3]">
                  {workspace.payments.slice(0, 50).map((pay) => {
                    const pilgrim = workspace.pilgrims.find((p) => p.id === pay.pilgrim_id);
                    const trip = workspace.trips.find((t) => t.id === pilgrim?.trip_id);
                    const staff = workspace.profiles.find((u) => u.id === pay.received_by);
                    const totalPaidForPilgrim = workspace.payments
                      .filter((x) => x.pilgrim_id === pay.pilgrim_id)
                      .reduce((s, x) => s + x.amount, 0);

                    return (
                      <tr key={pay.id} className="hover:bg-[#FAF8F4]/70">
                        <td className="px-4 py-3 font-medium font-mono-tabular text-[#1C1917]">
                          {pay.receipt_number}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#57534E] tabular-nums">
                          {formatDateFR(pay.payment_date)}
                        </td>
                        <td className="px-4 py-3">
                          {pilgrim ? (
                            <button
                              type="button"
                              onClick={() => onOpenPilgrim(pilgrim.id)}
                              className="font-medium text-[#1C1917] hover:text-[#064E3B] hover:underline cursor-pointer"
                            >
                              {pilgrim.last_name.toUpperCase()} {pilgrim.first_name}
                            </button>
                          ) : (
                            '—'
                          )}
                          <p className="text-xs text-[#57534E]">
                            {pay.reference || 'Sans référence'} · {staff?.full_name}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#44403C]">{pay.method}</td>
                        <td className="px-4 py-3 text-right font-semibold text-[#064E3B] font-mono-tabular">
                          {formatFCFA(pay.amount)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {pilgrim && trip && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  generatePaymentReceiptPDF({
                                    agency: workspace.agency,
                                    payment: pay,
                                    pilgrim,
                                    trip,
                                    totalPaidForPilgrim,
                                    receivedByName: staff?.full_name || 'Agence',
                                  })
                                }
                              >
                                <FileDown className="h-3.5 w-3.5 text-[#064E3B]" />
                                <span>{fr.payments.downloadReceipt}</span>
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                onSoftDelete('payment', pay.id, `Reçu ${pay.receipt_number}`)
                              }
                              aria-label="Archiver le paiement"
                            >
                              <Trash2 className="h-4 w-4 text-[#B91C1C]" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {tab === 'balances' && (
        <div className="divide-y divide-[#E5DFD3] rounded-xl border border-[#E5DFD3] bg-white">
          {balances.map(({ pilgrim, trip, total, paid, remaining, nextDue }) => (
            <div
              key={pilgrim.id}
              className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="space-y-1 min-w-0 lg:w-1/3">
                <button
                  type="button"
                  onClick={() => onOpenPilgrim(pilgrim.id)}
                  className="text-sm font-semibold text-[#1C1917] hover:text-[#064E3B] hover:underline cursor-pointer"
                >
                  {pilgrim.last_name.toUpperCase()} {pilgrim.first_name}
                </button>
                <p className="text-xs text-[#57534E]">
                  {trip?.name} · {nextDue ? `Échéance ${formatDateFR(nextDue.due_date)}` : 'Sans échéancier'}
                </p>
              </div>
              <div className="lg:w-1/3">
                <ProgressBar
                  value={paid}
                  max={total}
                  colorClass={remaining === 0 ? 'bg-[#064E3B]' : 'bg-[#B4832E]'}
                  label={`Versé : ${formatFCFA(paid)} / ${formatFCFA(total)}`}
                />
              </div>
              <div className="flex items-center justify-between gap-3 lg:justify-end">
                {remaining === 0 ? (
                  <StatusChip tone="success" label="Soldé" />
                ) : (
                  <span className="text-sm font-bold text-[#B91C1C] font-mono-tabular">
                    Reste {formatFCFA(remaining)}
                  </span>
                )}
                {remaining > 0 && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      payForm.setValue('pilgrim_id', pilgrim.id);
                      payForm.setValue('amount', Math.min(remaining, 500000));
                      setPayModalOpen(true);
                    }}
                  >
                    Encaisser
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'cash' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 rounded-xl border border-[#E5DFD3] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#1C1917]">
                {fr.payments.dailyCashReport}
              </h2>
              <p className="text-xs text-[#57534E]">
                Ventilation des encaissements par mode de règlement pour la journée choisie.
              </p>
            </div>
            <div className="w-full sm:w-52">
              <Input type="date" value={cashDate} onChange={(e) => setCashDate(e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-[#064E3B] bg-[#064E3B] p-4 text-white">
              <p className="text-xs opacity-80">Total du {formatDateFR(cashDate)}</p>
              <p className="mt-2 text-lg font-bold font-mono-tabular">
                {formatFCFA(dailyReport.total)}
              </p>
            </div>
            {Object.entries(dailyReport.byMethod).map(([method, total]) => (
              <div key={method} className="rounded-xl border border-[#E5DFD3] bg-white p-4">
                <p className="text-xs text-[#57534E]">{method}</p>
                <p className="mt-2 text-base font-bold text-[#1C1917] font-mono-tabular">
                  {formatFCFA(total)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Enregistrer un paiement */}
      <Modal
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        title={fr.payments.recordPayment}
      >
        <form onSubmit={payForm.handleSubmit(onRecordPayment)} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
              {formError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium">{fr.payments.fields.pilgrim}</label>
            <Select {...payForm.register('pilgrim_id')}>
              {workspace.pilgrims
                .filter((p) => p.status !== 'annule')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.last_name.toUpperCase()} {p.first_name} ({p.passport_number})
                  </option>
                ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.payments.fields.amount}</label>
              <Input type="number" {...payForm.register('amount')} />
              <FieldError message={payForm.formState.errors.amount?.message} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.payments.fields.date}</label>
              <Input type="date" {...payForm.register('payment_date')} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.payments.fields.method}</label>
              <Select {...payForm.register('method')}>
                <option value="espèces">Espèces</option>
                <option value="Orange Money">Orange Money</option>
                <option value="Moov Money">Moov Money</option>
                <option value="virement">Virement</option>
                <option value="chèque">Chèque</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                {fr.payments.fields.reference}
              </label>
              <Input {...payForm.register('reference')} placeholder="Ex : OM2612.8841" />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">{fr.payments.fields.notes}</label>
            <Input {...payForm.register('notes')} placeholder="Observations éventuelles" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPayModalOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Validation…' : 'Valider et générer le reçu'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Ajouter une échéance */}
      <Modal
        open={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        title={fr.payments.addInstallment}
      >
        <form onSubmit={planForm.handleSubmit(onAddPlan)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">{fr.payments.fields.pilgrim}</label>
            <Select {...planForm.register('pilgrim_id')}>
              {workspace.pilgrims.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.last_name.toUpperCase()} {p.first_name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">
              {fr.payments.fields.installmentLabel}
            </label>
            <Input {...planForm.register('label')} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.payments.fields.amount}</label>
              <Input type="number" {...planForm.register('amount')} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.payments.fields.dueDate}</label>
              <Input type="date" {...planForm.register('due_date')} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPlanModalOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={saving}>
              Enregistrer l’échéance
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
