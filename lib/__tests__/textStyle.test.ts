import { describe, test, expect } from '@jest/globals';
import { hasStyle, textStyleFor, toggleStyle } from '../textStyle';

describe('stile del testo', () => {
  test('accende e spegne', () => {
    expect(toggleStyle('', 'b')).toBe('b');
    expect(toggleStyle('b', 'b')).toBe('');
    expect(toggleStyle('s', 'i')).toBe('is');
    expect(toggleStyle(undefined, 'u')).toBe('u');
    expect(toggleStyle('bx', 'i')).toBe('bi'); // lettere sconosciute ignorate
  });
  test('stile RN', () => {
    expect(textStyleFor('bi', '400')).toEqual({ fontWeight: '700', fontStyle: 'italic', textDecorationLine: 'none' });
    expect(textStyleFor('us', '400').textDecorationLine).toBe('underline line-through');
    expect(textStyleFor('', '500').fontWeight).toBe('500');
    expect(hasStyle('bs', 's')).toBe(true);
  });
});
