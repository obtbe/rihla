import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CreditCard, Plane, Search, User, X } from 'lucide-react';
import { fr } from '../i18n/fr';
import { formatDateFR, formatFCFA } from '../lib/format';
import type { WorkspacePayload } from '../types/rihla';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  workspace: WorkspacePayload;
  onSelectPilgrim: (pilgrimId: string) => void;
  onSelectTrip: (tripId: string) => void;
  onNavigatePayments: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  workspace,
  onSelectPilgrim,
  onSelectTrip,
  onNavigatePayments,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pilgrims = workspace.pilgrims
      .filter((p) => {
        if (!q) return true;
        const full = `${p.first_name} ${p.last_name}`.toLowerCase();
        return (
          full.includes(q) ||
          p.passport_number.toLowerCase().includes(q) ||
          p.phone.toLowerCase().includes(q) ||
          p.city.toLowerCase().includes(q)
        );
      })
      .slice(0, 7);

    const trips = workspace.trips
      .filter((t) => !q || t.name.toLowerCase().includes(q))
      .slice(0, 3);

    const payments = workspace.payments
      .filter((pay) => !q || pay.receipt_number.toLowerCase().includes(q) || pay.reference.toLowerCase().includes(q))
      .slice(0, 4);

    return { pilgrims, trips, payments };
  }, [query, workspace]);

  if (!open) return null;

  const hasAny =
    results.pilgrims.length > 0 || results.trips.length > 0 || results.payments.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-16 sm:pt-24"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-xl border border-[#E5DFD3] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#E5DFD3] px-4 py-3">
          <Search className="h-5 w-5 text-[#57534E] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={fr.app.searchPlaceholder}
            className="w-full bg-transparent text-sm text-[#1C1917] placeholder:text-[#78716C] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={fr.app.close}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#57534E] hover:bg-[#F4F0E8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
          {!hasAny && (
            <p className="py-8 text-center text-sm text-[#57534E]">{fr.app.noResults}</p>
          )}

          {results.pilgrims.length > 0 && (
            <div>
              <p className="px-2 pb-1.5 text-xs font-semibold text-[#57534E]">Pèlerins</p>
              <div className="space-y-1">
                {results.pilgrims.map((p) => {
                  const trip = workspace.trips.find((t) => t.id === p.trip_id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onSelectPilgrim(p.id);
                        onClose();
                      }}
                      className="flex w-full min-h-[44px] items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-[#FAF8F4] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <User className="h-4 w-4 text-[#064E3B] shrink-0" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#1C1917]">
                            {p.last_name.toUpperCase()} {p.first_name}
                          </p>
                          <p className="truncate text-xs text-[#57534E]">
                            {p.passport_number} · {p.phone} · {trip?.name}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-[#064E3B] shrink-0">
                        {fr.statuses.pilgrim[p.status]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {results.trips.length > 0 && (
            <div>
              <p className="px-2 pb-1.5 text-xs font-semibold text-[#57534E]">Voyages</p>
              <div className="space-y-1">
                {results.trips.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      onSelectTrip(t.id);
                      onClose();
                    }}
                    className="flex w-full min-h-[44px] items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-[#FAF8F4]"
                  >
                    <div className="flex items-center gap-3">
                      <Plane className="h-4 w-4 text-[#B4832E] shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-[#1C1917]">{t.name}</p>
                        <p className="text-xs text-[#57534E]">
                          Départ {formatDateFR(t.departure_date)} · {formatFCFA(t.price)}
                        </p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.payments.length > 0 && (
            <div>
              <p className="px-2 pb-1.5 text-xs font-semibold text-[#57534E]">Reçus de paiement</p>
              <div className="space-y-1">
                {results.payments.map((pay) => {
                  const p = workspace.pilgrims.find((x) => x.id === pay.pilgrim_id);
                  return (
                    <button
                      key={pay.id}
                      type="button"
                      onClick={() => {
                        onNavigatePayments();
                        onClose();
                      }}
                      className="flex w-full min-h-[44px] items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-[#FAF8F4]"
                    >
                      <div className="flex items-center gap-3">
                        <CreditCard className="h-4 w-4 text-[#064E3B] shrink-0" />
                        <div>
                          <p className="text-sm font-medium text-[#1C1917] font-mono-tabular">
                            {pay.receipt_number}
                          </p>
                          <p className="text-xs text-[#57534E]">
                            {p ? `${p.first_name} ${p.last_name}` : '—'} · {pay.method}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-semibold text-[#1C1917] font-mono-tabular">
                        {formatFCFA(pay.amount)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
