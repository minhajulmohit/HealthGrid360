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
 * Resolves the target currency from the explicit currency or gateway.
 * Stripe settles in USD; SSLCommerz settles in BDT.
 */
export function resolveCurrency(
  options?: FormatCurrencyOptions,
): CurrencyCode {
  const currency = options?.currency?.toString().trim().toUpperCase();
  if (currency === "BDT" || currency === "TK" || currency === "৳") {
    return "BDT";
  }
  if (currency === "USD" || currency === "$") {
    return "USD";
  }
  const gateway = options?.gateway?.toString().trim().toLowerCase();
  if (gateway === "sslcommerz") {
    return "BDT";
  }
  return "USD";
}

/**
 * Formats monetary amounts consistently across HealthGrid 360.
 * - USD / Stripe: "$50.00 USD"
 * - BDT / SSLCommerz: "৳4,500.00 BDT"
 */
export function formatCurrency(
  amount: number | string | null | undefined,
  options?: FormatCurrencyOptions,
): string {
  const safeAmount = toSafeAmount(amount);
  const resolvedCurrency = resolveCurrency(options);
  const formattedAmount = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeAmount);

  if (resolvedCurrency === "BDT") {
    return `৳${formattedAmount} BDT`;
  }
  return `$${formattedAmount} USD`;
}
