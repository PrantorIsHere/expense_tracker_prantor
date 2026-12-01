const low = require('lowdb');
const { AsyncLocalStorage } = require('node:async_hooks');
const Memory = require('lowdb/adapters/Memory');

const connectionString = process.env.POSTGRES_URL || process.env.DATABASE_URL;
const usePostgres = Boolean(connectionString);
const context = new AsyncLocalStorage();
let localDb;
let pool;

if (usePostgres) {
  const { Pool } = require('pg');
  const url = new URL(connectionString);
  const isSupabase = url.hostname.endsWith('.supabase.com') || url.hostname.endsWith('.supabase.co');
  let ssl;
  if (isSupabase) {
    // Official CA from the project's Database Settings download link:
    // https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt
    const supabaseCa = `-----BEGIN CERTIFICATE-----
MIIDxDCCAqygAwIBAgIUbLxMod62P2ktCiAkxnKJwtE9VPYwDQYJKoZIhvcNAQEL
BQAwazELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5l
dyBDYXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJh
c2UgUm9vdCAyMDIxIENBMB4XDTIxMDQyODEwNTY1M1oXDTMxMDQyNjEwNTY1M1ow
azELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5ldyBD
YXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJhc2Ug
Um9vdCAyMDIxIENBMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqQXW
QyHOB+qR2GJobCq/CBmQ40G0oDmCC3mzVnn8sv4XNeWtE5XcEL0uVih7Jo4Dkx1Q
DmGHBH1zDfgs2qXiLb6xpw/CKQPypZW1JssOTMIfQppNQ87K75Ya0p25Y3ePS2t2
GtvHxNjUV6kjOZjEn2yWEcBdpOVCUYBVFBNMB4YBHkNRDa/+S4uywAoaTWnCJLUi
cvTlHmMw6xSQQn1UfRQHk50DMCEJ7Cy1RxrZJrkXXRP3LqQL2ijJ6F4yMfh+Gyb4
O4XajoVj/+R4GwywKYrrS8PrSNtwxr5StlQO8zIQUSMiq26wM8mgELFlS/32Uclt
NaQ1xBRizkzpZct9DwIDAQABo2AwXjALBgNVHQ8EBAMCAQYwHQYDVR0OBBYEFKjX
uXY32CztkhImng4yJNUtaUYsMB8GA1UdIwQYMBaAFKjXuXY32CztkhImng4yJNUt
aUYsMA8GA1UdEwEB/wQFMAMBAf8wDQYJKoZIhvcNAQELBQADggEBAB8spzNn+4VU
tVxbdMaX+39Z50sc7uATmus16jmmHjhIHz+l/9GlJ5KqAMOx26mPZgfzG7oneL2b
VW+WgYUkTT3XEPFWnTp2RJwQao8/tYPXWEJDc0WVQHrpmnWOFKU/d3MqBgBm5y+6
jB81TU/RG2rVerPDWP+1MMcNNy0491CTL5XQZ7JfDJJ9CCmXSdtTl4uUQnSuv/Qx
Cea13BX2ZgJc7Au30vihLhub52De4P/4gonKsNHYdbWjg7OWKwNv/zitGDVDB9Y2
CMTyZKG3XEu5Ghl1LEnI3QmEKsqaCLv12BnVjbkSeZsMnevJPs1Ye6TjjJwdik5P
o/bKiIz+Fq8=
-----END CERTIFICATE-----`;
    // pg's URL SSL parameters would otherwise replace the explicit CA options.
    for (const key of ['sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat']) url.searchParams.delete(key);
    ssl = { ca: [...require('node:tls').rootCertificates, supabaseCa], rejectUnauthorized: true };
  }
  pool = new Pool({
    connectionString: isSupabase ? url.toString() : connectionString,
    ...(ssl ? { ssl } : {}),
    max: 3,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 10000,
    allowExitOnIdle: true,
  });
  pool.on('error', () => console.error('Idle database connection failed'));
} else if (process.env.VERCEL) {
  throw new Error('POSTGRES_URL or DATABASE_URL is required on Vercel');
} else {
  const FileSync = require('lowdb/adapters/FileSync');
  const path = require('path');
  const fs = require('fs');
  
  // Ensure db directory exists
  const dbDir = path.join(__dirname, '..', 'db');
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  
  const dbPath = path.join(dbDir, 'data.json');
  const exampleDbPath = path.join(dbDir, 'data.example.json');
  
  // If personal data.json doesn't exist yet (e.g. fresh clone), seed it from data.example.json
  if (!fs.existsSync(dbPath) && fs.existsSync(exampleDbPath)) {
    try {
      fs.copyFileSync(exampleDbPath, dbPath);
      console.log('Initialized new personal database from data.example.json');
    } catch (err) {
      console.warn('Could not copy data.example.json, falling back to defaults:', err.message);
    }
  }
  
  const adapter = new FileSync(dbPath);
  const db = low(adapter);
  
  // Set defaults (only applied if the key doesn't exist yet)
  db.defaults({
    users: [],
    transactions: [],
    categories: [
      { id: 'cat-1',  name: 'Food & Dining',    color: '#FF6B6B', icon: '🍔', user_id: null },
      { id: 'cat-2',  name: 'Transport',         color: '#4ECDC4', icon: '🚗', user_id: null },
      { id: 'cat-3',  name: 'Shopping',          color: '#45B7D1', icon: '🛍️', user_id: null },
      { id: 'cat-4',  name: 'Entertainment',     color: '#96CEB4', icon: '🎬', user_id: null },
      { id: 'cat-5',  name: 'Health & Medical',  color: '#FFEAA7', icon: '💊', user_id: null },
      { id: 'cat-6',  name: 'Bills & Utilities', color: '#DDA0DD', icon: '💡', user_id: null },
      { id: 'cat-7',  name: 'Salary',            color: '#90EE90', icon: '💰', user_id: null },
      { id: 'cat-8',  name: 'Business',          color: '#FFB347', icon: '💼', user_id: null },
      { id: 'cat-9',  name: 'Education',         color: '#87CEEB', icon: '📚', user_id: null },
      { id: 'cat-10', name: 'Other',             color: '#D3D3D3', icon: '📦', user_id: null },
      { id: 'cat-11', name: 'Transfer',          color: '#6366F1', icon: 'ArrowLeftRight', user_id: null },
      { id: 'cat-12', name: 'Loan',              color: '#8B5CF6', icon: 'landmark', user_id: null },
      { id: 'cat-13', name: 'Loan Repayment',    color: '#10B981', icon: 'receipt', user_id: null },
      { id: 'cat-14', name: 'Loan Forgiven / Bad Debt', color: '#EF4444', icon: 'shield-alert', user_id: null }
    ],
    // --- User settings (one row per user) ---
    settings: [],
    // --- Loans ---
    loans: [],
    // --- Goals ---
    goals: [],
    // --- Financial Users (people/contacts for tagging transactions) ---
    financial_users: [],
    // --- Accounts (Cash, Bank Accounts like MTB, BRAC Bank, Mobile Wallets) ---
    accounts: [],
    // --- Additional Info ---
    // transaction_history: named items used as quick-pick references
    transaction_history: [],
    // rent_history: monthly rent payment records
    rent_history: [],
    // gadget_warranties: warranty tracking items
    gadget_warranties: [],
    // --- Voucher counters: { user_id, date_key, counter } ---
    voucher_counters: [],
  }).write();
  
  console.log(`JSON database ready at: ${dbPath}`);
  
  localDb = db;
}

// Keep the existing route API, with an isolated in-memory view for each request.
// PostgreSQL owns the durable copy. A row lock prevents lost concurrent writes.
const database = new Proxy({}, {
  get(_target, key) {
    if (key === 'middleware') return databaseMiddleware;
    if (key === 'close') return () => pool ? pool.end() : Promise.resolve();
    const active = context.getStore() || localDb;
    if (!active) throw new Error('Database access requires request context');
    const value = active[key];
    return typeof value === 'function' ? value.bind(active) : value;
  },
});

// Only these handlers are pure reads. Accounts and settings can create a
// starter row on GET, so they use the same locked transaction as writes.
const readCollections = new Map([
  ['/auth/me', []],
  ['/transactions', ['transactions', 'categories', 'financial_users', 'accounts']],
  ['/categories', ['categories']],
  ['/financial-users', ['financial_users']],
  ['/goals', ['goals']],
  ['/loans', ['loans']],
  ['/additional-info/transactions', ['transaction_history']],
  ['/additional-info/rent', ['rent_history']],
  ['/additional-info/gadgets', ['gadget_warranties']],
]);

async function databaseMiddleware(req, res, next) {
  if (!pool) return next();
  let client;
  try {
    const collections = readCollections.get(req.path.toLowerCase().replace(/\/$/, ''));
    if ((req.method === 'GET' || req.method === 'HEAD') && collections) {
      // Column names come exclusively from the route table above. Fetch the
      // auth users and the route's collections in one committed snapshot.
      const keys = ['users', ...collections];
      const columns = keys.map(key => `data->'${key}' AS ${key}`).join(', ');
      const { rows } = await pool.query({
        text: `SELECT ${columns} FROM expense_tracker_private.app_state WHERE id = $1`,
        values: ['expense-tracker-prantor'],
        query_timeout: 15000,
      });
      if (!rows.length) throw new Error('Expense tracker database is not initialized');
      const active = low(new Memory());
      const defaults = require('../db/data.example.json');
      for (const key of keys) rows[0][key] ??= defaults[key];
      active.setState(rows[0]);
      return context.run(active, next);
    }
    client = await pool.connect();
    await client.query('BEGIN');
    await client.query("SET LOCAL statement_timeout = '15000'");
    await client.query("SET LOCAL idle_in_transaction_session_timeout = '30000'");
    const result = await client.query(
      'SELECT data FROM expense_tracker_private.app_state WHERE id = $1 FOR UPDATE',
      ['expense-tracker-prantor'],
    );
    if (!result.rows.length) throw new Error('Expense tracker database is not initialized');
    const initial = JSON.stringify(result.rows[0].data);
    const active = low(new Memory());
    active.setState(result.rows[0].data);
    active.defaults(require('../db/data.example.json')).write();
    const originalEnd = res.end;
    let ending = false;
    let released = false;
    const release = async (commit) => {
      if (released) return;
      released = true;
      try {
        const updated = JSON.stringify(active.getState());
        if (commit && updated !== initial) {
          await client.query(
            'UPDATE expense_tracker_private.app_state SET data = $1::jsonb, updated_at = now() WHERE id = $2',
            [updated, 'expense-tracker-prantor'],
          );
        }
        await client.query(commit ? 'COMMIT' : 'ROLLBACK');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    };
    // Commit before returning success to the browser. Failed handlers roll back.
    res.end = function (...args) {
      if (ending) return res;
      ending = true;
      release(res.statusCode < 400).then(
        () => originalEnd.apply(res, args),
        () => {
          console.error('Database transaction failed');
          res.end = originalEnd;
          res.removeHeader('Content-Length');
          res.removeHeader('ETag');
          res.status(503).json({ error: 'Unable to save data. Please try again.' });
        },
      );
      return res;
    };
    res.once('close', () => {
      if (!ending) release(false).catch(() => console.error('Database rollback failed'));
    });
    context.run(active, next);
  } catch (error) {
    if (client) {
      await client.query('ROLLBACK').catch(() => {});
      client.release();
    }
    console.error('Database request unavailable:', error.code || error.message);
    res.status(503).json({ error: 'Database temporarily unavailable. Please try again.' });
  }
}

module.exports = database;
