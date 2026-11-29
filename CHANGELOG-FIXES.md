# Modifiche applicate

## Percentuali / valuta (toggle € ↔ %)
- `pctBase()`: se il capitale iniziale è 0 usa il primo deposito registrato come base.
- Se non esiste nessuna base: avviso in dashboard (con pulsante "Imposta capitale iniziale"),
  toast alla pressione del toggle e messaggio nella share card. Prima i valori restavano
  in valuta senza spiegazione.
- La share card ("money shot") usa la stessa base e lo stesso fallback.

## Import CSV
- Anti-duplicati in "Aggiungi" (righe già presenti saltate e conteggiate).
- Una sola colonna data: closeDate = openDate (i trade non spariscono più dalle statistiche).
- Movimenti con data non leggibile saltati (prima: data di oggi); "Withdraw" = prelievo.

## Altro
- Strumenti di default cancellati non tornano più (seededInstruments).
- Default indici: 1 punto = 1 $ per lotto (solo per strumenti nuovi).
- Eliminazione conto: segnala se il salvataggio fallisce.
- Calcolatore: avvisi SL/TP dal lato sbagliato, lotti arrotondati per difetto (con tolleranza float).
- Import XLSX: messaggio corretto se la libreria non carica.
- Rimossi file orfani (devtools-block.js, chart.min.js); Multiverso.html -> redirect.
- Nuovo `firestore.rules` (da pubblicare: `firebase deploy --only firestore:rules`).
  Provarlo prima in Rules Playground / emulatore.

## NON risolti (richiedono decisioni/test su dati reali)
- Documento unico `journals/{uid}` con limite Firestore di 1 MiB.
- Nessuna conversione di valuta tra strumento e conto.

`tradejournalist-fixes.patch` = diff completo rispetto al commit originale (`git apply`).
