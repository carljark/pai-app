import { describe, it, expect } from 'vitest';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { HIDDEN, LOG_LIMITS, isSensitiveKey, sanitizeForLog, sanitizeValue } from '../services/log-sanitizer';

const sha = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

describe('Saneador del registro de peticiones', () => {
  it('oculta los campos secretos en cualquier nivel', () => {
    const clean = sanitizeValue({
      email: 'ana@centro.org',
      password: 'clave',
      nested: { refresh_token: 'abc', deep: [{ apiKey: 'k', client_secret: 's', code_verifier: 'v' }] },
      Authorization: 'Bearer x',
      code: 'oauth-code',
      link: 'https://plappin.org/?view=invite&token=t',
      vacio: '',
      nulo: null
    }) as any;
    expect(clean.email).toBe('ana@centro.org');
    expect(clean.password).toBe(HIDDEN);
    expect(clean.nested.refresh_token).toBe(HIDDEN);
    expect(clean.nested.deep[0]).toEqual({ apiKey: HIDDEN, client_secret: HIDDEN, code_verifier: HIDDEN });
    expect(clean.Authorization).toBe(HIDDEN);
    expect(clean.code).toBe(HIDDEN);
    expect(clean.link).toBe(HIDDEN);
    expect(clean.vacio).toBe('');
    expect(clean.nulo).toBeNull();
    expect(isSensitiveKey('codigo')).toBe(false);
  });

  it('oculta valores secretos aunque el campo no lo indique', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJfaWQiOiIxIn0.firma';
    expect(sanitizeValue(jwt)).toBe(HIDDEN);
    expect(sanitizeValue('plp_abcdefghijklmnop')).toBe(HIDDEN);
    expect(sanitizeValue('Bearer abc.def')).toBe(HIDDEN);
    expect(sanitizeValue('https://claude.ai/cb?code=XYZ&state=1')).toBe(`https://claude.ai/cb?code=${HIDDEN}&state=1`);
    expect(sanitizeValue('https://plappin.org/?view=reset&token=abc#x')).toBe(`https://plappin.org/?view=reset&token=${HIDDEN}#x`);
    expect(sanitizeValue('https://plappin.org/?invitacion=abc')).toBe(`https://plappin.org/?invitacion=${HIDDEN}`);
    expect(sanitizeValue('https://plappin.org/?restablecer=abc')).toBe(`https://plappin.org/?restablecer=${HIDDEN}`);
    expect(sanitizeValue('plp_corto')).toBe('plp_corto');
  });

  it('sustituye los textos extensos por longitud y huella', () => {
    const long = 'a'.repeat(LOG_LIMITS.maxString + 1);
    expect(sanitizeValue({ _id: 'p1', rawText: long })).toEqual({
      _id: 'p1',
      rawText: { omitido: true, longitud: long.length, sha256: sha(long) }
    });
    expect(sanitizeValue('a'.repeat(LOG_LIMITS.maxString))).toHaveLength(LOG_LIMITS.maxString);
  });

  it('resume las listas largas en total e ids', () => {
    const projects = Array.from({ length: 120 }, (_, i) => ({ _id: `p${i}`, title: `Proyecto ${i}` }));
    const clean = sanitizeValue(projects) as any;
    expect(clean.total).toBe(120);
    expect(clean.ids).toHaveLength(120);
    expect(clean.ids[0]).toBe('p0');
    expect(sanitizeValue(Array.from({ length: 30 }, (_, i) => i))).toEqual({ total: 30 });
    expect(sanitizeValue([{ id: 7 }, 'x'])).toEqual([{ id: 7 }, 'x']);
    expect(sanitizeValue(Array.from({ length: 21 }, (_, i) => ({ id: i }))) as any).toMatchObject({ total: 21 });
  });

  it('convierte binarios, fechas, ObjectId, documentos y valores no serializables', () => {
    const id = new mongoose.Types.ObjectId();
    const date = new Date('2026-12-15T10:00:00Z');
    expect(sanitizeValue(Buffer.from('hola'))).toEqual({ binario: true, bytes: 4 });
    expect(sanitizeValue(new Uint8Array(3))).toEqual({ binario: true, bytes: 3 });
    expect(sanitizeValue(date)).toBe('2026-12-15T10:00:00.000Z');
    expect(sanitizeValue(id)).toBe(id.toHexString());
    expect(sanitizeValue({ toJSON: () => ({ a: 1 }) })).toEqual({ a: 1 });
    expect(sanitizeValue(10n)).toBe('10');
    expect(sanitizeValue({ f: () => 1, s: Symbol('x'), u: undefined, n: 2, b: true })).toEqual({ n: 2, b: true });
    expect(sanitizeValue([undefined])).toEqual([null]);
  });

  it('adapta las claves que MongoDB no admite', () => {
    expect(sanitizeValue({ $where: 1, 'a.b': 2 })).toEqual({ '＄where': 1, 'a．b': 2 });
  });

  it('corta el anidamiento excesivo', () => {
    let deep: any = { valor: 1 };
    for (let i = 0; i < LOG_LIMITS.maxDepth + 2; i++) deep = { hijo: deep };
    expect(JSON.stringify(sanitizeValue(deep))).toContain('"recortado":true');
  });

  it('deja un resumen si un lado sigue siendo demasiado grande', () => {
    const big = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`campo${i}`, 'x'.repeat(200)]));
    const clean = sanitizeForLog(big) as any;
    expect(clean.recortado).toBe(true);
    expect(clean.bytes).toBeGreaterThan(LOG_LIMITS.maxBytes);
    expect(clean.claves).toHaveLength(50);
    const text = 'y'.repeat(LOG_LIMITS.maxString);
    const list = Array.from({ length: 20 }, () => ({ a: text, b: text }));
    expect(sanitizeForLog(list)).toMatchObject({ recortado: true });
    expect((sanitizeForLog(list) as any).claves).toBeUndefined();
    expect(sanitizeForLog(undefined)).toBeUndefined();
    expect(sanitizeForLog({ a: 1 })).toEqual({ a: 1 });
  });
});
