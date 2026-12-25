import React from 'react';
import type { CorollaComponentRecord, CorollaVehicleConfig } from './corollaData';
import type { CorollaCircuitDefinition } from './corollaElectrical';
import type { CorollaLang } from './corollaTranslations';
import { COROLLA_TRANSLATIONS } from './corollaTranslations';

interface CorollaFallback2DProps {
  lang: CorollaLang;
  config: CorollaVehicleConfig;
  components: CorollaComponentRecord[];
  circuits: CorollaCircuitDefinition[];
  selectedId: string | null;
  onSelectComponent: (id: string) => void;
}

export const CorollaFallback2D: React.FC<CorollaFallback2DProps> = ({
  lang,
  config,
  components,
  circuits,
  selectedId,
  onSelectComponent,
}) => {
  const t = COROLLA_TRANSLATIONS[lang];

  return (
    <div
      role="region"
      aria-label={t.fallbackTitle}
      className="flex h-full flex-col gap-4 overflow-y-auto rounded-xl border border-slate-700/80 bg-slate-900/90 p-4 text-slate-100"
    >
      <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">
        <p className="font-semibold">{t.fallbackTitle}</p>
        <p className="mt-1 text-xs text-amber-100/90">{t.fallbackReason}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-slate-700 bg-slate-950/60 p-3">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {t.componentsHeading} ({config.transmission})
          </h3>
          <ul className="space-y-1.5" role="listbox" aria-label={t.componentsHeading}>
            {components.map((comp) => {
              const isSelected = comp.id === selectedId;
              return (
                <li key={comp.id}>
                  <button
                    type="button"
                    onClick={() => onSelectComponent(comp.id)}
                    aria-pressed={isSelected}
                    className={`w-full rounded-md border px-2.5 py-1.5 text-left text-xs transition ${
                      isSelected
                        ? 'border-blue-400 bg-blue-500/20 text-white'
                        : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <span className="font-medium">{lang === 'am' ? comp.nameAm : comp.name}</span>
                    <span className="ml-2 text-[10px] text-slate-400">[{comp.classification}]</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="rounded-lg border border-slate-700 bg-slate-950/60 p-3">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {t.tabWiring} (EWD533U)
          </h3>
          <ul className="space-y-2">
            {circuits.map((c) => (
              <li key={c.id} className="rounded-md border border-slate-800 bg-slate-900 p-2 text-xs">
                <div className="font-semibold text-blue-300">
                  #{c.number} — {lang === 'am' ? c.titleAm : c.titleEn}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {c.pdfFilename} (pp. {c.printedPages})
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
