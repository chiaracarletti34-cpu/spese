// Righe vuote, come in Note: uno spazio tra una voce e l'altra. Niente importo, niente data, fuori dai totali.
export const isBlank = (l: { raw: string }) => l.raw.trim() === '';
