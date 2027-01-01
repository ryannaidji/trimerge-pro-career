// Phone numbers (libphonenumber-js): stored in international E.164 form ("+17867981255"), shown
// formatted ("+1 (786) 798-1255" in the US and Canada, "+33 6 12 34 56 78" in France), and
// formatted while the candidate types. See docs/simplified-candidate-pages.md. Author: Ryan Naidji
import { AsYouType, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

/** "+17867981255" -> "+1 (786) 798-1255"; anything that cannot be read is returned unchanged. */
export function formatPhone(value?: string | null): string {
  if (!value) return "";
  const parsed = parsePhoneNumberFromString(value, "US");
  if (!parsed) return value;
  // North American numbers read best as "+1 (786) 798-1255"; others in the international form
  return parsed.countryCallingCode === "1" ? `+1 ${parsed.formatNational()}` : parsed.formatInternational();
}

/**
 * The national part as it is typed: "7867981255" -> "(786) 798-1255" for the US.
 * `previous` is the value before this keystroke: when Backspace only removed a parenthesis, a
 * space or a dash, the digit before it is removed too, so the formatting never blocks deleting.
 */
export function formatAsYouType(input: string, country: string, previous = ""): string {
  let digits = input.replace(/[^\d]/g, "");
  if (previous && input.length < previous.length && digits === previous.replace(/[^\d]/g, "")) digits = digits.slice(0, -1);
  if (!digits) return "";
  return new AsYouType(country as CountryCode).input(digits);
}

/** National number and calling-code country -> "+17867981255", or null when it is not a valid number. */
export function toE164(national: string, country: string): string | null {
  const parsed = parsePhoneNumberFromString(national, country as CountryCode);
  return parsed && parsed.isValid() ? parsed.number : null;
}

/** "+17867981255" -> its national part, formatted ("(786) 798-1255"), for an edit form. */
export function nationalPart(value: string | null | undefined, country: string): string {
  if (!value) return "";
  const parsed = parsePhoneNumberFromString(value, country as CountryCode);
  return parsed ? parsed.formatNational() : value;
}
