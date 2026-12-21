// Mirror of the database function normalize_phone(). The database is the final authority.
export function normalizePhone(p: string): string | null {
  let x = p.replace(/\D/g, "");
  if (x.length === 12 && x.startsWith("91")) x = x.slice(2);
  else if (x.length === 11 && x.startsWith("0")) x = x.slice(1);
  return /^[6-9][0-9]{9}$/.test(x) ? x : null;
}
