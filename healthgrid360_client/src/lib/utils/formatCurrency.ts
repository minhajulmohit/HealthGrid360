export type CurrencyCode = "USD" | "BDT";
export type PaymentGateway = "stripe" | "sslcommerz";

export interface FormatCurrencyOptions {
  currency?: CurrencyCode | string | null;
  gateway?: PaymentGateway | string | null;
}

/**
 * Safely parses numeric, string, null, or undefined amounts into a finite number.
 */
function toSafeAmount(amount: number | string | null | undefined): number {
  if (typeof amount === "number") {
    return Number.isFinite(amount) ? amount : 0;
  }
  if (typeof amount === "string") {
    const cleaned = amount.replace(/[^0-9.-]/g, "");
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

/**
 * Resolves the target currency from explicit currency or gateway preference.
 * Defaults to 'USD' across the HealthGrid 360 platform.
 */
export function resolveCurrency(
  options?: FormatCurrencyOptions,
): CurrencyCode {
  const gateway = options?.gateway?.toString().trim().toLowerCase();
  if (gateway === "stripe") return "USD";
  if (gateway === "sslcommerz") return "BDT";

  const currency = options?.currency?.toString().trim().toUpperCase();
  if (currency === "BDT") return "BDT";
  if (currency === "USD") return "USD";

  return "USD";
}

/**
 * Formats monetary amounts consistently across HealthGrid 360.
 * - USD / Stripe: "$50.00 USD"
 * - BDT / SSLCommerz: "৳5,000 BDT"
 */
export function formatCurrency(
  amount: number | string | null | undefined,
  options?: FormatCurrencyOptions,
): string {
  const safeAmount = toSafeAmount(amount);
  const resolvedCurrency = resolveCurrency(options);

  if (resolvedCurrency === "BDT") {
    const hasDecimals = Math.abs(safeAmount % 1) > 0.001;
    const formatted = new Intl.NumberFormat("en-BD", {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(safeAmount);
    return `৳${formatted} BDT`;
  }

  const formattedUsd = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeAmount);

  return `${formattedUsd} USD`;
}
