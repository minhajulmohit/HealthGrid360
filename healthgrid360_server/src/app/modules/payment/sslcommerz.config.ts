export function getSslCommerzConfig() {
  const storeId = process.env.SSLCOMMERZ_STORE_ID;
  const storePassword = process.env.SSLCOMMERZ_STORE_PASSWORD;
  if (!storeId || !storePassword) return null;

  const sandbox = (process.env.SSLCOMMERZ_SANDBOX ?? "true").toLowerCase() !== "false";
  return {
    storeId,
    storePassword,
    sandbox,
    baseUrl: sandbox
      ? "https://sandbox.sslcommerz.com"
      : "https://securepay.sslcommerz.com",
  };
}
