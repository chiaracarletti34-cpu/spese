// Scorrimento orizzontale per cambiare mese: verso sinistra = mese dopo, verso destra = mese prima.
// Usa la fase "capture", così funziona anche sopra pulsanti e giorni da toccare.
import { useMemo, useRef } from 'react';
import { PanResponder } from 'react-native';

export function useSwipeMonth(onPrev: () => void, onNext: () => void) {
  const cb = useRef({ onPrev, onNext });
  cb.current = { onPrev, onNext };
  return useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 20 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_, g) => {
          if (g.dx < -50) cb.current.onNext();
          else if (g.dx > 50) cb.current.onPrev();
        },
      }).panHandlers,
    [],
  );
}
