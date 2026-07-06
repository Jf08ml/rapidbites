// Pure module (no server-only imports) so it can run on client and server —
// shared money/date formatting so every screen respects the tenant's currency and timezone.

export interface CurrencyOption {
  code: string;
  label: string;
  locale: string; // used for grouping/symbol placement — matched to the currency's home market
}

export const CURRENCIES: CurrencyOption[] = [
  { code: "COP", label: "Peso colombiano (COP)", locale: "es-CO" },
  { code: "USD", label: "Dólar estadounidense (USD)", locale: "es-US" },
  { code: "MXN", label: "Peso mexicano (MXN)", locale: "es-MX" },
  { code: "ARS", label: "Peso argentino (ARS)", locale: "es-AR" },
  { code: "CLP", label: "Peso chileno (CLP)", locale: "es-CL" },
  { code: "PEN", label: "Sol peruano (PEN)", locale: "es-PE" },
  { code: "BRL", label: "Real brasileño (BRL)", locale: "pt-BR" },
  { code: "GTQ", label: "Quetzal guatemalteco (GTQ)", locale: "es-GT" },
  { code: "HNL", label: "Lempira hondureño (HNL)", locale: "es-HN" },
  { code: "CRC", label: "Colón costarricense (CRC)", locale: "es-CR" },
  { code: "DOP", label: "Peso dominicano (DOP)", locale: "es-DO" },
  { code: "EUR", label: "Euro (EUR)", locale: "es-ES" },
];

const LOCALE_BY_CURRENCY: Record<string, string> = Object.fromEntries(
  CURRENCIES.map((c) => [c.code, c.locale])
);

// Currencies conventionally quoted with no decimals in everyday retail pricing
// (COP menus never show centavos, even though ISO 4217 formally lists 2).
const ZERO_DECIMAL_CURRENCIES = new Set(["COP", "CLP"]);

// How many decimal places a price in this currency is normally typed/shown with.
export function currencyDecimals(currency: string): number {
  return ZERO_DECIMAL_CURRENCIES.has(currency) ? 0 : 2;
}

// Amount in integer cents -> formatted string using the tenant's currency.
export function formatMoney(cents: number, currency: string): string {
  const value = Number(cents) / 100;
  const locale = LOCALE_BY_CURRENCY[currency] ?? "es-CO";
  const decimals = currencyDecimals(currency);
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(value);
  } catch {
    return `$${value.toFixed(decimals)}`;
  }
}

// Major-unit price (e.g. 12.9 or 33000, whatever the admin types) -> integer cents for storage.
// Storage stays in cents (1/100 of the major unit) regardless of currency — only the
// admin-facing input/display precision varies by currency (see currencyDecimals).
export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

// Integer cents -> major-unit price for editing an existing value.
export function fromCents(cents: number): number {
  return Number(cents) / 100;
}

export interface TimezoneOption {
  value: string;
  label: string;
}

export const TIMEZONES: TimezoneOption[] = [
  { value: "America/Bogota", label: "Bogotá, Lima, Quito (UTC-5)" },
  { value: "America/Mexico_City", label: "Ciudad de México (UTC-6)" },
  { value: "America/Guatemala", label: "Guatemala, Tegucigalpa, San José (UTC-6)" },
  { value: "America/Santo_Domingo", label: "Santo Domingo (UTC-4)" },
  { value: "America/Argentina/Buenos_Aires", label: "Buenos Aires (UTC-3)" },
  { value: "America/Santiago", label: "Santiago (UTC-3/-4)" },
  { value: "America/Sao_Paulo", label: "São Paulo (UTC-3)" },
  { value: "America/New_York", label: "Nueva York (UTC-5/-4)" },
  { value: "Europe/Madrid", label: "Madrid (UTC+1/+2)" },
];

// ISO timestamp -> formatted string in the tenant's timezone (Spanish day/month names).
export function formatDateTime(iso: string, timezone: string, opts?: Intl.DateTimeFormatOptions): string {
  try {
    return new Date(iso).toLocaleString("es-CO", { timeZone: timezone, ...opts });
  } catch {
    return new Date(iso).toLocaleString("es-CO", opts);
  }
}
