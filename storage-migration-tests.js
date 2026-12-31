const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const src = fs.readFileSync(__dirname + '/source/i18n.js', 'utf8');
const start = src.indexOf('  async function hydrateAppData() {');
const end = src.indexOf('\n\n  let currentDate', start);
assert(start >= 0 && end > start, 'hydrateAppData source found');
const hydrate = src.slice(start, end);

async function runCase({db = {}, local = {}, dbOpen = true, dbReadError = false} = {}) {
  const writes = {};
  const ctx = {
    settings: {}, entries: {}, dailyExpenses: {}, monthExtras: {},
    fxRatesInGel: {EUR: 1}, fxLastSync: null,
    DEFAULT_SETTINGS: {
      baseRate: 10, overMult: 1.5, nightMult: 1.2, monthlyGoal: 160,
      tax20Pct: 20, tax2Pct: 2, dailyNorm: 8, tplRate: 10, tplBreak: 30,
      tax20: false, tax2: false, expenseCategories: ['კვება','ყავა','ბილეთი'],
      expNameSlot0: '', expNameSlot1: '', expNameSlot2: '', currency: '€'
    },
    DATA_SCHEMA_VERSION: 10,
    storageReadOnly: false, storageReadOnlyReason: '',
    openAppDb: async () => { if (!dbOpen) throw Error('IDB unavailable'); return {}; },
    dbGet: async key => { if (dbReadError) throw Error('IDB read failed'); return db[key]; },
    dbSet: async (key, value) => { writes[key] = structuredClone(value); },
    localStorage: {
      getItem(key) { return Object.prototype.hasOwnProperty.call(local,key) ? JSON.stringify(local[key]) : null; }
    },
    getEntryMinutes: () => 0, minutesToHhMmNum: () => 0,
    persistAppData: async () => true,
    navigator: {storage: {}}, console: {warn(){}, info(){}}
  };
  vm.createContext(ctx);
  vm.runInContext(hydrate, ctx);
  await ctx.hydrateAppData();
  return {ctx, writes};
}
(async () => {
  // Existing user values from v1.5.18, which has no zeroDefaultsVersion marker, survive.
  const oldSettings = {baseRate: 17.5, overMult: 2, nightMult: 1.4, monthlyGoal: 180,
    tax20Pct: 19, tax2Pct: 3, dailyNorm: 7.5, tplRate: 18, tplBreak: 45,
    tax20: true, tax2: true, expenseCategories: ['საკვები','ტრანსპორტი'],
    expNameSlot0: 'საკვები', expNameSlot1: 'ყავა', expNameSlot2: 'ბილეთი'};
  const migrated = await runCase({db: {wc_settings_v6: oldSettings}});
  for (const [k,v] of Object.entries(oldSettings)) assert.deepStrictEqual(migrated.ctx.settings[k], v, `preserve setting ${k}`);
  assert.equal(migrated.ctx.settings.zeroDefaultsVersion, 1);

  // A stale localStorage mirror must not resurrect a date deleted from IndexedDB.
  const currentDbEntries = {'2026-12-30': {hours: 8}};
  const staleLocalEntries = {'2026-12-29': {hours: 7}, '2026-12-30': {hours: 8}};
  const noResurrection = await runCase({db: {wc_entries_v6: currentDbEntries}, local: {wc_entries_v6: staleLocalEntries}});
  assert.deepStrictEqual(Object.keys(noResurrection.ctx.entries), ['2026-12-30']);

  // When the IndexedDB record is genuinely absent, a valid localStorage copy remains a fallback.
  const fallback = await runCase({db: {}, local: {wc_entries_v6: staleLocalEntries}});
  assert.deepStrictEqual(Object.keys(fallback.ctx.entries).sort(), ['2026-12-29','2026-12-30']);
  assert.deepStrictEqual(Object.keys(fallback.writes.wc_entries_v6).sort(), ['2026-12-29','2026-12-30']);

  // If IndexedDB read fails, a local copy may be displayed as recovery data,
  // but must not be written back over the unreadable canonical database.
  const guarded = await runCase({dbReadError: true, local: {
    wc_settings_v6: oldSettings, wc_entries_v6: staleLocalEntries
  }});
  assert.equal(guarded.ctx.storageReadOnly, true);
  assert.deepStrictEqual(Object.keys(guarded.writes), []);

  // A fresh install with neither store populated remains a normal empty install.
  const fresh = await runCase();
  assert.deepStrictEqual(Object.keys(fresh.ctx.entries), []);
  assert.equal(fresh.ctx.storageReadOnly, false);
  console.log('STORAGE_MIGRATION_TESTS: 5/5 PASS');
})().catch(err => { console.error(err); process.exit(1); });
