import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Edit3, Plane, Plus, Trash2, Users } from 'lucide-react';
import { fr } from '../i18n/fr';
import { api } from '../lib/api';
import { formatDateFR, formatFCFA } from '../lib/format';
import { tripSchema } from '../lib/validators';
import type { Trip, WorkspacePayload } from '../types/rihla';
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

interface TripsViewProps {
  workspace: WorkspacePayload;
  onRefresh: () => Promise<void>;
  onSoftDelete: (entityType: string, id: string, label: string) => Promise<void>;
  onOpenTripPilgrims: (tripId: string) => void;
}

type TripFormValues = {
  name: string;
  type: 'Hajj' | 'Umrah';
  departure_date: string;
  return_date: string;
  price: number;
  capacity: number;
  min_passport_validity_months: number;
  status: 'brouillon' | 'ouvert' | 'complet' | 'en_cours' | 'termine';
};

export const TripsView: React.FC<TripsViewProps> = ({
  workspace,
  onRefresh,
  onSoftDelete,
  onOpenTripPilgrims,
}) => {
  const canEdit = workspace.currentUser.role !== 'comptable';
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TripFormValues>({
    resolver: zodResolver(tripSchema) as never,
    defaultValues: {
      name: '',
      type: 'Umrah',
      departure_date: '2027-04-01',
      return_date: '2027-04-15',
      price: 1650000,
      capacity: 40,
      min_passport_validity_months: 6,
      status: 'ouvert',
    },
  });

  const openCreate = () => {
    setEditingTrip(null);
    setErrorMsg('');
    reset({
      name: '',
      type: 'Umrah',
      departure_date: '2027-04-01',
      return_date: '2027-04-15',
      price: 1650000,
      capacity: 40,
      min_passport_validity_months: 6,
      status: 'ouvert',
    });
    setModalOpen(true);
  };

  const openEdit = (trip: Trip) => {
    setEditingTrip(trip);
    setErrorMsg('');
    reset({
      name: trip.name,
      type: trip.type,
      departure_date: trip.departure_date,
      return_date: trip.return_date,
      price: trip.price,
      capacity: trip.capacity,
      min_passport_validity_months: trip.min_passport_validity_months,
      status: trip.status,
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: TripFormValues) => {
    setSaving(true);
    setErrorMsg('');
    try {
      if (editingTrip) {
        await api.updateTrip(editingTrip.id, values);
      } else {
        await api.createTrip(values);
      }
      await onRefresh();
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : fr.errors.generic);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1C1917]">{fr.trips.title}</h1>
          <p className="mt-1 text-sm text-[#57534E]">{fr.trips.subtitle}</p>
        </div>
        {canEdit && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            <span>{fr.trips.newTrip}</span>
          </Button>
        )}
      </div>

      {workspace.trips.length === 0 ? (
        <EmptyState
          icon={Plane}
          title={fr.trips.emptyTitle}
          description={fr.trips.emptyBody}
          actionLabel={canEdit ? fr.trips.newTrip : undefined}
          onAction={canEdit ? openCreate : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {workspace.trips.map((trip) => {
            const tripPilgrims = workspace.pilgrims.filter(
              (p) => p.trip_id === trip.id && p.status !== 'annule',
            );
            const collected = workspace.payments
              .filter((pay) => tripPilgrims.some((p) => p.id === pay.pilgrim_id))
              .reduce((s, pay) => s + pay.amount, 0);
            const expected = tripPilgrims.length * trip.price;

            const tone =
              trip.status === 'ouvert'
                ? 'success'
                : trip.status === 'complet'
                  ? 'gold'
                  : trip.status === 'en_cours'
                    ? 'warning'
                    : 'neutral';

            return (
              <article
                key={trip.id}
                className="flex flex-col justify-between rounded-xl border border-[#E5DFD3] bg-white p-5 space-y-5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#57534E]">
                        {trip.type} · Validité passeport min. {trip.min_passport_validity_months} mois
                      </p>
                      <h2 className="mt-1 text-lg font-bold text-[#1C1917]">{trip.name}</h2>
                    </div>
                    <StatusChip tone={tone} label={fr.statuses.trip[trip.status]} />
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-t border-b border-[#E5DFD3] py-3 text-sm">
                    <div>
                      <p className="text-xs text-[#57534E]">Départ / Retour</p>
                      <p className="mt-0.5 font-medium text-[#1C1917] tabular-nums">
                        {formatDateFR(trip.departure_date)} → {formatDateFR(trip.return_date)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#57534E]">Tarif par pèlerin</p>
                      <p className="mt-0.5 font-bold text-[#064E3B] font-mono-tabular">
                        {formatFCFA(trip.price)}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <ProgressBar
                      value={tripPilgrims.length}
                      max={trip.capacity}
                      label={`${fr.trips.fillRate} : ${tripPilgrims.length} / ${trip.capacity} ${fr.trips.pilgrimsEnrolled}`}
                    />
                    <div className="flex items-center justify-between text-xs text-[#57534E] tabular-nums">
                      <span>Encaissé : {formatFCFA(collected)}</span>
                      <span>Attendu : {formatFCFA(expected)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <Button variant="secondary" size="sm" onClick={() => onOpenTripPilgrims(trip.id)}>
                    <Users className="h-4 w-4 text-[#064E3B]" />
                    <span>Voir les {tripPilgrims.length} pèlerins</span>
                  </Button>
                  {canEdit && (
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => openEdit(trip)}>
                        <Edit3 className="h-4 w-4" />
                        <span>Modifier</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onSoftDelete('trip', trip.id, trip.name)}
                        aria-label={fr.trips.archiveTrip}
                      >
                        <Trash2 className="h-4 w-4 text-[#B91C1C]" />
                      </Button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTrip ? fr.trips.editTrip : fr.trips.newTrip}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[#1C1917]">
              {fr.trips.fields.name}
            </label>
            <Input {...register('name')} placeholder="Ex : Umrah Shawwal 2027" />
            <FieldError message={errors.name?.message} />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1C1917]">
                {fr.trips.fields.type}
              </label>
              <Select {...register('type')}>
                <option value="Hajj">Hajj</option>
                <option value="Umrah">Umrah</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1C1917]">
                {fr.trips.fields.status}
              </label>
              <Select {...register('status')}>
                <option value="brouillon">Brouillon</option>
                <option value="ouvert">Ouvert</option>
                <option value="complet">Complet</option>
                <option value="en_cours">En cours</option>
                <option value="termine">Terminé</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1C1917]">
                {fr.trips.fields.departureDate}
              </label>
              <Input type="date" {...register('departure_date')} />
              <FieldError message={errors.departure_date?.message} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1C1917]">
                {fr.trips.fields.returnDate}
              </label>
              <Input type="date" {...register('return_date')} />
              <FieldError message={errors.return_date?.message} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1C1917]">
                {fr.trips.fields.price}
              </label>
              <Input type="number" {...register('price')} />
              <FieldError message={errors.price?.message} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1C1917]">
                {fr.trips.fields.capacity}
              </label>
              <Input type="number" {...register('capacity')} />
              <FieldError message={errors.capacity?.message} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1C1917]">
                {fr.trips.fields.minPassportMonths}
              </label>
              <Input type="number" {...register('min_passport_validity_months')} />
              <FieldError message={errors.min_passport_validity_months?.message} />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Enregistrement…' : fr.trips.saveTrip}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
