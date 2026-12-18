import type { NodeId } from '../lab/engine/circuit';

/**
 * AutoFix AI - 3D TVET workshop data.
 *
 * Electrical values are NOT stored here. They are always produced by the
 * verified battery / starting / charging engine in ../lab/engine/circuit.ts.
 * Non-electrical systems are marked information-only and never show a
 * measured value.
 */

export type WorkshopSystemId =
  | 'engine'
  | 'electrical'
  | 'lubrication'
  | 'cooling'
  | 'air'
  | 'brakes'
  | 'suspension'
  | 'body'
  | 'underbody';

export type WorkshopPartId =
  | 'engineBlock'
  | 'valveCover'
  | 'pistons'
  | 'crankshaft'
  | 'valves'
  | 'sparkPlug'
  | 'transmission'
  | 'battery'
  | 'batteryPositive'
  | 'batteryNegative'
  | 'starter'
  | 'starterSolenoid'
  | 'starterCase'
  | 'alternator'
  | 'alternatorBPlus'
  | 'alternatorCase'
  | 'oilFillerCap'
  | 'oilFilter'
  | 'dipstick'
  | 'oilDrainPlug'
  | 'oilPan'
  | 'radiator'
  | 'airFilterBox'
  | 'brakeMasterCylinder'
  | 'brakeCaliper'
  | 'suspensionStrut'
  | 'hood'
  | 'leftDoor'
  | 'rightDoor'
  | 'trunk'
  | 'steeringWheel'
  | 'dashboard'
  | 'ignitionSwitch'
  | 'jackPoint'
  | 'drainArea';

export interface WorkshopPart {
  id: WorkshopPartId;
  label: string;
  system: WorkshopSystemId;
  function: string;
  explanation: string;
  /** Only components that are real circuit test points have a node. */
  electricalNode?: NodeId;
  /** True when this part is one of the six circuit test points. */
  testPoint?: boolean;
  /** Mechanical / cooling / brake systems are not electrically modelled. */
  informationOnly?: boolean;
}

export interface WorkshopSystem {
  id: WorkshopSystemId;
  label: string;
  summary: string;
  informationOnly?: boolean;
}

export const SYSTEMS: readonly WorkshopSystem[] = [
  {
    id: 'engine',
    label: 'Engine',
    summary: 'Mechanical engine components. Identification only.',
    informationOnly: true,
  },
  {
    id: 'electrical',
    label: 'Electrical',
    summary: 'Battery, starting and charging circuit. Live simulated readings.',
  },
  {
    id: 'lubrication',
    label: 'Lubrication',
    summary: 'Oil change procedure. No live measurements.',
    informationOnly: true,
  },
  {
    id: 'cooling',
    label: 'Cooling',
    summary: 'Cooling system overview. Not electrically modelled.',
    informationOnly: true,
  },
  {
    id: 'air',
    label: 'Air intake',
    summary: 'Air filter housing. Not electrically modelled.',
    informationOnly: true,
  },
  {
    id: 'brakes',
    label: 'Brakes',
    summary: 'Brake hydraulic components. Not electrically modelled.',
    informationOnly: true,
  },
  {
    id: 'suspension',
    label: 'Suspension',
    summary: 'Suspension components. Not electrically modelled.',
    informationOnly: true,
  },
  {
    id: 'body',
    label: 'Body & interior',
    summary: 'Openable body panels and cabin controls.',
    informationOnly: true,
  },
  {
    id: 'underbody',
    label: 'Underbody',
    summary: 'Lift points and drain area for the oil change task.',
    informationOnly: true,
  },
] as const;

export const WORKSHOP_PARTS: readonly WorkshopPart[] = [
  {
    id: 'engineBlock',
    label: 'Engine block',
    system: 'engine',
    function: 'Houses the cylinders, crankshaft and coolant passages.',
    explanation:
      'The block is the structural core of the engine. This prototype lets you locate it and inspect its position in the engine bay. Mechanical operation is not simulated.',
    informationOnly: true,
  },
  {
    id: 'valveCover',
    label: 'Valve cover',
    system: 'engine',
    function: 'Seals the top of the cylinder head and keeps oil inside.',
    explanation:
      'The valve cover sits above the camshaft. The oil filler cap is mounted on it. Information only: no mechanical measurements are shown.',
    informationOnly: true,
  },
  {
    id: 'sparkPlug',
    label: 'Spark plug',
    system: 'engine',
    function: 'Ignites the air/fuel mixture in a petrol engine.',
    explanation:
      'Spark plugs are ignition components. This prototype marks them for identification only; ignition timing and secondary voltage are not modelled.',
    informationOnly: true,
  },
  {
    id: 'pistons',
    label: 'Pistons (4)',
    system: 'engine',
    function: 'Convert combustion pressure into linear motion inside the cylinders.',
    explanation:
      'Remove the valve cover to see the pistons. Their vertical travel follows the documented four-stroke kinematics; the animation is an educational approximation, not live engine data.',
    informationOnly: true,
  },
  {
    id: 'crankshaft',
    label: 'Crankshaft & pulley',
    system: 'engine',
    function: 'Converts the pistons’ linear motion into rotation.',
    explanation:
      'The crankshaft and front pulley rotate while the engine runs. It is driven by the same animation state as the pistons and valves.',
    informationOnly: true,
  },
  {
    id: 'valves',
    label: 'Intake & exhaust valves',
    system: 'engine',
    function: 'Open and close the intake and exhaust ports for each stroke.',
    explanation:
      'Valve lift follows the documented 720-degree cycle: intake opens during the intake stroke, exhaust during the exhaust stroke. Remove the valve cover to observe them.',
    informationOnly: true,
  },
  {
    id: 'transmission',
    label: 'Transmission',
    system: 'engine',
    function: 'Transfers engine torque to the wheels through gear ratios.',
    explanation:
      'The transmission is shown for orientation. Gear ratio, clutch and driveline behaviour are outside this electrical prototype.',
    informationOnly: true,
  },
  {
    id: 'battery',
    label: '12 V battery',
    system: 'electrical',
    function: 'Stores energy for starting and supplies accessories when the engine is off.',
    explanation:
      'The battery is the voltage source for the verified starting and charging model. Put the multimeter probes on the battery terminals to read the circuit voltage.',
  },
  {
    id: 'batteryPositive',
    label: 'Battery positive terminal (BAT_POS)',
    system: 'electrical',
    function: 'Positive battery post and main feed to the starter and alternator.',
    explanation:
      'This is the BAT_POS test point. With the black probe on BAT_NEG, the multimeter reads the battery terminal voltage from the verified circuit engine.',
    electricalNode: 'BAT_POS',
    testPoint: true,
  },
  {
    id: 'batteryNegative',
    label: 'Battery negative terminal (BAT_NEG)',
    system: 'electrical',
    function: 'Negative battery post and vehicle ground reference.',
    explanation:
      'This is the BAT_NEG test point. It is the 0 V reference for the simulated circuit. Swap the probes to see a negative reading.',
    electricalNode: 'BAT_NEG',
    testPoint: true,
  },
  {
    id: 'starter',
    label: 'Starter motor',
    system: 'electrical',
    function: 'Cranks the engine using the battery and starter solenoid.',
    explanation:
      'The starter is connected between the junction (STARTER_POS) and the engine ground (STARTER_BODY). Use the two starter test points to inspect it.',
  },
  {
    id: 'starterSolenoid',
    label: 'Starter solenoid terminal (STARTER_POS)',
    system: 'electrical',
    function: 'Switches high current to the starter motor.',
    explanation:
      'This is the STARTER_POS test point. During cranking the voltage is pulled down by the starter current; a large drop can indicate cable or terminal resistance.',
    electricalNode: 'STARTER_POS',
    testPoint: true,
  },
  {
    id: 'starterCase',
    label: 'Starter case / ground (STARTER_BODY)',
    system: 'electrical',
    function: 'Provides the starter return path to the battery negative.',
    explanation:
      'This is the STARTER_BODY test point. A voltage above about 0.3 V during cranking indicates a bad ground path.',
    electricalNode: 'STARTER_BODY',
    testPoint: true,
  },
  {
    id: 'alternator',
    label: 'Alternator',
    system: 'electrical',
    function: 'Charges the battery and powers the vehicle while the engine runs.',
    explanation:
      'The alternator output is modelled only when the key is in the running state. Use the B+ and case test points to inspect charging voltage.',
  },
  {
    id: 'alternatorBPlus',
    label: 'Alternator B+ stud (ALT_BPLUS)',
    system: 'electrical',
    function: 'Main charging output terminal.',
    explanation:
      'This is the ALT_BPLUS test point. In the running state the healthy model regulates around 14.2 V. Compare it with the battery positive terminal to see charging-circuit drop.',
    electricalNode: 'ALT_BPLUS',
    testPoint: true,
  },
  {
    id: 'alternatorCase',
    label: 'Alternator case / ground (ALT_GND)',
    system: 'electrical',
    function: 'Alternator ground return to the engine block.',
    explanation:
      'This is the ALT_GND test point. It is the alternator ground reference and can be used to check the ground side of the charging circuit.',
    electricalNode: 'ALT_GND',
    testPoint: true,
  },
  {
    id: 'oilFillerCap',
    label: 'Oil filler cap',
    system: 'lubrication',
    function: 'Seals the oil filler opening on the valve cover.',
    explanation:
      'Remove the cap to add new engine oil. Information only: oil pressure and oil quality are not measured by this prototype.',
    informationOnly: true,
  },
  {
    id: 'oilFilter',
    label: 'Oil filter',
    system: 'lubrication',
    function: 'Filters abrasive particles from the engine oil.',
    explanation:
      'The filter is removed with an oil filter wrench and replaced during an oil change. Information only: no oil-flow measurement is shown.',
    informationOnly: true,
  },
  {
    id: 'dipstick',
    label: 'Oil dipstick',
    system: 'lubrication',
    function: 'Shows the engine oil level.',
    explanation:
      'Pull the dipstick, wipe it, reinsert it and check the level. The level is a visual check; this prototype does not fabricate a measured oil level.',
    informationOnly: true,
  },
  {
    id: 'oilDrainPlug',
    label: 'Oil drain plug',
    system: 'lubrication',
    function: 'Seals the drain hole in the oil pan.',
    explanation:
      'Remove the drain plug with a wrench to drain the old oil. Replace it with a new washer before refilling. Information only.',
    informationOnly: true,
  },
  {
    id: 'oilPan',
    label: 'Oil pan',
    system: 'lubrication',
    function: 'Collects and stores the engine oil.',
    explanation:
      'The oil pan sits under the engine block. The drain plug is located at its lowest point. Information only.',
    informationOnly: true,
  },
  {
    id: 'radiator',
    label: 'Radiator',
    system: 'cooling',
    function: 'Rejects engine heat to the air.',
    explanation:
      'The cooling system is not electrically modelled. No coolant temperature value is displayed in this prototype.',
    informationOnly: true,
  },
  {
    id: 'airFilterBox',
    label: 'Air filter housing',
    system: 'air',
    function: 'Houses the engine air filter.',
    explanation:
      'The air intake is shown for identification. Airflow and filter restriction are not measured.',
    informationOnly: true,
  },
  {
    id: 'brakeMasterCylinder',
    label: 'Brake master cylinder',
    system: 'brakes',
    function: 'Pressurises brake fluid for the hydraulic brake system.',
    explanation:
      'The brake system is not electrically modelled. No brake pressure or fluid measurement is displayed.',
    informationOnly: true,
  },
  {
    id: 'brakeCaliper',
    label: 'Front brake caliper',
    system: 'brakes',
    function: 'Clamps the brake pads onto the disc.',
    explanation:
      'Brake pad wear is a visual inspection. This prototype does not fabricate a wear measurement.',
    informationOnly: true,
  },
  {
    id: 'suspensionStrut',
    label: 'Suspension strut',
    system: 'suspension',
    function: 'Supports the vehicle and damps suspension movement.',
    explanation:
      'The strut is shown for identification. Suspension travel and alignment are not measured.',
    informationOnly: true,
  },
  {
    id: 'hood',
    label: 'Bonnet / hood',
    system: 'body',
    function: 'Covers the engine bay.',
    explanation: 'Open the hood to inspect the engine, battery, starter and alternator.',
    informationOnly: true,
  },
  {
    id: 'leftDoor',
    label: 'Left door',
    system: 'body',
    function: 'Provides access to the cabin.',
    explanation: 'Open the doors to inspect the interior and dashboard.',
    informationOnly: true,
  },
  {
    id: 'rightDoor',
    label: 'Right door',
    system: 'body',
    function: 'Provides access to the cabin.',
    explanation: 'Open the doors to inspect the interior and dashboard.',
    informationOnly: true,
  },
  {
    id: 'trunk',
    label: 'Boot / trunk',
    system: 'body',
    function: 'Rear luggage compartment.',
    explanation: 'Open the trunk to inspect the rear compartment.',
    informationOnly: true,
  },
  {
    id: 'steeringWheel',
    label: 'Steering wheel',
    system: 'body',
    function: 'Controls the steering direction.',
    explanation: 'Interior orientation point. Steering angle is not measured.',
    informationOnly: true,
  },
  {
    id: 'dashboard',
    label: 'Dashboard',
    system: 'body',
    function: 'Houses the instrument cluster and warning lights.',
    explanation:
      'The dashboard shows the battery warning light. The only measured gauge in this prototype is battery voltage from the verified circuit model.',
    informationOnly: true,
  },
  {
    id: 'ignitionSwitch',
    label: 'Ignition switch',
    system: 'body',
    function: 'Selects Off, Accessory, Crank and Run states.',
    explanation:
      'The ignition state drives the verified circuit solver. Use the key-state buttons in the diagnostics panel, or use the ignition key tool in the oil-change task.',
    informationOnly: true,
  },
  {
    id: 'jackPoint',
    label: 'Jacking point',
    system: 'underbody',
    function: 'Reinforced underbody point for a hydraulic jack.',
    explanation:
      'Always lift at a reinforced jacking point and use axle stands. This is a procedure simulation, not a real lifting instruction.',
    informationOnly: true,
  },
  {
    id: 'drainArea',
    label: 'Oil drain area',
    system: 'underbody',
    function: 'Area under the oil pan where the drain pan is placed.',
    explanation: 'Place the drain pan before removing the drain plug.',
    informationOnly: true,
  },
] as const;

export function getWorkshopPart(partId: WorkshopPartId | null): WorkshopPart | null {
  if (!partId) return null;
  return WORKSHOP_PARTS.find((part) => part.id === partId) ?? null;
}

export function partsForSystem(system: WorkshopSystemId): WorkshopPart[] {
  return WORKSHOP_PARTS.filter((part) => part.system === system);
}

export type WorkshopToolId =
  | 'jack'
  | 'drainPan'
  | 'wrench'
  | 'filterWrench'
  | 'funnel'
  | 'hand'
  | 'ignitionKey'
  | 'screwdriver'
  | 'torqueWrench'
  | 'engineHoist'
  | 'multimeter'
  | 'obdScanner';

export interface WorkshopTool {
  id: WorkshopToolId;
  label: string;
  short: string;
  description: string;
  usedInOilChange: boolean;
}

export const WORKSHOP_TOOLS: readonly WorkshopTool[] = [
  {
    id: 'jack',
    label: 'Hydraulic jack',
    short: 'Jack',
    description: 'Lifts the vehicle at a reinforced jacking point.',
    usedInOilChange: true,
  },
  {
    id: 'drainPan',
    label: 'Oil drain pan',
    short: 'Drain pan',
    description: 'Collects the old engine oil.',
    usedInOilChange: true,
  },
  {
    id: 'wrench',
    label: 'Socket wrench',
    short: 'Wrench',
    description: 'Removes and installs the oil drain plug.',
    usedInOilChange: true,
  },
  {
    id: 'filterWrench',
    label: 'Oil filter wrench',
    short: 'Filter wrench',
    description: 'Removes the old oil filter.',
    usedInOilChange: true,
  },
  {
    id: 'funnel',
    label: 'Funnel',
    short: 'Funnel',
    description: 'Guides new oil into the filler opening.',
    usedInOilChange: true,
  },
  {
    id: 'hand',
    label: 'Hand / new part',
    short: 'Hand',
    description: 'Fits the new filter or checks the dipstick.',
    usedInOilChange: true,
  },
  {
    id: 'ignitionKey',
    label: 'Ignition key',
    short: 'Key',
    description: 'Starts the engine to verify the oil-pressure light.',
    usedInOilChange: true,
  },
  {
    id: 'screwdriver',
    label: 'Screwdriver',
    short: 'Screwdriver',
    description: 'General trim and fastener tool. Not needed for this oil change.',
    usedInOilChange: false,
  },
  {
    id: 'torqueWrench',
    label: 'Torque wrench',
    short: 'Torque',
    description: 'Applies a specified tightening torque. Not used in this prototype.',
    usedInOilChange: false,
  },
  {
    id: 'engineHoist',
    label: 'Engine hoist',
    short: 'Hoist',
    description: 'Lifts the engine for major repairs. Not used in this prototype.',
    usedInOilChange: false,
  },
  {
    id: 'multimeter',
    label: 'Multimeter',
    short: 'Meter',
    description: 'Measures DC volts, resistance and continuity.',
    usedInOilChange: false,
  },
  {
    id: 'obdScanner',
    label: 'OBD-II scanner',
    short: 'OBD-II',
    description: 'Reads stored diagnostic trouble codes from the selected scenario.',
    usedInOilChange: false,
  },
] as const;

export function getTool(toolId: WorkshopToolId | null): WorkshopTool | null {
  if (!toolId) return null;
  return WORKSHOP_TOOLS.find((tool) => tool.id === toolId) ?? null;
}

export interface OilChangeStep {
  id: string;
  title: string;
  instruction: string;
  tool: WorkshopToolId;
  part: WorkshopPartId;
  hint: string;
  success: string;
}

export const OIL_STEP_POINTS = 10;
export const OIL_MISTAKE_PENALTY = 5;
export const OIL_PASS_SCORE = 75;

export const OIL_CHANGE_STEPS: readonly OilChangeStep[] = [
  {
    id: 'lift',
    title: 'Lift the vehicle safely',
    instruction: 'Select the hydraulic jack and click the reinforced jacking point.',
    tool: 'jack',
    part: 'jackPoint',
    hint: 'The jacking point is the yellow pad under the front sill.',
    success: 'Vehicle lifted at the jacking point. Use axle stands before going under a real car.',
  },
  {
    id: 'drain-pan',
    title: 'Place the drain pan',
    instruction: 'Select the drain pan and click the area under the oil pan.',
    tool: 'drainPan',
    part: 'drainArea',
    hint: 'The drain area is the dark rectangle under the engine.',
    success: 'Drain pan positioned under the oil pan.',
  },
  {
    id: 'remove-drain-plug',
    title: 'Remove the drain plug',
    instruction: 'Select the wrench and click the oil drain plug.',
    tool: 'wrench',
    part: 'oilDrainPlug',
    hint: 'The drain plug is the small bolt at the lowest point of the oil pan.',
    success: 'Drain plug removed. Let the old oil drain completely.',
  },
  {
    id: 'remove-filter',
    title: 'Remove the old oil filter',
    instruction: 'Select the oil filter wrench and click the oil filter.',
    tool: 'filterWrench',
    part: 'oilFilter',
    hint: 'The blue filter is mounted on the side of the engine block.',
    success: 'Old oil filter removed.',
  },
  {
    id: 'install-filter',
    title: 'Install the new oil filter',
    instruction: 'Select the hand/new-part tool and click the oil filter.',
    tool: 'hand',
    part: 'oilFilter',
    hint: 'Smear a little new oil on the new filter seal before fitting it by hand.',
    success: 'New oil filter installed hand-tight.',
  },
  {
    id: 'refit-drain-plug',
    title: 'Refit the drain plug',
    instruction: 'Select the wrench and click the oil drain plug.',
    tool: 'wrench',
    part: 'oilDrainPlug',
    hint: 'Fit a new washer and tighten the drain plug. Do not overtighten it.',
    success: 'Drain plug refitted with a new washer.',
  },
  {
    id: 'lower',
    title: 'Lower the vehicle',
    instruction: 'Select the hydraulic jack and click the jacking point.',
    tool: 'jack',
    part: 'jackPoint',
    hint: 'Lower the vehicle only after the drain plug and filter are secure.',
    success: 'Vehicle lowered safely.',
  },
  {
    id: 'fill',
    title: 'Fill with new engine oil',
    instruction: 'Select the funnel and click the oil filler cap.',
    tool: 'funnel',
    part: 'oilFillerCap',
    hint: 'The yellow filler cap is on top of the valve cover.',
    success: 'New oil added through the filler opening.',
  },
  {
    id: 'dipstick',
    title: 'Check the oil level',
    instruction: 'Select the hand/new-part tool and click the dipstick.',
    tool: 'hand',
    part: 'dipstick',
    hint: 'Pull the yellow dipstick, wipe it, reinsert it and check the level.',
    success: 'Oil level checked with the dipstick.',
  },
  {
    id: 'start',
    title: 'Start and verify',
    instruction: 'Select the ignition key and click the ignition switch.',
    tool: 'ignitionKey',
    part: 'ignitionSwitch',
    hint: 'Start the engine and confirm the oil-pressure warning light goes out.',
    success: 'Engine started. Verify the oil-pressure light and check for leaks.',
  },
] as const;

export interface InspectionTarget {
  part: WorkshopPartId;
  hint: string;
}

export const INSPECTION_TARGETS: readonly InspectionTarget[] = [
  {
    part: 'battery',
    hint: 'Find the black battery box with the red and black terminals.',
  },
  {
    part: 'starter',
    hint: 'Look low on the engine, next to the transmission bell housing.',
  },
  {
    part: 'alternator',
    hint: 'Look for the belt-driven unit with the B+ stud.',
  },
  {
    part: 'oilFilter',
    hint: 'Find the blue filter on the side of the engine block.',
  },
  {
    part: 'dipstick',
    hint: 'Find the yellow loop handle near the engine block.',
  },
  {
    part: 'brakeMasterCylinder',
    hint: 'Look on the firewall, above the brake pedal area.',
  },
  {
    part: 'radiator',
    hint: 'Find the finned heat exchanger at the front of the engine bay.',
  },
  {
    part: 'airFilterBox',
    hint: 'Find the black plastic air-filter housing.',
  },
] as const;

export const DTC_INFO: Record<
  string,
  { title: string; description: string; severity: 'low' | 'medium' | 'high' }
> = {
  P0562: {
    title: 'System voltage low',
    description: 'The control modules saw a supply voltage below the expected range.',
    severity: 'high',
  },
  P0563: {
    title: 'System voltage high',
    description: 'The charging system produced more voltage than the expected range.',
    severity: 'high',
  },
  P0620: {
    title: 'Generator control circuit',
    description: 'The charging system did not produce the expected output.',
    severity: 'medium',
  },
};

export const SCENARIO_LABELS: Record<string, string> = {
  healthy: 'Healthy electrical system',
  weakBattery: 'Weak battery',
  dischargedBattery: 'Discharged battery',
  looseTerminal: 'Loose / corroded terminal',
  highResistanceTerminal: 'High-resistance positive terminal',
  badGround: 'Bad engine ground',
  openFuse: 'Blown main fuse',
  brokenWire: 'Broken positive cable',
  badAlternator: 'Faulty alternator',
  alternatorOvercharging: 'Alternator overcharging',
  alternatorRectifierFault: 'Alternator rectifier fault (high AC ripple)',
  chargingCircuitVoltageDrop: 'Charging-circuit voltage drop',
};

export const KEY_STATE_LABELS: Record<string, string> = {
  off: 'Off',
  acc: 'Accessory',
  cranking: 'Cranking',
  running: 'Running',
};

export type CameraView = 'exterior' | 'engine' | 'underbody' | 'interior';

export const CAMERA_VIEW_LABELS: Record<CameraView, string> = {
  exterior: 'Exterior',
  engine: 'Engine bay',
  underbody: 'Underbody',
  interior: 'Interior',
};
