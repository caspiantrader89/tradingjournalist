/* Test end-to-end: carica index.html + auth.js + app.js in jsdom con un Firebase finto
   e simula le azioni dell'utente.  Richiede:  npm i jsdom   (solo per i test)
   Esegui:  node tests/e2e.test.js */
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

let pass = 0, fail = 0;
const ok = (label, cond, extra) => { if (cond) pass++; else { fail++; console.log('FAIL', label, extra !== undefined ? '→ ' + JSON.stringify(extra) : ''); } };
const tick = (ms = 20) => new Promise(r => setTimeout(r, ms));

const html = read('index.html').replace(/<script[^>]*\bsrc=[^>]*><\/script>/g, '');
const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'https://tradejournalist.pro/', pretendToBeVisual: true });
const w = dom.window;
w.matchMedia = w.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
w.ResizeObserver = w.ResizeObserver || class { observe() {} disconnect() {} unobserve() {} };
w.HTMLCanvasElement.prototype.getContext = () => null;
w.confirm = () => true; w.alert = () => {}; w.prompt = () => 'X';
w.scrollTo = () => {};

/* ---- Firebase finto ---- */
const store = {};                      // "coll/id" -> data
const uid = 'u1';
const snap = key => ({ exists: key in store, data: () => JSON.parse(JSON.stringify(store[key])) });
let authCb = null;
const user = { uid, email: 't@t.it', emailVerified: true, getIdToken: async () => 'tok', reload: async () => {} };
w.firebase = {
  initializeApp() {},
  auth: Object.assign(() => ({ onAuthStateChanged(cb) { authCb = cb; }, setPersistence: async () => {}, currentUser: user, signOut: async () => {} }),
    { Auth: { Persistence: { LOCAL: 'local', SESSION: 'session' } } }),
  firestore: Object.assign(() => ({
    collection: c => ({ doc: id => ({ _k: c + '/' + id, get: async () => snap(c + '/' + id), set: async d => { store[c + '/' + id] = d; }, delete: async () => { delete store[c + '/' + id]; } }) }),
    runTransaction: async fn => fn({ get: async ref => snap(ref._k), set: (ref, d) => { store[ref._k] = JSON.parse(JSON.stringify(d)); } }),
  }), { FieldValue: { serverTimestamp: () => 'TS' } }),
};

/* ---- diario di partenza ---- */
const state = {
  settings: { initialCapital: 10000, currency: 'EUR', beThreshold: 0 },
  instruments: [{ id: 'i1', name: 'EURUSD', category: 'Forex', currency: 'EUR', pipSize: 0.0001, pipValue: 10, contractSize: 100000 }],
  trades: [
    { id: 't1', status: 'CLOSED', direction: 'BUY', instrument: 'EURUSD', lots: 1, entryPrice: 1.1, exitPrice: 1.101, slPrice: 1.099, profit: 100,
      openDate: '2026-11-02T09:00:00.000Z', closeDate: '2026-11-02T11:00:00.000Z', strategy: 'Breakout', checklist: { 0: true }, link1: '', link2: '', flag: '' },
  ],
  movements: [],
  strategies: [{ id: 's1', name: 'Breakout', checklist: ['trend', 'volume', 'sl', 'rr', 'news'] }],
  csvMappings: {},
};
store['journals/' + uid] = { currentAccountId: 'acc_1', accounts: { acc_1: { name: 'Conto', state } }, rev: 1 };

const errors = [];
w.addEventListener('error', e => errors.push(e.message));
for (const f of ['firebase-config.js', 'auth.js', 'app.js', 'share-card.js', 'mobile-nav.js']) {
  // le dichiarazioni const/let di un file devono restare visibili agli altri, come in un browser
  try { new vm.Script(read(f), { filename: f }).runInContext(dom.getInternalVMContext()); } catch (e) { errors.push(f + ': ' + e.message); }
}
const E = s => new vm.Script(s).runInContext(dom.getInternalVMContext());
const $ = id => w.document.getElementById(id);
const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
const setVal = (id, v) => { $(id).value = v; fire($(id), 'input'); fire($(id), 'change'); };

(async () => {
  if (errors.length) console.log('ERRORI DI CARICAMENTO:', errors);
  await authCb(user); await tick(100);
  ok('app caricata, nessun errore all\'avvio', errors.length === 0, errors);
  ok('trade caricato', E('STATE.trades.length') === 1);
  ok('checklist media corretta nelle statistiche (1/5 = 20%)', Math.round(E("checklistCompletionPct(STATE.trades[0])")) === 20);

  /* 1) modifica trade: il profitto va ricalcolato */
  w.editTrade('t1'); await tick();
  ok('form precompilato col profitto 100', $('f-profit').value === '100', $('f-profit').value);
  setVal('f-exit', '1.105');                       // 50 pip * 10 * 1 lotto = 500
  fire($('trade-form'), 'submit'); await tick(50);
  ok('profitto ricalcolato dopo modifica prezzo', E('STATE.trades[0].profit') === 500, E('STATE.trades[0].profit'));
  ok('salvato su Firestore', store['journals/' + uid].accounts.acc_1.state.trades[0].profit === 500);

  /* 2) profitto scritto a mano: non va sovrascritto */
  w.editTrade('t1'); await tick();
  setVal('f-exit', '1.102'); setVal('f-profit', '77');
  fire($('trade-form'), 'submit'); await tick(50);
  ok('profitto manuale rispettato', E('STATE.trades[0].profit') === 77, E('STATE.trades[0].profit'));

  /* 3) modifica senza toccare prezzi: nessun ricalcolo */
  w.editTrade('t1'); await tick();
  setVal('f-notes', 'solo note');
  fire($('trade-form'), 'submit'); await tick(50);
  ok('profitto invariato se i prezzi non cambiano', E('STATE.trades[0].profit') === 77);

  /* 4) rinomina strategia: il trade la segue e la checklist si rimappa per testo */
  const sid = 's1';
  w.editStrategy(sid); await tick();
  const checks = Array.from(w.document.querySelectorAll('.modal-s-check'));
  checks[0].value = 'nuovo punto';                     // il vecchio "trend" sparisce, gli altri slittano di una posizione
  checks[1].value = 'trend';
  $('modal-s-name').value = 'Breakout v2';
  $('confirm-save-strategy').onclick(); await tick(50);
  ok('trade segue la strategia rinominata', E('STATE.trades[0].strategy') === 'Breakout v2', E('STATE.trades[0].strategy'));
  ok('spunta "trend" seguita nella nuova posizione', JSON.stringify(E('STATE.trades[0].checklist')) === '{"1":true}', E('STATE.trades[0].checklist'));
  ok('una sola riga in performance per strategia', E('perStrategyStats().length') === 1);

  /* 5) due strategie con lo stesso nome non ammesse */
  w.document.getElementById('btn-add-strategy').click(); await tick();
  $('modal-s-name').value = 'breakout V2';
  $('confirm-save-strategy').onclick(); await tick(30);
  ok('nome duplicato rifiutato', E('STATE.strategies.length') === 1);
  w.closeModal();

  /* 6) cambio strategia nel form: le spunte non passano alla nuova */
  E("STATE.strategies.push({id:'s2', name:'Altra', checklist:['x','y']})");
  w.editTrade('t1'); await tick();
  const cb0 = w.document.querySelector('.f-checklist-cb[data-idx="1"]');
  ok('spunta presente per la strategia originale', cb0 && cb0.checked);
  setVal('f-strategy', 'Altra'); await tick();
  ok('spunte azzerate cambiando strategia', E('JSON.stringify(currentChecklistState)') === '{}', E('JSON.stringify(currentChecklistState)'));
  w.resetTradeForm();

  /* 7) modifica di un trade che non esiste più */
  E("editingTradeId='fantasma'");
  setVal('f-instrument', 'EURUSD'); setVal('f-open-date', '2026-11-01T10:00'); setVal('f-close-date', '2026-11-01T12:00');
  fire($('trade-form'), 'submit'); await tick(30);
  ok('nessuna chiave "-1" creata in trades', !('-1' in E('STATE.trades')));
  w.resetTradeForm();

  /* 8) import CSV con date numeriche, strumento minuscolo e numeri sporchi */
  E(`csvHeaders=['Symbol','Type','Open','Close','Lots','Entry','Exit','Profit'];
     csvRows=[
       ['eurusd','buy','2026-11-03 10:00','2026-11-03 12:00','1','1.1000','1.1020','200'],
       ['eurusd','sell','45678','45678','1','1.1','1.099','abc'],
       ['xyzabc','buy','2026-11-04 10:00','2026-11-04 12:00','1','10','11','5']];`);
  w.document.getElementById('csv-map-area').style.display = 'block';
  E(`document.getElementById('csv-map-area').innerHTML='';
     const sel=(k)=>{const s=document.createElement('select');s.className='csv-map-select';s.innerHTML='<option value="'+k+'" selected>'+k+'</option>';return s;};
     ['instrument','direction','openDate','closeDate','lots','entryPrice','exitPrice','profit'].forEach(k=>document.getElementById('csv-map-area').appendChild(sel(k)));`);
  await E("runCsvImport('append')"); await tick(50);
  const tr = E('STATE.trades.filter(t=>t.source==="import")');
  ok('import: strumento ricondotto a EURUSD', tr.some(t => t.instrument === 'EURUSD'), tr.map(t => t.instrument));
  const bad = tr.find(t => t.direction === 'SELL');
  ok('import: "45678" non diventa una data', bad && !bad.openDate && !bad.closeDate, bad);
  ok('import: profitto "abc" ignorato e ricalcolato dai prezzi (≈100)', bad && Math.round(bad.profit) === 100, bad && bad.profit);
  ok('import: nessuna data oltre il 2100', tr.every(t => !t.closeDate || new Date(t.closeDate).getFullYear() < 2100));

  ok('nessun errore JS durante tutto il test', errors.length === 0, errors);
  console.log(`\n${pass} ok, ${fail} falliti`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('ERRORE TEST', e); process.exit(2); });
