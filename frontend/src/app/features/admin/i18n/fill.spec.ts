import { describe, it, expect } from 'vitest';
import { fill } from './fill';
import { ADMIN_ES } from './admin.es';
import { ADMIN_CA } from './admin.ca';

describe('fill', () => {
  it('sustituye los marcadores con valor y deja intactos los que no lo tienen', () => {
    expect(fill('{done} de {total}', { done: 1, total: 3 })).toBe('1 de 3');
    expect(fill('Hola {nombre}', {})).toBe('Hola {nombre}');
  });

  it('los textos del panel tienen las mismas claves en castellano y catalán', () => {
    expect(Object.keys(ADMIN_CA).sort()).toEqual(Object.keys(ADMIN_ES).sort());
  });
});
