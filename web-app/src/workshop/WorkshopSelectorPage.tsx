import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Car } from 'lucide-react';

export interface WorkshopVehicleOption {
  id: string;
  name: string;
  subtitle: string;
  configuration: string;
  route: string;
  accentClassName: string;
}

export const WORKSHOP_VEHICLES: WorkshopVehicleOption[] = [
  {
    id: 'vitz-xp130',
    name: 'Toyota Vitz XP130',
    subtitle: 'Existing 3D training workshop with guided systems, diagnostics and practical tasks.',
    configuration: 'Target specification: 1NR-FE 1.3L · 2010–2014',
    route: '/workshop',
    accentClassName: 'border-cyan-400/40 from-cyan-500/15',
  },
  {
    id: 'corolla-2003-2008',
    name: 'Toyota Corolla 2003–2008',
    subtitle:
      'Separate verified 2004 ZZE130 workshop covering the 1ZZ-FE engine, cooling, lubrication and wiring.',
    configuration: 'Verified configuration: 2004 ZZE130 · 1ZZ-FE · C59 manual / A245E automatic',
    route: '/workshop/corolla-2004',
    accentClassName: 'border-amber-400/40 from-amber-500/15',
  },
];

export const WorkshopSelectorPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#070c14] text-slate-100">
      <header className="border-b border-slate-800 bg-slate-950/90 px-4 py-4">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-white">Vehicle workshops</h1>
            <p className="mt-1 text-xs text-slate-400">
              Choose a vehicle to open its independent 3D learning workshop.
            </p>
          </div>
          <a
            href="/dashboard"
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            Back to dashboard
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-5xl p-4">
        <section aria-label="Vehicle selector" className="space-y-4">
          <div className="flex items-center gap-2">
            <Car className="h-4 w-4 text-cyan-300" aria-hidden="true" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Vehicle selector
            </h2>
          </div>

          <ul className="grid gap-4 md:grid-cols-2">
            {WORKSHOP_VEHICLES.map((vehicle) => (
              <li key={vehicle.id}>
                <article
                  aria-labelledby={`${vehicle.id}-title`}
                  className={`flex h-full flex-col rounded-2xl border bg-gradient-to-b to-slate-900/70 p-5 ${vehicle.accentClassName}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                        Vehicle workshop
                      </p>
                      <h3 id={`${vehicle.id}-title`} className="mt-1 text-lg font-bold text-white">
                        {vehicle.name}
                      </h3>
                    </div>
                    <BookOpen className="h-6 w-6 shrink-0 text-slate-300" aria-hidden="true" />
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-slate-300">{vehicle.subtitle}</p>
                  <p className="mt-3 rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-400">
                    {vehicle.configuration}
                  </p>

                  <Link
                    to={vehicle.route}
                    aria-label={`Open ${vehicle.name} workshop`}
                    className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/15"
                  >
                    Open {vehicle.name} workshop
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </article>
              </li>
            ))}
          </ul>

          <div className="rounded-2xl border border-cyan-400/30 bg-gradient-to-b from-cyan-500/10 to-slate-900/70 p-5">
            <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              Shared training module
            </p>
            <h2 className="mt-1 text-lg font-bold text-white">Electrical Circuit Twin</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-300">
              Compare the Vitz XP130 and Corolla 2004 starting/charging circuits in one interactive
              schematic with simulated measurements, fault injection, repair verification,
              deterministic explanations and session assessment.
            </p>
            <Link
              to="/electrical-twin"
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 py-2 text-xs font-bold text-cyan-50 transition hover:bg-cyan-400/20"
            >
              Open shared electrical twin
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
};

export default WorkshopSelectorPage;
