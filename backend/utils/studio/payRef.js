// A reference a person can read down a phone line, with a check digit.
//
// Every challan here carries a QR code and a barcode, which is fine until the scanner at the bank
// counter does not work — and then a parent is standing at a window with a document nobody can
// process. So the same information gets a short typed form, and the check digit means a clerk who
// mishears a figure is told so at the point of entry rather than three days later when nobody can
// match the payment to an invoice.
//
// Damm's algorithm, not Luhn: it catches every single-digit error and every transposition of
// adjacent digits, which are the two mistakes somebody copying by ear actually makes.

// The quasigroup table Damm's method uses. Any totally anti-symmetric table works; this is the
// standard one.
const TABLE = [
  [0, 3, 1, 7, 5, 9, 8, 6, 4, 2],
  [7, 0, 9, 2, 1, 5, 4, 8, 6, 3],
  [4, 2, 0, 6, 8, 7, 1, 3, 5, 9],
  [1, 7, 5, 0, 9, 8, 3, 4, 2, 6],
  [6, 1, 2, 3, 0, 4, 5, 9, 7, 8],
  [3, 6, 7, 4, 2, 0, 9, 5, 8, 1],
  [5, 8, 6, 9, 7, 2, 0, 1, 3, 4],
  [8, 9, 4, 5, 3, 6, 2, 0, 1, 7],
  [9, 4, 3, 8, 6, 1, 7, 2, 0, 5],
  [2, 5, 8, 1, 4, 3, 6, 7, 9, 0],
];

// Only the digits matter to the check, so letters and separators are ignored. That way
// "DEMO01-INV-000912" and "demo01 inv 000912" check the same, which is what somebody reading it
// aloud will produce.
const digitsOf = (s) => String(s || '').replace(/\D/g, '');

const checkDigit = (s) => {
  let interim = 0;
  for (const ch of digitsOf(s)) interim = TABLE[interim][Number(ch)];
  return interim;
};

// The reference as it is printed: school code, document number, check digit.
const make = (schoolCode, number) => {
  const body = `${String(schoolCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '')}-${String(number || '').toUpperCase().replace(/[^A-Z0-9-]/g, '')}`;
  return `${body}-${checkDigit(body)}`;
};

// Whether a typed reference is self-consistent. Returns a reason rather than a boolean, so the
// window clerk is told what is wrong instead of being shown a red border.
const verify = (typed) => {
  const raw = String(typed || '').trim().toUpperCase();
  if (!raw) return { ok: false, why: 'Nothing was entered.' };
  const m = raw.match(/^(.*)-(\d)$/);
  if (!m) return { ok: false, why: 'A reference ends with a single check digit after a dash.' };
  const [, body, given] = m;
  if (!digitsOf(body)) return { ok: false, why: 'A reference has digits in it.' };
  if (checkDigit(body) !== Number(given)) {
    return { ok: false, why: 'That reference does not check out. One of the figures is probably wrong — read it back.' };
  }
  return { ok: true, why: '', reference: `${body}-${given}` };
};

module.exports = { make, verify, checkDigit };
