# TradeJournalist

Diario di trading statico (HTML/JS) con Firebase Auth + Firestore, pubblicato su GitHub Pages (https://tradejournalist.pro).

## Test

I test sono la memoria del progetto: ogni bug corretto ha un caso che lo riproduce.
**Prima di toccare `app.js`, esegui i test; dopo, rieseguili.** Se un test fallisce, hai riaperto un bug già risolto.

```bash
node tests/unit.test.js            # funzioni pure (parser numeri/date/CSV, checklist, statistiche) - nessuna dipendenza
npm i jsdom && node tests/e2e.test.js   # app reale in jsdom con Firebase finto: modifica trade, strategie, import CSV
```

## Regole Firestore

`firestore.rules` è la fonte di verità. Pubblicale con `firebase deploy --only firestore:rules`
(provale prima nel Rules Playground). Le regole attive in console devono coincidere con questo file.

## Note

- Cache busting: quando modifichi un file JS, incrementa `?v=` in tutte le pagine HTML.
- Limiti noti: vedi `CHANGELOG-FIXES.md`.
