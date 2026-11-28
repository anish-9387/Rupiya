/**
 * Money is INR, held as integer paise everywhere. Nothing in this file does
 * floating-point arithmetic on an amount; division happens only for display.
 */
export const MAX_PAISE = 9_999_999_999;

export const rupees = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 ? 2 : 0,
  }).format(paise / 100);

/** Parses a typed or spoken rupee amount ("300", "120.50") into paise. */
export function parseMoney(input: string) {
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(input))
    throw Error("Enter a positive rupee amount with up to two decimal places.");
  const [whole, fraction = ""] = input.split(".");
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!paise) throw Error("Amount must be greater than zero.");
  return paise;
}
