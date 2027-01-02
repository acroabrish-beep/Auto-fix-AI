import type { CorollaComponentRecord } from './corollaData';

export type CorollaSystemId =
  | 'engine'
  | 'air_intake'
  | 'cooling'
  | 'lubrication'
  | 'electrical'
  | 'transmission'
  | 'brakes'
  | 'suspension'
  | 'interior'
  | 'body';

export interface CorollaSystemDefinition {
  id: CorollaSystemId;
  label: string;
  labelAm: string;
  summary: string;
  accentClassName: string;
}

export const COROLLA_SYSTEMS: readonly CorollaSystemDefinition[] = [
  {
    id: 'engine',
    label: 'Engine',
    labelAm: 'ሞተር',
    summary: '1ZZ-FE mechanical assemblies, ignition coils and exhaust routing.',
    accentClassName: 'border-amber-400/50 bg-amber-400/10 text-amber-100',
  },
  {
    id: 'air_intake',
    label: 'Air intake',
    labelAm: 'የአየር መግቢያ',
    summary: 'Air cleaner housing, intake tract and throttle body location.',
    accentClassName: 'border-violet-400/50 bg-violet-400/10 text-violet-100',
  },
  {
    id: 'cooling',
    label: 'Cooling',
    labelAm: 'ማቀዝቀዣ',
    summary: 'Radiator, fan, water pump, thermostat and coolant reservoir.',
    accentClassName: 'border-sky-400/50 bg-sky-400/10 text-sky-100',
  },
  {
    id: 'lubrication',
    label: 'Lubrication',
    labelAm: 'ዘይት ማዘዋወሪያ',
    summary: 'Oil filter service point and lubrication inspection concepts.',
    accentClassName: 'border-emerald-400/50 bg-emerald-400/10 text-emerald-100',
  },
  {
    id: 'electrical',
    label: 'Electrical',
    labelAm: 'ኤሌክትሪክ',
    summary: 'Battery, starter, generator, ECM, relay block, routed engine harness, connectors and sensors.',
    accentClassName: 'border-cyan-400/50 bg-cyan-400/10 text-cyan-100',
  },
  {
    id: 'transmission',
    label: 'Transmission',
    labelAm: 'ትራንስሚሽን',
    summary: 'Mutually exclusive C59 manual and A245E automatic transaxle details.',
    accentClassName: 'border-indigo-400/50 bg-indigo-400/10 text-indigo-100',
  },
  {
    id: 'brakes',
    label: 'Brakes',
    labelAm: 'ፍሬን',
    summary: 'Front discs, rear drums and configuration-gated ABS details.',
    accentClassName: 'border-rose-400/50 bg-rose-400/10 text-rose-100',
  },
  {
    id: 'suspension',
    label: 'Suspension',
    labelAm: 'ሰስፔንሽን',
    summary: 'Front MacPherson struts, rear torsion beam and steering gear.',
    accentClassName: 'border-orange-400/50 bg-orange-400/10 text-orange-100',
  },
  {
    id: 'interior',
    label: 'Interior',
    labelAm: 'የውስጥ ክፍል',
    summary: 'Educational dashboard, seating, console, pedals and selector.',
    accentClassName: 'border-teal-400/50 bg-teal-400/10 text-teal-100',
  },
  {
    id: 'body',
    label: 'Body & wheels',
    labelAm: 'የውጭ አካል እና ጎማዎች',
    summary: 'Distinct E120 sedan body approximation and four wheel assemblies.',
    accentClassName: 'border-slate-400/50 bg-slate-400/10 text-slate-100',
  },
] as const;

/**
 * Component-to-system mapping for the Corolla workshop. Every visible
 * Corolla component receives a stable service grouping without altering the
 * verified Corolla component records.
 */
export const COROLLA_COMPONENT_SYSTEMS: Readonly<Record<string, CorollaSystemId>> = {
  cor_eng_1zzfe: 'engine',
  cor_eng_cyl_head: 'engine',
  cor_eng_cyl_block: 'engine',
  cor_ign_coils: 'engine',
  cor_fuel_injectors: 'engine',
  cor_exhaust_manifold: 'engine',
  cor_sensor_ckp: 'engine',
  cor_sensor_cmp: 'engine',
  cor_sensor_ect: 'engine',
  cor_sensor_knock: 'engine',
  cor_sensor_o2_up: 'engine',
  cor_sensor_o2_down: 'engine',
  cor_air_filter_box: 'air_intake',
  cor_intake_manifold: 'air_intake',
  cor_sensor_maf: 'air_intake',
  cor_sensor_tps: 'air_intake',
  cor_harness_main: 'electrical',
  cor_harness_power: 'electrical',
  cor_harness_ground: 'electrical',
  cor_harness_starter: 'electrical',
  cor_harness_charging: 'electrical',
  cor_harness_ignition: 'electrical',
  cor_harness_injector: 'electrical',
  cor_harness_sensor: 'electrical',
  cor_harness_o2: 'electrical',
  cor_conn_ecm: 'electrical',
  cor_conn_relay: 'electrical',
  cor_conn_battery: 'electrical',
  cor_conn_starter: 'electrical',
  cor_conn_alternator: 'electrical',
  cor_conn_coils: 'electrical',
  cor_conn_injectors: 'electrical',
  cor_conn_sensors: 'electrical',
  cor_cool_radiator: 'cooling',
  cor_cool_water_pump: 'cooling',
  cor_cool_thermostat: 'cooling',
  cor_cool_fan: 'cooling',
  cor_cool_reservoir: 'cooling',
  cor_lube_oil_filter: 'lubrication',
  cor_start_battery: 'electrical',
  cor_start_starter: 'electrical',
  cor_chg_alternator: 'electrical',
  cor_elec_ecm: 'electrical',
  cor_elec_er_rb: 'electrical',
  cor_mt_c59: 'transmission',
  cor_mt_clutch_disc: 'transmission',
  cor_mt_clutch_start_sw: 'transmission',
  cor_at_a245e: 'transmission',
  cor_at_torque_conv: 'transmission',
  cor_at_ect_solenoid: 'transmission',
  cor_at_pnp_sw: 'transmission',
  cor_brk_front_disc: 'brakes',
  cor_brk_rear_drum: 'brakes',
  cor_abs_ecu: 'brakes',
  cor_abs_sensors: 'brakes',
  cor_noabs_prop_valve: 'brakes',
  cor_susp_front_strut: 'suspension',
  cor_susp_rear_beam: 'suspension',
  cor_steer_rack: 'suspension',
  cor_int_dashboard: 'interior',
  cor_int_steering: 'interior',
  cor_int_cluster: 'interior',
  cor_int_seats: 'interior',
  cor_int_console: 'interior',
  cor_int_pedals: 'interior',
  cor_int_shifter: 'interior',
  cor_int_door_panels: 'interior',
  cor_edu_body_shell: 'body',
  cor_edu_wheels: 'body',
  cor_diag_dtc_module: 'electrical',
};

export function getCorollaSystemForComponent(componentId: string): CorollaSystemId {
  return COROLLA_COMPONENT_SYSTEMS[componentId] ?? 'body';
}

export function getCorollaSystemDefinition(systemId: CorollaSystemId): CorollaSystemDefinition {
  return COROLLA_SYSTEMS.find((system) => system.id === systemId) ?? COROLLA_SYSTEMS[0];
}

export function filterCorollaComponentsBySystem(
  components: readonly CorollaComponentRecord[],
  systemId: CorollaSystemId | 'all',
): CorollaComponentRecord[] {
  if (systemId === 'all') return [...components];
  return components.filter((component) => getCorollaSystemForComponent(component.id) === systemId);
}

export type CorollaWorkshopMode =
  | 'explore'
  | 'guided'
  | 'tasks'
  | 'inspect'
  | 'engine'
  | 'cooling'
  | 'lubrication'
  | 'air'
  | 'electrical'
  | 'electricalTwin'
  | 'brakes'
  | 'suspension'
  | 'undercarriage'
  | 'diagnostics'
  | 'multimeter'
  | 'wiring'
  | 'dashboard'
  | 'oscilloscope';

export interface CorollaWorkshopModeDefinition {
  id: CorollaWorkshopMode;
  label: string;
  shortLabel: string;
  description: string;
  targetSystem?: CorollaSystemId;
}

export const COROLLA_WORKSHOP_MODES: readonly CorollaWorkshopModeDefinition[] = [
  { id: 'explore', label: 'Explore', shortLabel: 'Explore', description: 'Explore the sedan, engine bay and cabin.' },
  { id: 'guided', label: 'Guided Training', shortLabel: 'Guided', description: 'Follow a structured workshop walkthrough.' },
  { id: 'tasks', label: 'Training Tasks', shortLabel: 'Tasks', description: 'Complete and save Corolla training tasks.' },
  { id: 'inspect', label: 'Component Inspection', shortLabel: 'Inspect', description: 'Record a simulated component inspection.' },
  { id: 'engine', label: 'Engine Service', shortLabel: 'Engine', description: '1ZZ-FE engine service training.', targetSystem: 'engine' },
  { id: 'cooling', label: 'Cooling System', shortLabel: 'Cooling', description: 'Cooling circuit training.', targetSystem: 'cooling' },
  { id: 'lubrication', label: 'Lubrication System', shortLabel: 'Lubrication', description: 'Lubrication service training.', targetSystem: 'lubrication' },
  { id: 'air', label: 'Air Intake', shortLabel: 'Air intake', description: 'Intake path training.', targetSystem: 'air_intake' },
  { id: 'electrical', label: 'Electrical System', shortLabel: 'Electrical', description: 'Starting and charging training.', targetSystem: 'electrical' },
  { id: 'electricalTwin', label: 'Electrical Twin', shortLabel: 'Twin', description: 'Shared interactive starting/charging schematic, tests, faults and repair verification.' },
  { id: 'brakes', label: 'Brakes', shortLabel: 'Brakes', description: 'Brake system training.', targetSystem: 'brakes' },
  { id: 'suspension', label: 'Suspension', shortLabel: 'Suspension', description: 'Suspension and steering training.', targetSystem: 'suspension' },
  { id: 'undercarriage', label: 'Undercarriage', shortLabel: 'Underbody', description: 'Underbody and lift-point orientation.', targetSystem: 'suspension' },
  { id: 'diagnostics', label: 'Diagnostics', shortLabel: 'Diagnostics', description: 'Simulation diagnostics overview.' },
  { id: 'multimeter', label: 'Multimeter', shortLabel: 'Multimeter', description: 'Simulated electrical test-point exercises.' },
  { id: 'wiring', label: 'Wiring Mode', shortLabel: 'Wiring', description: 'Verified EWD533U source circuits.' },
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', description: 'Stable simulated instrument cluster, warning lamps and engine sound controls.' },
  { id: 'oscilloscope', label: 'Oscilloscope', shortLabel: 'Scope', description: 'Simulated sensor waveforms synchronised with 3D sensor selection.' },
] as const;

export interface CorollaGuidedTourStep {
  id: string;
  title: string;
  objective: string;
  componentId: string;
  prompt: string;
  checkpoint: string;
}

export const COROLLA_GUIDED_TOUR: readonly CorollaGuidedTourStep[] = [
  {
    id: 'tour_sedan',
    title: 'Orientation — 2004 Corolla E120 Sedan',
    objective: 'Recognize the four-door sedan layout and educational approximation notice.',
    componentId: 'cor_edu_body_shell',
    prompt: 'Orbit the sedan, open the hood and trunk, and confirm the model is labeled educational.',
    checkpoint: 'Identify the longer rear deck and four passenger doors.',
  },
  {
    id: 'tour_engine',
    title: '1ZZ-FE Engine Assembly',
    objective: 'Locate the 1ZZ-FE engine, cylinder head, cylinder block and ignition coils.',
    componentId: 'cor_eng_1zzfe',
    prompt: 'Use the Engine Bay camera preset and select the engine, head and coils.',
    checkpoint: 'Explain the difference between the block and cylinder head.',
  },
  {
    id: 'tour_cooling',
    title: 'Cooling Circuit',
    objective: 'Trace the radiator, electric fan, water pump and thermostat.',
    componentId: 'cor_cool_radiator',
    prompt: 'Select the cooling components in the left panel and focus the camera.',
    checkpoint: 'Describe how coolant circulates from the engine to the radiator.',
  },
  {
    id: 'tour_lubrication',
    title: 'Lubrication Service Point',
    objective: 'Locate the oil filter and review the verified lubrication references.',
    componentId: 'cor_lube_oil_filter',
    prompt: 'Select the oil filter and read the RM1037U source entry.',
    checkpoint: 'State why oil level, leaks and pressure are service checks.',
  },
  {
    id: 'tour_air',
    title: 'Air Intake Path',
    objective: 'Locate the air filter box and intake manifold.',
    componentId: 'cor_air_filter_box',
    prompt: 'Rotate to the engine bay and focus the air cleaner housing.',
    checkpoint: 'Describe the path from air cleaner to intake manifold.',
  },
  {
    id: 'tour_electrical',
    title: 'Electrical — Starting & Charging',
    objective: 'Locate the 12V battery, starter, generator and engine-room relay block.',
    componentId: 'cor_start_battery',
    prompt: 'Select the battery, then inspect the alternator and starter in the list.',
    checkpoint: 'Name the circuit numbers for starting and charging.',
  },
  {
    id: 'tour_brakes',
    title: 'Brakes & Configuration Gating',
    objective: 'Locate the front disc brakes and rear drum brakes.',
    componentId: 'cor_brk_front_disc',
    prompt: 'Selected ABS equipment in the left config panel to reveal ABS-only parts.',
    checkpoint: 'Explain why ABS-only components are hidden when ABS is unknown.',
  },
  {
    id: 'tour_interior',
    title: 'Cabin Orientation',
    objective: 'Inspect the dashboard, steering wheel, seats, console and pedals.',
    componentId: 'cor_int_dashboard',
    prompt: 'Use the Interior camera preset and select the dashboard.',
    checkpoint: 'Identify the driver-side steering wheel and instrument cluster.',
  },
];

export type CorollaToolId =
  | 'hand'
  | 'inspection_light'
  | 'multimeter'
  | 'scan_tool'
  | 'wiring_probe'
  | 'filter_wrench'
  | 'coolant_funnel'
  | 'brake_tool'
  | 'jack';

export interface CorollaToolDefinition {
  id: CorollaToolId;
  label: string;
  shortHint: string;
  linkedMode: CorollaWorkshopMode;
  educationalNote: string;
}

export const COROLLA_TOOLS: readonly CorollaToolDefinition[] = [
  {
    id: 'hand',
    label: 'Selection tool',
    shortHint: 'Select 3D components and inspect their data.',
    linkedMode: 'explore',
    educationalNote: 'Click a component in 3D or in the left list. No real vehicle interface is used.',
  },
  {
    id: 'inspection_light',
    label: 'Inspection light',
    shortHint: 'Highlight a selected part for visual inspection.',
    linkedMode: 'inspect',
    educationalNote: 'Visual inspection aid only; it does not control vehicle lighting.',
  },
  {
    id: 'multimeter',
    label: 'Multimeter',
    shortHint: 'Probe simulated electrical test points.',
    linkedMode: 'multimeter',
    educationalNote: 'Readings come from the educational simulation model, not a live meter or vehicle.',
  },
  {
    id: 'scan_tool',
    label: 'Scan tool',
    shortHint: 'Open the separate simulated OBD-II workbench.',
    linkedMode: 'diagnostics',
    educationalNote: 'The diagnostic workbench is an explicit simulation and never connects to an ECU.',
  },
  {
    id: 'wiring_probe',
    label: 'Wiring probe',
    shortHint: 'Open verified EWD533U circuits.',
    linkedMode: 'wiring',
    educationalNote: 'Circuits display bundled verified source PDFs where available.',
  },
  {
    id: 'filter_wrench',
    label: 'Oil filter wrench',
    shortHint: 'Review the lubrication service point.',
    linkedMode: 'lubrication',
    educationalNote: 'Tool is shown for service training context; no torque or filter part number is specified.',
  },
  {
    id: 'coolant_funnel',
    label: 'Coolant funnel',
    shortHint: 'Review the cooling circuit.',
    linkedMode: 'cooling',
    educationalNote: 'Always observe safe coolant handling; no temperature or pressure spec is invented here.',
  },
  {
    id: 'brake_tool',
    label: 'Brake service tool',
    shortHint: 'Review brake inspection points.',
    linkedMode: 'brakes',
    educationalNote: 'Educational tool reference only; no brake torque values or fluid specs are invented.',
  },
  {
    id: 'jack',
    label: 'Jack / stand',
    shortHint: 'Review underbody orientation.',
    linkedMode: 'undercarriage',
    educationalNote: 'lift points are not dimensioned or certified; follow verified service documentation.',
  },
] as const;
