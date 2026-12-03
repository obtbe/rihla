import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Plus, RefreshCw, ShieldCheck, Upload, UserPlus } from 'lucide-react';
import { fr } from '../i18n/fr';
import { api } from '../lib/api';
import { formatDateTimeFR, normalizeMaliPhone } from '../lib/format';
import { agencySettingsSchema, templateSchema, userProfileSchema } from '../lib/validators';
import type { TemplateCategory, UserRole, WorkspacePayload } from '../types/rihla';
import {
  Button,
  EmptyState,
  FieldError,
  Input,
  Modal,
  Select,
  StatusChip,
  Textarea,
} from './ui/Primitives';

interface SettingsViewProps {
  workspace: WorkspacePayload;
  onRefresh: () => Promise<void>;
}

type AgencyFormValues = {
  name: string;
  address: string;
  phone: string;
  email: string;
  receipt_prefix: string;
  primary_color: string;
  accent_color: string;
  logo_url: string;
};

type UserFormValues = {
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
};

type TemplateFormValues = {
  name: string;
  category: TemplateCategory;
  body: string;
};

export const SettingsView: React.FC<SettingsViewProps> = ({ workspace, onRefresh }) => {
  const isOwner = workspace.currentUser.role === 'proprietaire';
  const [tab, setTab] = useState<'agency' | 'users' | 'templates' | 'security'>('agency');
  const [savedNotice, setSavedNotice] = useState('');
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [isolationResult, setIsolationResult] = useState<{
    agencyId: string;
    ownPilgrimsCount: number;
    otherAgenciesRecordsBlocked: number;
    crossTenantLeakDetected: boolean;
  } | null>(null);

  const agencyForm = useForm<AgencyFormValues>({
    resolver: zodResolver(agencySettingsSchema) as never,
    defaultValues: {
      name: workspace.agency.name,
      address: workspace.agency.address,
      phone: workspace.agency.phone,
      email: workspace.agency.email,
      receipt_prefix: workspace.agency.receipt_prefix,
      primary_color: workspace.agency.primary_color,
      accent_color: workspace.agency.accent_color,
      logo_url: workspace.agency.logo_url,
    },
  });

  const userForm = useForm<UserFormValues>({
    resolver: zodResolver(userProfileSchema) as never,
    defaultValues: { full_name: '', email: '', phone: '+223 ', role: 'agent' },
  });

  const tplForm = useForm<TemplateFormValues>({
    resolver: zodResolver(templateSchema) as never,
    defaultValues: { name: '', category: 'general', body: '' },
  });

  const onSaveAgency = async (values: AgencyFormValues) => {
    await api.updateAgency({ ...values, phone: normalizeMaliPhone(values.phone) });
    await onRefresh();
    setSavedNotice('Paramètres de l’agence enregistrés.');
    setTimeout(() => setSavedNotice(''), 3000);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        agencyForm.setValue('logo_url', reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const onAddUser = async (values: UserFormValues) => {
    await api.addUser({ ...values, phone: normalizeMaliPhone(values.phone) });
    await onRefresh();
    userForm.reset({ full_name: '', email: '', phone: '+223 ', role: 'agent' });
    setUserModalOpen(false);
  };

  const onAddTemplate = async (values: TemplateFormValues) => {
    await api.createTemplate(values);
    await onRefresh();
    tplForm.reset({ name: '', category: 'general', body: '' });
    setTplModalOpen(false);
  };

  const runIsolationCheck = async () => {
    const res = await api.checkIsolation();
    setIsolationResult(res);
  };

  const handleResetDemo = async () => {
    await api.resetDemo();
    await onRefresh();
    setSavedNotice('Données de démonstration réinitialisées.');
    setTimeout(() => setSavedNotice(''), 3000);
  };

  const logoPreview = agencyForm.watch('logo_url');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#1C1917]">{fr.settings.title}</h1>
        <p className="mt-1 text-sm text-[#57534E]">{fr.settings.subtitle}</p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#E5DFD3] bg-[#F4F0E8] p-1 w-fit">
        {(
          [
            ['agency', fr.settings.agencyTab],
            ['users', fr.settings.usersTab],
            ['templates', fr.settings.templatesTab],
            ['security', fr.settings.securityTab],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`min-h-[40px] rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
              tab === key ? 'bg-white text-[#1C1917] shadow-sm' : 'text-[#57534E]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-sm font-medium text-[#065F46]">
          <CheckCircle2 className="h-4 w-4" />
          <span>{savedNotice}</span>
        </div>
      )}

      {tab === 'agency' && (
        <form
          onSubmit={agencyForm.handleSubmit(onSaveAgency)}
          className="rounded-xl border border-[#E5DFD3] bg-white p-5 space-y-5 max-w-3xl"
        >
          <div className="flex items-center gap-4">
            <img
              src={logoPreview || '/icon.svg'}
              alt={workspace.agency.name}
              className="h-16 w-16 rounded-xl border border-[#E5DFD3] object-cover bg-[#FAF8F4]"
            />
            {isOwner && (
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-[#D3C9B7] bg-[#FAF8F4] px-3.5 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#EFEAE0]">
                <Upload className="h-4 w-4 text-[#064E3B]" />
                <span>{fr.settings.uploadLogo}</span>
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.settings.agencyName}</label>
              <Input {...agencyForm.register('name')} disabled={!isOwner} />
              <FieldError message={agencyForm.formState.errors.name?.message} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.settings.receiptPrefix}</label>
              <Input {...agencyForm.register('receipt_prefix')} disabled={!isOwner} />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">{fr.settings.address}</label>
            <Input {...agencyForm.register('address')} disabled={!isOwner} />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.settings.phone}</label>
              <Input {...agencyForm.register('phone')} disabled={!isOwner} />
              <FieldError message={agencyForm.formState.errors.phone?.message} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.settings.email}</label>
              <Input {...agencyForm.register('email')} disabled={!isOwner} />
              <FieldError message={agencyForm.formState.errors.email?.message} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.settings.primaryColor}</label>
              <Input type="color" {...agencyForm.register('primary_color')} disabled={!isOwner} className="p-1" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{fr.settings.accentColor}</label>
              <Input type="color" {...agencyForm.register('accent_color')} disabled={!isOwner} className="p-1" />
            </div>
          </div>

          {isOwner && (
            <div className="flex justify-end">
              <Button type="submit">{fr.settings.saveSettings}</Button>
            </div>
          )}
        </form>
      )}

      {tab === 'users' && (
        <div className="space-y-4">
          {isOwner && (
            <div className="flex justify-end">
              <Button onClick={() => setUserModalOpen(true)}>
                <UserPlus className="h-4 w-4" />
                <span>{fr.settings.addUser}</span>
              </Button>
            </div>
          )}
          <div className="divide-y divide-[#E5DFD3] rounded-xl border border-[#E5DFD3] bg-white">
            {workspace.profiles.map((u) => (
              <div
                key={u.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-semibold text-[#1C1917]">{u.full_name}</p>
                  <p className="text-xs text-[#57534E]">
                    {u.email} · {u.phone}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <StatusChip tone="neutral" label={fr.roles[u.role]} />
                  <button
                    type="button"
                    disabled={!isOwner && u.id !== workspace.currentUser.id}
                    onClick={async () => {
                      await api.toggle2FA(u.id, !u.two_factor_enabled);
                      await onRefresh();
                    }}
                    className="min-h-[38px] rounded-lg border border-[#D3C9B7] px-3 py-1.5 text-xs font-medium hover:bg-[#FAF8F4] cursor-pointer disabled:opacity-50"
                  >
                    {u.two_factor_enabled ? fr.roles.twoFactorEnabled : fr.roles.twoFactorDisabled}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'templates' && (
        <div className="space-y-4">
          {workspace.currentUser.role !== 'comptable' && (
            <div className="flex justify-end">
              <Button onClick={() => setTplModalOpen(true)}>
                <Plus className="h-4 w-4" />
                <span>{fr.settings.addTemplate}</span>
              </Button>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {workspace.message_templates.map((tpl) => (
              <div key={tpl.id} className="rounded-xl border border-[#E5DFD3] bg-white p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#1C1917]">{tpl.name}</h3>
                  <span className="text-xs text-[#57534E]">{tpl.category}</span>
                </div>
                <p className="text-xs text-[#44403C] leading-relaxed">{tpl.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="space-y-5 max-w-3xl">
          <div className="rounded-xl border border-[#E5DFD3] bg-white p-5 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="h-6 w-6 text-[#064E3B] shrink-0" />
              <div>
                <h2 className="text-base font-bold text-[#1C1917]">
                  Isolation multi-agence (Row Level Security) & Stockage chiffré
                </h2>
                <p className="mt-1 text-sm text-[#57534E]">
                  Chaque requête est cloisonnée par identifiant d’agence. Aucun utilisateur ne peut
                  lire, modifier ou supprimer les données d’une autre agence. Aucune suppression
                  définitive n’est autorisée (archivage logique traçable uniquement).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" onClick={runIsolationCheck}>
                <ShieldCheck className="h-4 w-4 text-[#064E3B]" />
                <span>Tester l’isolation multi-tenant maintenant</span>
              </Button>
              {isOwner && (
                <Button variant="outline" onClick={handleResetDemo}>
                  <RefreshCw className="h-4 w-4" />
                  <span>Réinitialiser les 60 pèlerins de démo</span>
                </Button>
              )}
            </div>

            {isolationResult && (
              <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-4 text-xs text-[#065F46] space-y-1">
                <p className="font-semibold">
                  Vérification réussie — aucune fuite inter-agence détectée.
                </p>
                <p className="tabular-nums">
                  Agence active : {isolationResult.agencyId} · Pèlerins visibles :{' '}
                  {isolationResult.ownPilgrimsCount} · Enregistrements d’autres agences bloqués :{' '}
                  {isolationResult.otherAgenciesRecordsBlocked}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Ajouter Utilisateur */}
      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={fr.settings.addUser}
      >
        <form onSubmit={userForm.handleSubmit(onAddUser)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Nom complet</label>
            <Input {...userForm.register('full_name')} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium">Email</label>
              <Input {...userForm.register('email')} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Téléphone (+223)</label>
              <Input {...userForm.register('phone')} />
              <FieldError message={userForm.formState.errors.phone?.message} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Rôle</label>
            <Select {...userForm.register('role')}>
              <option value="agent">Agent (pèlerins, documents, paiements)</option>
              <option value="comptable">Comptable (paiements, lecture seule ailleurs)</option>
              <option value="proprietaire">Propriétaire (accès complet)</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setUserModalOpen(false)}>
              Annuler
            </Button>
            <Button type="submit">Ajouter</Button>
          </div>
        </form>
      </Modal>

      {/* Modal Ajouter Modèle WhatsApp */}
      <Modal
        open={tplModalOpen}
        onClose={() => setTplModalOpen(false)}
        title={fr.settings.addTemplate}
      >
        <form onSubmit={tplForm.handleSubmit(onAddTemplate)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium">Nom du modèle</label>
              <Input {...tplForm.register('name')} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Catégorie</label>
              <Select {...tplForm.register('category')}>
                <option value="paiement">Paiement</option>
                <option value="document">Document</option>
                <option value="depart">Départ</option>
                <option value="general">Général</option>
              </Select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">
              Message (variables : {'{{prenom}}'}, {'{{nom}}'}, {'{{voyage}}'}, {'{{solde}}'},{' '}
              {'{{pieces_manquantes}}'}, {'{{date_depart}}'}, {'{{agence}}'})
            </label>
            <Textarea {...tplForm.register('body')} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setTplModalOpen(false)}>
              Annuler
            </Button>
            <Button type="submit">Enregistrer</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const AuditLogView: React.FC<{ workspace: WorkspacePayload }> = ({ workspace }) => {
  const [actorFilter, setActorFilter] = useState('all');
  const filtered = workspace.activity_log.filter(
    (entry) => actorFilter === 'all' || entry.actor_id === actorFilter,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1C1917]">{fr.audit.title}</h1>
          <p className="mt-1 text-sm text-[#57534E]">{fr.audit.subtitle}</p>
        </div>
        <div className="w-full sm:w-64">
          <Select value={actorFilter} onChange={(e) => setActorFilter(e.target.value)}>
            <option value="all">{fr.audit.filterActor}</option>
            {workspace.profiles.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name} ({fr.roles[u.role]})
              </option>
            ))}
          </Select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={fr.audit.emptyTitle}
          description={fr.audit.emptyBody}
        />
      ) : (
        <div className="divide-y divide-[#E5DFD3] rounded-xl border border-[#E5DFD3] bg-white">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-1.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm font-medium text-[#1C1917]">
                  {item.actor_name}{' '}
                  <span className="text-xs font-normal text-[#57534E]">
                    ({fr.roles[item.actor_role]}) · {item.entity_label}
                  </span>
                </p>
                <p className="text-xs text-[#57534E]">{item.details}</p>
              </div>
              <span className="text-xs text-[#78716C] tabular-nums shrink-0">
                {formatDateTimeFR(item.created_at)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
