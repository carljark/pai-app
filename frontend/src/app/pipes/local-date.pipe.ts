import { Pipe, PipeTransform, inject } from '@angular/core';
import { formatDate, registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import localeCa from '@angular/common/locales/ca';
import { LayoutService } from '../services/layout.service';

registerLocaleData(localeEs);
registerLocaleData(localeCa);

/** Locale por defecto de Angular (`LOCALE_ID`) para lo que no pase por `localDate`. */
export const APP_DEFAULT_LOCALE = 'es';

/**
 * Como el pipe `date`, pero con el formato del idioma activo (castellano o catalán): fechas
 * día/mes/año, hora de 24 horas y nombres de mes en ese idioma. Es impuro para seguir el cambio
 * de idioma sin recargar.
 */
@Pipe({ name: 'localDate', standalone: true, pure: false })
export class LocalDatePipe implements PipeTransform {
  private layout = inject(LayoutService);

  transform(
    value: Date | string | number | null | undefined,
    format = 'mediumDate',
  ): string | null {
    if (value == null || value === '') return null;
    const locale = this.layout.language() === 'catalan' ? 'ca' : APP_DEFAULT_LOCALE;
    return formatDate(value, format, locale);
  }
}
