# Spese

App personale per segnare le spese, semplice come l'app Note. Una pagina per mese, una riga per spesa, scritta in linguaggio libero. Niente account, niente server, niente banca: tutto resta sul telefono.

## Come si scrive

| Scrivo | L'app capisce |
|---|---|
| `regalo viola 20` | 20,00 €, oggi |
| `pizza 12,50` | 12,50 €, oggi |
| `palestra 35 il 5` | 35,00 € il 5 (del mese prossimo se è già passato) |
| `bollo auto 180 15/1` | 180,00 € il 15 gennaio |
| `dentista 60 domani` · `cena 30 sabato` | data relativa |
| `-20 regalo` · `+1200 stipendio` | − = soldi in meno (spesa), + = entrata (in verde) |
| `ho speso 20 pizza` · `devo pagare bollo 180` | spesa (fatta / prevista) |
| `ho ricevuto 1200 stipendio` · `mi devono dare 50 Giulia` | entrata (ricevuta / prevista) |
| `regali 10-20` · `10/20` · `tra 10 e 20` | range: conta il caso prudente (spesa 20, entrata 10), il migliore resta indicato |
| `conad 45 #spesa` | va sotto il titolo "Spesa", con il suo totale |
| `affitto 400 il 5 ogni mese` · `condominio 150 il 1 ogni 3 mesi` · `bollo 180 il 15/1 ogni anno` | spesa fissa (↻): compare da sola nei mesi giusti e conta come fatta quando arriva il giorno |
| `saldo 2.340` | quanto c'è davvero sul conto (si può impostare anche toccando il conto in alto) |
| `spesa ~50` · `circa 50` · `50 circa` · `50?` | stima di 50 € |
| `regali 30-40` | stima 35 €, conserva il range |
| `comprare il latte` | nota, fuori dai totali |

- Data futura → spesa **prevista** (arancione, campanella, notifica alle 9:00 di quel giorno). Diventa fatta solo toccando il pallino.
- Tocco sul testo = modifica; la piccola ↻ a destra (facoltativa) apre il pannellino della ricorrenza. Una ricorrenza scritta senza cifra diventa un promemoria fisso. Eliminare una fissa la toglie anche dalle Fisse (con Annulla). Tocco sull'importo = lo cambio ("47,80" preciso, "~60" o "50-70" resta stima). Swipe a sinistra = elimina (con Annulla).
- Swipe orizzontale fuori dalle righe, o le frecce ‹ ›, per cambiare mese. Tocco sul nome del mese = calendario di tutti gli anni.
- **Saldo conto (facoltativo)**: "+ saldo conto" sotto i totali per impostarlo; tocco sulla riga per aggiornarlo o toglierlo.
- **Dettaglio**: tocco su "Speso", "Entrate" o "Previste" = elenco delle voci, con il confronto col mese prima.
- **Bilancio annuale**: nel calendario, "Bilancio ›" accanto all'anno. In fondo al calendario: "Testo in grassetto". In fondo al calendario, "Prova le notifiche".
- **Saldo**: dall'ultima riga `saldo` l'app calcola il saldo di oggi (solo movimenti fatti) e quello previsto a fine mese (incluse le previste).
- **Incolla**: un testo con più righe incollato nel campo diventa una voce per riga (trattini e pallini d'elenco tolti).
- **Ricorrenze capite**: "ogni mese", "di ogni mese", "ogni 15 del mese", "tutti i 15", "il primo di ogni mese", "ogni fine mese", "ogni 2/3/6 mesi", "ogni trimestre", "ogni anno", "ricorrente"… Aggiungerle a una riga esistente la rende fissa.
- **Saldo conto**: reale (le fisse si scalano il giorno del pagamento) e "dopo le fisse" per vedere cosa resta davvero.
- **Spese fisse**: tocco su "Fisse" in alto → voci del mese con caselle; da lì "Cambia data o frequenza, ferma".
- **Previste da contare**: tocco su "Previste" → casella accanto a ogni voce; senza spunta esce dai totali e dalla previsione del conto.

## Struttura

```
app/          schermata (NoteScreen)
components/   riga, intestazione del mese, avvisi
db/           schema SQLite e query
lib/          parser, date, formattazione, totali, notifiche
```

Importi sempre in centesimi interi. Il parser (`lib/parser.ts`) è una funzione pura con test unitari.

## Sviluppo

```
npm install
npm test             # test unitari
npx expo start       # QR code → Expo Go
```

Su Windows con PowerShell, se `npm` è bloccato: `npm.cmd` e `npx.cmd` al posto di `npm` e `npx`.

## Stack

React Native + Expo SDK 58, TypeScript, expo-sqlite, expo-notifications.
