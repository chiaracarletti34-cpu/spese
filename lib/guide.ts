// "Come funziona": tutte le funzioni, una per riga. Gli esempi sono controllati dai test con il parser vero.

export interface GuideItem {
  title: string;
  text: string;
  /** Esempi da scrivere nella nota, così come sono. */
  examples?: string[];
  /** Solo su iPhone. */
  ios?: boolean;
}
export interface GuideSection { title: string; items: GuideItem[] }

/** Le quattro cose della prima apertura. */
export const WELCOME: { title: string; example?: string; text?: string }[] = [
  { title: 'Scrivi come in una nota', example: 'pizza 12' },
  { title: 'Quello che si ripete', example: 'luce 40 ogni mese' },
  { title: 'Quello che deve arrivare', example: 'regalo 30 il 28' },
  { title: 'Sposta le voci', text: 'Tieni premuta una voce e trascinala' },
];

export const GUIDE: GuideSection[] = [
  {
    title: 'Scrivere',
    items: [
      { title: 'Una spesa', text: 'Scrivi cosa e quanto, poi invio.', examples: ['pizza 12,50'] },
      { title: 'Un\'entrata', text: 'Metti il + davanti alla cifra.', examples: ['+1200 stipendio'] },
      { title: 'Un altro giorno', text: 'Aggiungi il giorno. Senza, vale oggi.', examples: ['cinema 9 ieri', 'cena 30 sabato', 'bollo 180 15/1'] },
      { title: 'Una cifra incerta', text: 'Le stime hanno ≈ accanto.', examples: ['conad ~50', 'regali 30-50'] },
      { title: 'Quale cifra contare', text: 'Con 30-50, apri la voce e tocca la scritta sotto: la più alta, la più bassa o la media.' },
      { title: 'Un appunto', text: 'Senza cifra è una nota e non entra nei conti.', examples: ['comprare il latte'] },
      { title: 'Una riga vuota', text: 'Premi invio senza scrivere niente, per fare spazio.' },
      { title: 'Un elenco già pronto', text: 'Incollalo: ogni riga diventa una voce.' },
      { title: 'Grassetto, corsivo, sottolineato, barrato', text: 'B, I, U e S nella barra sopra la tastiera.', ios: true },
    ],
  },
  {
    title: 'Cambiare una voce',
    items: [
      { title: 'Modificare', text: 'Tocca il testo e riscrivi. Tocca la cifra per cambiare solo quella.' },
      { title: 'Cambiare la data', text: 'Apri la voce e tocca la data a destra.' },
      { title: 'Aggiungere una voce in mezzo', text: 'Apri una voce e premi invio: la nuova va subito sotto.' },
      { title: 'Spostare', text: 'Tieni premuta la voce e trascinala, anche in un\'altra categoria.' },
      { title: 'Eliminare', text: 'Scorri la voce verso sinistra.' },
      { title: 'Mettere un pallino', text: 'Scorri la voce verso destra. Toccalo per spuntarla.' },
      { title: 'Annullare e ripetere', text: 'Le due frecce in alto.' },
    ],
  },
  {
    title: 'Più voci insieme',
    items: [
      { title: 'Selezionare', text: 'Tieni premuta una voce e lasciala senza spostarla. Poi tocca le altre, o un titolo per prendere tutta la categoria.' },
      { title: 'Spostarle insieme', text: 'Tieni premuta una di quelle selezionate e trascina.' },
      { title: 'Riordina', text: 'Mette le voci in ordine di data.' },
      { title: 'Copia, Non contare, Elimina', text: 'Nella barra in basso. Quelle da non contare restano nella nota, ma fuori dai totali.' },
    ],
  },
  {
    title: 'Categorie',
    items: [
      { title: 'Creare una categoria', text: 'Scrivi # e il nome: le voci sotto ne fanno parte.', examples: ['#regali'] },
      { title: 'Mettere una voce in una categoria', text: 'Aggiungi # e il nome in fondo.', examples: ['libro 12 #regali'] },
      { title: 'Dare una data a tutta la categoria', text: 'Scrivi la data nel titolo: le voci sotto diventano previste per quel giorno.', examples: ['#regali 28/12'] },
      { title: 'Cambiare nome o colore', text: 'Tocca il titolo.' },
      { title: 'Chiuderla e riaprirla', text: 'La freccina accanto al titolo. I conti non cambiano.' },
      { title: 'Spostarla o eliminarla', text: 'Tieni premuto il titolo e trascina, oppure scorrilo verso sinistra: si eliminano anche le sue voci.' },
    ],
  },
  {
    title: 'Previste e fisse',
    items: [
      { title: 'Una spesa prevista', text: 'Scrivi un giorno futuro: è in arancione, e quel giorno diventa spesa.', examples: ['dentista 60 domani'] },
      { title: 'Una spesa fissa', text: 'Scrivi ogni quanto: compare da sola nei mesi dopo.', examples: ['luce 40 ogni mese', 'palestra 35 ogni 5 del mese'] },
      { title: 'Un elenco di fisse', text: 'Scrivi Fisse e sotto le voci. Una riga vuota chiude l\'elenco.', examples: ['Fisse'] },
      { title: 'Ogni quanto si ripete', text: 'Apri la voce e tocca ↻: ogni settimana, ogni mese, ogni anno o come vuoi tu.' },
      { title: 'Saltare un mese', text: 'Elimina la fissa in quel mese: negli altri resta.' },
      { title: 'Fermarla', text: 'Apri la voce, tocca ↻ e poi Ferma dai prossimi mesi.' },
      { title: 'Gli avvisi', text: 'Le voci future ti avvisano da sole. Apri la voce e tocca la campanella per scegliere quando.' },
    ],
  },
  {
    title: 'Totali e saldo',
    items: [
      { title: 'I numeri in alto', text: 'Speso, Previste e Fisse del mese. Toccane uno per vedere le voci e il confronto con il mese prima.' },
      { title: 'Non contare una voce', text: 'Tocca un totale e togli la spunta alla voce.' },
      { title: 'Il saldo del conto', text: 'Scrivi quanto hai in banca: l\'app calcola quanto resta a fine mese.', examples: ['saldo 2.340'] },
      { title: 'Cosa entra nel saldo', text: 'Tocca Saldo totale: puoi escludere le previste o le fisse, o cambiare la cifra.' },
    ],
  },
  {
    title: 'Mesi e calendario',
    items: [
      { title: 'Cambiare mese', text: 'Le frecce ‹ › in alto, oppure scorri di lato sui totali.' },
      { title: 'Aprire il calendario', text: 'Tocca il nome del mese. Tocca l\'anno per vedere tutti i mesi.' },
      { title: 'Cercare', text: 'In cima al calendario, in tutti i mesi insieme.' },
      { title: 'Bilancio del mese e dell\'anno', text: 'Il primo è nel mese del calendario, il secondo sotto ogni anno.' },
      { title: 'Condividere l\'estratto conto', text: 'Condividi, in fondo a un bilancio: un PDF con tutte le voci. Il saldo non c\'è.' },
      { title: 'Eliminati di recente', text: 'In fondo al calendario: le voci cancellate si recuperano per 30 giorni.' },
      { title: 'Copia dei dati', text: 'In fondo al calendario: salva tutto in un file, da rimettere anche su un altro telefono.' },
    ],
  },
];
