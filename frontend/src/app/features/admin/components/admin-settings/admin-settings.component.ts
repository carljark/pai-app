import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminFacade } from '../../services/admin.facade';
import { TranslationService } from '../../../../services/translation.service';

/** Datos del centro que la IA usa para adaptar los proyectos a su contexto. */
@Component({
  selector: 'app-admin-settings',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './admin-settings.component.html',
  styleUrl: './admin-settings.component.scss',
})
export class AdminSettingsComponent {
  private adminFacade = inject(AdminFacade);
  t = inject(TranslationService).t;

  schoolSettings = signal({ schoolName: '', schoolCity: '', schoolContext: '' });
  isSaving = signal(false);

  constructor() {
    this.adminFacade.loadSettings();
    effect(() => {
      const s = this.adminFacade.settings();
      if (s)
        this.schoolSettings.set({
          schoolName: s.name,
          schoolCity: s.educationalLevel,
          schoolContext: s.context,
        });
    });
  }

  update(field: 'schoolName' | 'schoolCity' | 'schoolContext', value: string) {
    this.schoolSettings.update((s) => ({ ...s, [field]: value }));
  }

  save(e: Event) {
    e.preventDefault();
    this.isSaving.set(true);
    const s = this.schoolSettings();
    this.adminFacade
      .saveSettings({
        name: s.schoolName,
        educationalLevel: s.schoolCity,
        context: s.schoolContext,
      })
      .subscribe({
        next: () => this.isSaving.set(false),
        error: () => this.isSaving.set(false),
      });
  }
}
