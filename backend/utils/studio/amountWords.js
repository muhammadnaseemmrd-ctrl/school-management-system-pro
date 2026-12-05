// An amount written out in words, in English and in Urdu.
//
// Every challan and receipt a Pakistani school prints carries the amount in words as well as in
// figures, because the figures can be altered with a pen and the words cannot be altered
// convincingly. So this is not decoration: it is the part of the document a bank clerk reads when
// the two disagree.
//
// The scale is the South Asian one — thousand, lakh, crore — not the short scale. Writing
// "one hundred eighty-five thousand" on a challan for Rs 185,000 is not wrong arithmetic, but it
// is not what anybody here reads, and a clerk comparing it against ۱,۸۵,۰۰۰ has to stop and think.
// Grouping follows the same convention: 1,85,000, not 185,000.

const ONES_EN = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS_EN = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

// Urdu has a distinct word for each number to a hundred, so there is no way to build them from
// parts. This is the list; anything shorter produces something no reader recognises.
const ONES_UR = ['', 'ایک', 'دو', 'تین', 'چار', 'پانچ', 'چھ', 'سات', 'آٹھ', 'نو',
  'دس', 'گیارہ', 'بارہ', 'تیرہ', 'چودہ', 'پندرہ', 'سولہ', 'سترہ', 'اٹھارہ', 'انیس',
  'بیس', 'اکیس', 'بائیس', 'تیئس', 'چوبیس', 'پچیس', 'چھببیس', 'ستائیس', 'اٹھائیس', 'انتیس',
  'تیس', 'اکتیس', 'بتیس', 'تینتیس', 'چونتیس', 'پینتیس', 'چھتیس', 'سینتیس', 'اڑتیس', 'انتالیس',
  'چالیس', 'اکتالیس', 'بیالیس', 'تینتالیس', 'چوالیس', 'پینتالیس', 'چھیالیس', 'سینتالیس', 'اڑتالیس', 'انچاس',
  'پچاس', 'اکاون', 'باون', 'تریپن', 'چوون', 'پچپن', 'چھپن', 'ستاون', 'اٹھاون', 'انسٹھ',
  'ساٹھ', 'اکسٹھ', 'باسٹھ', 'تریسٹھ', 'چونسٹھ', 'پینسٹھ', 'چھیاسٹھ', 'سڑسٹھ', 'اڑسٹھ', 'انہتر',
  'ستر', 'اکہتر', 'بہتر', 'تہتر', 'چوہتر', 'پچہتر', 'چھہتر', 'ستہتر', 'اٹھہتر', 'اناسی',
  'اسی', 'اکیاسی', 'بیاسی', 'تراسی', 'چوراسی', 'پچاسی', 'چھیاسی', 'ستاسی', 'اٹھاسی', 'نواسی',
  'نوے', 'اکانوے', 'بانوے', 'ترانوے', 'چورانوے', 'پچانوے', 'چھیانوے', 'ستانوے', 'اٹھانوے', 'نانوے'];

const under100En = (n) => (n < 20 ? ONES_EN[n] : `${TENS_EN[Math.floor(n / 10)]}${n % 10 ? `-${ONES_EN[n % 10]}` : ''}`);

const under1000En = (n) => {
  if (n < 100) return under100En(n);
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return `${ONES_EN[h]} hundred${rest ? ` ${under100En(rest)}` : ''}`;
};

const under1000Ur = (n) => {
  if (n < 100) return ONES_UR[n];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return `${ONES_UR[h]} سو${rest ? ` ${ONES_UR[rest]}` : ''}`;
};

// Split into the South Asian groups: crore, lakh, thousand, hundreds.
const groups = (n) => ({
  crore: Math.floor(n / 10000000),
  lakh: Math.floor((n % 10000000) / 100000),
  thousand: Math.floor((n % 100000) / 1000),
  rest: n % 1000,
});

const wholeEn = (n) => {
  if (n === 0) return 'zero';
  const g = groups(n);
  const parts = [];
  if (g.crore) parts.push(`${under1000En(g.crore)} crore`);
  if (g.lakh) parts.push(`${under1000En(g.lakh)} lakh`);
  if (g.thousand) parts.push(`${under1000En(g.thousand)} thousand`);
  if (g.rest) parts.push(under1000En(g.rest));
  return parts.join(' ');
};

const wholeUr = (n) => {
  if (n === 0) return 'صفر';
  const g = groups(n);
  const parts = [];
  if (g.crore) parts.push(`${under1000Ur(g.crore)} کروڑ`);
  if (g.lakh) parts.push(`${under1000Ur(g.lakh)} لاکھ`);
  if (g.thousand) parts.push(`${under1000Ur(g.thousand)} ہزار`);
  if (g.rest) parts.push(under1000Ur(g.rest));
  return parts.join(' ');
};

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// Grouped the way it is read here: 1,85,000 rather than 185,000.
const groupDigits = (n) => {
  const s = String(Math.floor(Math.abs(n)));
  if (s.length <= 3) return s;
  const head = s.slice(0, -3);
  const tail = s.slice(-3);
  return `${head.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${tail}`;
};

// `paise` is kept because a fee is occasionally set with them, and silently dropping a part of an
// amount on the one document that exists to be unambiguous would be the wrong kind of tidy.
const inWords = (amount, { currency = 'Rupees', currencyUr = 'روپے' } = {}) => {
  const value = Number(amount);
  if (!Number.isFinite(value)) return { en: '', ur: '', figures: '' };
  const negative = value < 0;
  const abs = Math.abs(value);
  const rupees = Math.floor(abs);
  const paise = Math.round((abs - rupees) * 100);

  let en = `${currency} ${wholeEn(rupees)}`;
  let ur = `${currencyUr} ${wholeUr(rupees)}`;
  if (paise) {
    en += ` and ${wholeEn(paise)} paisa`;
    ur += ` اور ${wholeUr(paise)} پیسے`;
  }
  en += ' only';
  ur += ' فقط';
  if (negative) { en = `Minus ${en}`; ur = `منفی ${ur}`; }

  return {
    en: cap(en),
    ur,
    figures: `${negative ? '-' : ''}${groupDigits(rupees)}${paise ? `.${String(paise).padStart(2, '0')}` : ''}`,
  };
};

module.exports = { inWords, wholeEn, wholeUr, groupDigits };
