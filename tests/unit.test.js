/* Test di regressione per le funzioni pure di app.js (nessuna dipendenza).
   Esegui:  node tests/unit.test.js
   Ogni bug corretto in passato ha qui un caso: se un cambiamento futuro lo
   riporta in vita, il test fallisce. */
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
function grab(name) {
  const m = src.match(new RegExp('^(async )?function ' + name + '\\b[\\s\\S]*?\\n}\\n', 'm'));
  if (!m) throw new Error('funzione non trovata: ' + name);
  return m[0];
}
const names = ['buildValidDate', 'detectDateStyle', 'parseFlexibleDate', 'detectNumberStyle', 'parseNum',
  'detectDelimiter', 'splitCsv', 'parseMovDate', 'normStrategyName', 'findStrategyByName', 'checklistCompletionPct',
  'monthlyPL', 'weekdayPL', 'closedTrades'];
const ctx = { console, STATE: { strategies: [], trades: [] } };
vm.createContext(ctx);
vm.runInContext('var NUM_STYLE=null; var DATE_STYLE=null; var STATE=null;\n' + names.map(grab).join('\n'), ctx);
let fail = 0, pass = 0;
function eq(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) pass++; else { fail++; console.log('FAIL', label, '\n   atteso', w, '\n   ottenuto', g); }
}
const date = s => { const d = ctx.parseFlexibleDate(s); return d ? [d.getFullYear(), d.getMonth() + 1, d.getDate()] : null; };

/* --- date: numeri nudi mai accettati (bug "45678" -> anno 45678) --- */
['12', '45678', '2026', '1', '0', '45000.5'].forEach(v => eq('data numerica ' + v, date(v), null));
eq('ISO', date('2026-11-30 14:05'), [2026, 11, 30]);
eq('gg/mm/aaaa', date('03/04/2026'), [2026, 4, 3]);
eq('31/02 rifiutata', date('31/02/2026'), null);
eq('testo libero', date('Nov 30 2026'), [2026, 11, 30]);
eq('anno assurdo', date('Jan 1 3000'), null);
/* --- date: stile del file --- */
eq('detectDateStyle mdy', ctx.detectDateStyle([['03/25/2026'], ['01/02/2026']]), 'mdy');
eq('detectDateStyle dmy', ctx.detectDateStyle([['25/03/2026'], ['01/02/2026']]), 'dmy');
eq('detectDateStyle ambiguo', ctx.detectDateStyle([['01/02/2026']]), null);
vm.runInContext("DATE_STYLE='mdy'", ctx);
eq('01/02 in file mdy', date('01/02/2026'), [2026, 1, 2]);
vm.runInContext("DATE_STYLE=null", ctx);

/* --- numeri --- */
const n = s => ctx.parseNum(s);
eq('1.234,56', n('1.234,56'), 1234.56);
eq('1,234.56', n('1,234.56'), 1234.56);
eq('12,5', n('12,5'), 12.5);
eq('(1.234,50)', n('(1.234,50)'), -1234.5);
eq('€ 1 234,5', n('€ 1 234,5'), 1234.5);
eq('1,234,567', n('1,234,567'), 1234567);
eq('1.234.567', n('1.234.567'), 1234567);
eq('1.5.5 NaN', Number.isNaN(n('1.5.5')), true);
eq('12abc NaN', Number.isNaN(n('12abc')), true);
eq('--5 NaN', Number.isNaN(n('--5')), true);
eq('100 USD', n('100 USD'), 100);
eq('12%', n('12%'), 12);
eq('USDT 5.5', n('USDT 5.5'), 5.5);
eq('-12.5', n('-12.5'), -12.5);
eq('1e3', n('1e3'), 1000);

/* --- CSV --- */
eq('csv ; con virgolette', ctx.splitCsv('a;b;c\r\n1,5;"x;y";3\r\n'), [['a', 'b', 'c'], ['1,5', 'x;y', '3']]);
eq('csv CR da solo', ctx.splitCsv('a,b\r1,2\r3,4'), [['a', 'b'], ['1', '2'], ['3', '4']]);
eq('csv CRLF', ctx.splitCsv('a,b\r\n1,2\r\n'), [['a', 'b'], ['1', '2']]);
eq('delimiter: più virgole che ;', ctx.detectDelimiter('Time,Symbol,Type,Notes;x\n1,2,3,4'), ',');
eq('delimiter: ;', ctx.detectDelimiter('a;b;c\n'), ';');
eq('delimiter: tab', ctx.detectDelimiter('a\tb\tc\n'), '\t');

/* --- checklist: denominatore = punti della strategia --- */
function setState(st) { vm.runInContext('STATE=' + JSON.stringify(st), ctx); }
setState({ strategies: [{ id: 's1', name: 'Breakout', checklist: ['a', 'b', 'c', 'd', 'e'] }], trades: [] });
eq('1 su 5 = 20%', ctx.checklistCompletionPct({ strategy: 'breakout', checklist: { 0: true } }), 20);
eq('2 su 5 = 40%', ctx.checklistCompletionPct({ strategy: 'Breakout', checklist: { 0: true, 3: true } }), 40);
eq('spunta e tolta = 0%', ctx.checklistCompletionPct({ strategy: 'Breakout', checklist: { 1: false } }), 0);
eq('vuota = null', ctx.checklistCompletionPct({ strategy: 'Breakout', checklist: {} }), null);
eq('strategia assente: ripiego', ctx.checklistCompletionPct({ strategy: 'Altra', checklist: { 0: true, 1: false } }), 50);

/* --- statistiche con date invalide --- */
setState({ strategies: [], trades: [] });
eq('monthlyPL ignora date invalide', ctx.monthlyPL([{ closeDate: 'boh', profit: 5 }, { closeDate: '2026-03-10T10:00:00Z', profit: 7 }]).values, [7]);
eq('weekdayPL ignora date invalide', ctx.weekdayPL([{ closeDate: 'boh', profit: 5 }]).values.reduce((a, b) => a + b, 0), 0);

console.log(`\n${pass} ok, ${fail} falliti`);
process.exit(fail ? 1 : 0);
