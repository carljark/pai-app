import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { AdminSettingsComponent } from './admin-settings.component';
import { AdminFacade } from '../../services/admin.facade';
import { LayoutService } from '../../../../services/layout.service';

describe('AdminSettingsComponent', () => {
  let fixture: ComponentFixture<AdminSettingsComponent>;
  let component: AdminSettingsComponent;
  let facade: any;
  const el = () => fixture.nativeElement as HTMLElement;

  // LayoutService guarda el idioma en localStorage: no debe pasar a otros archivos de tests
  afterEach(() => localStorage.removeItem('pai_lang'));

  beforeEach(async () => {
    localStorage.removeItem('pai_lang');
    facade = {
      settings: signal<any>({ name: 'IES A', educationalLevel: 'Palma', context: 'Rural' }),
      loadSettings: vi.fn(),
      saveSettings: vi.fn().mockReturnValue(of({})),
    };
    await TestBed.configureTestingModule({
      imports: [AdminSettingsComponent],
      providers: [{ provide: AdminFacade, useValue: facade }],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminSettingsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('carga la configuración y la muestra en el formulario', () => {
    expect(facade.loadSettings).toHaveBeenCalled();
    expect(component.schoolSettings()).toEqual({
      schoolName: 'IES A',
      schoolCity: 'Palma',
      schoolContext: 'Rural',
    });
    expect(el().textContent).toContain('Configuración del centro educativo');
  });

  it('sin configuración deja el formulario vacío', () => {
    facade.settings.set(null);
    fixture.detectChanges();
    expect(component.schoolSettings().schoolName).toBe('IES A');
  });

  it('actualiza los campos al escribir y guarda al enviar', async () => {
    for (const [id, value] of [
      ['admin-school-name', 'IES B'],
      ['admin-school-city', 'Maó'],
      ['admin-school-context', 'Urbano'],
    ]) {
      const field = el().querySelector(`#${id}`) as HTMLInputElement;
      field.value = value!;
      field.dispatchEvent(new Event('input'));
    }
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    expect(facade.saveSettings).toHaveBeenCalledWith({
      name: 'IES B',
      educationalLevel: 'Maó',
      context: 'Urbano',
    });
    expect(component.isSaving()).toBe(false);
  });

  it('si falla el guardado vuelve a habilitar el botón', () => {
    facade.saveSettings.mockReturnValue(throwError(() => new Error('x')));
    component.save(new Event('submit'));
    expect(component.isSaving()).toBe(false);
  });

  it('muestra el botón de guardando mientras se guarda', () => {
    component.isSaving.set(true);
    fixture.detectChanges();
    expect(el().querySelector('button')!.textContent).toContain('Guardando...');
  });

  it('se traduce al catalán', () => {
    TestBed.inject(LayoutService).language.set('catalan');
    fixture.detectChanges();
    expect(el().textContent).toContain('Configuració del centre educatiu');
    expect(el().textContent).toContain('Desar la configuració');
  });
});
