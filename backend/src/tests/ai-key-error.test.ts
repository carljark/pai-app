import { describe, it, expect } from 'vitest';
import {
  allProvidersFailedMessage,
  invalidApiKeyMessage,
  isInvalidApiKeyError,
  markInvalidApiKey
} from '../services/ai-key-error';

describe('ai-key-error', () => {
  it('reconoce claves rechazadas o ausentes', () => {
    expect(isInvalidApiKeyError(markInvalidApiKey(new Error('x'), 'gemini'))).toBe(true);
    expect(isInvalidApiKeyError({ status: 401 })).toBe(true);
    expect(isInvalidApiKeyError(new Error('400 API key not valid. Please pass a valid API key.'))).toBe(true);
    expect(isInvalidApiKeyError(new Error('[400] API_KEY_INVALID'))).toBe(true);
    expect(isInvalidApiKeyError(new Error('OPENROUTER_API_KEY no está configurada'))).toBe(true);
  });

  it('no confunde otros errores con una clave inválida', () => {
    expect(isInvalidApiKeyError(null)).toBe(false);
    expect(isInvalidApiKeyError({ status: 403 })).toBe(false);
    expect(isInvalidApiKeyError({ status: 503, message: 'overloaded' })).toBe(false);
    expect(isInvalidApiKeyError({})).toBe(false);
  });

  it('compone el mensaje final', () => {
    expect(invalidApiKeyMessage('gemini')).toContain('La clave de API de Gemini');
    expect(allProvidersFailedMessage(new Error('HTTP 503'), [])).toBe(
      'Fallaron todos los proveedores de IA. Último error: HTTP 503'
    );
    expect(allProvidersFailedMessage('texto', [])).toBe('Fallaron todos los proveedores de IA. Último error: texto');
    expect(allProvidersFailedMessage(null, ['openrouter', 'gemini'])).toBe(
      `Fallaron todos los proveedores de IA. ${invalidApiKeyMessage('openrouter')} ${invalidApiKeyMessage('gemini')}`
    );
  });
});
