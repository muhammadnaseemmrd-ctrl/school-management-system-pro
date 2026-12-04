// The real frontend resolver, run inside the test rather than copied.
//
// Copying it would mean the test agrees with a copy of the rule instead of the rule. The file is a
// single pure function with one dependency on window.location.origin, so it is loaded as text,
// stripped of its export keyword and evaluated against a stub origin.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.join(__dirname, '..', '..', '..', 'frontend', 'src', 'utils', 'notificationLink.js');
const ORIGIN = 'https://school.test';

const code = fs.readFileSync(SRC, 'utf8').replace(/^export\s+/gm, '');
const ctx = { window: { location: { origin: ORIGIN } }, URL, console };
vm.createContext(ctx);
vm.runInContext(`${code};\nthis.__resolve = resolveNotificationLink;`, ctx);

module.exports = { resolve: ctx.__resolve, ORIGIN };
