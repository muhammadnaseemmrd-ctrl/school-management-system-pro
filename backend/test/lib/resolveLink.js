// The real frontend resolver and route registry, run inside the test rather than copied.
//
// Copying them would mean the test agrees with a copy of the rule instead of the rule. Both files
// are plain modules with no runtime dependency beyond window.location.origin, so they are loaded as
// text, stripped of their module keywords and evaluated together against a stub origin.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC_DIR = path.join(__dirname, '..', '..', '..', 'frontend', 'src');
const ROUTES = path.join(SRC_DIR, 'app', 'routes.js');
const LINK = path.join(SRC_DIR, 'utils', 'notificationLink.js');
const ORIGIN = 'https://school.test';

const strip = (p) => fs.readFileSync(p, 'utf8')
  .replace(/^export\s+default\s+\w+;?\s*$/gm, '')
  .replace(/^import[^;]*;\s*$/gm, '')          // the registry is already in scope below
  .replace(/^export\s+/gm, '');

const ctx = { window: { location: { origin: ORIGIN } }, URL, console };
vm.createContext(ctx);
vm.runInContext(`${strip(ROUTES)}\n${strip(LINK)}\n
  this.__resolve = resolveNotificationLink;
  this.__canonicalise = canonicalise;
  this.__routes = ROUTES;
  this.__legacy = LEGACY_TO_CANONICAL;
  this.__mayOpen = mayOpen;
  this.__screenFor = screenFor;
  this.__routeFor = routeFor;
  this.__trail = trail;
`, ctx);

module.exports = {
  resolve: ctx.__resolve,
  canonicalise: ctx.__canonicalise,
  routes: ctx.__routes,
  legacyToCanonical: ctx.__legacy,
  mayOpen: ctx.__mayOpen,
  screenFor: ctx.__screenFor,
  routeFor: ctx.__routeFor,
  trail: ctx.__trail,
  ORIGIN,
};
