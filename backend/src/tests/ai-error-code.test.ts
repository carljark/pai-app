import { describe, it, expect } from 'vitest';
import { allProvidersFailedCode, errorCodeFromText, errorCodeOf, withErrorCode } from '../services/ai-error-code';

describe('ai-error-code', () => {
  it('añade y lee el código de un error', () => {
    const error = withErrorCode(new Error('Timeout en OpenRouter'), 'AI_TIMEOUT', { provider: 'openrouter' });
    expect(errorCodeOf(error)).toEqual({ errorCode: 'AI_TIMEOUT', errorParams: { provider: 'openrouter' } });
    expect(errorCodeOf(Object.assign(new Error('x'), { errorCode: 'AI_ALL_FAILED' }))).toEqual({ errorCode: 'AI_ALL_FAILED', errorParams: {} });
    expect(errorCodeOf(new Error('desconocido'))).toBeNull();
    expect(errorCodeOf(null)).toBeNull();
  });

  it('el error final prioriza las claves no válidas', () => {
    expect(allProvidersFailedCode(new Error('401'), ['openrouter', 'gemini'])).toEqual({
      errorCode: 'AI_INVALID_KEY',
      errorParams: { providers: ['openrouter', 'gemini'] }
    });
  });

  it('el error final conserva el último error y su código como causa', () => {
    expect(allProvidersFailedCode(new Error('HTTP 503'), [])).toEqual({
      errorCode: 'AI_ALL_FAILED',
      errorParams: { lastError: 'HTTP 503' }
    });
    const timeout = withErrorCode(new Error('Timeout en Gemini (20m)'), 'AI_TIMEOUT', { provider: 'gemini' });
    expect(allProvidersFailedCode(timeout, [])).toEqual({
      errorCode: 'AI_ALL_FAILED',
      errorParams: {
        lastError: 'Timeout en Gemini (20m)',
        cause: { errorCode: 'AI_TIMEOUT', errorParams: { provider: 'gemini' } }
      }
    });
    expect(allProvidersFailedCode(null, []).errorParams).toEqual({ lastError: '' });
  });

  describe('errorCodeFromText (datos anteriores a la tarea 273)', () => {
    it('reconoce la clave no válida de uno o varios proveedores', () => {
      expect(errorCodeFromText(
        'Error al generar el proyecto: Fallaron todos los proveedores de IA. La clave de API de OpenRouter no es válida o ha caducado. Avisa al administrador para que la renueve.'
      )).toEqual({ errorCode: 'AI_INVALID_KEY', errorParams: { providers: ['openrouter'] } });
      expect(errorCodeFromText(
        'Fallaron todos los proveedores de IA. La clave de API de OpenRouter no es válida o ha caducado. La clave de API de Gemini no es válida o ha caducado.'
      )?.errorParams).toEqual({ providers: ['openrouter', 'gemini'] });
    });

    it('reconoce el fallo de todos los proveedores, con y sin timeout como causa', () => {
      expect(errorCodeFromText('Fallaron todos los proveedores de IA. Último error: HTTP 503')).toEqual({
        errorCode: 'AI_ALL_FAILED',
        errorParams: { lastError: 'HTTP 503' }
      });
      expect(errorCodeFromText('Fallaron todos los proveedores de IA. Último error: Timeout en OpenRouter (20m): sin respuesta')).toEqual({
        errorCode: 'AI_ALL_FAILED',
        errorParams: {
          lastError: 'Timeout en OpenRouter (20m): sin respuesta',
          cause: { errorCode: 'AI_TIMEOUT', errorParams: { provider: 'openrouter' } }
        }
      });
    });

    it('reconoce un timeout suelto y deja sin código lo desconocido', () => {
      expect(errorCodeFromText('Timeout en Gemini (20m)')).toEqual({ errorCode: 'AI_TIMEOUT', errorParams: { provider: 'gemini' } });
      expect(errorCodeFromText('Cannot read properties of undefined')).toBeNull();
      expect(errorCodeFromText('')).toBeNull();
      expect(errorCodeFromText(undefined)).toBeNull();
    });
  });
});
