import type {
  AlternatorDefinition,
  BatteryDefinition,
  CircuitNodeDefinition,
  ComponentDefinition,
  ConnectorDefinition,
  ElectricalKeyState,
  FuseDefinition,
  IgnitionSwitchDefinition,
  LoadDefinition,
  RelayDefinition,
  SchematicPoint,
  StarterDefinition,
  TerminalDefinition,
  VehicleElectricalConfiguration,
  VehicleId,
  WireDefinition,
  WireRole,
} from './types';
import {
  CircuitNodeRegistry,
  CircuitRegistry,
  ComponentRegistry,
  ConnectorRegistry,
  WireRegistry,
  validateConfiguration,
} from './registries';

export interface TopologySceneMapping {
  node: {
    batteryPositive: string[];
    batteryNegative: string[];
    chassisGround: string[];
    engineGround: string[];
    fuseBox: string[];
    ignitionSwitch: string[];
    starterRelay: string[];
    starterMotor: string[];
    alternator: string[];
    obd: string[];
  };
  component: {
    battery: string[];
    batteryPositiveCable: string[];
    batteryNegativeCable: string[];
    groundStrap: string[];
    fusibleLink: string[];
    mainFuse: string[];
    altFuse?: string[];
    ignitionSwitch: string[];
    starterRelay: string[];
    starterMotor: string[];
    alternator: string[];
    voltageRegulator: string[];
    accessoryLoad: string[];
    ecu: string[];
    obd: string[];
  };
  connector: {
    batteryPositive: string[];
    fusibleLink: string[];
    mainFuse: string[];
    altFuse?: string[];
    ignitionSwitch: string[];
    starterRelay: string[];
    starterMotor?: string[];
    alternator: string[];
    ground: string[];
    obd: string[];
  };
  /**
   * Optional explicit 3D wire/harness mapping per wire role. When omitted,
   * the matching component's scene mapping is reused for compatibility.
   */
  wire?: Partial<Record<WireRole, string[]>>;
}

export interface TopologyRoutes {
  batteryPositive: string[];
  batteryNegative: string[];
  groundStrap: string[];
  fusibleToMain: string[];
  alternatorCharge: string[];
  starterFeed: string[];
  obdPower: string[];
}

export interface TopologyComponentRoutes {
  battery?: string[];
  batteryPositiveCable?: string[];
  batteryNegativeCable?: string[];
  groundStrap?: string[];
  fusibleLink?: string[];
  mainFuse?: string[];
  altFuse?: string[];
  ignitionSwitch?: string[];
  starterRelay?: string[];
  starterMotor?: string[];
  alternator?: string[];
  voltageRegulator?: string[];
  accessoryLoad?: string[];
  ecu?: string[];
  obd?: string[];
}

export interface VehicleTopologySpec {
  vehicleId: VehicleId;
  displayName: string;
  modelYears: string;
  engine: string;
  displacementCc?: number;
  vehicleNote: string;
  educationalNotice: string;
  prefix: string;
  wirePrefix: string;
  circuitId: string;
  circuitName: string;
  hasAlternatorFuse: boolean;
  fuseRatings: {
    fusibleLinkA: number;
    mainA: number;
    alternatorA?: number;
    autoBlowMultiplier?: number;
  };
  resistances: {
    batteryPositiveCableOhm: number;
    batteryNegativeCableOhm: number;
    groundStrapOhm: number;
    fusibleToMainOhm: number;
    alternatorChargeWireOhm: number;
    starterFeedWireOhm: number;
    obdWireOhm: number;
    ignitionSwitchOhm: number;
    fusibleLinkOhm: number;
    mainFuseOhm: number;
    alternatorFuseOhm?: number;
    relayCoilOhm: number;
    relayContactOhm: number;
  };
  battery: Omit<BatteryDefinition, 'componentId' | 'positiveNodeId' | 'negativeNodeId'> & {
    nominalVoltageV: number;
    nominalInternalResistanceOhm: number;
    chargeAcceptanceResistanceOhm: number;
  };
  starter: {
    normalResistanceOhm: number;
    slowCrankResistanceOhm: number;
    failedResistanceOhm: number;
    notes: string;
  };
  alternator: {
    nominalVoltageV: number;
    underchargeVoltageV: number;
    overchargeVoltageV: number;
    internalResistanceOhm: number;
    inactiveResistanceOhm: number;
    notes: string;
  };
  loads: {
    accessoryOhm: number;
    ecuOhm: number;
    obdOhm: number;
  };
  scene: TopologySceneMapping;
  routes: TopologyRoutes;
  componentRoutes?: TopologyComponentRoutes;
}

interface NodeSeed {
  id: string;
  label: string;
  labelAm: string;
  kind: CircuitNodeDefinition['kind'];
  testPoint?: boolean;
  position: SchematicPoint;
  scenePartIds: string[];
  legacyNames?: string[];
  notes?: string;
}

const NODE_SEEDS: Record<string, Omit<NodeSeed, 'scenePartIds'>> = {
  BAT_POS: {
    id: 'BAT_POS',
    label: 'Battery positive post',
    labelAm: 'የባትሪ አዎንታዊ ተርሚናል',
    kind: 'power',
    testPoint: true,
    position: { x: 70, y: 270 },
    legacyNames: ['BAT_POS'],
  },
  BAT_NEG: {
    id: 'BAT_NEG',
    label: 'Battery negative post',
    labelAm: 'የባትሪ አሉታዊ ተርሚናል',
    kind: 'ground',
    testPoint: true,
    position: { x: 70, y: 470 },
    legacyNames: ['BAT_NEG'],
  },
  FUSIBLE_LINK_IN: {
    id: 'FUSIBLE_LINK_IN',
    label: 'Fusible link input',
    labelAm: 'የፊውዝ ሊንክ ግቤት',
    kind: 'power',
    testPoint: true,
    position: { x: 230, y: 270 },
  },
  FUSIBLE_LINK_OUT: {
    id: 'FUSIBLE_LINK_OUT',
    label: 'Fusible link output / B+ junction',
    labelAm: 'የፊውዝ ሊንክ ውጤት / B+ መገናኛ',
    kind: 'power',
    testPoint: true,
    position: { x: 390, y: 270 },
    notes: 'Main battery positive junction feeding the main fuse, starter relay feed and charging circuit.',
  },
  MAIN_FUSE_IN: {
    id: 'MAIN_FUSE_IN',
    label: 'Main fuse input',
    labelAm: 'የዋና ፊውዝ ግቤት',
    kind: 'power',
    testPoint: true,
    position: { x: 530, y: 270 },
  },
  MAIN_FUSE_OUT: {
    id: 'MAIN_FUSE_OUT',
    label: 'Main fuse output / ignition feed',
    labelAm: 'የዋና ፊውዝ ውጤት / የኢግኒሽን አቅርቦት',
    kind: 'power',
    testPoint: true,
    position: { x: 680, y: 270 },
  },
  IGN_ACC: {
    id: 'IGN_ACC',
    label: 'Ignition ACC output',
    labelAm: 'የኢግኒሽን ACC ውጤት',
    kind: 'switched',
    testPoint: true,
    position: { x: 850, y: 140 },
  },
  IGN_RUN: {
    id: 'IGN_RUN',
    label: 'Ignition RUN output / ECU rail',
    labelAm: 'የኢግኒሽን RUN ውጤት / ECU መስመር',
    kind: 'switched',
    testPoint: true,
    position: { x: 850, y: 270 },
  },
  IGN_START: {
    id: 'IGN_START',
    label: 'Ignition START output / relay coil feed',
    labelAm: 'የኢግኒሽን START ውጤት / የሪሌይ ሽቦ አቅርቦት',
    kind: 'switched',
    testPoint: true,
    position: { x: 850, y: 410 },
  },
  STARTER_RELAY_OUT: {
    id: 'STARTER_RELAY_OUT',
    label: 'Starter relay common feed',
    labelAm: 'የማስነሻ ሪሌይ የጋራ አቅርቦት',
    kind: 'power',
    testPoint: true,
    position: { x: 540, y: 410 },
  },
  STARTER_B: {
    id: 'STARTER_B',
    label: 'Starter motor B+ terminal',
    labelAm: 'የማስነሻ ሞተር B+ ተርሚናል',
    kind: 'power',
    testPoint: true,
    position: { x: 700, y: 440 },
    legacyNames: ['STARTER_POS', 'STARTER_B'],
  },
  ALT_B_PLUS: {
    id: 'ALT_B_PLUS',
    label: 'Alternator B+ output',
    labelAm: 'የአልተርኔተር B+ ውጤት',
    kind: 'power',
    testPoint: true,
    position: { x: 480, y: 90 },
    legacyNames: ['ALT_BPLUS'],
  },
  CHASSIS_GND: {
    id: 'CHASSIS_GND',
    label: 'Chassis ground',
    labelAm: 'የሰውነት መሬት',
    kind: 'ground',
    testPoint: true,
    position: { x: 340, y: 520 },
    legacyNames: ['CHASSIS', 'CHASSIS_GND'],
  },
  ENGINE_GND: {
    id: 'ENGINE_GND',
    label: 'Engine block ground',
    labelAm: 'የሞተር ብሎክ መሬት',
    kind: 'ground',
    testPoint: true,
    position: { x: 560, y: 560 },
    legacyNames: ['STARTER_BODY', 'ALT_GND', 'ENGINE_GND'],
  },
  OBD_PIN16: {
    id: 'OBD_PIN16',
    label: 'OBD-II connector pin 16 (battery positive feed)',
    labelAm: 'OBD-II ተርሚናል ፒን 16',
    kind: 'power',
    testPoint: true,
    position: { x: 990, y: 270 },
    notes: 'Simulated OBD-II power pin only. No real scan tool communication is implemented.',
  },
};

const ALT_FUSE_NODE_SEED: Omit<NodeSeed, 'scenePartIds'> = {
  id: 'ALT_FUSE_IN',
  label: 'Alternator fuse input',
  labelAm: 'የአልተርኔተር ፊውዝ ግቤት',
  kind: 'power',
  testPoint: true,
  position: { x: 390, y: 180 },
};

function buildNode(seed: NodeSeed, circuitId: string): CircuitNodeDefinition {
  return {
    id: seed.id,
    circuitId,
    label: seed.label,
    labelAm: seed.labelAm,
    kind: seed.kind,
    testPoint: seed.testPoint ?? true,
    schematicPosition: seed.position,
    scenePartIds: seed.scenePartIds,
    legacyNames: seed.legacyNames,
    notes: seed.notes,
  };
}

function t(componentId: string, name: string): string {
  return `${componentId}:${name}`;
}

function terminal(
  componentId: string,
  name: string,
  label: string,
  nodeId: string,
  sceneObjectIds?: string[],
): TerminalDefinition {
  return { id: t(componentId, name), componentId, label, nodeId, sceneObjectIds };
}

/**
 * Build a complete vehicle configuration from one audited topology spec.
 * Vehicle files supply the differences (fuse ratings, wire resistance,
 * scene/harness mappings, labels) rather than duplicating solver logic.
 */
export function buildVehicleElectricalConfiguration(
  spec: VehicleTopologySpec,
): VehicleElectricalConfiguration {
  const p = spec.prefix;
  const wp = spec.wirePrefix;
  const circuitId = spec.circuitId;
  const autoBlow = spec.fuseRatings.autoBlowMultiplier ?? 1.5;

  const componentIds = {
    battery: `${p}.battery`,
    batteryPositiveCable: `${p}.battery-positive-cable`,
    batteryNegativeCable: `${p}.battery-negative-cable`,
    groundStrap: `${p}.ground-strap`,
    fusibleLink: `${p}.fusible-link`,
    mainFuse: `${p}.main-fuse`,
    altFuse: `${p}.alt-fuse`,
    ignitionSwitch: `${p}.ignition-switch`,
    starterRelay: `${p}.starter-relay`,
    starterMotor: `${p}.starter-motor`,
    alternator: `${p}.alternator`,
    voltageRegulator: `${p}.voltage-regulator`,
    accessoryLoad: `${p}.accessory-load`,
    ecu: `${p}.ecu-ignition-rail`,
    obd: `${p}.obd-power-connection`,
  };

  const connectorIds = {
    batteryPositive: `${p}.connector.battery-positive`,
    fusibleLink: `${p}.connector.fusible-link`,
    mainFuse: `${p}.connector.main-fuse`,
    altFuse: `${p}.connector.alt-fuse`,
    ignitionSwitch: `${p}.connector.ignition-switch`,
    starterRelay: `${p}.connector.starter-relay`,
    starterMotor: `${p}.connector.starter-motor`,
    alternator: `${p}.connector.alternator`,
    ground: `${p}.connector.ground`,
    obd: `${p}.connector.obd`,
  };

  const wireIds = {
    batteryPositive: `${wp}.battery-positive`,
    batteryNegative: `${wp}.battery-negative`,
    groundStrap: `${wp}.ground-strap`,
    fusibleToMain: `${wp}.fusible-to-main`,
    alternatorCharge: `${wp}.alternator-charge`,
    starterFeed: `${wp}.starter-feed`,
    obdPower: `${wp}.obd-power`,
  };

  const scene = spec.scene;
  const nodes: CircuitNodeDefinition[] = [];

  const nodeSeeds: NodeSeed[] = [
    { ...NODE_SEEDS.BAT_POS, scenePartIds: scene.node.batteryPositive },
    { ...NODE_SEEDS.BAT_NEG, scenePartIds: scene.node.batteryNegative },
    { ...NODE_SEEDS.FUSIBLE_LINK_IN, scenePartIds: scene.node.fuseBox },
    { ...NODE_SEEDS.FUSIBLE_LINK_OUT, scenePartIds: scene.node.fuseBox },
    { ...NODE_SEEDS.MAIN_FUSE_IN, scenePartIds: scene.node.fuseBox },
    { ...NODE_SEEDS.MAIN_FUSE_OUT, scenePartIds: scene.node.fuseBox },
    { ...NODE_SEEDS.IGN_ACC, scenePartIds: scene.node.ignitionSwitch },
    { ...NODE_SEEDS.IGN_RUN, scenePartIds: scene.node.ignitionSwitch },
    { ...NODE_SEEDS.IGN_START, scenePartIds: scene.node.ignitionSwitch },
    { ...NODE_SEEDS.STARTER_RELAY_OUT, scenePartIds: scene.node.starterRelay },
    { ...NODE_SEEDS.STARTER_B, scenePartIds: scene.node.starterMotor },
    { ...NODE_SEEDS.ALT_B_PLUS, scenePartIds: scene.node.alternator },
    { ...NODE_SEEDS.CHASSIS_GND, scenePartIds: scene.node.chassisGround },
    { ...NODE_SEEDS.ENGINE_GND, scenePartIds: scene.node.engineGround },
    { ...NODE_SEEDS.OBD_PIN16, scenePartIds: scene.node.obd },
  ];
  if (spec.hasAlternatorFuse) {
    nodeSeeds.push({ ...ALT_FUSE_NODE_SEED, scenePartIds: scene.node.alternator });
  }
  for (const seed of nodeSeeds) nodes.push(buildNode(seed, circuitId));

  const components: ComponentDefinition[] = [];
  const addComponent = (component: Omit<ComponentDefinition, 'circuitId'>): void => {
    components.push({ ...component, circuitId });
  };

  addComponent({
    id: componentIds.battery,
    kind: 'battery',
    label: '12 V battery',
    labelAm: '12 ቮልት ባትሪ',
    description:
      'Simplified 12 V lead-acid battery model with separate discharge internal resistance and charging acceptance resistance.',
    terminals: [
      terminal(componentIds.battery, 'positive', 'Positive post', 'BAT_POS', scene.node.batteryPositive),
      terminal(componentIds.battery, 'negative', 'Negative post', 'BAT_NEG', scene.node.batteryNegative),
    ],
    sceneObjectIds: scene.component.battery,
    harnessRouteIds: spec.componentRoutes?.battery ?? [],
    schematicPosition: { x: 70, y: 370 },
    approximationNote: 'Electrochemical behaviour is reduced to a Thevenin source; capacity, temperature and state-of-charge are not modelled.',
  });

  addComponent({
    id: componentIds.batteryPositiveCable,
    kind: 'cable',
    label: 'Battery positive cable',
    labelAm: 'የባትሪ አዎንታዊ ገመድ',
    description: 'Positive battery cable from the battery post to the fusible-link input.',
    terminals: [
      terminal(componentIds.batteryPositiveCable, 'battery-post', 'Battery post end', 'BAT_POS', scene.node.batteryPositive),
      terminal(componentIds.batteryPositiveCable, 'fusible-end', 'Fusible-link end', 'FUSIBLE_LINK_IN', scene.node.fuseBox),
    ],
    sceneObjectIds: scene.component.batteryPositiveCable,
    harnessRouteIds: spec.componentRoutes?.batteryPositiveCable ?? [],
    schematicPosition: { x: 150, y: 235 },
    approximationNote: 'Routing and length are schematic only.',
  });

  addComponent({
    id: componentIds.batteryNegativeCable,
    kind: 'ground',
    label: 'Battery negative cable',
    labelAm: 'የባትሪ አሉታዊ ገመድ',
    description: 'Negative battery cable from the chassis ground point to the battery negative post.',
    terminals: [
      terminal(componentIds.batteryNegativeCable, 'chassis-end', 'Chassis end', 'CHASSIS_GND', scene.node.chassisGround),
      terminal(componentIds.batteryNegativeCable, 'battery-post', 'Battery post end', 'BAT_NEG', scene.node.batteryNegative),
    ],
    sceneObjectIds: scene.component.batteryNegativeCable,
    harnessRouteIds: spec.componentRoutes?.batteryNegativeCable ?? [],
    schematicPosition: { x: 205, y: 495 },
    approximationNote: 'Chassis and battery negative are connected by this single lumped cable resistance.',
  });

  addComponent({
    id: componentIds.groundStrap,
    kind: 'ground',
    label: 'Engine ground strap',
    labelAm: 'የሞተር መሬት ጠፍር',
    description: 'Braided engine/chassis ground strap joining the engine block ground to the chassis ground point.',
    terminals: [
      terminal(componentIds.groundStrap, 'engine-end', 'Engine block end', 'ENGINE_GND', scene.node.engineGround),
      terminal(componentIds.groundStrap, 'chassis-end', 'Chassis end', 'CHASSIS_GND', scene.node.chassisGround),
    ],
    sceneObjectIds: scene.component.groundStrap,
    harnessRouteIds: spec.componentRoutes?.groundStrap ?? [],
    schematicPosition: { x: 450, y: 540 },
    approximationNote: 'Engine/chassis ground is represented as one resistor; body sheet-metal impedance is not modelled.',
  });

  addComponent({
    id: componentIds.fusibleLink,
    kind: 'fuse',
    label: `Fusible link (${spec.fuseRatings.fusibleLinkA} A simulated)`,
    labelAm: 'ፊውዝ ሊንክ',
    description: 'Main battery protection link between the positive cable and the B+ junction.',
    terminals: [
      terminal(componentIds.fusibleLink, 'in', 'Input', 'FUSIBLE_LINK_IN', scene.node.fuseBox),
      terminal(componentIds.fusibleLink, 'out', 'Output', 'FUSIBLE_LINK_OUT', scene.node.fuseBox),
    ],
    sceneObjectIds: scene.component.fusibleLink,
    harnessRouteIds: spec.componentRoutes?.fusibleLink ?? [],
    schematicPosition: { x: 310, y: 240 },
    approximationNote: 'Thermal fuse behaviour is a simple overcurrent threshold.',
  });

  addComponent({
    id: componentIds.mainFuse,
    kind: 'fuse',
    label: `Main fuse (${spec.fuseRatings.mainA} A simulated)`,
    labelAm: 'ዋና ፊውዝ',
    description: 'Main fuse protecting the ignition/ECU feed circuit downstream of the B+ junction.',
    terminals: [
      terminal(componentIds.mainFuse, 'in', 'Input', 'MAIN_FUSE_IN', scene.node.fuseBox),
      terminal(componentIds.mainFuse, 'out', 'Output', 'MAIN_FUSE_OUT', scene.node.fuseBox),
    ],
    sceneObjectIds: scene.component.mainFuse,
    harnessRouteIds: spec.componentRoutes?.mainFuse ?? [],
    schematicPosition: { x: 605, y: 240 },
    approximationNote: 'Fuse time-current curve is not modelled; only a fast auto-blow threshold is simulated.',
  });

  if (spec.hasAlternatorFuse) {
    addComponent({
      id: componentIds.altFuse,
      kind: 'fuse',
      label: `Alternator fusible link (${spec.fuseRatings.alternatorA ?? 100} A simulated)`,
      labelAm: 'የአልተርኔተር ፊውዝ ሊንክ',
      description: 'Charging output fusible link between alternator B+ and the B+ junction.',
      terminals: [
        terminal(componentIds.altFuse, 'in', 'Input', 'ALT_FUSE_IN', scene.node.alternator),
        terminal(componentIds.altFuse, 'out', 'Output', 'FUSIBLE_LINK_OUT', scene.node.fuseBox),
      ],
      sceneObjectIds: scene.component.altFuse ?? scene.component.fusibleLink,
      harnessRouteIds: spec.componentRoutes?.altFuse ?? [],
      schematicPosition: { x: 420, y: 130 },
      approximationNote: 'Alternator fusible-link rating is an educational value; verify the OEM EWD for service.',
    });
  }

  addComponent({
    id: componentIds.ignitionSwitch,
    kind: 'switch',
    label: 'Ignition switch',
    labelAm: 'የኢግኒሽን ስዊች',
    description: 'Multi-position switch connecting the main fuse feed to ACC, RUN and START outputs.',
    terminals: [
      terminal(componentIds.ignitionSwitch, 'feed', 'B+ feed', 'MAIN_FUSE_OUT', scene.node.ignitionSwitch),
      terminal(componentIds.ignitionSwitch, 'acc', 'ACC output', 'IGN_ACC', scene.node.ignitionSwitch),
      terminal(componentIds.ignitionSwitch, 'run', 'RUN output', 'IGN_RUN', scene.node.ignitionSwitch),
      terminal(componentIds.ignitionSwitch, 'start', 'START output', 'IGN_START', scene.node.ignitionSwitch),
    ],
    sceneObjectIds: scene.component.ignitionSwitch,
    harnessRouteIds: spec.componentRoutes?.ignitionSwitch ?? [],
    schematicPosition: { x: 765, y: 240 },
    approximationNote: 'Key-position contacts are ideal switches; mechanical steering-lock/immobilizer circuits are omitted.',
  });

  addComponent({
    id: componentIds.starterRelay,
    kind: 'relay',
    label: 'Starter relay',
    labelAm: 'የማስነሻ ሪሌይ',
    description: 'Normally-open relay whose coil is energized by the ignition START signal and whose contact connects the starter motor.',
    terminals: [
      terminal(componentIds.starterRelay, 'coil-positive', 'Coil + (START)', 'IGN_START', scene.node.starterRelay),
      terminal(componentIds.starterRelay, 'coil-ground', 'Coil ground', 'CHASSIS_GND', scene.node.starterRelay),
      terminal(componentIds.starterRelay, 'common', 'Contact common (B+)', 'STARTER_RELAY_OUT', scene.node.starterRelay),
      terminal(componentIds.starterRelay, 'normally-open', 'Contact output (starter)', 'STARTER_B', scene.node.starterRelay),
    ],
    sceneObjectIds: scene.component.starterRelay,
    harnessRouteIds: spec.componentRoutes?.starterRelay ?? [],
    schematicPosition: { x: 605, y: 465 },
    approximationNote: 'Coil inductance, chatter timing and arc suppression are not modelled.',
  });

  addComponent({
    id: componentIds.starterMotor,
    kind: 'starter',
    label: 'Starter motor',
    labelAm: 'የማስነሻ ሞተር',
    description: 'Brushed DC starter motor represented as a resistance between its B+ terminal and engine block ground.',
    terminals: [
      terminal(componentIds.starterMotor, 'supply', 'B+ supply terminal', 'STARTER_B', scene.node.starterMotor),
      terminal(componentIds.starterMotor, 'ground', 'Mounting/ground', 'ENGINE_GND', scene.node.engineGround),
    ],
    sceneObjectIds: scene.component.starterMotor,
    harnessRouteIds: spec.componentRoutes?.starterMotor ?? [],
    schematicPosition: { x: 675, y: 530 },
    approximationNote: 'Motor back-EMF and solenoid pull-in mechanics are reduced to fixed resistances.',
  });

  addComponent({
    id: componentIds.alternator,
    kind: 'alternator',
    label: 'Alternator',
    labelAm: 'አልተርኔተር',
    description: 'Alternator/generator feeding the B+ node when the engine is running.',
    terminals: [
      terminal(componentIds.alternator, 'b-plus', 'B+ output', 'ALT_B_PLUS', scene.node.alternator),
      terminal(componentIds.alternator, 'case-ground', 'Case/engine ground', 'ENGINE_GND', scene.node.engineGround),
    ],
    sceneObjectIds: scene.component.alternator,
    harnessRouteIds: spec.componentRoutes?.alternator ?? [],
    schematicPosition: { x: 505, y: 55 },
    approximationNote: 'Output is a regulated Thevenin voltage source; ripple, load-response delay and belt slip are not modelled.',
  });

  addComponent({
    id: componentIds.voltageRegulator,
    kind: 'regulator',
    label: 'Voltage regulator',
    labelAm: 'የቮልቴጅ ተቆጣጣሪ',
    description: 'Regulates alternator field to hold the simulated charging voltage setpoint.',
    terminals: [
      terminal(componentIds.voltageRegulator, 'sense', 'B+ sense', 'ALT_B_PLUS', scene.node.alternator),
      terminal(componentIds.voltageRegulator, 'ground', 'Ground', 'ENGINE_GND', scene.node.engineGround),
    ],
    sceneObjectIds: scene.component.voltageRegulator,
    harnessRouteIds: spec.componentRoutes?.voltageRegulator ?? [],
    schematicPosition: { x: 585, y: 55 },
    approximationNote: 'Only the regulated voltage setpoint is modelled; field-current control is not simulated.',
  });

  addComponent({
    id: componentIds.accessoryLoad,
    kind: 'load',
    label: 'Accessory load (ACC)',
    labelAm: 'የአክሰሴሪ ጭነት (ACC)',
    description: 'Lumped accessory load energized from the IGN_ACC rail.',
    terminals: [
      terminal(componentIds.accessoryLoad, 'power', 'ACC supply', 'IGN_ACC', scene.node.ignitionSwitch),
      terminal(componentIds.accessoryLoad, 'ground', 'Ground', 'CHASSIS_GND', scene.node.chassisGround),
    ],
    sceneObjectIds: scene.component.accessoryLoad,
    harnessRouteIds: spec.componentRoutes?.accessoryLoad ?? [],
    schematicPosition: { x: 960, y: 140 },
    approximationNote: 'One resistor represents all accessory loads; individual fuses and loads are not separated.',
  });

  addComponent({
    id: componentIds.ecu,
    kind: 'ecu',
    label: 'ECU ignition rail load',
    labelAm: 'የECU የኢግኒሽን መስመር ጭነት',
    description: 'Lumped ECU/ignition-rail load energized from IGN_RUN.',
    terminals: [
      terminal(componentIds.ecu, 'power', 'Ignition supply', 'IGN_RUN', scene.node.ignitionSwitch),
      terminal(componentIds.ecu, 'ground', 'Ground', 'CHASSIS_GND', scene.node.chassisGround),
    ],
    sceneObjectIds: scene.component.ecu,
    harnessRouteIds: spec.componentRoutes?.ecu ?? [],
    schematicPosition: { x: 940, y: 330 },
    approximationNote: 'ECU logic, sensors and injectors are represented by one equivalent resistor.',
  });

  addComponent({
    id: componentIds.obd,
    kind: 'obd',
    label: 'OBD-II power connection (pin 16)',
    labelAm: 'የOBD-II የኃይል ግንኙነት (ፒን 16)',
    description: 'Simulated OBD-II connector power pin and its small ECU/diagnostic connector load.',
    terminals: [
      terminal(componentIds.obd, 'power', 'Pin 16 battery positive', 'OBD_PIN16', scene.node.obd),
      terminal(componentIds.obd, 'ground', 'Pin 4/5 ground', 'CHASSIS_GND', scene.node.obd),
    ],
    sceneObjectIds: scene.component.obd,
    harnessRouteIds: spec.componentRoutes?.obd ?? [],
    schematicPosition: { x: 1000, y: 305 },
    approximationNote: 'Power pin only; no real scan-tool communication is modelled or implied.',
  });

  const connectors: ConnectorDefinition[] = [];
  const addConnector = (connector: Omit<ConnectorDefinition, 'circuitId'>): void => {
    connectors.push({ ...connector, circuitId });
  };

  addConnector({
    id: connectorIds.batteryPositive,
    label: 'Battery positive terminal connection',
    labelAm: 'የባትሪ አዎንታዊ ተርሚናል ግንኙነት',
    componentId: componentIds.battery,
    terminalIds: [
      t(componentIds.battery, 'positive'),
      t(componentIds.batteryPositiveCable, 'battery-post'),
    ],
    sceneObjectIds: scene.connector.batteryPositive,
    locationNote: 'Battery positive post clamp and cable lug (educational location mapping).',
  });

  addConnector({
    id: connectorIds.fusibleLink,
    label: 'Fusible-link / B+ junction connector',
    labelAm: 'የፊውዝ ሊንክ / B+ መገናኛ',
    componentId: componentIds.fusibleLink,
    terminalIds: [
      t(componentIds.batteryPositiveCable, 'fusible-end'),
      t(componentIds.fusibleLink, 'in'),
      t(componentIds.fusibleLink, 'out'),
      ...(spec.hasAlternatorFuse ? [t(componentIds.altFuse, 'out')] : []),
      t(componentIds.starterRelay, 'common'),
    ],
    sceneObjectIds: scene.connector.fusibleLink,
    locationNote: 'Engine-bay fuse/relay block positive junction (educational location mapping).',
  });

  addConnector({
    id: connectorIds.mainFuse,
    label: 'Main fuse holder connector',
    labelAm: 'የዋና ፊውዝ መያዣ',
    componentId: componentIds.mainFuse,
    terminalIds: [
      t(componentIds.fusibleLink, 'out'),
      t(componentIds.mainFuse, 'in'),
      t(componentIds.mainFuse, 'out'),
    ],
    sceneObjectIds: scene.connector.mainFuse,
    locationNote: 'Cabin/engine-bay fuse block main fuse holder (educational location mapping).',
  });

  if (spec.hasAlternatorFuse) {
    addConnector({
      id: connectorIds.altFuse,
      label: 'Alternator fusible-link connector',
      labelAm: 'የአልተርኔተር ፊውዝ ሊንክ ግንኙነት',
      componentId: componentIds.altFuse,
      terminalIds: [
        t(componentIds.alternator, 'b-plus'),
        t(componentIds.altFuse, 'in'),
        t(componentIds.altFuse, 'out'),
        t(componentIds.fusibleLink, 'out'),
      ],
      sceneObjectIds: scene.connector.altFuse ?? scene.connector.fusibleLink,
      locationNote: 'Alternator charging output fusible link (educational location mapping).',
    });
  }

  addConnector({
    id: connectorIds.ignitionSwitch,
    label: 'Ignition switch harness connector',
    labelAm: 'የኢግኒሽን ስዊች ማገናኛ',
    componentId: componentIds.ignitionSwitch,
    terminalIds: [
      t(componentIds.ignitionSwitch, 'feed'),
      t(componentIds.ignitionSwitch, 'acc'),
      t(componentIds.ignitionSwitch, 'run'),
      t(componentIds.ignitionSwitch, 'start'),
      t(componentIds.obd, 'power'),
    ],
    sceneObjectIds: scene.connector.ignitionSwitch,
    locationNote: 'Steering-column ignition switch connector (educational location mapping).',
  });

  addConnector({
    id: connectorIds.starterRelay,
    label: 'Starter relay socket',
    labelAm: 'የማስነሻ ሪሌይ ሶኬት',
    componentId: componentIds.starterRelay,
    terminalIds: [
      t(componentIds.fusibleLink, 'out'),
      t(componentIds.starterRelay, 'coil-positive'),
      t(componentIds.starterRelay, 'coil-ground'),
      t(componentIds.starterRelay, 'common'),
      t(componentIds.starterRelay, 'normally-open'),
    ],
    sceneObjectIds: scene.connector.starterRelay,
    locationNote: 'Engine-bay relay box starter relay socket (educational location mapping).',
  });

  addConnector({
    id: connectorIds.starterMotor,
    label: 'Starter motor solenoid connector',
    labelAm: 'የማስነሻ ሞተር ሶሌኖይድ ማገናኛ',
    componentId: componentIds.starterMotor,
    terminalIds: [
      t(componentIds.starterRelay, 'normally-open'),
      t(componentIds.starterMotor, 'supply'),
    ],
    sceneObjectIds: scene.connector.starterMotor ?? scene.connector.starterRelay,
    locationNote: 'Relay-to-starter solenoid supply connection (educational location mapping).',
  });

  addConnector({
    id: connectorIds.alternator,
    label: 'Alternator harness connector',
    labelAm: 'የአልተርኔተር ማገናኛ',
    componentId: componentIds.alternator,
    terminalIds: [
      t(componentIds.alternator, 'b-plus'),
      t(componentIds.alternator, 'case-ground'),
      t(componentIds.voltageRegulator, 'sense'),
      t(componentIds.voltageRegulator, 'ground'),
    ],
    sceneObjectIds: scene.connector.alternator,
    locationNote: 'Alternator B+ / regulator connection (educational location mapping).',
  });

  addConnector({
    id: connectorIds.ground,
    label: 'Battery negative / ground strap connection',
    labelAm: 'የባትሪ አሉታዊ / የመሬት ጠፍር ግንኙነት',
    componentId: componentIds.batteryNegativeCable,
    terminalIds: [
      t(componentIds.battery, 'negative'),
      t(componentIds.batteryNegativeCable, 'battery-post'),
      t(componentIds.batteryNegativeCable, 'chassis-end'),
      t(componentIds.groundStrap, 'chassis-end'),
      t(componentIds.groundStrap, 'engine-end'),
      t(componentIds.starterMotor, 'ground'),
      t(componentIds.alternator, 'case-ground'),
      t(componentIds.voltageRegulator, 'ground'),
    ],
    sceneObjectIds: scene.connector.ground,
    locationNote: 'Battery negative post, chassis ground point and engine ground strap (educational location mapping).',
  });

  addConnector({
    id: connectorIds.obd,
    label: 'OBD-II connector power pins',
    labelAm: 'የOBD-II ማገናኛ የኃይል ፒኖች',
    componentId: componentIds.obd,
    terminalIds: [
      t(componentIds.obd, 'power'),
      t(componentIds.obd, 'ground'),
    ],
    sceneObjectIds: scene.connector.obd,
    locationNote: 'Under-dash diagnostic connector location (schematic mapping only).',
  });

  const wires: WireDefinition[] = [];
  const addWire = (wire: Omit<WireDefinition, 'circuitId'>): void => {
    wires.push({ ...wire, circuitId });
  };

  addWire({
    id: wireIds.batteryPositive,
    label: 'Battery positive cable',
    labelAm: 'የባትሪ አዎንታዊ ገመድ',
    role: 'battery_positive',
    fromNodeId: 'BAT_POS',
    toNodeId: 'FUSIBLE_LINK_IN',
    fromComponentId: componentIds.battery,
    fromTerminalId: t(componentIds.battery, 'positive'),
    toComponentId: componentIds.batteryPositiveCable,
    toTerminalId: t(componentIds.batteryPositiveCable, 'fusible-end'),
    nominalResistanceOhm: spec.resistances.batteryPositiveCableOhm,
    colorNote: 'Positive battery cable (red)',
    gaugeNote: 'Heavy battery/starter cable (simulated)',
    connectorIds: [connectorIds.batteryPositive, connectorIds.fusibleLink],
    harnessRouteIds: spec.routes.batteryPositive,
    sceneObjectIds: scene.wire?.battery_positive ?? scene.component.batteryPositiveCable,
    notes: 'Cable resistance is lumped; routing is schematic.',
  });

  addWire({
    id: wireIds.batteryNegative,
    label: 'Battery negative cable (chassis to battery)',
    labelAm: 'የባትሪ አሉታዊ ገመድ',
    role: 'battery_negative',
    fromNodeId: 'CHASSIS_GND',
    toNodeId: 'BAT_NEG',
    fromComponentId: componentIds.batteryNegativeCable,
    fromTerminalId: t(componentIds.batteryNegativeCable, 'chassis-end'),
    toComponentId: componentIds.battery,
    toTerminalId: t(componentIds.battery, 'negative'),
    nominalResistanceOhm: spec.resistances.batteryNegativeCableOhm,
    colorNote: 'Negative battery cable (black)',
    gaugeNote: 'Heavy ground cable (simulated)',
    connectorIds: [connectorIds.ground],
    harnessRouteIds: spec.routes.batteryNegative,
    sceneObjectIds: scene.wire?.battery_negative ?? scene.component.batteryNegativeCable,
    schematicWaypoints: [{ x: 205, y: 520 }],
  });

  addWire({
    id: wireIds.groundStrap,
    label: 'Engine ground strap',
    labelAm: 'የሞተር መሬት ጠፍር',
    role: 'ground_strap',
    fromNodeId: 'ENGINE_GND',
    toNodeId: 'CHASSIS_GND',
    fromComponentId: componentIds.groundStrap,
    fromTerminalId: t(componentIds.groundStrap, 'engine-end'),
    toComponentId: componentIds.groundStrap,
    toTerminalId: t(componentIds.groundStrap, 'chassis-end'),
    nominalResistanceOhm: spec.resistances.groundStrapOhm,
    colorNote: 'Braided ground strap (copper/black)',
    gaugeNote: 'Engine ground strap (simulated)',
    connectorIds: [connectorIds.ground],
    harnessRouteIds: spec.routes.groundStrap,
    sceneObjectIds: scene.wire?.ground_strap ?? scene.component.groundStrap,
    schematicWaypoints: [{ x: 450, y: 560 }],
  });

  addWire({
    id: wireIds.fusibleToMain,
    label: 'B+ junction to main fuse feed',
    labelAm: 'ከB+ መገናኛ ወደ ዋና ፊውዝ አቅርቦት',
    role: 'fusible_to_main',
    fromNodeId: 'FUSIBLE_LINK_OUT',
    toNodeId: 'MAIN_FUSE_IN',
    fromComponentId: componentIds.fusibleLink,
    fromTerminalId: t(componentIds.fusibleLink, 'out'),
    toComponentId: componentIds.mainFuse,
    toTerminalId: t(componentIds.mainFuse, 'in'),
    nominalResistanceOhm: spec.resistances.fusibleToMainOhm,
    colorNote: 'Main fuse feed (red/white)',
    gaugeNote: 'Medium main feed wire (simulated)',
    connectorIds: [connectorIds.fusibleLink, connectorIds.mainFuse],
    harnessRouteIds: spec.routes.fusibleToMain,
    sceneObjectIds: scene.wire?.fusible_to_main ?? scene.component.fusibleLink,
  });

  addWire({
    id: wireIds.alternatorCharge,
    label: 'Alternator charging output',
    labelAm: 'የአልተርኔተር የመሙላት ውጤት',
    role: 'alternator_charge',
    fromNodeId: 'ALT_B_PLUS',
    toNodeId: spec.hasAlternatorFuse ? 'ALT_FUSE_IN' : 'FUSIBLE_LINK_OUT',
    fromComponentId: componentIds.alternator,
    fromTerminalId: t(componentIds.alternator, 'b-plus'),
    toComponentId: spec.hasAlternatorFuse ? componentIds.altFuse : componentIds.fusibleLink,
    toTerminalId: spec.hasAlternatorFuse
      ? t(componentIds.altFuse, 'in')
      : t(componentIds.fusibleLink, 'out'),
    nominalResistanceOhm: spec.resistances.alternatorChargeWireOhm,
    colorNote: 'Charging output (white/red or white/blue)',
    gaugeNote: 'Charging cable (simulated)',
    connectorIds: spec.hasAlternatorFuse
      ? [connectorIds.alternator, connectorIds.altFuse]
      : [connectorIds.alternator, connectorIds.fusibleLink],
    harnessRouteIds: spec.routes.alternatorCharge,
    sceneObjectIds: scene.wire?.alternator_charge ?? scene.component.alternator,
    schematicWaypoints: spec.hasAlternatorFuse
      ? [{ x: 390, y: 90 }]
      : [{ x: 390, y: 90 }],
  });

  addWire({
    id: wireIds.starterFeed,
    label: 'Starter relay B+ feed',
    labelAm: 'የማስነሻ ሪሌይ B+ አቅርቦት',
    role: 'starter_feed',
    fromNodeId: 'FUSIBLE_LINK_OUT',
    toNodeId: 'STARTER_RELAY_OUT',
    fromComponentId: componentIds.fusibleLink,
    fromTerminalId: t(componentIds.fusibleLink, 'out'),
    toComponentId: componentIds.starterRelay,
    toTerminalId: t(componentIds.starterRelay, 'common'),
    nominalResistanceOhm: spec.resistances.starterFeedWireOhm,
    colorNote: 'Starter relay feed (black/red)',
    gaugeNote: 'Heavy relay feed wire (simulated)',
    connectorIds: [connectorIds.fusibleLink, connectorIds.starterRelay],
    harnessRouteIds: spec.routes.starterFeed,
    sceneObjectIds: scene.wire?.starter_feed ?? scene.component.starterRelay,
    schematicWaypoints: [{ x: 390, y: 410 }],
  });

  addWire({
    id: wireIds.obdPower,
    label: 'OBD-II pin 16 power feed',
    labelAm: 'የOBD-II ፒን 16 የኃይል አቅርቦት',
    role: 'obd_power',
    fromNodeId: 'IGN_RUN',
    toNodeId: 'OBD_PIN16',
    fromComponentId: componentIds.ignitionSwitch,
    fromTerminalId: t(componentIds.ignitionSwitch, 'run'),
    toComponentId: componentIds.obd,
    toTerminalId: t(componentIds.obd, 'power'),
    nominalResistanceOhm: spec.resistances.obdWireOhm,
    colorNote: 'OBD-II power feed (simulated)',
    gaugeNote: 'Thin diagnostic feed wire (simulated)',
    connectorIds: [connectorIds.ignitionSwitch, connectorIds.obd],
    harnessRouteIds: spec.routes.obdPower,
    sceneObjectIds: scene.wire?.obd_power ?? scene.component.obd,
  });

  const fuses: FuseDefinition[] = [
    {
      id: `${p}.fuse.fusible-link`,
      circuitId,
      componentId: componentIds.fusibleLink,
      label: 'Fusible link',
      fromNodeId: 'FUSIBLE_LINK_IN',
      toNodeId: 'FUSIBLE_LINK_OUT',
      ratingA: spec.fuseRatings.fusibleLinkA,
      nominalResistanceOhm: spec.resistances.fusibleLinkOhm,
      autoBlowMultiplier: autoBlow,
      notes: 'Battery-side main protection link. Simulated rating only; verify OEM fuse/link rating before service.',
    },
    {
      id: `${p}.fuse.main`,
      circuitId,
      componentId: componentIds.mainFuse,
      label: 'Main fuse',
      fromNodeId: 'MAIN_FUSE_IN',
      toNodeId: 'MAIN_FUSE_OUT',
      ratingA: spec.fuseRatings.mainA,
      nominalResistanceOhm: spec.resistances.mainFuseOhm,
      autoBlowMultiplier: autoBlow,
      notes: 'Protects the ignition/ECU feed. Simulated rating only.',
    },
  ];
  if (spec.hasAlternatorFuse) {
    fuses.push({
      id: `${p}.fuse.alternator`,
      circuitId,
      componentId: componentIds.altFuse,
      label: 'Alternator fusible link',
      fromNodeId: 'ALT_FUSE_IN',
      toNodeId: 'FUSIBLE_LINK_OUT',
      ratingA: spec.fuseRatings.alternatorA ?? 100,
      nominalResistanceOhm: spec.resistances.alternatorFuseOhm ?? 0.001,
      autoBlowMultiplier: autoBlow,
      notes: 'Charging-circuit fusible link. Simulated rating only; verify OEM EWD.',
    });
  }

  const relays: RelayDefinition[] = [
    {
      id: `${p}.relay.starter`,
      circuitId,
      componentId: componentIds.starterRelay,
      label: 'Starter relay',
      coilFromNodeId: 'IGN_START',
      coilToNodeId: 'CHASSIS_GND',
      contactFromNodeId: 'STARTER_RELAY_OUT',
      contactToNodeId: 'STARTER_B',
      coilResistanceOhm: spec.resistances.relayCoilOhm,
      contactResistanceOhm: spec.resistances.relayContactOhm,
      pullInCurrentA: 0.05,
      notes: 'Normally-open relay; energizes only during START in this model.',
    },
  ];

  const loads: LoadDefinition[] = [
    {
      id: `${p}.load.accessory`,
      circuitId,
      componentId: componentIds.accessoryLoad,
      label: 'Accessory load',
      fromNodeId: 'IGN_ACC',
      toNodeId: 'CHASSIS_GND',
      resistanceOhm: spec.loads.accessoryOhm,
      notes: 'Lumped ACC load (simulated).',
    },
    {
      id: `${p}.load.ecu`,
      circuitId,
      componentId: componentIds.ecu,
      label: 'ECU ignition rail load',
      fromNodeId: 'IGN_RUN',
      toNodeId: 'CHASSIS_GND',
      resistanceOhm: spec.loads.ecuOhm,
      notes: 'Lumped RUN/ECU load (simulated).',
    },
    {
      id: `${p}.load.obd`,
      circuitId,
      componentId: componentIds.obd,
      label: 'OBD-II connector load',
      fromNodeId: 'OBD_PIN16',
      toNodeId: 'CHASSIS_GND',
      resistanceOhm: spec.loads.obdOhm,
      notes: 'Small diagnostic connector load (simulated).',
    },
  ];

  const ignitionSwitch: IgnitionSwitchDefinition = {
    componentId: componentIds.ignitionSwitch,
    feedNodeId: 'MAIN_FUSE_OUT',
    accNodeId: 'IGN_ACC',
    runNodeId: 'IGN_RUN',
    startNodeId: 'IGN_START',
    closedResistanceOhm: spec.resistances.ignitionSwitchOhm,
    notes: 'Switch contact resistance is modelled as a small series resistance.',
  };

  const battery: BatteryDefinition = {
    componentId: componentIds.battery,
    positiveNodeId: 'BAT_POS',
    negativeNodeId: 'BAT_NEG',
    nominalVoltageV: spec.battery.nominalVoltageV,
    nominalInternalResistanceOhm: spec.battery.nominalInternalResistanceOhm,
    chargeAcceptanceResistanceOhm: spec.battery.chargeAcceptanceResistanceOhm,
    weakVoltageV: spec.battery.weakVoltageV,
    weakInternalResistanceOhm: spec.battery.weakInternalResistanceOhm,
    weakChargeAcceptanceResistanceOhm: spec.battery.weakChargeAcceptanceResistanceOhm,
    notes:
      'Simplified 12 V battery: discharge internal resistance and charging acceptance resistance are modelled separately to keep cranking sag and charging current in educational ranges.',
  };

  const starter: StarterDefinition = {
    componentId: componentIds.starterMotor,
    supplyNodeId: 'STARTER_B',
    groundNodeId: 'ENGINE_GND',
    normalResistanceOhm: spec.starter.normalResistanceOhm,
    slowCrankResistanceOhm: spec.starter.slowCrankResistanceOhm,
    failedResistanceOhm: spec.starter.failedResistanceOhm,
    notes: spec.starter.notes,
  };

  const alternator: AlternatorDefinition = {
    componentId: componentIds.alternator,
    regulatorComponentId: componentIds.voltageRegulator,
    outputNodeId: 'ALT_B_PLUS',
    groundNodeId: 'ENGINE_GND',
    nominalVoltageV: spec.alternator.nominalVoltageV,
    underchargeVoltageV: spec.alternator.underchargeVoltageV,
    overchargeVoltageV: spec.alternator.overchargeVoltageV,
    internalResistanceOhm: spec.alternator.internalResistanceOhm,
    inactiveResistanceOhm: spec.alternator.inactiveResistanceOhm,
    notes: spec.alternator.notes,
  };

  const registries = {
    circuits: new CircuitRegistry(circuitId, spec.circuitName),
    nodes: new CircuitNodeRegistry(nodes),
    wires: new WireRegistry(wires),
    components: new ComponentRegistry(components),
    connectors: new ConnectorRegistry(connectors),
  };

  const config: VehicleElectricalConfiguration = {
    vehicleId: spec.vehicleId,
    displayName: spec.displayName,
    modelYears: spec.modelYears,
    engine: spec.engine,
    displacementCc: spec.displacementCc,
    vehicleNote: spec.vehicleNote,
    educationalNotice: `${spec.educationalNotice} All electrical values are simulated educational approximations, not OEM specifications and not connected to a real vehicle.`,
    isEducationalApproximation: true,
    circuitId,
    circuitName: spec.circuitName,
    nodes,
    components,
    connectors,
    wires,
    fuses,
    relays,
    loads,
    ignitionSwitch,
    battery,
    starter,
    alternator,
    registries,
  };

  const issues = validateConfiguration(config);
  if (issues.length > 0) {
    throw new Error(`Invalid electrical configuration ${spec.vehicleId}: ${issues.join('; ')}`);
  }

  return config;
}

export const ELECTRICAL_KEY_STATES: readonly ElectricalKeyState[] = [
  'off',
  'acc',
  'run',
  'crank',
  'running',
];

export function wireRoleLabel(role: WireRole): string {
  switch (role) {
    case 'battery_positive':
      return 'Battery positive cable';
    case 'battery_negative':
      return 'Battery negative cable';
    case 'fusible_to_main':
      return 'B+ junction to main fuse';
    case 'alternator_charge':
      return 'Alternator charging output';
    case 'starter_feed':
      return 'Starter relay feed';
    case 'ground_strap':
      return 'Engine ground strap';
    case 'obd_power':
      return 'OBD-II pin 16 feed';
    default:
      return role;
  }
}
