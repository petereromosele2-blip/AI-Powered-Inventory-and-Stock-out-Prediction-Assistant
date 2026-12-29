export function formatGbp(value: number, maximumFractionDigits = 0): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: maximumFractionDigits,
    maximumFractionDigits,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatNumber(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-GB', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatDaysCover(days: number): string {
  if (!Number.isFinite(days)) return '∞';
  if (days >= 100) return `${Math.round(days)}d`;
  return `${days.toFixed(1)}d`;
}

export function formatShortDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

export function formatSignedPct(value: number): string {
  if (!Number.isFinite(value)) return '0%';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(1)}%`;
}

export const RISK_STYLES = {
  High: {
    label: 'High risk',
    textClass: 'text-[#B42318]',
    bgClass: 'bg-[#B42318]/10',
    borderClass: 'border-[#B42318]/25',
    hex: '#B42318',
  },
  Medium: {
    label: 'Medium risk',
    textClass: 'text-[#B45309]',
    bgClass: 'bg-[#B45309]/10',
    borderClass: 'border-[#B45309]/25',
    hex: '#B45309',
  },
  Overstock: {
    label: 'Overstock',
    textClass: 'text-[#5B4B9E]',
    bgClass: 'bg-[#5B4B9E]/10',
    borderClass: 'border-[#5B4B9E]/25',
    hex: '#5B4B9E',
  },
  OK: {
    label: 'OK',
    textClass: 'text-[#1E7B3C]',
    bgClass: 'bg-[#1E7B3C]/10',
    borderClass: 'border-[#1E7B3C]/25',
    hex: '#1E7B3C',
  },
} as const;
