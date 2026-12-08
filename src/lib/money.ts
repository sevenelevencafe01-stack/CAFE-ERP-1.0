/**
 * Monetary utilities using integer paise (1 INR = 100 paise).
 * Avoids floating-point arithmetic errors across billing, tax, discounts, and costing.
 */

export function rupeesToPaise(rupees: number | string): number {
  const str = String(rupees).trim();
  if (!str) return 0;
  const negative = str.startsWith('-');
  const clean = negative ? str.slice(1) : str;
  const [wholePart, fracPart = ''] = clean.split('.');
  const whole = Number.parseInt(wholePart || '0', 10);
  const frac = Number.parseInt((fracPart + '00').slice(0, 2), 10);
  if (Number.isNaN(whole) || Number.isNaN(frac)) return 0;
  const paise = whole * 100 + frac;
  return negative ? -paise : paise;
}

export function formatInrFromPaise(paise: number | null | undefined, showDecimals = false): string {
  const safe = Math.round(Number(paise ?? 0));
  const negative = safe < 0;
  const abs = Math.abs(safe);
  const rupees = Math.floor(abs / 100);
  const remPaise = abs % 100;
  const formattedWhole = rupees.toLocaleString('en-IN');
  const prefix = negative ? '-₹' : '₹';
  if (showDecimals || remPaise !== 0) {
    return `${prefix}${formattedWhole}.${String(remPaise).padStart(2, '0')}`;
  }
  return `${prefix}${formattedWhole}`;
}

/**
 * Computes basis-point percentage of integer paise with half-up integer rounding.
 * Example: bps = 500 -> 5.00%
 */
export function applyBps(amountPaise: number, bps: number): number {
  if (amountPaise <= 0 || bps <= 0) return 0;
  return Math.round((amountPaise * bps) / 10000);
}

/**
 * Haversine straight-line distance in kilometres between two lat/lng coordinates.
 * Always labeled explicitly as straight-line distance (never road distance).
 */
export function haversineStraightLineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function formatIstDateTime(input: string | Date | null | undefined): string {
  if (!input) return '—';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}
