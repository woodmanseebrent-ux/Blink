export type Cents = number;

export const cents = (input: string | number): Cents => {
  if (typeof input === "number") {
    return Math.round(input * 100);
  }

  const normalized = input.replace(/[$,\s]/g, "");
  const sign = normalized.startsWith("-") ? -1 : 1;
  const unsigned = normalized.replace("-", "");
  const [dollars = "0", decimals = ""] = unsigned.split(".");
  const paddedDecimals = `${decimals}00`.slice(0, 2);
  return sign * (Number.parseInt(dollars || "0", 10) * 100 + Number.parseInt(paddedDecimals || "0", 10));
};

export const formatCurrency = (amountCents: Cents, currency = "CAD"): string =>
  new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
    maximumFractionDigits: 2
  }).format(amountCents / 100);

export const roundRatio = (numerator: number, denominator: number): Cents => {
  if (denominator <= 0) return 0;
  return Math.round(numerator / denominator);
};

export const calculatePercent = (amountCents: Cents, percent: number): Cents => {
  const basisPoints = Math.round(percent * 100);
  return Math.round((amountCents * basisPoints) / 10000);
};

export const clampCents = (amountCents: Cents, min = 0): Cents => Math.max(min, Math.round(amountCents));

export const sumCents = (amounts: Cents[]): Cents => amounts.reduce((sum, amount) => sum + amount, 0);
