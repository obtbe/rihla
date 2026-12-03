import { z } from 'zod';
import { fr } from '../i18n/fr';
import { isValidMaliPhone } from './format';

const maliPhoneSchema = z
  .string()
  .min(1, fr.validation.required)
  .refine(isValidMaliPhone, fr.validation.maliPhone);

export const tripSchema = z
  .object({
    name: z.string().min(2, fr.validation.required),
    type: z.enum(['Hajj', 'Umrah']),
    departure_date: z.string().min(1, fr.validation.invalidDate),
    return_date: z.string().min(1, fr.validation.invalidDate),
    price: z.coerce.number().int().positive(fr.validation.positiveAmount),
    capacity: z.coerce.number().int().positive(fr.validation.positiveAmount),
    min_passport_validity_months: z.coerce.number().int().min(1).max(24),
    status: z.enum(['brouillon', 'ouvert', 'complet', 'en_cours', 'termine']),
  })
  .refine((data) => data.return_date >= data.departure_date, {
    message: fr.validation.returnAfterDeparture,
    path: ['return_date'],
  });

export const pilgrimSchema = z.object({
  trip_id: z.string().min(1, fr.validation.required),
  first_name: z.string().min(2, fr.validation.required),
  last_name: z.string().min(2, fr.validation.required),
  sex: z.enum(['M', 'F']),
  birth_date: z.string().min(1, fr.validation.invalidDate),
  nationality: z.string().min(2, fr.validation.required),
  passport_number: z.string().min(4, fr.validation.required),
  passport_expiry: z.string().min(1, fr.validation.invalidDate),
  phone: maliPhoneSchema,
  whatsapp: maliPhoneSchema,
  emergency_contact_name: z.string().min(2, fr.validation.required),
  emergency_contact_phone: maliPhoneSchema,
  city: z.string().min(2, fr.validation.required),
  status: z.enum(['inscrit', 'dossier_incomplet', 'pret', 'parti', 'annule']),
  notes: z.string().optional().default(''),
});

export const paymentSchema = z.object({
  pilgrim_id: z.string().min(1, fr.validation.required),
  amount: z.coerce.number().int().positive(fr.validation.positiveAmount),
  payment_date: z.string().min(1, fr.validation.invalidDate),
  method: z.enum(['espèces', 'Orange Money', 'Moov Money', 'virement', 'chèque']),
  reference: z.string().optional().default(''),
  notes: z.string().optional().default(''),
});

export const paymentPlanSchema = z.object({
  pilgrim_id: z.string().min(1, fr.validation.required),
  label: z.string().min(2, fr.validation.required),
  amount: z.coerce.number().int().positive(fr.validation.positiveAmount),
  due_date: z.string().min(1, fr.validation.invalidDate),
});

export const roomSchema = z.object({
  trip_id: z.string().min(1, fr.validation.required),
  hotel_name: z.string().min(2, fr.validation.required),
  city: z.enum(['La Mecque', 'Médine']),
  room_number: z.string().min(1, fr.validation.required),
  capacity: z.coerce.number().int().min(1).max(12),
  gender: z.enum(['M', 'F', 'mixte']),
});

export const groupSchema = z.object({
  trip_id: z.string().min(1, fr.validation.required),
  name: z.string().min(2, fr.validation.required),
  type: z.enum(['bus', 'vol', 'guide']),
  leader_name: z.string().min(2, fr.validation.required),
  leader_phone: maliPhoneSchema,
  capacity: z.coerce.number().int().min(1).max(300),
  departure_info: z.string().optional().default(''),
});

export const agencySettingsSchema = z.object({
  name: z.string().min(2, fr.validation.required),
  address: z.string().min(2, fr.validation.required),
  phone: maliPhoneSchema,
  email: z.string().email(fr.validation.emailInvalid),
  receipt_prefix: z.string().min(2, fr.validation.required).max(10),
  primary_color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accent_color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  logo_url: z.string().min(1),
});

export const userProfileSchema = z.object({
  full_name: z.string().min(2, fr.validation.required),
  email: z.string().email(fr.validation.emailInvalid),
  phone: maliPhoneSchema,
  role: z.enum(['proprietaire', 'agent', 'comptable']),
});

export const templateSchema = z.object({
  name: z.string().min(2, fr.validation.required),
  category: z.enum(['paiement', 'document', 'depart', 'general']),
  body: z.string().min(5, fr.validation.required),
});
