import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, Zap } from 'lucide-react';
import { SharedElectricalWorkbench } from '../workshop/electrical/SharedElectricalWorkbench';
import { ELECTRICAL_VEHICLE_CONFIGS, type VehicleId } from '../workshop/electrical';

const VEHICLE_OPTIONS: Array<{ id: VehicleId; label: string; workshopRoute: string }> = [
  { id: 'vitz-xp130', label: 'Toyota Vitz XP130', workshopRoute: '/workshop' },
  { id: 'corolla-zze130', label: 'Toyota Corolla 2004', workshopRoute: '/workshop/corolla-2004' },
];

function resolveVehicle(value: string | null): VehicleId {
  return value === 'corolla-zze130' ? 'corolla-zze130' : 'vitz-xp130';
}

/**
 * Standalone platform entry point for the shared electrical circuit twin.
 * It embeds the same workbench used inside the Vitz and Corolla workshops and
 * contains no production/backend mutation controls.
 */
export const ElectricalTwinPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const vehicleId = useMemo(() => resolveVehicle(searchParams.get('vehicle')), [searchParams]);
  const config = ELECTRICAL_VEHICLE_CONFIGS[vehicleId];
  const selectedOption = VEHICLE_OPTIONS.find((option) => option.id === vehicleId) ?? VEHICLE_OPTIONS[0];

  const selectVehicle = (nextId: VehicleId): void => {
    setSearchParams({ vehicle: nextId });
  };

  return (
    <div className="min-h-screen bg-[#060b13] text-slate-100">
      <header className="border-b border-white/10 bg-[#08111d]/95 px-4 py-3">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 p-2 text-cyan-300">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.25em] text-cyan-400">
                AutoFix AI · TVET practical training
              </p>
              <h1 className="text-lg font-bold leading-tight text-white">
                Shared Electrical Circuit Twin
              </h1>
              <p className="text-[10px] text-slate-400">
                {config.displayName} · {config.modelYears} · {config.engine}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-amber-200">
              <ShieldCheck className="h-3 w-3" /> Educational simulation only
            </span>
            <Link
              to="/workshops"
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Workshops
            </Link>
            <Link
              to="/dashboard"
              className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
            >
              Dashboard
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-3 p-3 md:p-4">
        <section
          aria-label="Vehicle selection"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#0a1420]/90 p-3"
        >
          <div>
            <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
              Vehicle configuration
            </h2>
            <p className="mt-0.5 text-[10px] leading-relaxed text-slate-400">
              Both vehicles share the same solver, measurement engine, explanation engine and repair
              verification workflow; only the data and scene mappings differ.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Vehicle">
            {VEHICLE_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={vehicleId === option.id}
                onClick={() => selectVehicle(option.id)}
                className={`rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition ${
                  vehicleId === option.id
                    ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-50'
                    : 'border-white/10 bg-slate-950/70 text-slate-300 hover:bg-white/[0.07]'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        <SharedElectricalWorkbench key={vehicleId} vehicleId={vehicleId} />

        <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#0a1420]/70 p-3 text-[10px] text-slate-400">
          <p>
            Open the full 3D workshop to keep using the existing guided modules, multimeter,
            diagnostics, wiring diagrams and training tasks.
          </p>
          <Link
            to={selectedOption.workshopRoute}
            className="rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1.5 text-[10px] font-bold text-cyan-100 hover:bg-cyan-400/20"
          >
            Open {selectedOption.label} workshop
          </Link>
        </section>
      </main>
    </div>
  );
};

export default ElectricalTwinPage;
