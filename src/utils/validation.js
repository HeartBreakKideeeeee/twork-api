const KZ_PHONE_REGEX = /^\+7(70[0-9]|77[0-9]|76[0-9]|75[0-9])\d{7}$/;

export function normalizePhone(input) {
  const digits = String(input).replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('7')) {
    return `+${digits}`;
  }
  if (digits.length === 10 && digits.startsWith('7')) {
    return `+${digits}`;
  }
  if (digits.length === 10) {
    return `+7${digits}`;
  }
  return null;
}

export function isValidKzPhone(phone) {
  return KZ_PHONE_REGEX.test(phone);
}

export function maskPhone(phone) {
  if (!phone || phone.length < 8) return phone;
  const clean = phone.replace(/\s/g, '');
  return `${clean.slice(0, 7)} *** ** ${clean.slice(-2)}`;
}

export function formatPayout(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return null;
  return `${num.toLocaleString('ru-RU')} ₸`;
}

export function parsePayout(input) {
  const digits = String(input).replace(/\D/g, '');
  if (!digits) return null;
  const num = Number(digits);
  if (!Number.isFinite(num) || num <= 0 || num > 99_999_999) return null;
  return num;
}

export function userToClient(row) {
  return {
    id: row.id,
    phone: row.phone,
    name: row.name,
    city: row.city,
    profileCompleted: Boolean(row.profile_completed),
    createdAt: row.created_at,
  };
}

export function jobToClient(row, { maskPhoneNumber = true } = {}) {
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    city: row.city,
    category: row.category || '',
    employmentType: row.employment_type || '',
    executionTime: row.execution_time,
    payout: formatPayout(row.payout),
    payoutAmount: row.payout,
    phone: maskPhoneNumber ? maskPhone(row.phone) : row.phone,
    isActive: row.is_active !== false,
    createdAt: row.created_at,
    userId: row.user_id,
  };
}
