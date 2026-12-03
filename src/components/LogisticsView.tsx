import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { BedDouble, Bus, Plus, Trash2, UserPlus } from 'lucide-react';
import { fr } from '../i18n/fr';
import { api } from '../lib/api';
import { normalizeMaliPhone } from '../lib/format';
import { groupSchema, roomSchema } from '../lib/validators';
import type { GroupType, HotelCity, RoomGender, WorkspacePayload } from '../types/rihla';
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

interface LogisticsViewProps {
  workspace: WorkspacePayload;
  onRefresh: () => Promise<void>;
  onSoftDelete: (entityType: string, id: string, label: string) => Promise<void>;
}

type RoomFormValues = {
  trip_id: string;
  hotel_name: string;
  city: HotelCity;
  room_number: string;
  capacity: number;
  gender: RoomGender;
};

type GroupFormValues = {
  trip_id: string;
  name: string;
  type: GroupType;
  leader_name: string;
  leader_phone: string;
  capacity: number;
  departure_info: string;
};

export const LogisticsView: React.FC<LogisticsViewProps> = ({
  workspace,
  onRefresh,
  onSoftDelete,
}) => {
  const canEdit = workspace.currentUser.role !== 'comptable';
  const [tab, setTab] = useState<'rooms' | 'groups'>('rooms');
  const [tripId, setTripId] = useState<string>(workspace.trips[0]?.id || 'all');
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [assignRoomId, setAssignRoomId] = useState<string | null>(null);
  const [assignGroupId, setAssignGroupId] = useState<string | null>(null);
  const [selectedPilgrimId, setSelectedPilgrimId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const roomForm = useForm<RoomFormValues>({
    resolver: zodResolver(roomSchema) as never,
    defaultValues: {
      trip_id: workspace.trips[0]?.id || '',
      hotel_name: 'Hôtel Al-Ebaa Makkah',
      city: 'La Mecque',
      room_number: '',
      capacity: 4,
      gender: 'M',
    },
  });

  const groupForm = useForm<GroupFormValues>({
    resolver: zodResolver(groupSchema) as never,
    defaultValues: {
      trip_id: workspace.trips[0]?.id || '',
      name: '',
      type: 'bus',
      leader_name: '',
      leader_phone: '+223 ',
      capacity: 45,
      departure_info: '',
    },
  });

  const visibleRooms = workspace.rooms.filter((r) => tripId === 'all' || r.trip_id === tripId);
  const visibleGroups = workspace.groups.filter((g) => tripId === 'all' || g.trip_id === tripId);
  const tripPilgrims = workspace.pilgrims.filter(
    (p) => p.status !== 'annule' && (tripId === 'all' || p.trip_id === tripId),
  );

  const onCreateRoom = async (values: RoomFormValues) => {
    await api.createRoom(values);
    await onRefresh();
    setRoomModalOpen(false);
  };

  const onCreateGroup = async (values: GroupFormValues) => {
    await api.createGroup({
      ...values,
      leader_phone: normalizeMaliPhone(values.leader_phone),
    });
    await onRefresh();
    setGroupModalOpen(false);
  };

  const handleAssignRoom = async () => {
    if (!assignRoomId || !selectedPilgrimId) return;
    setErrorMsg('');
    try {
      await api.assignRoom(assignRoomId, selectedPilgrimId);
      await onRefresh();
      setAssignRoomId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : fr.errors.generic);
    }
  };

  const handleAssignGroup = async () => {
    if (!assignGroupId || !selectedPilgrimId) return;
    setErrorMsg('');
    try {
      await api.assignGroup(assignGroupId, selectedPilgrimId);
      await onRefresh();
      setAssignGroupId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : fr.errors.generic);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1C1917]">{fr.logistics.title}</h1>
          <p className="mt-1 text-sm text-[#57534E]">{fr.logistics.subtitle}</p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            {tab === 'rooms' ? (
              <Button onClick={() => setRoomModalOpen(true)}>
                <Plus className="h-4 w-4" />
                <span>{fr.logistics.newRoom}</span>
              </Button>
            ) : (
              <Button onClick={() => setGroupModalOpen(true)}>
                <Plus className="h-4 w-4" />
                <span>{fr.logistics.newGroup}</span>
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] bg-[#F4F0E8] p-1 w-fit">
          <button
            type="button"
            onClick={() => setTab('rooms')}
            className={`min-h-[40px] rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
              tab === 'rooms' ? 'bg-white text-[#1C1917] shadow-sm' : 'text-[#57534E]'
            }`}
          >
            {fr.logistics.roomsTab}
          </button>
          <button
            type="button"
            onClick={() => setTab('groups')}
            className={`min-h-[40px] rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
              tab === 'groups' ? 'bg-white text-[#1C1917] shadow-sm' : 'text-[#57534E]'
            }`}
          >
            {fr.logistics.groupsTab}
          </button>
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

      {tab === 'rooms' ? (
        visibleRooms.length === 0 ? (
          <EmptyState
            icon={BedDouble}
            title="Aucune chambre configurée"
            description="Ajoutez les chambres réservées à La Mecque et Médine pour affecter les pèlerins."
            actionLabel={canEdit ? fr.logistics.newRoom : undefined}
            onAction={canEdit ? () => setRoomModalOpen(true) : undefined}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {visibleRooms.map((room) => {
              const assigns = workspace.room_assignments.filter((a) => a.room_id === room.id);
              const occupants = assigns
                .map((a) => ({
                  assignId: a.id,
                  pilgrim: workspace.pilgrims.find((p) => p.id === a.pilgrim_id),
                }))
                .filter((x) => Boolean(x.pilgrim));

              return (
                <div
                  key={room.id}
                  className="flex flex-col justify-between rounded-xl border border-[#E5DFD3] bg-white p-5 space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-[#57534E]">
                          {room.city} · {fr.logistics.genders[room.gender]}
                        </p>
                        <h3 className="mt-0.5 text-base font-bold text-[#1C1917]">
                          {room.hotel_name} — Ch. {room.room_number}
                        </h3>
                      </div>
                      <StatusChip
                        tone={occupants.length >= room.capacity ? 'gold' : 'success'}
                        label={`${occupants.length}/${room.capacity} lits`}
                      />
                    </div>

                    <ProgressBar value={occupants.length} max={room.capacity} />

                    <ul className="divide-y divide-[#E5DFD3] text-sm">
                      {occupants.map(({ assignId, pilgrim }) => (
                        <li key={assignId} className="flex items-center justify-between py-2">
                          <span className="text-[#1C1917]">
                            {pilgrim!.last_name.toUpperCase()} {pilgrim!.first_name}
                          </span>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() =>
                                onSoftDelete(
                                  'room_assignment',
                                  assignId,
                                  `${pilgrim!.first_name} ${pilgrim!.last_name}`,
                                )
                              }
                              className="text-xs text-[#B91C1C] hover:underline cursor-pointer"
                            >
                              Retirer
                            </button>
                          )}
                        </li>
                      ))}
                      {occupants.length === 0 && (
                        <li className="py-2 text-xs text-[#57534E]">Aucun occupant affecté.</li>
                      )}
                    </ul>
                  </div>

                  {canEdit && (
                    <div className="flex items-center justify-between pt-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={occupants.length >= room.capacity}
                        onClick={() => {
                          setErrorMsg('');
                          setSelectedPilgrimId(tripPilgrims[0]?.id || '');
                          setAssignRoomId(room.id);
                        }}
                      >
                        <UserPlus className="h-4 w-4" />
                        <span>{fr.logistics.assignPilgrim}</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          onSoftDelete('room', room.id, `${room.hotel_name} Ch. ${room.room_number}`)
                        }
                      >
                        <Trash2 className="h-4 w-4 text-[#B91C1C]" />
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : visibleGroups.length === 0 ? (
        <EmptyState
          icon={Bus}
          title="Aucun groupe configuré"
          description="Organisez vos cars, vols et groupes d’encadrement pour le voyage."
          actionLabel={canEdit ? fr.logistics.newGroup : undefined}
          onAction={canEdit ? () => setGroupModalOpen(true) : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleGroups.map((grp) => {
            const assigns = workspace.group_assignments.filter((a) => a.group_id === grp.id);
            const members = assigns
              .map((a) => ({
                assignId: a.id,
                pilgrim: workspace.pilgrims.find((p) => p.id === a.pilgrim_id),
              }))
              .filter((x) => Boolean(x.pilgrim));

            return (
              <div
                key={grp.id}
                className="flex flex-col justify-between rounded-xl border border-[#E5DFD3] bg-white p-5 space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#57534E]">
                        {fr.logistics.groupTypes[grp.type]} · Responsable : {grp.leader_name} (
                        {grp.leader_phone})
                      </p>
                      <h3 className="mt-0.5 text-base font-bold text-[#1C1917]">{grp.name}</h3>
                      {grp.departure_info && (
                        <p className="mt-0.5 text-xs text-[#57534E]">{grp.departure_info}</p>
                      )}
                    </div>
                    <StatusChip
                      tone="neutral"
                      label={`${members.length}/${grp.capacity} pèlerins`}
                    />
                  </div>

                  <ProgressBar value={members.length} max={grp.capacity} />

                  <div className="max-h-40 overflow-y-auto divide-y divide-[#E5DFD3] text-sm">
                    {members.map(({ assignId, pilgrim }) => (
                      <div key={assignId} className="flex items-center justify-between py-1.5">
                        <span>
                          {pilgrim!.last_name.toUpperCase()} {pilgrim!.first_name} ·{' '}
                          <span className="text-xs text-[#57534E]">{pilgrim!.phone}</span>
                        </span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              onSoftDelete(
                                'group_assignment',
                                assignId,
                                `${pilgrim!.first_name} ${pilgrim!.last_name}`,
                              )
                            }
                            className="text-xs text-[#B91C1C] hover:underline cursor-pointer"
                          >
                            Retirer
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {canEdit && (
                  <div className="flex items-center justify-between pt-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setErrorMsg('');
                        setSelectedPilgrimId(tripPilgrims[0]?.id || '');
                        setAssignGroupId(grp.id);
                      }}
                    >
                      <UserPlus className="h-4 w-4" />
                      <span>{fr.logistics.assignPilgrim}</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onSoftDelete('group', grp.id, grp.name)}
                    >
                      <Trash2 className="h-4 w-4 text-[#B91C1C]" />
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Nouvelle Chambre */}
      <Modal
        open={roomModalOpen}
        onClose={() => setRoomModalOpen(false)}
        title={fr.logistics.newRoom}
      >
        <form onSubmit={roomForm.handleSubmit(onCreateRoom)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Voyage</label>
            <Select {...roomForm.register('trip_id')}>
              {workspace.trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium">Ville</label>
              <Select {...roomForm.register('city')}>
                <option value="La Mecque">La Mecque</option>
                <option value="Médine">Médine</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Genre</label>
              <Select {...roomForm.register('gender')}>
                <option value="M">Hommes</option>
                <option value="F">Femmes</option>
                <option value="mixte">Familles / Mixte</option>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-medium">Hôtel</label>
              <Input {...roomForm.register('hotel_name')} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">N° Chambre</label>
              <Input {...roomForm.register('room_number')} placeholder="502" />
              <FieldError message={roomForm.formState.errors.room_number?.message} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Capacité (lits)</label>
            <Input type="number" {...roomForm.register('capacity')} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRoomModalOpen(false)}>
              Annuler
            </Button>
            <Button type="submit">Créer la chambre</Button>
          </div>
        </form>
      </Modal>

      {/* Modal Nouveau Groupe */}
      <Modal
        open={groupModalOpen}
        onClose={() => setGroupModalOpen(false)}
        title={fr.logistics.newGroup}
      >
        <form onSubmit={groupForm.handleSubmit(onCreateGroup)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium">Voyage</label>
              <Select {...groupForm.register('trip_id')}>
                {workspace.trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Type</label>
              <Select {...groupForm.register('type')}>
                <option value="bus">Bus</option>
                <option value="vol">Vol</option>
                <option value="guide">Groupe guide</option>
              </Select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Nom du groupe</label>
            <Input {...groupForm.register('name')} placeholder="Ex : Car 2 — Médine" />
            <FieldError message={groupForm.formState.errors.name?.message} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium">Responsable</label>
              <Input {...groupForm.register('leader_name')} />
              <FieldError message={groupForm.formState.errors.leader_name?.message} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Tél. responsable (+223)</label>
              <Input {...groupForm.register('leader_phone')} placeholder="+223 76 11 22 33" />
              <FieldError message={groupForm.formState.errors.leader_phone?.message} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium">Capacité</label>
              <Input type="number" {...groupForm.register('capacity')} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Infos départ / vol</label>
              <Input {...groupForm.register('departure_info')} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setGroupModalOpen(false)}>
              Annuler
            </Button>
            <Button type="submit">Créer le groupe</Button>
          </div>
        </form>
      </Modal>

      {/* Modal Affecter Pèlerin à Chambre ou Groupe */}
      <Modal
        open={Boolean(assignRoomId || assignGroupId)}
        onClose={() => {
          setAssignRoomId(null);
          setAssignGroupId(null);
        }}
        title={fr.logistics.assignPilgrim}
      >
        <div className="space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
              {errorMsg}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium">Choisir le pèlerin</label>
            <Select
              value={selectedPilgrimId}
              onChange={(e) => setSelectedPilgrimId(e.target.value)}
            >
              {tripPilgrims.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.last_name.toUpperCase()} {p.first_name} ({p.sex})
                </option>
              ))}
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setAssignRoomId(null);
                setAssignGroupId(null);
              }}
            >
              Annuler
            </Button>
            <Button onClick={assignRoomId ? handleAssignRoom : handleAssignGroup}>
              Confirmer l’affectation
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
