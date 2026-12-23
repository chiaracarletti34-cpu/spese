// Il fumetto del tutorial: indica con la freccetta il punto giusto e non blocca il resto dello schermo.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Theme } from '../lib/theme';
import { BUBBLE, bubbleAt, endTour, nextStep, tourTarget, useTour, type Spot, type TourPlace, type TourTarget } from '../lib/tour';


/** keyboard = altezza della tastiera, che copre il fondo. */
export function TourBubble({ place, theme, keyboard = 0 }: { place: TourPlace; theme: Theme; keyboard?: number }) {
  const tour = useTour();
  const on = tour !== null && (tour.step.place ?? 'note') === place;
  if (!on) return null;
  return <Bubble key={tour.step.text} target={tour.step.target} text={tour.step.text} last={tour.last} theme={theme} keyboard={keyboard} />;
}

function Bubble({ target, text, last, theme, keyboard }: { target: TourTarget; text: string; last: boolean; theme: Theme; keyboard: number }) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const [spot, setSpot] = useState<Spot | null>(null);

  // Il punto si muove (tastiera, scorrimento, righe nuove): lo rimisuro finché il fumetto è aperto
  useEffect(() => {
    let alive = true;
    const measure = () => {
      const el = tourTarget(target);
      if (!el) return setSpot(null);
      box.current?.measureInWindow((bx, by, boxW, boxH) => {
        el.measureInWindow((x, y, w, h) => {
          if (!alive) return;
          const s: Spot = { x: Math.round(x - bx), y: Math.round(y - by), w: Math.round(w), h: Math.round(h), boxW, boxH };
          const ok = Object.values(s).every(Number.isFinite) && boxH > 0 && (w > 0 || h > 0);
          setSpot((old) => (!ok ? null : old && (Object.keys(s) as (keyof Spot)[]).every((k) => old[k] === s[k]) ? old : s));
        });
      });
    };
    measure();
    const timer = setInterval(measure, 250);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [target]);

  const at = bubbleAt(spot, keyboard);

  return (
    <View ref={box} collapsable={false} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <View style={[styles.bubble, { backgroundColor: theme.toastBg }, at.box]}>
        {at.arrow && (
          <View pointerEvents="none" style={[styles.arrow, { backgroundColor: theme.toastBg, left: at.arrowX }, at.arrow === 'up' ? { top: -BUBBLE.arrow / 2 + 1 } : { bottom: -BUBBLE.arrow / 2 + 1 }]} />
        )}
        <Text style={[styles.text, { color: theme.toastText }]}>{text}</Text>
        <View style={styles.buttons}>
          {!last && (
            <Pressable onPress={endTour} hitSlop={10}>
              <Text style={[styles.btn, styles.skip, { color: theme.toastText }]}>Salta</Text>
            </Pressable>
          )}
          <View style={styles.flex} />
          <Pressable onPress={nextStep} hitSlop={10}>
            <Text style={[styles.btn, { color: theme.orange }]}>{last ? 'Ho capito' : 'Avanti'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bubble: { position: 'absolute', left: BUBBLE.margin, right: BUBBLE.margin, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12 },
  arrow: { position: 'absolute', width: BUBBLE.arrow, height: BUBBLE.arrow, borderRadius: 2, transform: [{ rotate: '45deg' }] },
  text: { fontSize: 17, lineHeight: 23, fontWeight: '500' },
  buttons: { flexDirection: 'row', marginTop: 10 },
  btn: { fontSize: 15, fontWeight: '700' },
  skip: { fontWeight: '500', opacity: 0.6 },
});
