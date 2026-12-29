import type { CorollaCircuitId } from './corollaElectrical';

export type CorollaHarnessMode = 'normal' | 'xray' | 'overlay';
export type CorollaVec3 = readonly [number, number, number];

export interface CorollaHarnessLegendItem {
  id: string;
  label: string;
  swatch: string;
  note: string;
}

export interface CorollaHarnessBranch {
  id: string;
  name: string;
  shortName: string;
  circuitName: string;
  circuitGroup: string;
  purpose: string;
  source: string;
  destination: string;
  relatedComponent: string;
  legendId: string;
  wireHex: number;
  circuits: readonly CorollaCircuitId[];
  connectedComponentIds: readonly string[];
  paths: readonly (readonly CorollaVec3[])[];
  routingNote: string;
  sourceReference: string;
}

export interface CorollaHarnessConnector {
  id: string;
  name: string;
  shortName: string;
  branchId: string;
  position: CorollaVec3;
  legendId: string;
  connectedComponentIds: readonly string[];
  locationNote: string;
  sourceReference: string;
}

export const COROLLA_HARNESS_LEGEND: readonly CorollaHarnessLegendItem[] = [
  { id: 'trunk', label: 'Main trunk', swatch: '#94a3b8', note: 'Engine harness trunk between ECM and engine bay' },
  { id: 'power', label: 'Battery power', swatch: '#ef4444', note: 'Unswitched battery positive feed (educational color)' },
  { id: 'ground', label: 'Ground return', swatch: '#9ca3af', note: 'Engine/chassis ground strap (educational color)' },
  { id: 'starter', label: 'Starter branch', swatch: '#f97316', note: 'Starter control/feed branch (educational color)' },
  { id: 'charging', label: 'Charging', swatch: '#3b82f6', note: 'Alternator output branch (educational color)' },
  { id: 'ignition', label: 'Ignition coils', swatch: '#eab308', note: 'Coil control branch (educational color)' },
  { id: 'injector', label: 'Fuel injectors', swatch: '#22c55e', note: 'Injector branch (educational color)' },
  { id: 'sensor', label: 'Engine sensors', swatch: '#a855f7', note: 'Engine sensor signal branch (educational color)' },
  { id: 'o2', label: 'Oxygen sensors', swatch: '#14b8a6', note: 'Upstream/downstream O2 branch (educational color)' },
];

export const COROLLA_HARNESS_DISCLAIMER =
  'Plausible educational harness routing and color coding only — not OEM harness geometry, connector IDs, pin numbers, terminal codes or OEM wire colors.';

const ENGINE_CONTROL_REF = 'EWD533U 58 engine control.pdf pp. 58–60 (circuit relationship); educational routing approximation';
const POWER_REF = 'EWD533U 52 engine control / starting and 56 charging scope references; educational branch topology';
const HARNESS_GEOMETRY_REF = 'Educational approximate geometry — no OEM harness measurements are claimed';

/**
 * Routed engine harness branches in engineGroup local coordinates
 * (the engine group is offset below the body origin). Paths are intentionally
 * routed around the outside/top of the engine and accessories rather than
 * through castings. All paths remain approximate training geometry.
 */
export const COROLLA_HARNESS_BRANCHES: readonly CorollaHarnessBranch[] = [
  {
    id: 'cor_harness_main',
    name: 'Main Engine Harness Trunk',
    shortName: 'Main trunk',
    circuitName: 'Engine control harness trunk',
    circuitGroup: 'Main engine harness',
    purpose: 'Carries grouped engine-control wiring between the ECM and the engine-bay relay/junction area.',
    source: 'ECM connector',
    destination: 'Engine-room relay block and sensor junction',
    relatedComponent: 'cor_elec_ecm',
    legendId: 'trunk',
    wireHex: 0x94a3b8,
    circuits: ['circuit_58', 'circuit_52'],
    connectedComponentIds: ['cor_elec_ecm', 'cor_elec_er_rb', 'cor_conn_ecm', 'cor_conn_relay', 'cor_conn_sensors'],
    paths: [
      [
        [0.56, 0.86, 1.24],
        [0.5, 0.92, 1.12],
        [0.25, 0.93, 1.03],
        [0, 0.93, 1.02],
        [-0.3, 0.92, 1.03],
        [-0.5, 0.88, 1.14],
        [-0.62, 0.86, 1.21],
      ],
    ],
    routingNote: 'Routed above the intake side of the engine along the firewall/cowl gap. Approximate path; clips are suggested at the junctions.',
    sourceReference: HARNESS_GEOMETRY_REF,
  },
  {
    id: 'cor_harness_power',
    name: 'Battery Power Feed Branch',
    shortName: 'Battery power',
    circuitName: 'Battery positive feed to engine-room relay block',
    circuitGroup: 'Power distribution',
    purpose: 'Represents unswitched battery positive feed from the battery positive terminal toward the relay/fuse block.',
    source: 'Battery positive terminal',
    destination: 'Engine-room relay block',
    relatedComponent: 'cor_start_battery',
    legendId: 'power',
    wireHex: 0xef4444,
    circuits: ['circuit_52', 'circuit_56'],
    connectedComponentIds: ['cor_start_battery', 'cor_elec_er_rb', 'cor_conn_battery', 'cor_conn_relay'],
    paths: [
      [
        [-0.53, 0.73, 1.71],
        [-0.58, 0.8, 1.57],
        [-0.66, 0.86, 1.36],
        [-0.62, 0.86, 1.22],
      ],
    ],
    routingNote: 'Routes down the left-hand fender apron from the battery positive post to the relay block area, clear of the engine block.',
    sourceReference: POWER_REF,
  },
  {
    id: 'cor_harness_ground',
    name: 'Engine and Battery Ground Branch',
    shortName: 'Ground return',
    circuitName: 'Engine block ground strap and battery negative ground',
    circuitGroup: 'Ground return',
    purpose: 'Represents engine/chassis grounding and the battery negative return path used by starter and charging circuits.',
    source: 'Cylinder head/block and battery negative terminal',
    destination: 'Chassis/body ground points',
    relatedComponent: 'cor_start_battery',
    legendId: 'ground',
    wireHex: 0x9ca3af,
    circuits: ['circuit_52', 'circuit_56'],
    connectedComponentIds: ['cor_eng_1zzfe', 'cor_start_battery', 'cor_start_starter', 'cor_chg_alternator'],
    paths: [
      [
        [0.32, 0.86, 1.2],
        [0.42, 0.92, 1.03],
        [0.56, 0.93, 1.0],
        [0.68, 0.89, 1.0],
      ],
      [
        [-0.67, 0.72, 1.71],
        [-0.72, 0.67, 1.55],
        [-0.7, 0.6, 1.32],
        [-0.68, 0.55, 1.25],
      ],
    ],
    routingNote: 'Upper strap routes around the rear/right side of the cylinder head to the cowl ground; battery negative cable runs down the left fender to a separate body ground. Ground routing is approximate.',
    sourceReference: POWER_REF,
  },
  {
    id: 'cor_harness_starter',
    name: 'Starter Control and Feed Branch',
    shortName: 'Starter branch',
    circuitName: 'Starter motor control/feed circuit branch',
    circuitGroup: 'Starting system',
    purpose: 'Represents the gated starter control/feed path from the relay block/start circuit to the starter motor. Includes C59 clutch or A245E P/N interlock in the simulation logic.',
    source: 'Engine-room relay block / ignition start circuit',
    destination: 'Starter motor solenoid terminal (approximate)',
    relatedComponent: 'cor_start_starter',
    legendId: 'starter',
    wireHex: 0xf97316,
    circuits: ['circuit_52'],
    connectedComponentIds: ['cor_elec_er_rb', 'cor_start_starter', 'cor_mt_clutch_start_sw', 'cor_at_pnp_sw', 'cor_conn_starter'],
    paths: [
      [
        [-0.62, 0.84, 1.19],
        [-0.62, 0.78, 1.34],
        [-0.56, 0.66, 1.61],
        [-0.32, 0.38, 1.64],
        [-0.18, 0.35, 1.48],
        [-0.18, 0.35, 1.31],
      ],
    ],
    routingNote: 'Routes around the front of the transaxle and beneath the starter body to an approximate lower/solenoid area terminal, avoiding passage through the engine or transaxle castings.',
    sourceReference: 'EWD533U 52 engine control / starting scope; educational routing approximation',
  },
  {
    id: 'cor_harness_charging',
    name: 'Charging Output Branch',
    shortName: 'Charging',
    circuitName: 'Generator output to battery positive',
    circuitGroup: 'Charging system',
    purpose: 'Represents alternator output feed toward the battery positive/charging fuse path.',
    source: 'Alternator output terminal (approximate)',
    destination: 'Battery positive terminal',
    relatedComponent: 'cor_chg_alternator',
    legendId: 'charging',
    wireHex: 0x3b82f6,
    circuits: ['circuit_56'],
    connectedComponentIds: ['cor_chg_alternator', 'cor_start_battery', 'cor_conn_alternator', 'cor_conn_battery'],
    paths: [
      [
        [0.45, 0.71, 1.77],
        [0.52, 0.82, 1.82],
        [0.35, 0.88, 1.88],
        [0.0, 0.9, 1.9],
        [-0.38, 0.88, 1.86],
        [-0.5, 0.82, 1.79],
        [-0.53, 0.73, 1.71],
      ],
    ],
    routingNote: 'Routes over the top-front of the engine bay along the radiator support toward the battery positive post. Approximate routing only.',
    sourceReference: POWER_REF,
  },
  {
    id: 'cor_harness_ignition',
    name: 'Ignition Coil Harness Branch',
    shortName: 'Ignition coils',
    circuitName: 'Ignition coil control branch (four coil-on-plug positions)',
    circuitGroup: 'Ignition system',
    purpose: 'Represents grouped coil control wiring to four coil-on-plug positions along the valve cover.',
    source: 'ECM / main engine harness junction',
    destination: 'Ignition coils 1–4 positions',
    relatedComponent: 'cor_ign_coils',
    legendId: 'ignition',
    wireHex: 0xeab308,
    circuits: ['circuit_58', 'circuit_52'],
    connectedComponentIds: ['cor_ign_coils', 'cor_elec_ecm', 'cor_conn_coils'],
    paths: [
      [
        [0.46, 0.92, 1.12],
        [0.44, 1.02, 1.22],
        [0.4, 1.05, 1.32],
        [0.1, 1.06, 1.33],
        [-0.15, 1.06, 1.33],
      ],
      [
        [0.28, 1.05, 1.32],
        [0.28, 1.02, 1.36],
      ],
      [
        [0.16, 1.05, 1.32],
        [0.16, 1.02, 1.36],
      ],
      [
        [0.04, 1.05, 1.32],
        [0.04, 1.02, 1.36],
      ],
      [
        [-0.08, 1.05, 1.32],
        [-0.08, 1.02, 1.36],
      ],
    ],
    routingNote: 'Runs above the coil tops (clear of the valve cover) with short drops toward each coil connector position. Branch ends approximate.',
    sourceReference: ENGINE_CONTROL_REF,
  },
  {
    id: 'cor_harness_injector',
    name: 'Fuel Injector Harness Branch',
    shortName: 'Injectors',
    circuitName: 'Fuel injector control branch (four cylinder positions)',
    circuitGroup: 'Fuel injection',
    purpose: 'Represents grouped injector wiring to four intake-side injector positions.',
    source: 'ECM / main engine harness junction',
    destination: 'Fuel injectors 1–4 positions',
    relatedComponent: 'cor_fuel_injectors',
    legendId: 'injector',
    wireHex: 0x22c55e,
    circuits: ['circuit_58'],
    connectedComponentIds: ['cor_fuel_injectors', 'cor_elec_ecm', 'cor_conn_injectors'],
    paths: [
      [
        [0.5, 0.9, 1.1],
        [0.36, 0.84, 1.08],
        [0.28, 0.81, 1.09],
        [-0.14, 0.82, 1.09],
      ],
      [
        [0.28, 0.81, 1.09],
        [0.28, 0.78, 1.13],
      ],
      [
        [0.16, 0.81, 1.09],
        [0.16, 0.78, 1.13],
      ],
      [
        [0.04, 0.81, 1.09],
        [0.04, 0.78, 1.13],
      ],
      [
        [-0.08, 0.81, 1.09],
        [-0.08, 0.78, 1.13],
      ],
    ],
    routingNote: 'Runs just above the intake manifold runners with short drops toward each injector position, clear of the cylinder head casting.',
    sourceReference: ENGINE_CONTROL_REF,
  },
  {
    id: 'cor_harness_sensor',
    name: 'Engine Sensor Harness Branch',
    shortName: 'Engine sensors',
    circuitName: 'Engine sensor signal branch (CKP, CMP, ECT, MAF, TPS, Knock)',
    circuitGroup: 'Engine control sensors',
    purpose: 'Represents grouped signal/return wiring between the ECM junction and the engine sensors used for starting and running control.',
    source: 'ECM / sensor junction connector',
    destination: 'CKP, CMP, ECT, MAF, TPS and Knock sensor approximate positions',
    relatedComponent: 'cor_elec_ecm',
    legendId: 'sensor',
    wireHex: 0xa855f7,
    circuits: ['circuit_58', 'circuit_142'],
    connectedComponentIds: [
      'cor_sensor_ckp',
      'cor_sensor_cmp',
      'cor_sensor_ect',
      'cor_sensor_maf',
      'cor_sensor_tps',
      'cor_sensor_knock',
      'cor_elec_ecm',
      'cor_conn_sensors',
    ],
    paths: [
      [
        [0.48, 0.91, 1.08],
        [0.43, 0.92, 1.2],
        [0.43, 0.9, 1.34],
        [0.42, 0.86, 1.5],
      ],
      [
        [0.43, 0.9, 1.22],
        [0.44, 0.72, 1.28],
        [0.41, 0.5, 1.31],
        [0.4, 0.42, 1.31],
      ],
      [
        [0.43, 0.9, 1.34],
        [0.42, 0.85, 1.39],
        [0.4, 0.83, 1.4],
      ],
      [
        [0.42, 0.86, 1.5],
        [0.4, 0.82, 1.56],
        [0.34, 0.77, 1.56],
      ],
      [
        [0.22, 0.92, 1.03],
        [-0.1, 0.91, 1.02],
        [-0.32, 0.92, 1.03],
      ],
      [
        [-0.3, 0.9, 1.04],
        [-0.35, 0.86, 1.1],
        [-0.38, 0.8, 1.2],
      ],
      [
        [-0.3, 0.9, 1.04],
        [-0.32, 0.84, 1.07],
        [-0.32, 0.79, 1.09],
      ],
      [
        [0.22, 0.92, 1.04],
        [0.22, 0.7, 1.04],
        [0.22, 0.57, 1.08],
        [0.16, 0.53, 1.12],
      ],
    ],
    routingNote: 'Sensor trunk runs along the right-hand engine edge and rear intake side with spurs to approximate sensor locations. Paths are deliberately approximate and avoid engine castings; no OEM breakout locations are claimed.',
    sourceReference: ENGINE_CONTROL_REF,
  },
  {
    id: 'cor_harness_o2',
    name: 'Oxygen Sensor Harness Branch',
    shortName: 'O2 sensors',
    circuitName: 'Heated oxygen sensor branch (upstream and downstream)',
    circuitGroup: 'Emission control sensors',
    purpose: 'Represents oxygen sensor wiring from the ECM area to the upstream exhaust manifold sensor and downstream under-floor sensor.',
    source: 'ECM harness connector',
    destination: 'Upstream and downstream oxygen sensor approximate positions',
    relatedComponent: 'cor_sensor_o2_up',
    legendId: 'o2',
    wireHex: 0x14b8a6,
    circuits: ['circuit_58'],
    connectedComponentIds: ['cor_sensor_o2_up', 'cor_sensor_o2_down', 'cor_elec_ecm'],
    paths: [
      [
        [0.58, 0.82, 1.1],
        [0.64, 0.8, 1.26],
        [0.58, 0.76, 1.45],
        [0.48, 0.68, 1.6],
        [0.3, 0.58, 1.64],
        [0.14, 0.51, 1.63],
      ],
      [
        [0.3, 0.58, 1.64],
        [0.26, 0.44, 1.63],
        [0.2, 0.38, 1.3],
        [0.18, 0.35, 0.75],
        [0.16, 0.34, 0.1],
        [0.16, 0.34, -0.25],
      ],
    ],
    routingNote: 'Routes around the right/front engine edge to the exhaust manifold, then down the front floor area toward the downstream pipe sensor. Exact underbody path is approximate.',
    sourceReference: ENGINE_CONTROL_REF,
  },
];

export const COROLLA_HARNESS_CONNECTORS: readonly CorollaHarnessConnector[] = [
  {
    id: 'cor_conn_ecm',
    name: 'ECM Engine Harness Connector (educational placeholder)',
    shortName: 'ECM connector',
    branchId: 'cor_harness_main',
    position: [0.56, 0.75, 1.235],
    legendId: 'trunk',
    connectedComponentIds: ['cor_elec_ecm'],
    locationNote: 'Approximate connector block at the front/lower face of the ECM model. Connector shape, terminal count, pin numbering and OEM connector ID are not claimed.',
    sourceReference: 'EWD533U 58 engine control.pdf pp. 58–60 references ECM connector family E3–E6; terminal pinout not reproduced here',
  },
  {
    id: 'cor_conn_relay',
    name: 'Engine-Room Relay Block Connector (educational placeholder)',
    shortName: 'Relay block connector',
    branchId: 'cor_harness_main',
    position: [-0.62, 0.86, 1.22],
    legendId: 'trunk',
    connectedComponentIds: ['cor_elec_er_rb'],
    locationNote: 'Approximate top/front connector at the engine-room relay block model. Not an OEM connector ID or pinout.',
    sourceReference: 'EWD533U circuit 52/56 scope and 20 relay locations.pdf reference; geometry educational',
  },
  {
    id: 'cor_conn_battery',
    name: 'Battery Terminal Connector (educational placeholder)',
    shortName: 'Battery terminal',
    branchId: 'cor_harness_power',
    position: [-0.53, 0.74, 1.71],
    legendId: 'power',
    connectedComponentIds: ['cor_start_battery'],
    locationNote: 'Approximate clamp/terminal representation at the battery positive post. Not an OEM terminal part number.',
    sourceReference: 'EWD533U starting/charging scope reference; geometry educational',
  },
  {
    id: 'cor_conn_starter',
    name: 'Starter Solenoid Connector (educational placeholder)',
    shortName: 'Starter connector',
    branchId: 'cor_harness_starter',
    position: [-0.18, 0.35, 1.31],
    legendId: 'starter',
    connectedComponentIds: ['cor_start_starter'],
    locationNote: 'Approximate terminal/connector marker below the starter body. Not the OEM solenoid terminal position or connector ID.',
    sourceReference: 'EWD533U circuit 52 scope; 5-80 PO115, 117, 118.pdf reference scope; geometry educational',
  },
  {
    id: 'cor_conn_alternator',
    name: 'Alternator Output Connector (educational placeholder)',
    shortName: 'Alternator connector',
    branchId: 'cor_harness_charging',
    position: [0.45, 0.71, 1.78],
    legendId: 'charging',
    connectedComponentIds: ['cor_chg_alternator'],
    locationNote: 'Approximate output terminal marker at the front of the alternator model. Not an OEM terminal identifier.',
    sourceReference: 'EWD533U circuit 56 charging scope reference; geometry educational',
  },
  {
    id: 'cor_conn_coils',
    name: 'Ignition Coil Harness Connector (educational placeholder)',
    shortName: 'Coil harness connector',
    branchId: 'cor_harness_ignition',
    position: [-0.15, 1.06, 1.33],
    legendId: 'ignition',
    connectedComponentIds: ['cor_ign_coils'],
    locationNote: 'Approximate inline connector at the end of the coil branch. Not an OEM connector shape, ID or pinout.',
    sourceReference: ENGINE_CONTROL_REF,
  },
  {
    id: 'cor_conn_injectors',
    name: 'Injector Harness Connector (educational placeholder)',
    shortName: 'Injector connector',
    branchId: 'cor_harness_injector',
    position: [-0.14, 0.83, 1.09],
    legendId: 'injector',
    connectedComponentIds: ['cor_fuel_injectors'],
    locationNote: 'Approximate inline connector at the injector branch end. Not an OEM connector ID or pinout.',
    sourceReference: ENGINE_CONTROL_REF,
  },
  {
    id: 'cor_conn_sensors',
    name: 'Sensor Harness Junction Connector (educational placeholder)',
    shortName: 'Sensor junction',
    branchId: 'cor_harness_sensor',
    position: [-0.32, 0.92, 1.03],
    legendId: 'sensor',
    connectedComponentIds: ['cor_sensor_ckp', 'cor_sensor_cmp', 'cor_sensor_ect', 'cor_sensor_maf', 'cor_sensor_tps', 'cor_sensor_knock'],
    locationNote: 'Approximate harness junction marker; individual sensor connectors are not modelled and no OEM breakout is claimed.',
    sourceReference: ENGINE_CONTROL_REF,
  },
];

export const COROLLA_CIRCUIT_NODE_COMPONENT_MAP: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  circuit_58: {
    ECM: 'cor_elec_ecm',
    E2: 'cor_sensor_ect',
    T1: 'cor_sensor_tps',
    CKP: 'cor_sensor_ckp',
    CMP: 'cor_sensor_cmp',
    MAF: 'cor_sensor_maf',
    KNOCK: 'cor_sensor_knock',
    O2S1: 'cor_sensor_o2_up',
    O2S2: 'cor_sensor_o2_down',
    HARNESS: 'cor_harness_main',
  },
  circuit_52: {
    HARNESS: 'cor_harness_starter',
    BATTERY: 'cor_start_battery',
    STARTER: 'cor_start_starter',
    Battery: 'cor_start_battery',
    I10: 'cor_harness_starter',
    'ST Relay': 'cor_elec_er_rb',
    C8: 'cor_mt_clutch_start_sw',
    A2: 'cor_at_pnp_sw',
    'S2/S3': 'cor_start_starter',
    'E3/E4': 'cor_elec_ecm',
    'I2-I5': 'cor_ign_coils',
  },
  circuit_56: {
    HARNESS: 'cor_harness_charging',
    BATTERY: 'cor_start_battery',
    ALTERNATOR: 'cor_chg_alternator',
    'G1/G2': 'cor_chg_alternator',
    Battery: 'cor_start_battery',
  },
  circuit_142: {
    'E3-E6': 'cor_elec_ecm',
    E1: 'cor_at_ect_solenoid',
    A2: 'cor_at_pnp_sw',
    E2: 'cor_sensor_ect',
    T1: 'cor_sensor_tps',
  },
  circuit_154: {
    S1: 'cor_abs_ecu',
    'A3/A4': 'cor_abs_sensors',
    'A19/A20': 'cor_abs_sensors',
  },
};

export function getCorollaHarnessBranch(id: string | null | undefined): CorollaHarnessBranch | undefined {
  if (!id) return undefined;
  return COROLLA_HARNESS_BRANCHES.find((branch) => branch.id === id);
}

export function getCorollaHarnessConnector(id: string | null | undefined): CorollaHarnessConnector | undefined {
  if (!id) return undefined;
  return COROLLA_HARNESS_CONNECTORS.find((connector) => connector.id === id);
}

export function isCorollaHarnessBranch(id: string | null | undefined): boolean {
  return Boolean(getCorollaHarnessBranch(id));
}

export function isCorollaHarnessConnector(id: string | null | undefined): boolean {
  return Boolean(getCorollaHarnessConnector(id));
}

export function isCorollaHarnessSelection(id: string | null | undefined): boolean {
  return isCorollaHarnessBranch(id) || isCorollaHarnessConnector(id);
}

/** Harness branches that should highlight when a component or connector is selected. */
export function getHarnessBranchIdsForComponent(componentId: string | null | undefined): string[] {
  if (!componentId) return [];
  const ids = new Set<string>();
  const direct = getCorollaHarnessBranch(componentId);
  if (direct) ids.add(direct.id);
  const connector = getCorollaHarnessConnector(componentId);
  if (connector) ids.add(connector.branchId);
  for (const branch of COROLLA_HARNESS_BRANCHES) {
    if (branch.connectedComponentIds.includes(componentId)) ids.add(branch.id);
  }
  return Array.from(ids);
}

export function getHarnessBranchesForCircuit(circuitId: string): CorollaHarnessBranch[] {
  return COROLLA_HARNESS_BRANCHES.filter((branch) => branch.circuits.includes(circuitId as CorollaCircuitId));
}

export function getHarnessCircuitIdsForComponent(componentId: string): CorollaCircuitId[] {
  const ids = new Set<CorollaCircuitId>();
  const branch = getCorollaHarnessBranch(componentId);
  if (branch) branch.circuits.forEach((id) => ids.add(id));
  const connector = getCorollaHarnessConnector(componentId);
  if (connector) {
    getCorollaHarnessBranch(connector.branchId)?.circuits.forEach((id) => ids.add(id));
  }
  for (const item of COROLLA_HARNESS_BRANCHES) {
    if (item.connectedComponentIds.includes(componentId)) {
      item.circuits.forEach((id) => ids.add(id));
    }
  }
  return Array.from(ids);
}

export function getCircuitNodeComponentId(circuitId: string, nodeCode: string): string | undefined {
  return COROLLA_CIRCUIT_NODE_COMPONENT_MAP[circuitId]?.[nodeCode];
}

export function getHarnessBranchForCircuitNode(circuitId: string, nodeCode: string): string | undefined {
  const componentId = getCircuitNodeComponentId(circuitId, nodeCode);
  if (!componentId) return undefined;
  if (isCorollaHarnessBranch(componentId)) return componentId;
  return getHarnessBranchIdsForComponent(componentId)[0];
}
