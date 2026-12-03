export function formatFCFA(amount: number): string {
  const rounded = Math.round(Number(amount) || 0);
  const formatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${rounded < 0 ? '-' : ''}${formatted} FCFA`;
}

export function formatDateFR(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const raw = isoDate.slice(0, 10);
  const parts = raw.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

export function formatDateTimeFR(isoDateTime: string | null | undefined): string {
  if (!isoDateTime) return '—';
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return isoDateTime;
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} à ${hh}:${min}`;
}

export function normalizeMaliPhone(input: string): string {
  const digits = input.replace(/[^\d]/g, '');
  let local = digits;
  if (digits.startsWith('223') && digits.length === 11) {
    local = digits.slice(3);
  } else if (digits.startsWith('00223') && digits.length === 13) {
    local = digits.slice(5);
  }
  if (local.length !== 8) return input.trim();
  return `+223 ${local.slice(0, 2)} ${local.slice(2, 4)} ${local.slice(4, 6)} ${local.slice(6, 8)}`;
}

export function isValidMaliPhone(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed) return false;
  const digits = trimmed.replace(/[^\d]/g, '');
  const local = digits.startsWith('223') ? digits.slice(3) : digits;
  return /^[2456789]\d{7}$/.test(local) && (trimmed.startsWith('+223') || digits.startsWith('223') || digits.length === 8);
}

export function toWhatsAppHref(phone: string, message: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  const international = digits.startsWith('223') ? digits : `223${digits}`;
  return `https://wa.me/${international}?text=${encodeURIComponent(message)}`;
}

export interface PassportValidityCheck {
  state: 'expired' | 'expiring_soon' | 'valid';
  label: string;
  requiredMinDate: string;
  daysMargin: number;
}

export function checkPassportValidity(
  passportExpiry: string,
  tripReturnDate: string,
  minValidityMonths = 6,
): PassportValidityCheck {
  const exp = new Date(passportExpiry);
  const ret = new Date(tripReturnDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const requiredDate = new Date(ret);
  requiredDate.setMonth(requiredDate.getMonth() + minValidityMonths);
  const requiredMinDate = requiredDate.toISOString().slice(0, 10);

  if (Number.isNaN(exp.getTime())) {
    return {
      state: 'expired',
      label: 'Date manquante',
      requiredMinDate,
      daysMargin: -999,
    };
  }

  const diffDays = Math.round((exp.getTime() - requiredDate.getTime()) / (1000 * 60 * 60 * 24));
  if (exp < today) {
    return {
      state: 'expired',
      label: 'Expiré',
      requiredMinDate,
      daysMargin: diffDays,
    };
  }
  if (exp < requiredDate) {
    return {
      state: 'expiring_soon',
      label: `Moins de ${minValidityMonths} mois après retour`,
      requiredMinDate,
      daysMargin: diffDays,
    };
  }
  return {
    state: 'valid',
    label: 'Conforme',
    requiredMinDate,
    daysMargin: diffDays,
  };
}

export function renderWhatsAppTemplate(
  templateBody: string,
  vars: {
    prenom: string;
    nom: string;
    voyage: string;
    solde: string;
    montant_paye: string;
    pieces_manquantes: string;
    date_depart: string;
    agence: string;
  },
): string {
  return templateBody
    .replace(/\{\{prenom\}\}/g, vars.prenom)
    .replace(/\{\{nom\}\}/g, vars.nom)
    .replace(/\{\{voyage\}\}/g, vars.voyage)
    .replace(/\{\{solde\}\}/g, vars.solde)
    .replace(/\{\{montant_paye\}\}/g, vars.montant_paye)
    .replace(/\{\{pieces_manquantes\}\}/g, vars.pieces_manquantes)
    .replace(/\{\{date_depart\}\}/g, vars.date_depart)
    .replace(/\{\{agence\}\}/g, vars.agence);
}
