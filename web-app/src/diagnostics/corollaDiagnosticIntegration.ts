import type {
  CorollaComponentRecord,
  CorollaVehicleConfig,
} from '../workshop/corolla/corollaData';
import type {
  CorollaCircuitDefinition,
  CorollaCircuitId,
} from '../workshop/corolla/corollaElectrical';
import { filterCorollaCircuits } from '../workshop/corolla/corollaElectrical';
import type { CorollaTrainingTask } from '../workshop/corolla/corollaTrainingTasks';
import { filterCorollaTrainingTasks } from '../workshop/corolla/corollaTrainingTasks';
import { getHarnessCircuitIdsForComponent } from '../workshop/corolla/corollaHarness';
import type { DiagnosticScenario, ManualSourceReference } from './types';
import { DIAGNOSTIC_SCENARIOS } from './simulationData';
import { DTC_LIBRARY } from './dtcLibrary';

const COMPONENT_CIRCUIT_MAP: Record<string, CorollaCircuitId[]> = {
  cor_start_battery: ['circuit_52', 'circuit_56'],
  cor_start_starter: ['circuit_52'],
  cor_mt_c59: ['circuit_52'],
  cor_mt_clutch_start_sw: ['circuit_52'],
  cor_at_a245e: ['circuit_142'],
  cor_at_torque_conv: ['circuit_142'],
  cor_at_ect_solenoid: ['circuit_142'],
  cor_at_pnp_sw: ['circuit_52', 'circuit_142'],
  cor_chg_alternator: ['circuit_56'],
  cor_ign_coils: ['circuit_52', 'circuit_58'],
  cor_fuel_injectors: ['circuit_58'],
  cor_elec_ecm: ['circuit_52', 'circuit_56', 'circuit_58', 'circuit_142', 'circuit_154'],
  cor_elec_er_rb: ['circuit_52', 'circuit_56'],
  cor_sensor_ckp: ['circuit_58'],
  cor_sensor_cmp: ['circuit_58'],
  cor_sensor_ect: ['circuit_58', 'circuit_142'],
  cor_sensor_maf: ['circuit_58'],
  cor_sensor_tps: ['circuit_58', 'circuit_142'],
  cor_sensor_knock: ['circuit_58'],
  cor_sensor_o2_up: ['circuit_58'],
  cor_sensor_o2_down: ['circuit_58'],
  cor_abs_ecu: ['circuit_154'],
  cor_abs_sensors: ['circuit_154'],
};

export interface ComponentLocationReference {
  label: string;
  note: string;
}

export interface ComponentDiagnosticLinks {
  componentId: string;
  locationReference: ComponentLocationReference | null;
  relatedScenarios: DiagnosticScenario[];
  relatedDtcCodes: string[];
  relatedCircuits: CorollaCircuitDefinition[];
  relatedTasks: CorollaTrainingTask[];
  diagnosticProcedureRefs: ManualSourceReference[];
  repairInstructionRefs: ManualSourceReference[];
  repairProcedureStatus: 'source_referenced' | 'source_unavailable' | 'not_mapped';
  sensorReferences: string[];
}

function dedupeReferences(references: ManualSourceReference[]): ManualSourceReference[] {
  const seen = new Set<string>();
  const result: ManualSourceReference[] = [];
  for (const reference of references) {
    const key = `${reference.manualId}|${reference.pdfFilename}|${reference.printedPage}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(reference);
  }
  return result;
}

function addRefs(
  map: Map<string, ManualSourceReference>,
  references: ManualSourceReference[],
): void {
  for (const reference of references) {
    const key = `${reference.manualId}|${reference.pdfFilename}|${reference.printedPage}`;
    if (!map.has(key)) map.set(key, reference);
  }
}

export function getCorollaComponentDiagnosticLinks(
  component: CorollaComponentRecord,
  config: CorollaVehicleConfig,
): ComponentDiagnosticLinks {
  const relatedScenarios = DIAGNOSTIC_SCENARIOS.filter((scenario) =>
    scenario.componentIds.includes(component.id),
  );

  const relatedDtcCodes = Array.from(
    new Set([
      ...relatedScenarios.map((scenario) => scenario.dtcCode),
      ...DTC_LIBRARY.filter(
        (dtc) => dtc.scenarioId && relatedScenarios.some((scenario) => scenario.id === dtc.scenarioId),
      ).map((dtc) => dtc.code),
    ]),
  );

  const circuitIds = new Set<CorollaCircuitId>([
    ...(COMPONENT_CIRCUIT_MAP[component.id] ?? []),
    ...getHarnessCircuitIdsForComponent(component.id),
    ...relatedScenarios.flatMap((scenario) => scenario.wiringCircuitIds),
  ]);
  const relatedCircuits = filterCorollaCircuits(config).filter((circuit) =>
    circuitIds.has(circuit.id),
  );

  const relatedTasks = filterCorollaTrainingTasks(config).filter((task) =>
    task.componentIds.includes(component.id),
  );

  const diagnosticRefs = new Map<string, ManualSourceReference>();
  const repairRefs = new Map<string, ManualSourceReference>();
  for (const scenario of relatedScenarios) {
    addRefs(diagnosticRefs, scenario.references);
    addRefs(repairRefs, scenario.repairProcedure.references);
  }

  const hasUnavailableRepair = relatedScenarios.some(
    (scenario) => scenario.repairProcedure.status === 'source_unavailable',
  );
  const repairProcedureStatus =
    relatedScenarios.length === 0
      ? 'not_mapped'
      : hasUnavailableRepair
        ? 'source_unavailable'
        : 'source_referenced';

  return {
    componentId: component.id,
    locationReference: component.sceneNodeId
      ? {
          label: '3D educational block position',
          note: 'Approximate procedural geometry for learning; not an OEM CAD location or connector pinout.',
        }
      : null,
    relatedScenarios,
    relatedDtcCodes,
    relatedCircuits,
    relatedTasks,
    diagnosticProcedureRefs: Array.from(diagnosticRefs.values()),
    repairInstructionRefs: dedupeReferences(Array.from(repairRefs.values())),
    repairProcedureStatus,
    sensorReferences: Array.from(new Set(relatedScenarios.map((scenario) => scenario.sensorReference))),
  };
}
