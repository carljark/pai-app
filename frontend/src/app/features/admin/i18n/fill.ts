/** Sustituye los marcadores `{nombre}` de un texto traducido por sus valores. */
export const fill = (text: string, values: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
