export type UserRole = 'proprietaire' | 'agent' | 'comptable';

export type TripType = 'Hajj' | 'Umrah';
export type TripStatus = 'brouillon' | 'ouvert' | 'complet' | 'en_cours' | 'termine';

export type PilgrimSex = 'M' | 'F';
export type PilgrimStatus = 'inscrit' | 'dossier_incomplet' | 'pret' | 'parti' | 'annule';

export type DocumentStatus = 'manquant' | 'reçu' | 'validé' | 'refusé';

export type PaymentMethod = 'espèces' | 'Orange Money' | 'Moov Money' | 'virement' | 'chèque';

export type HotelCity = 'La Mecque' | 'Médine';
export type RoomGender = 'M' | 'F' | 'mixte';
export type GroupType = 'bus' | 'vol' | 'guide';

export type TemplateCategory = 'paiement' | 'document' | 'depart' | 'general';

export interface Agency {
  id: string;
  name: string;
  logo_url: string;
  primary_color: string;
  accent_color: string;
  address: string;
  phone: string;
  email: string;
  receipt_prefix: string;
  created_at: string;
  deleted_at: string | null;
}

export interface Profile {
  id: string;
  agency_id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  two_factor_enabled: boolean;
  created_at: string;
  deleted_at: string | null;
}

export interface Trip {
  id: string;
  agency_id: string;
  name: string;
  type: TripType;
  departure_date: string;
  return_date: string;
  price: number;
  capacity: number;
  min_passport_validity_months: number;
  status: TripStatus;
  created_at: string;
  deleted_at: string | null;
}

export interface Pilgrim {
  id: string;
  agency_id: string;
  trip_id: string;
  first_name: string;
  last_name: string;
  sex: PilgrimSex;
  birth_date: string;
  nationality: string;
  passport_number: string;
  passport_expiry: string;
  phone: string;
  whatsapp: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  city: string;
  notes: string;
  status: PilgrimStatus;
  created_at: string;
  deleted_at: string | null;
}

export interface DocumentType {
  id: string;
  agency_id: string;
  trip_id: string;
  name: string;
  required: boolean;
  description: string;
  sort_order: number;
  created_at: string;
  deleted_at: string | null;
}

export interface PilgrimDocument {
  id: string;
  agency_id: string;
  pilgrim_id: string;
  document_type_id: string;
  file_url: string | null;
  file_name: string | null;
  status: DocumentStatus;
  expiry_date: string | null;
  rejection_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface PaymentPlan {
  id: string;
  agency_id: string;
  pilgrim_id: string;
  label: string;
  amount: number;
  due_date: string;
  created_at: string;
  deleted_at: string | null;
}

export interface Payment {
  id: string;
  agency_id: string;
  pilgrim_id: string;
  amount: number;
  payment_date: string;
  method: PaymentMethod;
  reference: string;
  received_by: string;
  receipt_number: string;
  notes: string;
  created_at: string;
  deleted_at: string | null;
}

export interface Room {
  id: string;
  agency_id: string;
  trip_id: string;
  hotel_name: string;
  city: HotelCity;
  room_number: string;
  capacity: number;
  gender: RoomGender;
  created_at: string;
  deleted_at: string | null;
}

export interface RoomAssignment {
  id: string;
  agency_id: string;
  room_id: string;
  pilgrim_id: string;
  created_at: string;
  deleted_at: string | null;
}

export interface Group {
  id: string;
  agency_id: string;
  trip_id: string;
  name: string;
  type: GroupType;
  leader_name: string;
  leader_phone: string;
  capacity: number;
  departure_info: string;
  created_at: string;
  deleted_at: string | null;
}

export interface GroupAssignment {
  id: string;
  agency_id: string;
  group_id: string;
  pilgrim_id: string;
  created_at: string;
  deleted_at: string | null;
}

export interface MessageTemplate {
  id: string;
  agency_id: string;
  name: string;
  category: TemplateCategory;
  body: string;
  created_at: string;
  deleted_at: string | null;
}

export interface ActivityLog {
  id: string;
  agency_id: string;
  actor_id: string;
  actor_name: string;
  actor_role: UserRole;
  action: string;
  entity_type: string;
  entity_id: string;
  entity_label: string;
  details: string;
  created_at: string;
}

export interface WorkspacePayload {
  agency: Agency;
  currentUser: Profile;
  profiles: Profile[];
  trips: Trip[];
  pilgrims: Pilgrim[];
  document_types: DocumentType[];
  pilgrim_documents: PilgrimDocument[];
  payment_plans: PaymentPlan[];
  payments: Payment[];
  rooms: Room[];
  room_assignments: RoomAssignment[];
  groups: Group[];
  group_assignments: GroupAssignment[];
  message_templates: MessageTemplate[];
  activity_log: ActivityLog[];
}
