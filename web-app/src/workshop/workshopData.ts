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
  | 'drainArea'
  | 'fuseBox'
  | 'coolantReservoir'
  | 'frontWheel'
  | 'cylinderHead'
  | 'intakeManifold'
  | 'throttleBody'
  | 'exhaustHeatShield'
  | 'batteryHoldDown'
  | 'radiatorCap'
  | 'coolingFan'
  | 'upperRadiatorHose'
  | 'lowerRadiatorHose'
  | 'thermostatHousing'
  | 'oilFillerNeck'
  | 'mainHarness'
  | 'engineGround';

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
  {
    id: 'fuseBox',
    label: 'Fuse & relay box',
    system: 'electrical',
    function: 'Houses fuses and relays that protect the vehicle circuits.',
    explanation:
      'Inspect fuses only with the ignition OFF. This simulator does not invent fuse ratings or continuity values; use the diagnostics scenario for a modelled open-fuse fault.',
    informationOnly: true,
  },
  {
    id: 'coolantReservoir',
    label: 'Coolant reservoir',
    system: 'cooling',
    function: 'Stores coolant expansion volume and allows level inspection.',
    explanation:
      'Check the level only when the engine is cold. The simulated coolant temperature is shown in diagnostics; no real pressure or temperature is measured.',
    informationOnly: true,
  },
  {
    id: 'frontWheel',
    label: 'Front left wheel & tyre',
    system: 'brakes',
    function: 'Mounts the tyre and exposes the brake assembly when removed.',
    explanation:
      'Wheel removal requires the vehicle to be lifted and supported on axle stands. Tyre tread is a visual inspection; no wear value is fabricated.',
    informationOnly: true,
  },
  {
    id: 'cylinderHead',
    label: 'Cylinder head',
    system: 'engine',
    function: 'Houses the combustion chambers, valves, camshafts and spark plug bores.',
    explanation: 'Shown as part of the educational 1NR-FE-style assembly. No clearances or torque values are fabricated.',
    informationOnly: true,
  },
  {
    id: 'intakeManifold',
    label: 'Intake manifold',
    system: 'engine',
    function: 'Distributes filtered air to each cylinder intake port.',
    explanation: 'The manifold geometry is a training approximation; airflow is not measured.',
    informationOnly: true,
  },
  {
    id: 'throttleBody',
    label: 'Throttle body',
    system: 'engine',
    function: 'Controls airflow into the engine with an electronically actuated throttle plate.',
    explanation: 'The throttle plate animates with the simulated throttle. It is not a real actuator measurement.',
    informationOnly: true,
  },
  {
    id: 'exhaustHeatShield',
    label: 'Exhaust manifold heat shield',
    system: 'engine',
    function: 'Protects nearby components and technicians from exhaust heat.',
    explanation: 'The shield is shown for identification. Exhaust temperature is not measured.',
    informationOnly: true,
  },
  {
    id: 'batteryHoldDown',
    label: 'Battery hold-down',
    system: 'electrical',
    function: 'Secures the battery against movement and vibration.',
    explanation: 'A loose battery can short against the hood or chassis. No clamp torque is invented here.',
    informationOnly: true,
  },
  {
    id: 'radiatorCap',
    label: 'Radiator cap',
    system: 'cooling',
    function: 'Seals the cooling system and maintains operating pressure.',
    explanation: 'Never open a hot pressurised cooling system. Pressure rating is vehicle-specific OEM data.',
    informationOnly: true,
  },
  {
    id: 'coolingFan',
    label: 'Cooling fan',
    system: 'cooling',
    function: 'Draws air through the radiator when the engine is hot or the A/C is on.',
    explanation: 'The fan spins with the simulated fan-speed value. Keep hands clear in real operation.',
    informationOnly: true,
  },
  {
    id: 'upperRadiatorHose',
    label: 'Upper radiator hose',
    system: 'cooling',
    function: 'Carries hot coolant from the engine to the radiator.',
    explanation: 'Inspect for cracks, swelling and leaks when the engine is cold. No pressure value is fabricated.',
    informationOnly: true,
  },
  {
    id: 'lowerRadiatorHose',
    label: 'Lower radiator hose',
    system: 'cooling',
    function: 'Returns cooled coolant from the radiator to the engine.',
    explanation: 'Often fitted with a spring or reinforced wall to resist collapse when hot.',
    informationOnly: true,
  },
  {
    id: 'thermostatHousing',
    label: 'Thermostat housing',
    system: 'cooling',
    function: 'Houses the coolant thermostat that regulates engine warm-up.',
    explanation: 'The simulated thermostat fault affects coolant temperature in the Vitz model.',
    informationOnly: true,
  },
  {
    id: 'oilFillerNeck',
    label: 'Oil filler neck',
    system: 'lubrication',
    function: 'Provides the opening for adding engine oil; the cap seals it.',
    explanation: 'Clean around the neck before opening to avoid dirt entering the engine.',
    informationOnly: true,
  },
  {
    id: 'mainHarness',
    label: 'Main wiring harness',
    system: 'electrical',
    function: 'Routes power, ground and signal circuits between the engine, battery and control modules.',
    explanation: 'The harness is visual. Individual connector voltages come from the verified circuit model only at supported test points.',
    informationOnly: true,
  },
  {
    id: 'engineGround',
    label: 'Engine ground strap',
    system: 'electrical',
    function: 'Provides the return path from the engine to the battery negative.',
    explanation: 'A resistive ground can cause slow cranking and dim lights; the circuit engine models ground voltage drop.',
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
  | 'jackStand'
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
  /** False means the tray shows the tool disabled with an honest explanation. */
  implemented: boolean;
}

export const WORKSHOP_TOOLS: readonly WorkshopTool[] = [
  {
    id: 'jack',
    label: 'Hydraulic jack',
    short: 'Jack',
    description: 'Lifts the vehicle at a reinforced jacking point.',
    usedInOilChange: true,
    implemented: true,
  },
  {
    id: 'jackStand',
    label: 'Axle stands',
    short: 'Stands',
    description: 'Supports the lifted vehicle before any work underneath it.',
    usedInOilChange: true,
    implemented: true,
  },
  {
    id: 'drainPan',
    label: 'Oil drain pan',
    short: 'Drain pan',
    description: 'Collects the old engine oil.',
    usedInOilChange: true,
    implemented: true,
  },
  {
    id: 'wrench',
    label: 'Socket wrench',
    short: 'Wrench',
    description: 'Removes the oil drain plug.',
    usedInOilChange: true,
    implemented: true,
  },
  {
    id: 'filterWrench',
    label: 'Oil filter wrench',
    short: 'Filter wrench',
    description: 'Removes the old oil filter.',
    usedInOilChange: true,
    implemented: true,
  },
  {
    id: 'funnel',
    label: 'Funnel',
    short: 'Funnel',
    description: 'Guides new oil into the filler opening.',
    usedInOilChange: true,
    implemented: true,
  },
  {
    id: 'hand',
    label: 'Hand / new part',
    short: 'Hand',
    description: 'Inspects, fits the new filter by hand, or checks the dipstick.',
    usedInOilChange: true,
    implemented: true,
  },
  {
    id: 'ignitionKey',
    label: 'Ignition key',
    short: 'Key',
    description: 'Starts the engine to verify the oil-pressure light.',
    usedInOilChange: true,
    implemented: true,
  },
  {
    id: 'screwdriver',
    label: 'Screwdriver',
    short: 'Screwdriver',
    description: 'Not available in this prototype. No simulated task uses a screwdriver yet.',
    usedInOilChange: false,
    implemented: false,
  },
  {
    id: 'torqueWrench',
    label: 'Torque wrench',
    short: 'Torque',
    description: 'Tightens the refitted drain plug to the simulated torque value.',
    usedInOilChange: true,
    implemented: true,
  },
  {
    id: 'engineHoist',
    label: 'Engine hoist',
    short: 'Hoist',
    description: 'Not available in this prototype. Engine removal is not simulated.',
    usedInOilChange: false,
    implemented: false,
  },
  {
    id: 'multimeter',
    label: 'Multimeter',
    short: 'Meter',
    description: 'Measures DC volts, resistance and continuity.',
    usedInOilChange: false,
    implemented: true,
  },
  {
    id: 'obdScanner',
    label: 'OBD-II scanner',
    short: 'OBD-II',
    description: 'Reads and clears stored codes from the simulated Vitz ECU.',
    usedInOilChange: false,
    implemented: true,
  },
] as const;

export function getTool(toolId: WorkshopToolId | null): WorkshopTool | null {
  if (!toolId) return null;
  return WORKSHOP_TOOLS.find((tool) => tool.id === toolId) ?? null;
}

export interface OilChangeStep {
  id: string;
  title: string;
  titleAm: string;
  instruction: string;
  instructionAm: string;
  tool: WorkshopToolId;
  part: WorkshopPartId;
  hint: string;
  hintAm: string;
  success: string;
  successAm: string;
  preconditions: readonly string[];
  preconditionsAm: readonly string[];
  safety: string;
  safetyAm: string;
  points: number;
}

export const OIL_STEP_POINTS = 10;
export const OIL_MISTAKE_PENALTY = 5;
/** Extra penalty on top of the mistake penalty for an unsafe bypass attempt. */
export const OIL_SAFETY_PENALTY = 5;
export const OIL_PASS_SCORE = 75;

export const OIL_CHANGE_STEPS: readonly OilChangeStep[] = [
  {
    id: 'inspect',
    title: 'Open the hood and inspect the lubrication system',
    titleAm: 'ኮፈይዱን ይክፈቱ እና የቅባት ስርዓቱን ይመርምሩ',
    instruction:
      'Select Hand / inspection and click the bonnet to open it. Inspect for oil leaks and locate the filler cap, dipstick, oil filter and drain plug.',
    instructionAm:
      'እጅ/መመርመሪያን ይምረጡና ኮፈይዱን ለመክፈት ይጫኑ። የዘይት መፍሰስን ይመርምሩ፤ የመሙያ ክዳኑን፣ ዳይፕስቲኩን፣ የዘይት ማጣሪያውንና የማፍሰሻ መዝጊያውን ያግኙ።',
    tool: 'hand',
    part: 'hood',
    hint: 'Click the bonnet panel on the 3D vehicle; the camera will move to the engine bay.',
    hintAm: 'በ3ዲ ተሽከርካሪው ላይ የኮፈይድ ፓነሉን ይጫኑ፤ ካሜራው ወደ ሞተር ክፍሉ ይሄዳል።',
    success: 'Hood opened. Inspection complete; the lubrication points are identified.',
    successAm: 'ኮፈይዱ ተከፈተ። መመርመሩ ተጠናቅቋል፤ የቅባት ነጥቦቹ ታውቀዋል።',
    preconditions: [
      'Park the vehicle on level ground and apply the parking brake.',
      'Allow a hot engine to cool before opening the hood or touching components.',
    ],
    preconditionsAm: [
      'ተሽከርካሪውን በእኩል መሬት ላይ ያቁሙና የፓርኪንግ ብሬክን ያዙ።',
      'ኮፈይዱን ከመክፈት ወይም ክፍሎችን ከመንካት በፊት ሞቃታማው ሞተር እንዲቀዘቅዝ ያድርጉ።',
    ],
    safety: 'Do not open the hood with the engine running or the vehicle in motion.',
    safetyAm: 'ሞተሩ እየሰራ ወይም ተሽከርካሪው እየተንቀሳቀሰ ኮፈይዱን አይክፈቱ።',
    points: 5,
  },
  {
    id: 'lift',
    title: 'Lift the vehicle safely',
    titleAm: 'ተሽከርካሪውን በአስተማማኝ ሁኔታ ያንሱ',
    instruction: 'Select the hydraulic jack and click the reinforced jacking point.',
    instructionAm: 'የሃይድሮሊክ ጃኩን ይምረጡና የተጠናከረውን የማንሻ ነጥብ ይጫኑ።',
    tool: 'jack',
    part: 'jackPoint',
    hint: 'The jacking point is the yellow pad under the reinforced front sill.',
    hintAm: 'የማንሻው ነጥብ በተጠናከረው የፊት የጎን ግድግዳ ስር ያለው ቢጫ ማስቀመጫ ነው።',
    success: 'Vehicle lifted at the jacking point. Never go underneath without axle stands.',
    successAm: 'ተሽከርካሪው በማንሻ ነጥቡ ተነስቷል። ያለ የድጋፍ ማቆሚያዎች ከበታች አይግቡ።',
    preconditions: ['The hood inspection step is complete.', 'The jack is on the reinforced jacking point.'],
    preconditionsAm: ['የኮፈይድ መመርመር ደረጃ ተጠናቅቋል።', 'ጃኩ በተጠናከረው የማንሻ ነጥብ ላይ ተቀምጧል።'],
    safety: 'Never work under a vehicle supported only by a jack. Axle stands are required before going underneath.',
    safetyAm: 'በጃክ ብቻ የተደገፈ ተሽከርካሪ ስር በፍጹም አይስሩ። ከበታች ከመግባት በፊት የድጋፍ ማቆሚያዎች ያስፈልጋሉ።',
    points: 5,
  },
  {
    id: 'stands',
    title: 'Place axle stands under the vehicle',
    titleAm: 'ከተሽከርካሪው ስር የድጋፍ ማቆሚያዎችን ያስቀምጡ',
    instruction:
      'Select the axle stands and click the reinforced support point. Lower the jack onto the stands so the vehicle is mechanically supported.',
    instructionAm:
      'የድጋፍ ማቆሚያዎችን ይምረጡና የተጠናከረውን የድጋፍ ነጥብ ይጫኑ። ተሽከርካሪው በማቆሚያዎቹ ላይ እንዲደገፍ ጃኩን ዝቅ ያድርጉ።',
    tool: 'jackStand',
    part: 'jackPoint',
    hint: 'Place the stands at the reinforced sill support point, not on a flexible body panel.',
    hintAm: 'ማቆሚያዎቹን በተጠናከረው የጎን ግድግዳ ድጋፍ ነጥብ ላይ ያስቀምጡ፤ ሊለዋወጥ በሚችል የቦዲ ፓነል ላይ አይደለም።',
    success: 'Axle stands fitted and loaded. The simulated underbody is now safely supported.',
    successAm: 'የድጋፍ ማቆሚያዎች ተጭነው ሸክሙን ተሸክመዋል። ማስመሰያው የታችኛው ክፍል አሁን በአስተማማኝ ሁኔታ ተደግፏል።',
    preconditions: ['The lifted vehicle is still supported by the jack and stable.'],
    preconditionsAm: ['የተነሳው ተሽከርካሪ በጃኩ ተደግፎ የተረጋጋ ነው።'],
    safety: 'Use rated axle stands on a solid, level surface. Never rely on the hydraulic jack as the only support.',
    safetyAm: 'የተመዘኑ የድጋፍ ማቆሚያዎችን በጠንካራና እኩል መሬት ላይ ይጠቀሙ። ሃይድሮሊክ ጃኩን ብቸኛ ድጋፍ አድርገው አይተማመኑ።',
    points: 10,
  },
  {
    id: 'drain-pan',
    title: 'Place the drain pan',
    titleAm: 'የማፍሰሻ ሳህኑን ያስቀምጡ',
    instruction: 'Select the drain pan and click the area under the oil pan.',
    instructionAm: 'የማፍሰሻ ሳህኑን ይምረጡና ከዘይት ማጠራቀሚያው በታች ያለውን ቦታ ይጫኑ።',
    tool: 'drainPan',
    part: 'drainArea',
    hint: 'The drain area is the dark rectangle under the engine.',
    hintAm: 'የማፍሰሻ ቦታው ከሞተሩ በታች ያለው ጥቁር አራት ማዕዘን ነው።',
    success: 'Drain pan positioned under the oil pan.',
    successAm: 'የማፍሰሻ ሳህኑ ከዘይት ማጠራቀሚያው በታች ተቀምጧል።',
    preconditions: ['Axle stands are fitted and loaded.'],
    preconditionsAm: ['የድጋፍ ማቆሚያዎች ተጭነው ሸክሙን ተሸክመዋል።'],
    safety: 'Place the drain pan before opening the drain plug so hot waste oil is captured, not spilled.',
    safetyAm: 'ሞቃታማው የቆሻሻ ዘይት እንዲያልቅ ሳይሆን እንዲያዝ የማፍሰሻ መዝጊያውን ከመክፈት በፊት ሳህኑን ያስቀምጡ።',
    points: 5,
  },
  {
    id: 'remove-drain-plug',
    title: 'Remove the drain plug',
    titleAm: 'የማፍሰሻ መዝጊያውን ያስወግዱ',
    instruction: 'Select the socket wrench and click the oil drain plug.',
    instructionAm: 'የሶኬት ቁልፉን ይምረጡና የዘይት ማፍሰሻ መዝጊያውን ይጫኑ።',
    tool: 'wrench',
    part: 'oilDrainPlug',
    hint: 'The drain plug is the small bolt at the lowest point of the oil pan.',
    hintAm: 'የማፍሰሻ መዝጊያው በዘይት ማጠራቀሚያው ዝቅተኛ ነጥብ ላይ ያለው ትንሽ ብሎን ነው።',
    success: 'Drain plug removed. Let the old oil drain completely.',
    successAm: 'የማፍሰሻ መዝጊያው ተወግዷል። የድሮው ዘይት ሙሉ በሙሉ እንዲፈስ ይተዉ።',
    preconditions: ['The drain pan is in place and axle stands are fitted.'],
    preconditionsAm: ['የማፍሰሻ ሳህኑ ተቀምጧል፤ የድጋፍ ማቆሚያዎችም ተጭነዋል።'],
    safety: 'Wear eye protection and gloves. Hot engine oil can burn; keep clear while it drains.',
    safetyAm: 'የዓይን መከላከያና ጓንት ይልበሱ። ሞቃታማ የሞተር ዘይት ሊያቃጥል ይችላል፤ እየፈሰሰ ሳለ ርቀው ይቁሙ።',
    points: 10,
  },
  {
    id: 'drain-oil',
    title: 'Drain the simulated used oil',
    titleAm: 'ማስመሰያውን የድሮ ዘይት ያፍስሱ',
    instruction:
      'Select Hand / inspection and click the drain area to confirm the flow has stopped and the pan is catching the oil.',
    instructionAm:
      'እጅ/መመርመሪያን ይምረጡና የዘይት ፍሰቱ መቆሙንና ሳህኑ ዘይቱን መያዙን ለማረጋገጥ የማፍሰሻ ቦታውን ይጫኑ።',
    tool: 'hand',
    part: 'drainArea',
    hint: 'Check that the drain stream has reduced to drops before refitting the plug.',
    hintAm: 'መዝጊያውን ከመመለስዎ በፊት የዘይት ፍሰቱ ወደ ጠብታ መቀነሱን ያረጋግጡ።',
    success: 'Simulated used oil drained into the pan. Dispose of real waste oil through an approved collector.',
    successAm: 'ማስመሰያው የድሮ ዘይት ወደ ሳህኑ ፈስሷል። እውነተኛ የቆሻሻ ዘይት በተፈቀደ ሰብሳቢ በኩል ያስወግዱ።',
    preconditions: ['The drain plug has been removed over the drain pan.'],
    preconditionsAm: ['የማፍሰሻ መዝጊያው ከማፍሰሻ ሳህኑ በላይ ተወግዷል።'],
    safety: 'Do not leave draining oil unattended and never drain oil onto the ground or into a drain.',
    safetyAm: 'እየፈሰሰ ያለውን ዘይት ችላ አይተዉት፤ ዘይትን በመሬት ላይ ወይም በፍሳሽ ቱቦ ውስጥ አይፍሰሱ።',
    points: 10,
  },
  {
    id: 'remove-filter',
    title: 'Remove the old oil filter',
    titleAm: 'የድሮውን የዘይት ማጣሪያ ያስወግዱ',
    instruction: 'Select the oil filter wrench and click the oil filter.',
    instructionAm: 'የዘይት ማጣሪያ ቁልፉን ይምረጡና የዘይት ማጣሪያውን ይጫኑ።',
    tool: 'filterWrench',
    part: 'oilFilter',
    hint: 'The blue filter canister is mounted on the side of the engine block.',
    hintAm: 'ሰማያዊው የማጣሪያ ጣሳ በሞተር አካሉ ጎን ላይ ተጭኗል።',
    success: 'Old oil filter removed. Catch any residual oil in the drain pan.',
    successAm: 'የድሮው የዘይት ማጣሪያ ተወግዷል። ቀሪውን ዘይት በማፍሰሻ ሳህኑ ውስጥ ያዙ።',
    preconditions: ['The vehicle is supported on axle stands and the engine is cool enough to touch.'],
    preconditionsAm: ['ተሽከርካሪው በድጋፍ ማቆሚያዎች ተደግፏል፤ ሞተሩም ለመንካት የሚበቃ ቀዝቃዛ ነው።'],
    safety: 'Hot exhaust and engine parts can cause burns; work only when the engine bay is cool.',
    safetyAm: 'ሞቃታማ የጭስ ማውጫና የሞተር ክፍሎች ሊያቃጥሉ ይችላሉ፤ የሞተር ክፍሉ ቀዝቅዞ ሲሆን ብቻ ይስሩ።',
    points: 10,
  },
  {
    id: 'install-filter',
    title: 'Install the new oil filter',
    titleAm: 'አዲሱን የዘይት ማጣሪያ ይጫኑ',
    instruction: 'Select Hand / new part and click the oil filter.',
    instructionAm: 'እጅ/አዲስ ክፍልን ይምረጡና የዘይት ማጣሪያውን ይጫኑ።',
    tool: 'hand',
    part: 'oilFilter',
    hint: 'Smear a little new oil on the new filter seal and fit it hand-tight only.',
    hintAm: 'በአዲሱ ማጣሪያ ማህተም ላይ ትንሽ አዲስ ዘይት ይቀቡና በእጅ ብቻ አጥብቀው ይጫኑት።',
    success: 'New oil filter installed hand-tight. Do not use a wrench to overtighten it.',
    successAm: 'አዲሱ የዘይት ማጣሪያ በእጅ ተጭኗል። ከመጠን በላይ ለማጥበቅ ቁልፍ አይጠቀሙ።',
    preconditions: ['The old filter has been removed and the filter mounting face is clean.'],
    preconditionsAm: ['የድሮው ማጣሪያ ተወግዷል፤ የመጫኛው ገጽም ንጹህ ነው።'],
    safety: 'Check that the old filter seal is not stuck to the engine; two seals will leak.',
    safetyAm: 'የድሮው ማጣሪያ ማህተም በሞተሩ ላይ እንዳልተጣበቀ ያረጋግጡ፤ ሁለት ማህተሞች ዘይት ያፈሳሉ።',
    points: 5,
  },
  {
    id: 'refit-drain-plug',
    title: 'Refit the drain plug with a torque wrench',
    titleAm: 'የማፍሰሻ መዝጊያውን በቶርክ ቁልፍ ይመልሱ',
    instruction:
      'Select the torque wrench and click the oil drain plug. Use a new washer and the manufacturer torque specification; this simulator models 30 N·m as an example only.',
    instructionAm:
      'የቶርክ ቁልፉን ይምረጡና የዘይት ማፍሰሻ መዝጊያውን ይጫኑ። አዲስ ማህተምና የአምራቹን የቶርክ መግለጫ ይጠቀሙ፤ በዚህ ማስመሰያ 30 N·m እንደ ምሳሌ ብቻ ተቀምጧል።',
    tool: 'torqueWrench',
    part: 'oilDrainPlug',
    hint: 'Fit a new crush washer. Use the torque wrench, not the socket wrench, and do not overtighten.',
    hintAm: 'አዲስ የመጭመቂያ ማህተም ይጫኑ። ከሶኬት ቁልፍ ይልቅ የቶርክ ቁልፉን ይጠቀሙ፤ ከመጠን በላይ አያጥብቁ።',
    success: 'Drain plug refitted with a new washer and tightened with the torque wrench (simulated 30 N·m).',
    successAm: 'የማፍሰሻ መዝጊያው በአዲስ ማህተም ተመልሶ በቶርክ ቁልፉ ተጠብቋል (ማስመሰያ 30 N·m)።',
    preconditions: ['The oil has drained and the old filter has been replaced.'],
    preconditionsAm: ['ዘይቱ ፈስሷል፤ የድሮውም ማጣሪያ ተተክቷል።'],
    safety: 'A missing or over-torqued plug can fall out or strip threads, causing oil loss and engine damage.',
    safetyAm: 'የጎደለ ወይም ከመጠን በላይ የተጠበቀ መዝጊያ ሊወድቅ ወይም ክር ሊበላሽ ይችላል፤ ይህም ዘይት እንዲጠፋና ሞተሩ እንዲበላሽ ያደርጋል።',
    points: 10,
  },
  {
    id: 'lower',
    title: 'Remove the stands and lower the vehicle',
    titleAm: 'ማቆሚያዎቹን አስወግደው ተሽከርካሪውን ዝቅ ያድርጉ',
    instruction:
      'Select the hydraulic jack and click the jacking point. The simulated procedure removes the axle stands and lowers the vehicle to the ground.',
    instructionAm:
      'የሃይድሮሊክ ጃኩን ይምረጡና የማንሻ ነጥቡን ይጫኑ። ማስመሰያው አካሄድ የድጋፍ ማቆሚያዎቹን አስወግዶ ተሽከርካሪውን ወደ መሬት ያወርዳል።',
    tool: 'jack',
    part: 'jackPoint',
    hint: 'Lower only after the drain plug and new filter are secure and no one is underneath.',
    hintAm: 'የማፍሰሻ መዝጊያውና አዲሱ ማጣሪያ መረጋገጣቸውንና ከበታች ማንም እንዳሌለ ካረጋገጡ በኋላ ብቻ ዝቅ ያድርጉ።',
    success: 'Vehicle lowered safely and axle stands removed.',
    successAm: 'ተሽከርካሪው በአስተማማኝ ሁኔታ ወርዷል፤ የድጋፍ ማቆሚያዎቹም ተወግደዋል።',
    preconditions: ['The drain plug is torqued and the new filter is installed.'],
    preconditionsAm: ['የማፍሰሻ መዝጊያው ተጠብቋል፤ አዲሱ ማጣሪያም ተጭኗል።'],
    safety: 'Nothing may be underneath the vehicle while lowering it. Remove stands only under controlled jack support.',
    safetyAm: 'ተሽከርካሪውን እያወረዱ ከበታቹ ምንም ነገር መሆን አይችልም። ማቆሚያዎቹን የሚያስወግዱት በተቆጣጠሩ የጃክ ድጋፍ ስር ብቻ ነው።',
    points: 5,
  },
  {
    id: 'fill',
    title: 'Fill with new engine oil',
    titleAm: 'በአዲስ የሞተር ዘይት ይሙሉ',
    instruction: 'Select the funnel and click the oil filler cap.',
    instructionAm: 'የመሙያ ማስተላለፊያውን (funnel) ይምረጡና የዘይት መሙያ ክዳኑን ይጫኑ።',
    tool: 'funnel',
    part: 'oilFillerCap',
    hint: 'The yellow filler cap is on top of the valve cover. Use the OEM viscosity and quantity; this simulator does not invent a capacity.',
    hintAm: 'ቢጫው የመሙያ ክዳን በቫልቭ ክዳኑ ላይ ነው። የOEM የዘይት ዓይነትና መጠን ይጠቀሙ፤ ይህ ማስመሰያ የመጠን ግምት አይፈጥርም።',
    success: 'New oil added through the filler opening using the funnel.',
    successAm: 'አዲስ ዘይት በመሙያ ማስተላለፊያው በኩል ወደ መሙያ ቀዳዳው ተጨምሯል።',
    preconditions: ['The vehicle is back on the ground and the drain plug is secure.'],
    preconditionsAm: ['ተሽከርካሪው ወደ መሬት ተመልሷል፤ የማፍሰሻ መዝጊያውም ተረጋግጧል።'],
    safety: 'Do not overfill and do not start the engine before checking for leaks and verifying the oil level.',
    safetyAm: 'ከመጠን በላይ አይሙሉ፤ የዘይት መፍሰስን ማረጋገጥና የዘይት መጠንን መመርመር ከመጀመርዎ በፊት ሞተሩን አያስነሱ።',
    points: 10,
  },
  {
    id: 'dipstick',
    title: 'Check the oil level',
    titleAm: 'የዘይት መጠንን ያረጋግጡ',
    instruction: 'Select Hand / inspection and click the dipstick.',
    instructionAm: 'እጅ/መመርመሪያን ይምረጡና ዳይፕስቲኩን ይጫኑ።',
    tool: 'hand',
    part: 'dipstick',
    hint: 'Pull the yellow dipstick, wipe it clean, reinsert it fully and read the level between the marks.',
    hintAm: 'ቢጫውን ዳይፕስቲክ አውጥተው አጽዱ፣ ሙሉ በሙሉ መልሰው ያስገቡና መጠኑን በምልክቶቹ መካከል ያንብቡ።',
    success: 'Oil level checked with the dipstick. Simulated reading: within the safe range.',
    successAm: 'የዘይት መጠን በዳይፕስቲኩ ተመርምሯል። የማስመሰያ ንባብ፦ በአስተማማኝ ክልል ውስጥ ነው።',
    preconditions: ['New oil has been added and the vehicle is level.'],
    preconditionsAm: ['አዲስ ዘይት ተጨምሯል፤ ተሽከርካሪውም እኩል ላይ ነው።'],
    safety: 'Keep the dipstick and filler area clean; dirt can damage engine bearings.',
    safetyAm: 'ዳይፕስቲኩንና የመሙያ አካባቢውን ንጹህ ያድርጉ፤ ቆሻሻ የሞተር ተጎታች ክፍሎችን ሊያበላሽ ይችላል።',
    points: 5,
  },
  {
    id: 'start',
    title: 'Start and verify',
    titleAm: 'ሞተሩን አስነስተው ያረጋግጡ',
    instruction: 'Select the ignition key and click the ignition switch. Confirm the oil-pressure lamp goes out and inspect for leaks.',
    instructionAm: 'የእንጀን ቁልፉን ይምረጡና የእንጀን መቀየሪያውን ይጫኑ። የዘይት ግፊት መብራቱ መጥፋቱን ያረጋግጡና መፍሰስ ካለ ይመልከቱ።',
    tool: 'ignitionKey',
    part: 'ignitionSwitch',
    hint: 'With the hood open, start the engine and watch for the red oil-pressure warning lamp and any leaks.',
    hintAm: 'ኮፈይዱ ክፍት ሆኖ ሞተሩን ያስነሱ፤ ቀዩን የዘይት ግፊት ማስጠንቀቂያ ብርሃንና ማንኛውንም መፍሰስ ይከታተሉ።',
    success: 'Engine started. Verify the oil-pressure light goes out, then stop and recheck the oil level and leaks.',
    successAm: 'ሞተሩ ተነስቷል። የዘይት ግፊት መብራቱ መጥፋቱን ያረጋግጡ፣ ከዚያ ዘግተው የዘይት መጠኑንና መፍሰስን እንደገና ይመርምሩ።',
    preconditions: [
      'The drain plug is tight and the new filter is installed.',
      'The oil level has been checked and no leaks are visible.',
    ],
    preconditionsAm: [
      'የማፍሰሻ መዝጊያው ተጠብቋል፤ አዲሱም ማጣሪያ ተጭኗል።',
      'የዘይት መጠኑ ተመርምሯል፤ ምንም መፍሰስም አይታይም።',
    ],
    safety: 'Do not start the engine until the oil level is correct; low or overfilled oil can cause immediate engine damage.',
    safetyAm: 'የዘይት መጠኑ ትክክል እስኪሆን ድረስ ሞተሩን አያስነሱ፤ አነስተኛ ወይም ከመጠን በላይ ዘይት ወዲያው ሞተሩን ሊያበላሽ ይችላል።',
    points: 10,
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
  {
    title: string;
    titleAm?: string;
    description: string;
    descriptionAm?: string;
    severity: 'low' | 'medium' | 'high';
  }
> = {
  P0562: {
    title: 'System voltage low',
    titleAm: 'የስርዓት ቮልቴጅ ዝቅተኛ',
    description: 'The control modules saw a supply voltage below the expected range.',
    descriptionAm: 'የመቆጣጠሪያ ሞጁሎቹ ከሚጠበቀው በታች የኃይል ቮልቴጅ አግኝተዋል።',
    severity: 'high',
  },
  P0563: {
    title: 'System voltage high',
    titleAm: 'የስርዓት ቮልቴጅ ከፍተኛ',
    description: 'The charging system produced more voltage than the expected range.',
    descriptionAm: 'የቻርጅ ስርዓቱ ከሚጠበቀው በላይ ቮልቴጅ አመርቷል።',
    severity: 'high',
  },
  P0620: {
    title: 'Generator control circuit',
    titleAm: 'የጀነሬተር መቆጣጠሪያ ወረዳ',
    description: 'The charging system did not produce the expected output.',
    descriptionAm: 'የቻርጅ ስርዓቱ የሚጠበቀውን ውጤት አላመረተም።',
    severity: 'medium',
  },
  P0101: {
    title: 'Mass air flow range / performance',
    titleAm: 'የአየር ፍሰት መጠን / አፈጻጸም',
    description:
      'Simulated clogged air filter reduces intake airflow and raises positive fuel trim. Check the filter and intake for restriction.',
    descriptionAm:
      'ማስመሰያው የተዘጋ የአየር ማጣሪያ የመግቢያ አየር ፍሰትን ይቀንሳል፤ አዎንታዊ የነዳጅ እርማትንም ይጨምራል። ማጣሪያውንና የመግቢያውን መዘጋት ያረጋግጡ።',
    severity: 'medium',
  },
  P0302: {
    title: 'Cylinder 2 misfire detected',
    titleAm: 'በሲሊንደር 2 የተሳሳተ ማቀጣጠል ተገኝቷል',
    description:
      'Simulated faulty ignition coil #2 causes a misfire, slightly reduced RPM and an engine-shake flag. Inspect coil #2 and spark plug.',
    descriptionAm:
      'ማስመሰያው የተበላሸ የኢግኒሽን ኮይል #2 የማቀጣጠል ስህተት ያመጣል፤ RPM በትንሹ ይቀንሳል። ኮይል #2 እና ስፓርክ ፕላጉን ይመርምሩ።',
    severity: 'high',
  },
  P0128: {
    title: 'Coolant thermostat below regulating temperature',
    titleAm: 'የቀዘቀዘ ውሃ ተርሞስታት ከሚገባው የሙቀት መጠን በታች',
    description:
      'Simulated stuck-closed thermostat prevents coolant circulation and drives coolant temperature into the overheat range. Stop the engine and inspect the cooling system.',
    descriptionAm:
      'ማስመሰያው የተዘጋ ተርሞስታት የቀዘቀዘ ውሃ ዝውውርን ይከለክላል፤ የሙቀት መጠኑንም ወደ ከፍተኛ ደረጃ ያደርሳል። ሞተሩን ያቁሙና የማቀዝቀዣ ስርዓቱን ይመርምሩ።',
    severity: 'high',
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

export type CameraView =
  | 'exterior'
  | 'front'
  | 'rear'
  | 'side'
  | 'top'
  | 'engine'
  | 'underbody'
  | 'interior'
  | 'brakes';

/**
 * Identity of the training vehicle actually rendered. `licensedAsset` stays
 * null until a verified, appropriately licensed GLB is added.
 */
export const VITZ_TRAINING_MODEL = {
  id: 'vitz-xp130-inspired-procedural',
  name: 'Toyota Vitz XP130-inspired training hatchback',
  modelYears: '2010–2014 target specification',
  engine: '1NR-FE 1.3L target specification',
  source: 'Procedural Three.js geometry',
  licensedAsset: null,
  accuracyNote:
    'Educational approximation of a Vitz XP130 hatchback, not OEM CAD, photorealistic, or a manufacturer service manual.',
} as const;

export interface CameraViewPreset {
  position: readonly [number, number, number];
  target: readonly [number, number, number];
}

/**
 * Educational camera presets for the procedural training car. Positions are in
 * scene metres and are chosen for visibility, not from Toyota CAD data.
 */
export const CAMERA_VIEW_PRESETS: Record<CameraView, CameraViewPreset> = {
  exterior: { position: [5.6, 2.3, 5.2], target: [0, 0.82, 0] },
  front: { position: [5.0, 1.25, 0.02], target: [0.3, 0.72, 0] },
  rear: { position: [-4.9, 1.4, 0.02], target: [-0.2, 0.78, 0] },
  side: { position: [0.02, 1.15, 5.3], target: [0, 0.78, 0] },
  top: { position: [0.02, 6.4, 0.03], target: [0, 0.45, 0] },
  engine: { position: [3.5, 2.2, 2.5], target: [1.18, 0.8, 0.08] },
  underbody: { position: [2.8, 0.46, 2.35], target: [1.02, 0.42, 0.02] },
  interior: { position: [-0.22, 1.23, 0.43], target: [0.72, 1.06, 0.28] },
  brakes: { position: [2.8, 0.76, 2.4], target: [1.33, 0.38, 0.8] },
};

export const CAMERA_VIEW_LABELS: Record<CameraView, string> = {
  exterior: 'Exterior',
  front: 'Front',
  rear: 'Rear',
  side: 'Side',
  top: 'Top',
  engine: 'Engine bay',
  underbody: 'Underbody',
  interior: 'Interior',
  brakes: 'Brakes',
};
