# Spicci (demo)

Un progetto di **Chiara Carletti** · © 2026

> **Questa è una demo**: un progetto personale a scopo dimostrativo, non pubblicato sugli store. I dati nelle schermate sono di esempio.

App per segnare le spese, semplice come l'app Note: una pagina per mese, una riga per spesa, scritta in linguaggio libero.

Scrivi `palestra 35 il 5 ogni mese` e l'app capisce da sola importo, giorno e ricorrenza. Niente account, niente server, niente collegamento alla banca: tutto resta sul dispositivo.

## Schermate

| Nota del mese | Scrivi come parli | Avviso impostato | Notifica |
|:---:|:---:|:---:|:---:|
| <img src="docs/screenshot/nota-del-mese.png" width="200" alt="Nota di dicembre con spese, stipendio e totali"> | <img src="docs/screenshot/scrivi-come-parli.png" width="200" alt="Una spesa scritta in linguaggio libero"> | <img src="docs/screenshot/avviso.png" width="200" alt="Spesa prevista con avviso"> | <img src="docs/screenshot/notifica.png" width="200" alt="Notifica della spesa prevista"> |

| Spese che si ripetono | Saldo del conto | Calendario | Bilancio del mese |
|:---:|:---:|:---:|:---:|
| <img src="docs/screenshot/spese-che-si-ripetono.png" width="200" alt="Menu per scegliere ogni quanto si ripete una spesa"> | <img src="docs/screenshot/saldo-del-conto.png" width="200" alt="Saldo del conto e saldo previsto a fine mese"> | <img src="docs/screenshot/calendario.png" width="200" alt="Calendario di dicembre con le spese"> | <img src="docs/screenshot/bilancio-del-mese.png" width="200" alt="Bilancio di dicembre"> |

**Questo e molto altro.** Nelle schermate non si vedono, ma nell'app ci sono anche:

- **Bilancio dell'anno**: entrate, spese e risparmio, mese per mese, con il saldo del conto previsto al 31 dicembre.
- **Spese per categoria**: basta un `#spesa` nel testo; nel bilancio dell'anno si vede quanto pesa ogni categoria, in euro e in percentuale.
- **Vista dell'anno**: tutti i mesi insieme, con i giorni delle fisse e delle previste segnati. Si va da 10 anni prima a 30 dopo.
- **Fisse che si adattano**: si cambia la data e i mesi dopo la seguono, si salta un solo mese, oppure si ferma tutto. Mai doppioni.
- **Ripetizioni su misura**: ogni giorno, ogni 2 settimane, ogni 3 mesi, ogni anno o quanto si vuole.
- **Stime e intervalli**: con `~50` o `30-40` anche i totali diventano una stima, segnata con ≈.
- **Spese escluse dai conti**: ogni voce si può togliere dal saldo senza cancellarla.
- **Più righe insieme**: si selezionano per spostarle, copiarle, riordinarle per data o eliminarle.
- **Come nelle Note**: si trascinano le voci e le categorie intere, si lasciano righe vuote, si chiudono i titoli con una freccina.
- **Annulla e ripeti**: due frecce in alto, fino a 30 passi. Le voci eliminate si recuperano per 30 giorni.
- **Ricerca** in tutti i mesi insieme.
- **Estratto conto in PDF**, del mese o dell'anno, da condividere.
- **Copia dei dati**: tutto in un file, da rimettere anche su un altro telefono.
- **Tutorial**: una schermata alla prima apertura e la guida "Come funziona", con tutte le funzioni.
- **Tema chiaro e scuro**, come quello del telefono.

## Come si scrive

| Scrivo | L'app capisce |
|---|---|
| `pizza 12,50` | spesa di 12,50 €, oggi |
| `palestra 35 il 5` | 35,00 € il 5 (del mese prossimo se è già passato) |
| `bollo auto 180 15/1` | 180,00 € il 15 gennaio |
| `cena 30 sabato` · `dentista 60 domani alle 15` | data relativa, anche con l'ora |
| `+1200 stipendio` · `ho ricevuto 1200 stipendio` | entrata |
| `spesa ~50` · `circa 50` · `50?` | stima di 50 € |
| `regali 30-40` | stima: conta 40 €, il caso prudente; si può scegliere la più bassa o la media |
| `conad 45 #spesa` | va sotto il titolo "Spesa", con il suo totale |
| `affitto 400 il 5 ogni mese` · `bollo 180 il 15/1 ogni anno` | spesa fissa: compare da sola nei mesi giusti |
| `#regali 28/12` | titolo di una categoria: le voci sotto sono previste per quel giorno |
| `Fisse` | le voci scritte sotto si ripetono ogni mese |
| `saldo 2.340` | quanto c'è sul conto |
| `comprare il latte` | nota, fuori dai totali |

## Cosa fa

- **Totali del mese** sempre in alto: Speso, Previste, Fisse e Saldo totale. Toccandoli si vedono le voci.
- **Previste**: una spesa con data futura è prevista e ha un avviso. Quando arriva il giorno conta come spesa.
- **Fisse**: ogni N giorni, settimane o mesi, scritte nel testo oppure scelte dal menu ↻.
- **Avvisi** con notifiche locali: da un menu, o a giorno e ora scelti.
- **Saldo conto** (facoltativo): parte dal saldo scritto e calcola quello previsto a fine mese. Previste e fisse si possono escludere, tutte insieme o una alla volta.
- **Calendario** con le spese giorno per giorno, vista dell'anno, bilancio del mese e di fine anno.
- **Testo** in grassetto, corsivo, sottolineato e barrato; un elenco incollato diventa una voce per riga.

## Struttura

```
app/          schermata principale
components/   righe, intestazione del mese, calendario, pannelli
db/           schema SQLite e query
lib/          parser, ricorrenze, saldo, date, notifiche, estratto conto
```

Gli importi sono sempre in centesimi interi. Il parser (`lib/parser.ts`) è una funzione pura, con test unitari come ricorrenze, saldo e avvisi. Anche la schermata principale è provata dai test, scrivendo le righe come sul telefono.

## Sviluppo

```
npm install
npm test             # test unitari
npx expo start       # QR code → Expo Go
```

Su Windows con PowerShell, se `npm` è bloccato: `npm.cmd` e `npx.cmd`.

## Tecnologie

React Native, Expo SDK 58, TypeScript, expo-sqlite, expo-notifications, expo-print, Jest.

## Licenza

© 2026 Chiara Carletti. Tutti i diritti riservati: il codice si può leggere, non copiare o riusare. Vedi [LICENSE](LICENSE).
