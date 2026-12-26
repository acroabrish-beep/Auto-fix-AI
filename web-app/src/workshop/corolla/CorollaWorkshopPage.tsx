import React, { useMemo, useState } from 'react';
import {
  COROLLA_DEFAULT_CONFIG,
  COROLLA_STORAGE_KEY,
  COROLLA_VEHICLE_IDENTITY,
  filterCorollaComponents,
  type CorollaEquipmentState,
  type CorollaGradeSelection,
  type CorollaTransmission,
  type CorollaVehicleConfig,
} from './corollaData';
import { filterCorollaCircuits, type CorollaCircuitId } from './corollaElectrical';
import { filterCorollaTrainingTasks } from './corollaTrainingTasks';
import { COROLLA_ENGINE_FUNDAMENTALS } from './corollaEngineFundamentals';
import { COROLLA_COOLING_SYSTEM, COROLLA_LUBRICATION_SYSTEM } from './corollaCoolingLubrication';
import { COROLLA_FUEL_IGNITION } from './corollaFuelIgnition';
import { COROLLA_TRANSLATIONS, type CorollaLang } from './corollaTranslations';
import { CorollaWorkshopScene } from './CorollaWorkshopScene';

type CorollaTab = 'overview' | '3d' | 'wiring' | 'training';

function loadCompletedTasks(): string[] {
  try {
    const raw = window.localStorage.getItem(COROLLA_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { completedTasks?: string[] };
    return Array.isArray(parsed.completedTasks) ? parsed.completedTasks : [];
  } catch {
    return [];
  }
}

export const CorollaWorkshopPage: React.FC = () => {
  const [lang, setLang] = useState<CorollaLang>('en');
  const [tab, setTab] = useState<CorollaTab>('3d');
  const [config, setConfig] = useState<CorollaVehicleConfig>(COROLLA_DEFAULT_CONFIG);
  const [selectedId, setSelectedId] = useState<string | null>('cor_eng_1zzfe');
  const [selectedCircuitId, setSelectedCircuitId] = useState<CorollaCircuitId>('circuit_52');
  const [completedTasks, setCompletedTasks] = useState<string[]>(loadCompletedTasks);

  const t = COROLLA_TRANSLATIONS[lang];
  const components = useMemo(() => filterCorollaComponents(config, false), [config]);
  const circuits = useMemo(() => filterCorollaCircuits(config), [config]);
  const tasks = useMemo(() => filterCorollaTrainingTasks(config), [config]);

  const selectedComponent = useMemo(
    () => components.find((c) => c.id === selectedId) ?? null,
    [components, selectedId],
  );

  const activeCircuit = useMemo(
    () => circuits.find((c) => c.id === selectedCircuitId) ?? circuits[0] ?? null,
    [circuits, selectedCircuitId],
  );

  const toggleTaskComplete = (taskId: string) => {
    setCompletedTasks((prev) => {
      const next = prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId];
      try {
        window.localStorage.setItem(COROLLA_STORAGE_KEY, JSON.stringify({ completedTasks: next }));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-[#070c14] text-slate-100">
      <header className="border-b border-slate-800 bg-slate-950/90 px-4 py-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-white">{t.pageTitle}</h1>
            <p className="text-xs text-slate-400">{t.pageSubtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/workshops"
              className="rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              All workshops
            </a>
            <a
              href="/workshop"
              className="rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              Vitz XP130 workshop
            </a>
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'en' ? 'am' : 'en'))}
              className="rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {lang === 'en' ? 'አማርኛ (AM)' : 'English (EN)'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-4 p-4 lg:grid-cols-[300px_1fr]">
        {/* Configuration & Component List Sidebar */}
        <aside className="space-y-4">
          <section
            aria-label={t.configSection}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5"
          >
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              {t.configSection}
            </h2>
            <div className="space-y-3 text-xs">
              <div>
                <label htmlFor="corolla-tx" className="mb-1 block text-slate-300">
                  {t.transmissionLabel}
                </label>
                <select
                  id="corolla-tx"
                  value={config.transmission}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, transmission: e.target.value as CorollaTransmission }))
                  }
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                >
                  <option value="C59">C59 (5-Speed Manual)</option>
                  <option value="A245E">A245E (4-Speed Automatic)</option>
                </select>
              </div>

              <div>
                <label htmlFor="corolla-grade" className="mb-1 block text-slate-300">
                  {t.gradeLabel}
                </label>
                <select
                  id="corolla-grade"
                  value={config.grade}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, grade: e.target.value as CorollaGradeSelection }))
                  }
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                >
                  <option value="Select Grade">Select Grade</option>
                  <option value="CE">CE</option>
                  <option value="LE">LE</option>
                  <option value="S">S</option>
                  <option value="All">All (Filter Only)</option>
                </select>
              </div>

              <div>
                <label htmlFor="corolla-abs" className="mb-1 block text-slate-300">
                  {t.absLabel}
                </label>
                <select
                  id="corolla-abs"
                  value={config.abs}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, abs: e.target.value as CorollaEquipmentState }))
                  }
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                >
                  <option value="unknown">{t.unknownOption}</option>
                  <option value="equipped">{t.equippedOption}</option>
                  <option value="not_equipped">{t.notEquippedOption}</option>
                </select>
              </div>

              <div>
                <label htmlFor="corolla-moonroof" className="mb-1 block text-slate-300">
                  {t.moonRoofLabel}
                </label>
                <select
                  id="corolla-moonroof"
                  value={config.moonRoof}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, moonRoof: e.target.value as CorollaEquipmentState }))
                  }
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-100"
                >
                  <option value="unknown">{t.unknownOption}</option>
                  <option value="equipped">{t.equippedOption}</option>
                  <option value="not_equipped">{t.notEquippedOption}</option>
                </select>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              {t.componentsHeading} ({components.length})
            </h2>
            <div className="max-h-72 space-y-1 overflow-y-auto pr-1" role="listbox" aria-label={t.componentsHeading}>
              {components.map((comp) => (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => setSelectedId(comp.id)}
                  aria-pressed={comp.id === selectedId}
                  className={`w-full rounded-md border px-2.5 py-1.5 text-left text-xs transition ${
                    comp.id === selectedId
                      ? 'border-blue-400 bg-blue-500/20 text-white'
                      : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {lang === 'am' ? comp.nameAm : comp.name}
                </button>
              ))}
            </div>
          </section>
        </aside>

        {/* Main Workspace */}
        <section className="flex flex-col gap-4">
          <nav aria-label="Workshop Views" className="flex flex-wrap gap-2">
            {(
              [
                ['overview', t.tabOverview],
                ['3d', t.tab3D],
                ['wiring', t.tabWiring],
                ['training', t.tabTraining],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                aria-current={tab === key ? 'page' : undefined}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  tab === key
                    ? 'border-blue-500 bg-blue-600/25 text-white'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {tab === 'overview' && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-sm">
              <h2 className="text-base font-semibold text-white">
                {COROLLA_VEHICLE_IDENTITY.year} {COROLLA_VEHICLE_IDENTITY.make} {COROLLA_VEHICLE_IDENTITY.model} (
                {COROLLA_VEHICLE_IDENTITY.modelFamily})
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                {COROLLA_VEHICLE_IDENTITY.engine} · {COROLLA_VEHICLE_IDENTITY.displacementCc} cc ·{' '}
                {COROLLA_VEHICLE_IDENTITY.valvetrain} · {COROLLA_VEHICLE_IDENTITY.bodyType} ·{' '}
                {COROLLA_VEHICLE_IDENTITY.steering}
              </p>
              <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                {t.diagnosticsExcluded}
              </div>
              <div className="mt-4 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-300">
                  Phase 2.1 — {lang === 'am' ? 'የ 1ZZ-FE ሞተር መሠረታዊ እውቀት' : '1ZZ-FE Engine Fundamentals'}
                </h3>
                {COROLLA_ENGINE_FUNDAMENTALS.map((topic) => (
                  <div key={topic.id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs">
                    <div className="font-semibold text-white">{lang === 'am' ? topic.titleAm : topic.titleEn}</div>
                    <p className="mt-1 text-slate-300">{lang === 'am' ? topic.summaryAm : topic.summaryEn}</p>
                    <ul className="mt-2 list-disc space-y-0.5 pl-4 text-slate-300">
                      {(lang === 'am' ? topic.keyFactsAm : topic.keyFactsEn).map((fact, i) => (
                        <li key={i}>{fact}</li>
                      ))}
                    </ul>
                    <div className="mt-2 text-[11px] text-blue-300">
                      {t.sourceRefLabel}: {topic.sourceRef}
                    </div>
                  </div>
                ))}
                <h3 className="pt-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
                  Phase 2.2 — {lang === 'am' ? 'ማቀዝቀዣ ሲስተም' : 'Cooling System'}
                </h3>
                {COROLLA_COOLING_SYSTEM.map((topic) => (
                  <div key={topic.id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs">
                    <div className="font-semibold text-white">{lang === 'am' ? topic.titleAm : topic.titleEn}</div>
                    <p className="mt-1 text-slate-300">{lang === 'am' ? topic.summaryAm : topic.summaryEn}</p>
                    <ul className="mt-2 list-disc space-y-0.5 pl-4 text-slate-300">
                      {(lang === 'am' ? topic.keyFactsAm : topic.keyFactsEn).map((fact, i) => (
                        <li key={i}>{fact}</li>
                      ))}
                    </ul>
                    <div className="mt-2 text-[11px] text-cyan-300">
                      {t.sourceRefLabel}: {topic.sourceRef}
                    </div>
                  </div>
                ))}
                <h3 className="pt-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                  Phase 2.3 — {lang === 'am' ? 'የዘይት ማዘዋወሪያ ሲስተም' : 'Lubrication System'}
                </h3>
                {COROLLA_LUBRICATION_SYSTEM.map((topic) => (
                  <div key={topic.id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs">
                    <div className="font-semibold text-white">{lang === 'am' ? topic.titleAm : topic.titleEn}</div>
                    <p className="mt-1 text-slate-300">{lang === 'am' ? topic.summaryAm : topic.summaryEn}</p>
                    <ul className="mt-2 list-disc space-y-0.5 pl-4 text-slate-300">
                      {(lang === 'am' ? topic.keyFactsAm : topic.keyFactsEn).map((fact, i) => (
                        <li key={i}>{fact}</li>
                      ))}
                    </ul>
                    <div className="mt-2 text-[11px] text-amber-300">
                      {t.sourceRefLabel}: {topic.sourceRef}
                    </div>
                  </div>
                ))}
                <h3 className="pt-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  {lang === 'am'
                    ? 'ተጨማሪ የተረጋገጠ ይዘት — ነዳጅ እና ኢግኒሽን'
                    : 'Additional Verified Content — Fuel & Ignition'}
                </h3>
                {COROLLA_FUEL_IGNITION.map((topic) => (
                  <div key={topic.id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs">
                    <div className="font-semibold text-white">{lang === 'am' ? topic.titleAm : topic.titleEn}</div>
                    <p className="mt-1 text-slate-300">{lang === 'am' ? topic.summaryAm : topic.summaryEn}</p>
                    <ul className="mt-2 list-disc space-y-0.5 pl-4 text-slate-300">
                      {(lang === 'am' ? topic.keyFactsAm : topic.keyFactsEn).map((fact, i) => (
                        <li key={i}>{fact}</li>
                      ))}
                    </ul>
                    <div className="mt-2 text-[11px] text-emerald-300">
                      {t.sourceRefLabel}: {topic.sourceRef}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === '3d' && (
            <CorollaWorkshopScene
              lang={lang}
              config={config}
              components={components}
              circuits={circuits}
              selectedId={selectedId}
              onSelectComponent={setSelectedId}
            />
          )}

          {tab === 'wiring' && (
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex flex-wrap gap-2">
                {circuits.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCircuitId(c.id)}
                    aria-pressed={activeCircuit?.id === c.id}
                    className={`rounded-md border px-3 py-1.5 text-xs ${
                      activeCircuit?.id === c.id
                        ? 'border-blue-400 bg-blue-500/20 text-white'
                        : 'border-slate-700 bg-slate-950 text-slate-300'
                    }`}
                  >
                    #{c.number} {lang === 'am' ? c.titleAm : c.titleEn}
                  </button>
                ))}
              </div>
              {activeCircuit && (
                <div className="space-y-3 rounded-lg border border-slate-800 bg-slate-950/80 p-3 text-xs">
                  <div className="font-semibold text-blue-300">
                    EWD533U · {activeCircuit.pdfFilename} (pp. {activeCircuit.printedPages})
                  </div>
                  <p className="text-slate-300">
                    {lang === 'am' ? activeCircuit.coverageNoteAm : activeCircuit.coverageNoteEn}
                  </p>
                  <div className="grid gap-2 md:grid-cols-2">
                    <div>
                      <h3 className="mb-1 font-semibold text-slate-200">Nodes</h3>
                      <ul className="space-y-1">
                        {activeCircuit.nodes
                          .filter((n) => !n.transmissionGate || n.transmissionGate === config.transmission)
                          .map((n) => (
                            <li key={n.code} className="rounded border border-slate-800 bg-slate-900 px-2 py-1">
                              <span className="font-mono text-blue-300">{n.code}</span> —{' '}
                              {lang === 'am' ? n.labelAm : n.labelEn}
                            </li>
                          ))}
                      </ul>
                    </div>
                    <div>
                      <h3 className="mb-1 font-semibold text-slate-200">Verified Relationships</h3>
                      <ul className="space-y-1">
                        {activeCircuit.edges
                          .filter((e) => !e.transmissionGate || e.transmissionGate === config.transmission)
                          .map((e, idx) => (
                            <li key={idx} className="rounded border border-slate-800 bg-slate-900 px-2 py-1">
                              <span className="font-mono text-emerald-300">
                                {e.from} → {e.to}
                              </span>
                              : {lang === 'am' ? e.relationshipAm : e.relationshipEn}
                            </li>
                          ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'training' && (
            <div className="space-y-3">
              {tasks.map((task) => {
                const done = completedTasks.includes(task.id);
                return (
                  <div key={task.id} className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-white">
                          {lang === 'am' ? task.titleAm : task.titleEn}
                        </h3>
                        <p className="mt-1 text-slate-300">
                          {lang === 'am' ? task.objectiveAm : task.objectiveEn}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleTaskComplete(task.id)}
                        aria-pressed={done}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                          done
                            ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-700 bg-slate-800 text-slate-200'
                        }`}
                      >
                        {done ? t.completedBadge : t.markComplete}
                      </button>
                    </div>
                    <p className="mt-2 text-slate-400">{lang === 'am' ? task.instructionsAm : task.instructionsEn}</p>
                    <p className="mt-1 text-[11px] text-blue-300">
                      {t.sourceRefLabel}: {task.sourceRef}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Component Info Panel */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
            {selectedComponent ? (
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-white">
                    {lang === 'am' ? selectedComponent.nameAm : selectedComponent.name}
                  </h3>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                    {selectedComponent.classification}
                  </span>
                  <span className="rounded bg-blue-500/20 px-2 py-0.5 text-[10px] text-blue-200">
                    {selectedComponent.status}
                  </span>
                </div>
                <p className="mt-1.5 text-slate-300">
                  {lang === 'am' ? selectedComponent.descriptionAm : selectedComponent.descriptionEn}
                </p>
                <div className="mt-2 text-[11px] text-slate-400">
                  {t.sourceRefLabel}:{' '}
                  {selectedComponent.sources.map((s) => `${s.manualId} (${s.pdfFilename}, ${s.printedPage})`).join(' · ')}
                </div>
              </div>
            ) : (
              <p className="text-slate-400">{t.selectComponentPrompt}</p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};

export default CorollaWorkshopPage;
