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
// The tab registry the dashboards and the resolver now share. The resolver imports it, and imports
// are stripped below, so it has to be evaluated into the same scope or the resolver loses the
// alias map and the tab lists it validates against.
const TABS = path.join(SRC_DIR, 'app', 'dashboardTabs.js');
const LINK = path.join(SRC_DIR, 'utils', 'notificationLink.js');
const ORIGIN = 'https://school.test';

const strip = (p) => fs.readFileSync(p, 'utf8')
  .replace(/^export\s+default\s+\w+;?\s*$/gm, '')
  .replace(/^import[^;]*;\s*$/gm, '')          // the registry is already in scope below
  .replace(/^export\s+/gm, '');

const ctx = { window: { location: { origin: ORIGIN } }, URL, console };
vm.createContext(ctx);
vm.runInContext(`${strip(ROUTES)}\n${strip(TABS)}\n${strip(LINK)}\n
  this.__resolve = resolveNotificationLink;
  this.__canonicalise = canonicalise;
  this.__routes = ROUTES;
  this.__legacy = LEGACY_TO_CANONICAL;
  this.__mayOpen = mayOpen;
  this.__screenFor = screenFor;
  this.__routeFor = routeFor;
  this.__trail = trail;
  this.__dashTabs = DASH_TABS;
  this.__tabAliases = TAB_ALIASES;
  this.__defaultTab = DEFAULT_TAB;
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
  dashTabs: ctx.__dashTabs,
  tabAliases: ctx.__tabAliases,
  defaultTab: ctx.__defaultTab,
  ORIGIN,
};
