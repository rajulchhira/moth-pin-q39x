/**
 * India mobile helpers for checkout / enroll.
 * Accept 10-digit national numbers (optional +91 / 91 / 0 / spaces) and
 * normalize to +91XXXXXXXXXX. Prefer a better existing value over a worse one.
 */

export function digitsOnly(raw) {
  return String(raw || "").replace(/\D/g, "");
}

/**
 * @returns {{ ok: true, e164: string, national: string } | { ok: false, error: string, code: string }}
 */
export function normalizeIndiaMobile(raw) {
  let digits = digitsOnly(raw);
  if (!digits) {
    return { ok: false, code: "phone_required", error: "Mobile number is required." };
  }
  // Strip trunk 0 or country 91 when present.
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  else if (digits.length > 10 && digits.startsWith("91") && digits.length === 13) {
    // rare +91 0XXXXXXXXXX
    digits = digits.replace(/^910/, "");
  }
  if (digits.length !== 10) {
    return {
      ok: false,
      code: "phone_invalid",
      error: "Enter a valid 10-digit Indian mobile number."
    };
  }
  if (!/^[6-9]\d{9}$/.test(digits)) {
    return {
      ok: false,
      code: "phone_invalid",
      error: "Enter a valid Indian mobile number starting with 6–9."
    };
  }
  return { ok: true, national: digits, e164: "+91" + digits };
}

/** 0 empty · 1 partial digits · 2 10+ digits but not normalized · 3 valid +91XXXXXXXXXX */
export function phoneQuality(raw) {
  const s = String(raw || "").trim();
  if (!s) return 0;
  const n = normalizeIndiaMobile(s);
  if (n.ok) return 3;
  const d = digitsOnly(s);
  if (d.length >= 10) return 2;
  if (d.length > 0) return 1;
  return 0;
}

/**
 * Never replace a good phone with a worse one.
 * When qualities are equal and the incoming value normalizes cleanly, prefer E.164.
 */
export function preferPhone(existing, incoming) {
  const a = String(existing || "").trim();
  const b = String(incoming || "").trim();
  if (!b) return a;
  if (!a) {
    const nb = normalizeIndiaMobile(b);
    return nb.ok ? nb.e164 : b;
  }
  const qa = phoneQuality(a);
  const qb = phoneQuality(b);
  if (qb > qa) {
    const nb = normalizeIndiaMobile(b);
    return nb.ok ? nb.e164 : b;
  }
  if (qb === qa) {
    const na = normalizeIndiaMobile(a);
    const nb = normalizeIndiaMobile(b);
    if (nb.ok && !na.ok) return nb.e164;
    if (na.ok) return na.e164;
  }
  const na = normalizeIndiaMobile(a);
  return na.ok ? na.e164 : a;
}

export function requireIndiaMobile(raw) {
  const n = normalizeIndiaMobile(raw);
  if (!n.ok) return n;
  return { ok: true, phone: n.e164, national: n.national };
}
