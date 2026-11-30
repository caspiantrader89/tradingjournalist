# Correzioni e limiti noti

## 2026-11-30 (v1.3.1) — coperto da `tests/`
- **Modifica trade**: profitto ricalcolato se cambiano prezzi/lotti/strumento/direzione e il profitto non è stato toccato a mano.
  Guardia contro la modifica di un trade non più esistente (prima scriveva `trades[-1]`).
- **Checklist**: % calcolata sui punti della strategia (prima: solo quelli toccati, 1 su 5 = 100%).
  Le spunte seguono il testo del punto se la checklist viene modificata; non passano a un'altra strategia cambiandola nel form.
- **Strategie**: rinomina propaga ai trade; nomi univoci (case-insensitive).
- **Import CSV**: numeri nudi non più date ("45678" → anno 45678); anni fuori 1990–2100 rifiutati;
  `parseNum` rifiuta "1.5.5" e "12abc" (ammette solo unità/valute note: USD, EUR, USDT, %, …);
  stile date mm/gg dedotto dal file; righe terminate da `\r`; separatore = il più frequente in intestazione;
  strumenti ricondotti all'anagrafica ignorando maiuscole, con avviso per quelli mancanti.
- **Statistiche**: `monthlyPL` e `weekdayPL` ignorano date non valide.
- **Salvataggio**: `_pending` non resta "in sospeso" se un job viene scartato.
- **Multiverso**: tooltip del grafico (calcolo `NaN` → `TypeError`).
- **Repo**: aggiunto `firestore.rules`; rimossi `devtools-block.js` (non usato), `chart.min.js` (duplicato di `tj-chart.js`) e la vecchia patch;
  SheetJS caricato con `defer`; cache busting `?v=20261130a`.

## Precedenti (resoconto del vecchio file)
- Percentuali/valuta con base da primo deposito, import anti-duplicati, strumenti di default non reinseriti,
  eliminazione conto con segnalazione errori, calcolatore con avvisi SL/TP e lotti per difetto, ecc.

## NON risolti
- **Documento unico `journals/{uid}`** con limite Firestore di 1 MiB (circa 3.000 trade). Serve spostare i trade in una
  sottocollezione: modifica strutturale da fare con una migrazione e test su dati reali.
- Nessuna conversione di valuta tra strumento e conto (il "valore per lotto" va inserito già in valuta conto).
- Import CSV: gli strumenti sconosciuti non vengono creati in automatico (si segnalano).
- SheetJS da `cdn.sheetjs.com` senza SRI (non si può calcolare l'hash da questo ambiente): meglio self-hosting.
- Google Fonts caricati da terze parti senza passare dal banner cookie; `registrazione.html` non carica `cookie-consent.js`.
