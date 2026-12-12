import { Project } from '../../projects/models/project.model';

/** Nombres que el generador pone cuando no hay módulos con los que formar el título. */
const GENERIC_TITLES = ['Proyecto Integrador', 'Proyecto de ESO', 'Proyecto Generado'];

/** Prefijo de las copias en cada idioma (el mismo que pone `project-clone.service.ts`). */
const COPY_PREFIX = { es: 'Copia de', ca: 'Còpia de' };
const COPY_PATTERN = /^(Copia de|Còpia de)\s+/;

/**
 * Nombre del proyecto para las listas, en el idioma de la interfaz.
 *
 * El nombre automático son los módulos unidos por « + », guardados en el idioma en que se
 * generó el proyecto. Si el título es ese (o su copia), se rehace con los módulos ya
 * traducidos (`localizedModules`, en el mismo orden que `originalModules`). Un nombre
 * puesto a mano por el docente se respeta tal cual.
 */
export function projectDisplayTitle(
  project: Project,
  originalModules: string[],
  localizedModules: string[],
  isCa: boolean,
): string | null {
  const title = project.title?.trim() ?? '';
  if (!title || GENERIC_TITLES.includes(title)) {
    return localizedModules.length > 0 ? localizedModules.join(' + ') : null;
  }
  const copy = COPY_PATTERN.exec(title);
  const base = copy ? title.slice(copy[0].length) : title;
  if (originalModules.length === 0 || base !== originalModules.join(' + ')) return title;
  const localized = localizedModules.join(' + ');
  return copy ? `${isCa ? COPY_PREFIX.ca : COPY_PREFIX.es} ${localized}` : localized;
}
