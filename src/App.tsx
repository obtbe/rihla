/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  BedDouble,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  Menu,
  MessageCircle,
  Plane,
  RotateCcw,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { CommandPalette } from './components/CommandPalette';
import { DashboardView } from './components/DashboardView';
import { DocumentsView } from './components/DocumentsView';
import { ExportsView } from './components/ExportsView';
import { LogisticsView } from './components/LogisticsView';
import { PaymentsView } from './components/PaymentsView';
import { PilgrimsView } from './components/PilgrimsView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { RemindersView } from './components/RemindersView';
import { AuditLogView, SettingsView } from './components/SettingsAndAuditView';
import { TripsView } from './components/TripsView';
import { Button, Select, SkeletonDashboard } from './components/ui/Primitives';
import { fr } from './i18n/fr';
import { api, setActiveSession } from './lib/api';
import type { WorkspacePayload } from './types/rihla';

type NavKey =
  | 'dashboard'
  | 'trips'
  | 'pilgrims'
  | 'documents'
  | 'payments'
  | 'reminders'
  | 'logistics'
  | 'exports'
  | 'settings'
  | 'audit';

const NAV_ITEMS: Array<{
  key: NavKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'dashboard', label: fr.nav.dashboard, icon: LayoutDashboard },
  { key: 'trips', label: fr.nav.trips, icon: Plane },
  { key: 'pilgrims', label: fr.nav.pilgrims, icon: Users },
  { key: 'documents', label: fr.nav.documents, icon: FileCheck2 },
  { key: 'payments', label: fr.nav.payments, icon: CreditCard },
  { key: 'reminders', label: fr.nav.reminders, icon: MessageCircle },
  { key: 'logistics', label: fr.nav.logistics, icon: BedDouble },
  { key: 'exports', label: fr.nav.exports, icon: FileSpreadsheet },
  { key: 'settings', label: fr.nav.settings, icon: Settings },
  { key: 'audit', label: fr.nav.audit, icon: History },
];

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavKey>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const [tripFilter, setTripFilter] = useState('all');
  const [selectedPilgrimId, setSelectedPilgrimId] = useState<string | null>(null);
  const [preselectedPayPilgrimId, setPreselectedPayPilgrimId] = useState<string | null>(null);
  const [createPilgrimSignal, setCreatePilgrimSignal] = useState(0);

  const [undoToast, setUndoToast] = useState<{
    entityType: string;
    id: string;
    label: string;
  } | null>(null);

  const loadWorkspace = useCallback(async () => {
    try {
      setError(null);
      const data = await api.getWorkspace();
      setWorkspace(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : fr.errors.generic);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Raccourci clavier Ctrl+K / Cmd+K pour la recherche globale
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSoftDelete = async (entityType: string, id: string, label: string) => {
    await api.softDelete(entityType, id);
    await loadWorkspace();
    setUndoToast({ entityType, id, label });
    setTimeout(() => {
      setUndoToast((curr) => (curr?.id === id ? null : curr));
    }, 8000);
  };

  const handleUndo = async () => {
    if (!undoToast) return;
    await api.restoreEntity(undoToast.entityType, undoToast.id);
    setUndoToast(null);
    await loadWorkspace();
  };

  const handleRoleSwitch = async (userId: string) => {
    setActiveSession(userId, workspace?.agency.id || 'ag-albaraka-001');
    await loadWorkspace();
  };

  const openPilgrimProfile = (pilgrimId: string) => {
    setSelectedPilgrimId(pilgrimId);
    setActiveTab('pilgrims');
  };

  const navigate = (tab: string) => {
    setActiveTab(tab as NavKey);
    if (tab !== 'pilgrims') setSelectedPilgrimId(null);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#1C1917] flex flex-col lg:flex-row">
      {/* Barre latérale Desktop (260px) */}
      <aside className="hidden lg:flex lg:w-[260px] lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#E5DFD3] bg-white">
        <div className="flex items-center gap-3 border-b border-[#E5DFD3] px-5 py-4">
          <img
            src={workspace?.agency.logo_url || '/icon.svg'}
            alt={workspace?.agency.name || 'Rihla'}
            className="h-9 w-9 rounded-lg object-cover border border-[#E5DFD3] bg-[#FAF8F4] shrink-0"
          />
          <div className="min-w-0">
            <p className="text-base font-bold tracking-tight text-[#064E3B] whitespace-nowrap">
              {fr.app.name}
            </p>
            <p className="truncate text-xs text-[#57534E]">
              {workspace?.agency.name || fr.app.tagline}
            </p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.key)}
                className={`flex w-full min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#064E3B] text-white'
                    : 'text-[#44403C] hover:bg-[#FAF8F4] hover:text-[#1C1917]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sélecteur de compte actif (démonstration RBAC temps réel) */}
        {workspace && (
          <div className="border-t border-[#E5DFD3] p-4 space-y-2.5 bg-[#FAF8F4]/60">
            <label className="block text-xs font-medium text-[#57534E]">
              {fr.roles.switchDemoRole}
            </label>
            <Select
              value={workspace.currentUser.id}
              onChange={(e) => handleRoleSwitch(e.target.value)}
              className="text-xs"
            >
              {workspace.profiles.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name} · {fr.roles[u.role]}
                </option>
              ))}
            </Select>
          </div>
        )}
      </aside>

      {/* Colonne principale */}
      <div className="flex-1 flex flex-col lg:pl-[260px] pb-20 lg:pb-6">
        {/* En-tête minimaliste conforme */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-[#E5DFD3] bg-white/95 backdrop-blur-sm px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir le menu"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#E5DFD3] text-[#1C1917] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-base font-bold text-[#064E3B] lg:hidden whitespace-nowrap">
              {fr.app.name}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex min-h-[42px] w-full max-w-md items-center justify-between gap-3 rounded-lg border border-[#E5DFD3] bg-[#FAF8F4] px-3.5 text-left text-xs text-[#57534E] hover:border-[#D3C9B7] cursor-pointer"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="h-4 w-4 shrink-0" />
              <span className="truncate">Rechercher pèlerin, passeport, reçu…</span>
            </span>
            <kbd className="hidden sm:inline-block rounded border border-[#D3C9B7] bg-white px-1.5 py-0.5 text-[11px] font-medium text-[#57534E]">
              {fr.app.searchShortcut}
            </kbd>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
          </div>
        </header>

        {/* Bandeau lecture seule pour le rôle Comptable */}
        {workspace?.currentUser.role === 'comptable' && (
          <div className="border-b border-[#FDE68A] bg-[#FFFBEB] px-4 py-2 text-xs font-medium text-[#92400E] sm:px-6">
            {fr.app.readOnlyNotice}
          </div>
        )}

        {/* Contenu principal */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
          {loading ? (
            <SkeletonDashboard />
          ) : error || !workspace ? (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-6 text-center space-y-3">
              <p className="text-sm font-medium text-[#991B1B]">{error || fr.errors.generic}</p>
              <Button onClick={loadWorkspace}>Réessayer</Button>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  workspace={workspace}
                  onOpenPilgrim={openPilgrimProfile}
                  onQuickPay={(pilgrimId) => {
                    setPreselectedPayPilgrimId(pilgrimId);
                    setActiveTab('payments');
                  }}
                  onNavigate={navigate}
                  onNewPilgrim={() => {
                    setActiveTab('pilgrims');
                    setSelectedPilgrimId(null);
                    setCreatePilgrimSignal((s) => s + 1);
                  }}
                />
              )}
              {activeTab === 'trips' && (
                <TripsView
                  workspace={workspace}
                  onRefresh={loadWorkspace}
                  onSoftDelete={handleSoftDelete}
                  onOpenTripPilgrims={(tid) => {
                    setTripFilter(tid);
                    setSelectedPilgrimId(null);
                    setActiveTab('pilgrims');
                  }}
                />
              )}
              {activeTab === 'pilgrims' && (
                <PilgrimsView
                  workspace={workspace}
                  selectedTripFilter={tripFilter}
                  onTripFilterChange={setTripFilter}
                  selectedPilgrimId={selectedPilgrimId}
                  onSelectPilgrim={setSelectedPilgrimId}
                  onRefresh={loadWorkspace}
                  onSoftDelete={handleSoftDelete}
                  onRecordPaymentFor={(pid) => {
                    setPreselectedPayPilgrimId(pid);
                    setActiveTab('payments');
                  }}
                  openCreateSignal={createPilgrimSignal}
                />
              )}
              {activeTab === 'documents' && (
                <DocumentsView
                  workspace={workspace}
                  onRefresh={loadWorkspace}
                  onOpenPilgrim={openPilgrimProfile}
                />
              )}
              {activeTab === 'payments' && (
                <PaymentsView
                  workspace={workspace}
                  onRefresh={loadWorkspace}
                  onSoftDelete={handleSoftDelete}
                  preselectedPilgrimId={preselectedPayPilgrimId}
                  onClearPreselected={() => setPreselectedPayPilgrimId(null)}
                  onOpenPilgrim={openPilgrimProfile}
                />
              )}
              {activeTab === 'reminders' && <RemindersView workspace={workspace} />}
              {activeTab === 'logistics' && (
                <LogisticsView
                  workspace={workspace}
                  onRefresh={loadWorkspace}
                  onSoftDelete={handleSoftDelete}
                />
              )}
              {activeTab === 'exports' && <ExportsView workspace={workspace} />}
              {activeTab === 'settings' && (
                <SettingsView workspace={workspace} onRefresh={loadWorkspace} />
              )}
              {activeTab === 'audit' && <AuditLogView workspace={workspace} />}
            </>
          )}
        </main>
      </div>

      {/* Tiroir de navigation Mobile */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white border-r border-[#E5DFD3]">
            <div className="flex items-center justify-between border-b border-[#E5DFD3] px-4 py-3">
              <span className="text-base font-bold text-[#064E3B]">{fr.app.name}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label={fr.app.close}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[#57534E]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigate(item.key)}
                    className={`flex w-full min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                      active ? 'bg-[#064E3B] text-white' : 'text-[#44403C]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            {workspace && (
              <div className="border-t border-[#E5DFD3] p-4 space-y-2">
                <label className="block text-xs font-medium text-[#57534E]">
                  {fr.roles.switchDemoRole}
                </label>
                <Select
                  value={workspace.currentUser.id}
                  onChange={(e) => handleRoleSwitch(e.target.value)}
                >
                  {workspace.profiles.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name} · {fr.roles[u.role]}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Barre inférieure Mobile (4 accès rapides tactiles) */}
      <nav className="fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t border-[#E5DFD3] bg-white px-2 py-1 lg:hidden">
        {(
          [
            ['dashboard', 'Accueil', LayoutDashboard],
            ['pilgrims', 'Pèlerins', Users],
            ['payments', 'Paiements', CreditCard],
            ['reminders', 'Relances', MessageCircle],
          ] as const
        ).map(([key, label, Icon]) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => navigate(key)}
              className={`flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium ${
                active ? 'text-[#064E3B]' : 'text-[#57534E]'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Recherche globale Ctrl+K */}
      {workspace && (
        <CommandPalette
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          workspace={workspace}
          onSelectPilgrim={openPilgrimProfile}
          onSelectTrip={(tid) => {
            setTripFilter(tid);
            setActiveTab('pilgrims');
          }}
          onNavigatePayments={() => setActiveTab('payments')}
        />
      )}

      {/* Toast Annuler après archivage (soft delete) */}
      {undoToast && (
        <div className="fixed bottom-20 right-4 z-50 flex items-center gap-3 rounded-xl border border-[#E5DFD3] bg-[#1C1917] px-4 py-3 text-sm text-white shadow-xl lg:bottom-6">
          <span>
            {fr.app.itemArchived} ({undoToast.label})
          </span>
          <button
            type="button"
            onClick={handleUndo}
            className="inline-flex items-center gap-1 rounded-md bg-[#B4832E] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#996D24] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{fr.app.undo}</span>
          </button>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
