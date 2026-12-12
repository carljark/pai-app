import { describe, it, expect } from 'vitest';
import { projectDisplayTitle } from './project-display-title';
import { Project } from '../../projects/models/project.model';

const asProject = (p: object) => p as Project;
const CA = ['Pentinats', 'Anàlisi'];
const ES = ['Peinados', 'Análisis'];

describe('projectDisplayTitle', () => {
  it('rebuilds the automatic title with the translated modules', () => {
    const p = asProject({ title: 'Pentinats + Anàlisi' });
    expect(projectDisplayTitle(p, CA, ES, false)).toBe('Peinados + Análisis');
  });

  it('translates the copy prefix too', () => {
    expect(
      projectDisplayTitle(asProject({ title: 'Còpia de Pentinats + Anàlisi' }), CA, ES, false),
    ).toBe('Copia de Peinados + Análisis');
    expect(
      projectDisplayTitle(asProject({ title: 'Copia de Peinados + Análisis' }), ES, CA, true),
    ).toBe('Còpia de Pentinats + Anàlisi');
  });

  it('keeps a title chosen by the teacher', () => {
    expect(projectDisplayTitle(asProject({ title: 'Taller de recogidos' }), CA, ES, false)).toBe(
      'Taller de recogidos',
    );
    expect(projectDisplayTitle(asProject({ title: 'Taller' }), [], [], false)).toBe('Taller');
  });

  it('uses the modules for empty or generic titles, or nothing without modules', () => {
    expect(projectDisplayTitle(asProject({ title: 'Proyecto Generado' }), CA, ES, false)).toBe(
      'Peinados + Análisis',
    );
    expect(projectDisplayTitle(asProject({}), [], [], false)).toBeNull();
  });
});
