// Database driver adapter: node-postgres (production: Neon / Vercel Postgres) or PGlite (in-process Postgres for
// local development and tests, no installation required).
//
// It also carries the transactional core (M01.5). Until now every write went straight to the pool,
// so `await journal.save(); await line.save();` could leave the journal written and its line not —
// a debit without a credit, in a module whose whole point is that those balance. The driver always
// had BEGIN/COMMIT; what was missing was a way for ordinary model code to join one.
//
// `withTransaction(fn)` opens a transaction and runs fn inside an AsyncLocalStorage scope. Every
// query issued anywhere inside that scope — by any model, any controller, any depth down — is sent
// on the transaction's own connection instead of the pool. So existing code becomes atomic by being
// wrapped, with no change to the model layer and none to the 94 controllers.
const { AsyncLocalStorage } = require('node:async_hooks');

const txScope = new AsyncLocalStorage();
let impl = null;
let info = { host: 'none', driver: 'none' };

const normalize = (r) => ({
  rows: (r.rows || []).map((row) => {
    for (const k of Object.keys(row)) if (row[k] instanceof Uint8Array && !Buffer.isBuffer(row[k])) row[k] = Buffer.from(row[k]);
    return row;
  }),
  rowCount: r.rowCount !== undefined ? r.rowCount : (r.affectedRows !== undefined ? r.affectedRows : (r.rows || []).length),
});

async function connectPg(url) {
  const { Pool } = require('pg');
  const u = new URL(url);
  const pool = new Pool({
    connectionString: url,
    max: Number(process.env.PG_POOL_MAX || 4),
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 20000,
    ssl: /localhost|127\.0\.0\.1/.test(u.hostname) || u.searchParams.get('sslmode') === 'disable' ? undefined : { rejectUnauthorized: false },
  });
  pool.on('error', (e) => console.error('pg pool error:', e.message));
  // A sleeping Neon compute can take several seconds to wake: retry the first query instead of failing the cold start.
  for (let attempt = 1; ; attempt++) {
    try { await pool.query('select 1'); break; } catch (e) {
      if (attempt >= 3) throw e;
      console.warn(`Database not ready (attempt ${attempt}): ${e.message}`);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  info = { host: u.hostname, driver: 'pg' };
  return {
    query: async (text, params) => normalize(await pool.query(text, params)),
    tx: async (fn) => {
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const r = await fn(async (text, params) => normalize(await c.query(text, params)));
        await c.query('COMMIT');
        return r;
      } catch (e) {
        try { await c.query('ROLLBACK'); } catch { /* ignore */ }
        throw e;
      } finally { c.release(); }
    },
    close: () => pool.end(),
  };
}

async function connectLite(dir) {
  const { PGlite } = require('@electric-sql/pglite');
  const db = new PGlite(dir || undefined);
  await db.waitReady;
  info = { host: dir ? `pglite:${dir}` : 'pglite:memory', driver: 'pglite' };
  return {
    query: async (text, params) => normalize(await db.query(text, params)),
    tx: (fn) => db.transaction(async (tx) => fn(async (text, params) => normalize(await tx.query(text, params)))),
    close: () => db.close(),
  };
}

async function connect(uri) {
  if (impl) return impl;
  const url = uri || process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL;
  if (url && /^postgres(ql)?:\/\//i.test(url)) impl = await connectPg(url);
  else if (url && url.startsWith('pglite:')) impl = await connectLite(url.slice(7) === 'memory' ? null : url.slice(7));
  else if (process.env.PGLITE_DIR) impl = await connectLite(process.env.PGLITE_DIR);
  else throw new Error('No database configured. Set DATABASE_URL (Postgres connection string) or PGLITE_DIR for a local file database.');
  return impl;
}

// Inside a transaction this hands back the same driver with its query redirected onto the
// transaction's connection, so callers never have to know which they are in.
const get = () => {
  if (!impl) throw new Error('Database is not connected yet');
  const active = txScope.getStore();
  if (!active) return impl;
  // Inside a transaction the model layer's own tx() must join it rather than reach for a second
  // connection: on a single-connection driver that is a deadlock, and on a pooled one it would
  // commit part of the work early.
  return { ...impl, query: active.query, tx: (fn) => fn(active.query), inTransaction: true };
};

/**
 * Run fn with every query inside it in one transaction. Nesting joins the transaction already
 * open rather than starting a second one, because a nested BEGIN would silently commit early.
 *
 * Throwing anywhere inside rolls the whole thing back. That is the contract the finance module
 * needs: a journal and its lines are written together or not at all.
 */
const withTransaction = async (fn) => {
  if (!impl) throw new Error('Database is not connected yet');
  const active = txScope.getStore();
  if (active) return fn();                       // already inside one: join it
  return impl.tx(async (query) => txScope.run({ query }, () => fn()));
};

/** True while the caller is inside withTransaction. */
const inTransaction = () => !!txScope.getStore();
const close = async () => { if (impl) { const i = impl; impl = null; await i.close(); } };

module.exports = { connect, get, close, withTransaction, inTransaction, info: () => info, isConnected: () => !!impl };
