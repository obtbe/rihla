import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  FileWarning,
  MessageCircle,
  Plane,
  Plus,
} from 'lucide-react';
import { fr } from '../i18n/fr';
import {
  checkPassportValidity,
  formatDateFR,
  formatFCFA,
  toWhatsAppHref,
} from '../lib/format';
import type { WorkspacePayload } from '../types/rihla';
import { Button, ProgressBar, StatusChip } from './ui/Primitives';

interface DashboardViewProps {
  workspace: WorkspacePayload;
  onOpenPilgrim: (pilgrimId: string) => void;
  onQuickPay: (pilgrimId: string) => void;
  onNavigate: (tab: string) => void;
  onNewPilgrim: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  workspace,
  onOpenPilgrim,
  onQuickPay,
  onNavigate,
  onNewPilgrim,
}) => {
  const canEdit = workspace.currentUser.role !== 'comptable';

  const metrics = useMemo(() => {
    const activePilgrims = workspace.pilgrims.filter((p) => p.status !== 'annule');
    const totalExpected = activePilgrims.reduce((sum, p) => {
      const trip = workspace.trips.find((t) => t.id === p.trip_id);
      return sum + (trip?.price || 0);
    }, 0);

    const totalCollected = workspace.payments.reduce((sum, pay) => sum + pay.amount, 0);
    const totalOutstanding = Math.max(0, totalExpected - totalCollected);

    const missingDocsCount = workspace.pilgrim_documents.filter(
      (d) => d.status === 'manquant' || d.status === 'refusé',
    ).length;

    const expiringPassports = activePilgrims.filter((p) => {
      const trip = workspace.trips.find((t) => t.id === p.trip_id);
      if (!trip) return false;
      return checkPassportValidity(p.passport_expiry, trip.return_date, trip.min_passport_validity_months).state !== 'valid';
    });

    return {
      pilgrimsCount: activePilgrims.length,
      totalCollected,
      totalOutstanding,
      missingDocsCount,
      expiringPassportsCount: expiringPassports.length,
    };
  }, [workspace]);

  const todoItems = useMemo(() => {
    const items: Array<{
      id: string;
      priority: number;
      title: string;
      detail: string;
      kind: 'passport' | 'payment' | 'document';
      pilgrimId: string;
      whatsappHref: string;
    }> = [];

    for (const p of workspace.pilgrims) {
      if (p.status === 'annule') continue;
      const trip = workspace.trips.find((t) => t.id === p.trip_id);
      if (!trip) continue;

      const passCheck = checkPassportValidity(
        p.passport_expiry,
        trip.return_date,
        trip.min_passport_validity_months,
      );
      if (passCheck.state !== 'valid') {
        const msg = `As-salam alaykum ${p.first_name} ${p.last_name}, votre passeport (${p.passport_number}) expire le ${formatDateFR(p.passport_expiry)}, ce qui est insuffisant pour ${trip.name}. Merci de contacter ${workspace.agency.name}.`;
        items.push({
          id: `pass-${p.id}`,
          priority: passCheck.state === 'expired' ? 1 : 2,
          title: `${p.last_name.toUpperCase()} ${p.first_name} — Passeport ${passCheck.state === 'expired' ? 'expiré' : 'bientôt expiré'}`,
          detail: `${trip.name} · Expire le ${formatDateFR(p.passport_expiry)}`,
          kind: 'passport',
          pilgrimId: p.id,
          whatsappHref: toWhatsAppHref(p.whatsapp, msg),
        });
      }

      const paid = workspace.payments
        .filter((pay) => pay.pilgrim_id === p.id)
        .reduce((s, pay) => s + pay.amount, 0);
      const balance = Math.max(0, trip.price - paid);
      const overduePlan = workspace.payment_plans.find(
        (pl) => pl.pilgrim_id === p.id && pl.due_date <= '2026-12-03',
      );
      if (balance > 0 && overduePlan && paid < overduePlan.amount) {
        const msg = `As-salam alaykum ${p.first_name} ${p.last_name}, rappel pour votre voyage ${trip.name} : reste à solder ${formatFCFA(balance)}. ${workspace.agency.name}.`;
        items.push({
          id: `pay-${p.id}`,
          priority: 3,
          title: `${p.last_name.toUpperCase()} ${p.first_name} — Échéance en attente`,
          detail: `${trip.name} · Reste ${formatFCFA(balance)}`,
          kind: 'payment',
          pilgrimId: p.id,
          whatsappHref: toWhatsAppHref(p.whatsapp, msg),
        });
      }

      const pendingReview = workspace.pilgrim_documents.filter(
        (d) => d.pilgrim_id === p.id && d.status === 'reçu',
      );
      if (pendingReview.length > 0) {
        items.push({
          id: `doc-${p.id}`,
          priority: 4,
          title: `${p.last_name.toUpperCase()} ${p.first_name} — ${pendingReview.length} pièce(s) à valider`,
          detail: `${trip.name} · Reçu(s) en attente de contrôle`,
          kind: 'document',
          pilgrimId: p.id,
          whatsappHref: '',
        });
      }
    }

    return items.sort((a, b) => a.priority - b.priority).slice(0, 10);
  }, [workspace]);

  const recentPayments = workspace.payments.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* En-tête de page avec action principale claire */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1C1917]">
            {fr.dashboard.title}
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">{fr.dashboard.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {canEdit && (
            <Button onClick={onNewPilgrim}>
              <Plus className="h-4 w-4" />
              <span>{fr.pilgrims.newPilgrim}</span>
            </Button>
          )}
          <Button variant="outline" onClick={() => onNavigate('payments')}>
            <CreditCard className="h-4 w-4 text-[#064E3B]" />
            <span>{fr.payments.recordPayment}</span>
          </Button>
        </div>
      </div>

      {/* 5 indicateurs clés avec alignement tabulaire */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => onNavigate('pilgrims')}
          className="rounded-xl border border-[#E5DFD3] bg-white p-4 text-left hover:border-[#064E3B]/40 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-[#57534E]">{fr.dashboard.kpiPilgrims}</p>
          <p className="mt-2 text-2xl font-bold text-[#1C1917] font-mono-tabular">
            {metrics.pilgrimsCount}
          </p>
          <p className="mt-1 text-xs text-[#57534E]">{workspace.trips.length} voyages actifs</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('payments')}
          className="rounded-xl border border-[#E5DFD3] bg-white p-4 text-left hover:border-[#064E3B]/40 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-[#57534E]">{fr.dashboard.kpiCollected}</p>
          <p className="mt-2 text-xl font-bold text-[#064E3B] font-mono-tabular">
            {formatFCFA(metrics.totalCollected)}
          </p>
          <p className="mt-1 text-xs text-[#57534E]">{workspace.payments.length} reçus émis</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reminders')}
          className="rounded-xl border border-[#E5DFD3] bg-white p-4 text-left hover:border-[#064E3B]/40 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-[#57534E]">{fr.dashboard.kpiOutstanding}</p>
          <p className="mt-2 text-xl font-bold text-[#B4832E] font-mono-tabular">
            {formatFCFA(metrics.totalOutstanding)}
          </p>
          <p className="mt-1 text-xs text-[#57534E]">Relancer par WhatsApp</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('documents')}
          className="rounded-xl border border-[#E5DFD3] bg-white p-4 text-left hover:border-[#064E3B]/40 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-[#57534E]">{fr.dashboard.kpiMissingDocs}</p>
          <p className="mt-2 text-2xl font-bold text-[#B45309] font-mono-tabular">
            {metrics.missingDocsCount}
          </p>
          <p className="mt-1 text-xs text-[#57534E]">Pièces manquantes / refusées</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('documents')}
          className="rounded-xl border border-[#E5DFD3] bg-white p-4 text-left hover:border-[#064E3B]/40 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-[#57534E]">{fr.dashboard.kpiExpiringPassports}</p>
          <p className="mt-2 text-2xl font-bold text-[#B91C1C] font-mono-tabular">
            {metrics.expiringPassportsCount}
          </p>
          <p className="mt-1 text-xs text-[#57534E]">Validité &lt; 6 mois après retour</p>
        </button>
      </div>

      {/* Grille principale : À faire aujourd'hui + Voyages & Derniers paiements */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* À faire aujourd'hui */}
        <section className="lg:col-span-7 rounded-xl border border-[#E5DFD3] bg-white">
          <div className="flex items-center justify-between gap-4 border-b border-[#E5DFD3] px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-[#1C1917]">{fr.dashboard.todoTitle}</h2>
              <p className="mt-0.5 text-xs text-[#57534E]">{fr.dashboard.todoSubtitle}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('reminders')}>
              <span>Relances</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          {todoItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <CheckCircle2 className="h-8 w-8 text-[#064E3B]" />
              <p className="mt-3 text-sm font-medium text-[#1C1917]">{fr.dashboard.todoEmpty}</p>
            </div>
          ) : (
            <div className="divide-y divide-[#E5DFD3]">
              {todoItems.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {item.kind === 'passport' ? (
                        <AlertTriangle className="h-4 w-4 text-[#B91C1C] shrink-0" />
                      ) : item.kind === 'payment' ? (
                        <CreditCard className="h-4 w-4 text-[#B4832E] shrink-0" />
                      ) : (
                        <FileWarning className="h-4 w-4 text-[#B45309] shrink-0" />
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenPilgrim(item.pilgrimId)}
                        className="truncate text-left text-sm font-medium text-[#1C1917] hover:text-[#064E3B] hover:underline cursor-pointer"
                      >
                        {item.title}
                      </button>
                    </div>
                    <p className="mt-0.5 pl-6 text-xs text-[#57534E]">{item.detail}</p>
                  </div>

                  <div className="flex items-center gap-2 pl-6 sm:pl-0 shrink-0">
                    {item.kind === 'payment' && (
                      <Button size="sm" variant="secondary" onClick={() => onQuickPay(item.pilgrimId)}>
                        {fr.dashboard.collectNow}
                      </Button>
                    )}
                    {item.kind === 'document' && (
                      <Button size="sm" variant="secondary" onClick={() => onOpenPilgrim(item.pilgrimId)}>
                        {fr.dashboard.verifyDocs}
                      </Button>
                    )}
                    {item.whatsappHref && (
                      <a
                        href={item.whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#064E3B] px-3 py-2 text-xs font-medium text-white hover:bg-[#04392B] whitespace-nowrap"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>{fr.dashboard.remindWhatsApp}</span>
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Colonne droite : Voyages + Derniers paiements */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-xl border border-[#E5DFD3] bg-white">
            <div className="flex items-center justify-between border-b border-[#E5DFD3] px-5 py-4">
              <h2 className="text-base font-semibold text-[#1C1917]">
                {fr.dashboard.tripsOverview}
              </h2>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('trips')}>
                <span>{fr.dashboard.goToModule}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="divide-y divide-[#E5DFD3]">
              {workspace.trips.map((trip) => {
                const count = workspace.pilgrims.filter(
                  (p) => p.trip_id === trip.id && p.status !== 'annule',
                ).length;
                return (
                  <div key={trip.id} className="p-5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#1C1917]">{trip.name}</p>
                        <p className="mt-0.5 text-xs text-[#57534E]">
                          {trip.type} · Départ {formatDateFR(trip.departure_date)} ·{' '}
                          <span className="font-mono-tabular">{formatFCFA(trip.price)}</span>
                        </p>
                      </div>
                      <StatusChip
                        tone={trip.status === 'ouvert' ? 'success' : 'neutral'}
                        label={fr.statuses.trip[trip.status]}
                      />
                    </div>
                    <ProgressBar
                      value={count}
                      max={trip.capacity}
                      label={`${count} / ${trip.capacity} places`}
                    />
                  </div>
                );
              })}
              {workspace.trips.length === 0 && (
                <div className="p-6 text-center text-sm text-[#57534E]">
                  <Plane className="mx-auto h-6 w-6 text-[#064E3B]" />
                  <p className="mt-2">{fr.trips.emptyTitle}</p>
                </div>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-[#E5DFD3] bg-white">
            <div className="flex items-center justify-between border-b border-[#E5DFD3] px-5 py-4">
              <h2 className="text-base font-semibold text-[#1C1917]">
                {fr.dashboard.recentPayments}
              </h2>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('payments')}>
                <span>{fr.dashboard.goToModule}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="divide-y divide-[#E5DFD3]">
              {recentPayments.map((pay) => {
                const pilgrim = workspace.pilgrims.find((p) => p.id === pay.pilgrim_id);
                return (
                  <div key={pay.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#1C1917]">
                        {pilgrim ? `${pilgrim.last_name.toUpperCase()} ${pilgrim.first_name}` : '—'}
                      </p>
                      <p className="text-xs text-[#57534E]">
                        <span className="font-mono-tabular">{pay.receipt_number}</span> · {pay.method} ·{' '}
                        {formatDateFR(pay.payment_date)}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-[#064E3B] font-mono-tabular shrink-0">
                      {formatFCFA(pay.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
