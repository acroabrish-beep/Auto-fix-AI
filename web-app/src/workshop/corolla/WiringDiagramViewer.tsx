import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CorollaComponentRecord, CorollaVehicleConfig } from './corollaData';
import type { CorollaCircuitDefinition, CorollaCircuitId } from './corollaElectrical';
import { getCorollaComponentDiagnosticLinks } from '../../diagnostics/corollaDiagnosticIntegration';
import {
  COROLLA_HARNESS_DISCLAIMER,
  getCircuitNodeComponentId,
  getHarnessBranchesForCircuit,
} from './corollaHarness';

interface WiringDiagramViewerProps {
  activeCircuit: CorollaCircuitDefinition | null;
  config: CorollaVehicleConfig;
  components: CorollaComponentRecord[];
  selectedComponentId?: string | null;
  onSelectComponent?: (componentId: string) => void;
  onSelectCircuit?: (circuitId: CorollaCircuitId) => void;
}

function encodeAssetPath(path: string): string {
  return encodeURI(path);
}

/**
 * Shows the bundled original EWD533U PDF alongside a clearly labelled
 * educational topology summary. If the verified source asset is missing, the
 * viewer says SOURCE NOT AVAILABLE instead of fabricating an OEM diagram.
 */
export const WiringDiagramViewer: React.FC<WiringDiagramViewerProps> = ({
  activeCircuit,
  config,
  components,
  selectedComponentId = null,
  onSelectComponent,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragOrigin, setDragOrigin] = useState<{ x: number; y: number } | null>(null);
  const [sourceError, setSourceError] = useState(false);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);

  // Reset viewer interaction when the selected source circuit changes.
  useEffect(() => {
    setSourceError(false);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setDragOrigin(null);
  }, [activeCircuit?.id]);

  const relatedComponents = useMemo(() => {
    if (!activeCircuit) return [];
    return components.filter((component) =>
      getCorollaComponentDiagnosticLinks(component, config).relatedCircuits.some(
        (circuit) => circuit.id === activeCircuit.id,
      ),
    );
  }, [activeCircuit, components, config]);

  const selectedComponent = useMemo(
    () =>
      selectedComponentId
        ? components.find((component) => component.id === selectedComponentId) ?? null
        : null,
    [components, selectedComponentId],
  );

  const selectedLinks = useMemo(() => {
    if (!selectedComponent) return null;
    return getCorollaComponentDiagnosticLinks(selectedComponent, config);
  }, [selectedComponent, config]);

  const circuitBranches = useMemo(
    () => (activeCircuit ? getHarnessBranchesForCircuit(activeCircuit.id) : []),
    [activeCircuit],
  );

  const sourceAvailable = Boolean(activeCircuit?.assetPath) && !sourceError;
  const selectedSynchronized = Boolean(
    activeCircuit &&
      selectedComponent &&
      selectedLinks?.relatedCircuits.some((circuit) => circuit.id === activeCircuit.id),
  );

  if (!activeCircuit) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs text-slate-300">
        No verified wiring circuit is available for the current vehicle configuration.
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="font-semibold text-blue-300">
            EWD533U · {activeCircuit.pdfFilename} (pp. {activeCircuit.printedPages})
          </div>
          <p className="mt-1 text-slate-300">{activeCircuit.coverageNoteEn}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((value) => Math.min(2, Number((value + 0.1).toFixed(2))))}
            className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-slate-200 hover:bg-slate-800"
            aria-label="Zoom in wiring topology"
          >
            Zoom in
          </button>
          <button
            type="button"
            onClick={() => setZoom((value) => Math.max(0.6, Number((value - 0.1).toFixed(2))))}
            className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-slate-200 hover:bg-slate-800"
            aria-label="Zoom out wiring topology"
          >
            Zoom out
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-slate-200 hover:bg-slate-800"
          >
            Reset view
          </button>
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <section className="rounded-lg border border-slate-800 bg-slate-950/80 p-3">
          <h3 className="font-semibold text-slate-100">Original verified source PDF</h3>
          <p className="mt-1 text-[11px] text-slate-400">
            Bundled archive copy of EWD533U {activeCircuit.pdfFilename}. The PDF is displayed
            directly; no OEM diagram is redrawn or fabricated here.
          </p>
          {sourceAvailable ? (
            <div className="mt-2 space-y-2">
              <iframe
                title={`Original EWD533U source PDF: ${activeCircuit.pdfFilename}`}
                src={encodeAssetPath(activeCircuit.assetPath ?? '')}
                className="h-80 w-full rounded border border-slate-700 bg-white"
                onError={() => setSourceError(true)}
              />
              <a
                href={encodeAssetPath(activeCircuit.assetPath ?? '')}
                target="_blank"
                rel="noreferrer"
                className="inline-block rounded-md border border-blue-500/50 bg-blue-500/10 px-2.5 py-1 text-blue-200 hover:bg-blue-500/20"
              >
                Open original EWD533U PDF
              </a>
            </div>
          ) : (
            <div
              role="alert"
              className="mt-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 font-semibold text-amber-200"
            >
              SOURCE NOT AVAILABLE — verified source PDF asset is not bundled for this circuit.
            </div>
          )}
        </section>

        <section className="rounded-lg border border-slate-800 bg-slate-950/80 p-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-semibold text-slate-100">Verified circuit summary</h3>
              <p className="mt-1 text-[11px] text-slate-400">
                Educational topology summary from verified metadata — not an OEM wiring diagram.
              </p>
              {selectedSynchronized && selectedComponent && (
                <p
                  role="status"
                  className="mt-1 rounded border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 text-[10px] text-cyan-100"
                >
                  Synchronized selection: {selectedComponent.name} → EWD533U Circuit #{activeCircuit.number}
                </p>
              )}
            </div>
            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
              Scale: {Math.round(zoom * 100)}%
            </span>
          </div>

          <div
            data-testid="wiring-topology-map"
            className="mt-2 max-h-56 cursor-grab touch-none overflow-hidden rounded border border-slate-800 bg-slate-900/80 active:cursor-grabbing"
            onPointerDown={(event) => {
              setDragOrigin({ x: event.clientX, y: event.clientY });
              lastPointerRef.current = { x: event.clientX, y: event.clientY };
            }}
            onPointerMove={(event) => {
              if (!dragOrigin || !lastPointerRef.current) return;
              const dx = event.clientX - lastPointerRef.current.x;
              const dy = event.clientY - lastPointerRef.current.y;
              lastPointerRef.current = { x: event.clientX, y: event.clientY };
              setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
            }}
            onPointerUp={() => {
              setDragOrigin(null);
              lastPointerRef.current = null;
            }}
            onPointerLeave={() => {
              setDragOrigin(null);
              lastPointerRef.current = null;
            }}
          >
            <div
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'top left',
              }}
              className="p-3"
            >
              <div className="mb-2 flex flex-wrap gap-1.5">
                {activeCircuit.nodes.map((node) => {
                  const mappedId = getCircuitNodeComponentId(activeCircuit.id, node.code);
                  const mappedComponent = mappedId
                    ? components.find((component) => component.id === mappedId)
                    : undefined;
                  const content = (
                    <>
                      <span className="font-mono text-blue-300">{node.code}</span> · {node.labelEn}
                    </>
                  );
                  if (mappedComponent && onSelectComponent) {
                    const active = selectedComponentId === mappedComponent.id;
                    return (
                      <button
                        key={node.code}
                        type="button"
                        aria-pressed={active}
                        title={`Select ${mappedComponent.name} in the 3D workshop and synchronize its harness highlight`}
                        onClick={() => onSelectComponent(mappedComponent.id)}
                        className={`rounded border px-2 py-1 text-left text-[10px] transition ${
                          active
                            ? 'border-cyan-300/80 bg-cyan-400/20 text-white'
                            : 'border-blue-500/30 bg-blue-500/10 text-blue-100 hover:border-cyan-300/50 hover:bg-blue-500/20'
                        }`}
                      >
                        {content}
                      </button>
                    );
                  }
                  return (
                    <span
                      key={node.code}
                      className="rounded border border-blue-500/30 bg-blue-500/10 px-2 py-1 text-[10px] text-blue-100"
                    >
                      {content}
                    </span>
                  );
                })}
              </div>
              {circuitBranches.length > 0 && (
                <div className="mb-2 rounded border border-amber-400/20 bg-amber-400/[0.06] p-2">
                  <div className="text-[9px] font-bold uppercase tracking-widest text-amber-300">
                    Synchronized 3D harness branches (educational routing)
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {circuitBranches.map((branch) => (
                      <button
                        key={branch.id}
                        type="button"
                        disabled={!onSelectComponent}
                        aria-pressed={selectedComponentId === branch.id}
                        onClick={() => onSelectComponent?.(branch.id)}
                        title={`${branch.circuitName} — click to highlight branch in 3D`}
                        className={`rounded border px-2 py-1 text-[10px] font-semibold ${
                          selectedComponentId === branch.id
                            ? 'border-amber-300/80 bg-amber-400/20 text-amber-50'
                            : 'border-amber-400/30 bg-slate-950/60 text-amber-100 hover:bg-amber-400/10'
                        } disabled:cursor-default`}
                      >
                        {branch.shortName}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1 text-[9px] leading-snug text-amber-200/70">
                    {COROLLA_HARNESS_DISCLAIMER}
                  </p>
                </div>
              )}
              <ul className="space-y-1">
                {activeCircuit.edges.map((edge, index) => (
                  <li
                    key={`${edge.from}-${edge.to}-${index}`}
                    className="rounded border border-slate-800 bg-slate-950 px-2 py-1 text-[10px] text-slate-300"
                  >
                    <span className="font-mono text-emerald-300">
                      {edge.from} → {edge.to}
                    </span>
                    : {edge.relationshipEn}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <p className="mt-1 text-[10px] text-slate-500">
            Drag the map to pan. Zoom controls apply to this educational summary; use the PDF
            viewer controls for the original source PDF.
          </p>
        </section>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <h3 className="font-semibold text-slate-100">Connector identification</h3>
          {activeCircuit.connectorIds.length > 0 ? (
            <p className="mt-1 font-mono text-[11px] text-cyan-200">
              {activeCircuit.connectorIds.join(' · ')}
            </p>
          ) : (
            <p className="mt-1 text-slate-400">No verified connector IDs recorded.</p>
          )}
          <p className="mt-1 text-[10px] text-slate-500">
            Connector codes are from the verified source metadata; pinout details are not expanded.
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <h3 className="font-semibold text-slate-100">Fuse & relay references</h3>
          {activeCircuit.fuseRelayReferences.length > 0 ? (
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-amber-200">
              {activeCircuit.fuseRelayReferences.map((reference) => (
                <li key={reference}>{reference}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-slate-400">
              No verified fuse/relay references are recorded for this circuit.
            </p>
          )}
          <p className="mt-1 text-[10px] text-slate-500">
            See EWD533U 20 relay locations.pdf for the verified engine-room block layout.
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          <h3 className="font-semibold text-slate-100">ECU & connector signal references</h3>
          {activeCircuit.ecuSignalReferences.length > 0 ? (
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-emerald-200">
              {activeCircuit.ecuSignalReferences.map((reference) => (
                <li key={reference}>{reference}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-slate-400">
              No verified ECU signal references are recorded for this circuit.
            </p>
          )}
          <p className="mt-1 text-[10px] text-slate-500">
            Only verified signal relationships present in the source metadata are listed.
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
        <h3 className="font-semibold text-slate-100">Related components in current configuration</h3>
        {relatedComponents.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {relatedComponents.map((component) => {
              const isSelected = component.id === selectedComponentId;
              const linked = Boolean(
                selectedLinks?.relatedCircuits.some((circuit) => circuit.id === activeCircuit.id),
              );
              return (
                <button
                  key={component.id}
                  type="button"
                  onClick={() => onSelectComponent?.(component.id)}
                  disabled={!onSelectComponent}
                  aria-pressed={isSelected}
                  className={`rounded-md border px-2.5 py-1 text-[11px] ${
                    isSelected
                      ? 'border-blue-400 bg-blue-500/20 text-white'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-blue-500/50'
                  } disabled:cursor-default`}
                >
                  {component.name}
                  {linked && !isSelected ? ' · selected component circuit' : ''}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="mt-1 text-slate-400">
            No workshop component records map to this circuit in the current configuration.
          </p>
        )}
        <p className="mt-2 text-[10px] text-slate-500">
          Component-to-diagram navigation uses verified circuit metadata and current configuration
          gating. Unsupported or hidden components are excluded.
        </p>
      </div>
    </div>
  );
};
