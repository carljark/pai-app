# Tarea 275: Título del proyecto en el idioma solicitado

## Propósito

Algunos proyectos pedidos en castellano salían con el título que inventa la IA en catalán. Por ejemplo, «Bellessa amb Cor: Saló Estètic Inclusiu…» en un proyecto de FP Básica de Estética del 11/12/2026. El resto del documento sí estaba en castellano.

## Causa

En la generación por partes, el título lo fija el **esqueleto**: la primera llamada, que devuelve un JSON con el título, las fases, las actividades y los anexos. Todas las partes lo copian después.

Su prompt solo pedía escribir «en el idioma del proyecto», sin decir cuál. Además, el contexto incluye proyectos aprobados y ejemplos de referencia, algunos en catalán. Con eso el modelo podía elegir el catalán para el título.

## Cambios

| Archivo | Cambio |
|---|---|
| `backend/src/services/project-outline.ts` | `buildOutlinePrompt(prompt, language)` nombra el idioma de forma explícita («en castellano» o «en catalán») para el título, el producto final, las fases y los resúmenes, «aunque los proyectos de referencia o los ejemplos estén en otro idioma». Nuevo helper `languageName`. |
| `backend/src/services/sectioned-generation.service.ts` | Pasa `input.language` al prompt del esqueleto. |
| `backend/src/controllers/project.controller.ts` | La instrucción general («Genera todo el contenido en el idioma: …») menciona también el título y los ejemplos en otro idioma. Así se cubre la generación en una sola llamada. |
| `backend/src/tests/sectioned-generation.test.ts` | Nuevo test que comprueba el idioma nombrado en el prompt del esqueleto. |

## Notas

- Los proyectos ya generados no cambian. Su título está dentro del texto del documento y se puede editar en el editor.
- El nombre del proyecto en las listas (`title`) ya estaba en el idioma correcto, porque se forma con los nombres de los módulos.
