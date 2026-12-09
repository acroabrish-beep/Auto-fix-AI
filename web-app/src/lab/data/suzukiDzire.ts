/**
 * AutoFix AI — 2020–2023 Suzuki Dzire (1.2L K12M / K12N, 5-Speed Manual)
 * Single Digital-Twin Vehicle Dataset & Fault Injection Specs.
 *
 * SIMULATED DATA: Educational training specifications for Ethiopian TVET
 * workshops. Not connected to a real vehicle ECU.
 */

export type VehicleModuleId = 'ECM' | 'ABS' | 'SRS' | 'BCM';

export interface ComponentSpec {
  id: string;
  name: string;
  module: VehicleModuleId;
  location: string;
  pins: { pin: string; label: string; wireColor: string }[];
  multimeterSpec: {
    mode: 'resistance' | 'dc_voltage' | 'continuity';
    condition: string;
    expectedRange: string;
    min: number;
    max: number;
    unit: string;
  };
  oscilloscopeChannel?: 'ckp_cmp' | 'injector' | 'can_bus';
}

export interface DzireFaultPreset {
  id: string;
  title: string;
  module: VehicleModuleId;
  affectedComponentId: string;
  dtc: string;
  dtcDescription: string;
  injectedFault: string;
  /** Simulated multimeter reading when probing the affected component */
  simulatedReading: { value: number | 'OL'; unit: string; note: string };
  socraticHint: string;
}

export const SUZUKI_DZIRE_SPECS = {
  vehicle: {
    make: 'Suzuki',
    model: 'Dzire',
    years: '2020–2023',
    engine: '1.2L K12M / K12N DualJet',
    transmission: '5-Speed Manual',
    architecture: 'CAN-Bus (500 kbps HS-CAN)',
  },
  components: [
    {
      id: 'ckp',
      name: 'Crankshaft Position Sensor (CKP)',
      module: 'ECM',
      location: 'Lower engine block, flywheel housing',
      pins: [
        { pin: '1', label: '5V Reference / Signal +', wireColor: 'Yellow/Black' },
        { pin: '2', label: 'Sensor Ground', wireColor: 'Brown/White' },
        { pin: '3', label: 'Shield / Signal -', wireColor: 'Green' },
      ],
      multimeterSpec: {
        mode: 'resistance',
        condition: 'Key OFF, sensor unplugged (inductive type)',
        expectedRange: '450 – 550 Ω',
        min: 450,
        max: 550,
        unit: 'Ω',
      },
      oscilloscopeChannel: 'ckp_cmp',
    },
    {
      id: 'ect',
      name: 'Engine Coolant Temperature (ECT - NTC)',
      module: 'ECM',
      location: 'Cylinder head water outlet',
      pins: [
        { pin: '1', label: '5V Pull-up Signal', wireColor: 'Light Green' },
        { pin: '2', label: 'ECM Sensor Ground', wireColor: 'Brown/Black' },
      ],
      multimeterSpec: {
        mode: 'resistance',
        condition: 'Key OFF, unplugged at 20°C (cold) / 90°C (hot)',
        expectedRange: '2.0–2.5 kΩ (20°C) / 200–300 Ω (90°C)',
        min: 200,
        max: 2500,
        unit: 'Ω',
      },
    },
    {
      id: 'tps',
      name: 'Throttle Position Sensor (TPS - Dual Track)',
      module: 'ECM',
      location: 'Electronic Throttle Body (ETC)',
      pins: [
        { pin: '1', label: '5V Reference', wireColor: 'Red/Blue' },
        { pin: '2', label: 'Sensor Ground (<0.1V)', wireColor: 'Black/White' },
        { pin: '3', label: 'Track 1 Signal (0.5V–4.5V)', wireColor: 'White' },
        { pin: '4', label: 'Track 2 Signal (Offset/Inverse)', wireColor: 'Blue' },
      ],
      multimeterSpec: {
        mode: 'dc_voltage',
        condition: 'Key ON (KOEO), Track 1 idle to WOT',
        expectedRange: '0.5 V (idle) – 4.5 V (WOT)',
        min: 0.5,
        max: 4.5,
        unit: 'V',
      },
    },
    {
      id: 'can_bus',
      name: 'HS-CAN Bus Termination (DLC Pin 6 & 14)',
      module: 'ECM',
      location: 'OBD-II DLC under steering column',
      pins: [
        { pin: '6', label: 'CAN-High (2.5V–3.5V)', wireColor: 'White/Red' },
        { pin: '14', label: 'CAN-Low (2.5V–1.5V)', wireColor: 'White/Black' },
      ],
      multimeterSpec: {
        mode: 'resistance',
        condition: 'Battery disconnected, across DLC Pin 6 & Pin 14',
        expectedRange: '60 Ω (two 120 Ω resistors in parallel)',
        min: 58,
        max: 62,
        unit: 'Ω',
      },
      oscilloscopeChannel: 'can_bus',
    },
  ] as ComponentSpec[],

  dlcPinout: [
    { pin: 4, label: 'Chassis Ground', spec: '0.00 V (< 0.1 Ω to BAT-)' },
    { pin: 5, label: 'Signal Ground', spec: '0.00 V' },
    { pin: 6, label: 'CAN-High (HS-CAN)', spec: '2.5V–3.5V / 60 Ω to Pin 14' },
    { pin: 14, label: 'CAN-Low (HS-CAN)', spec: '2.5V–1.5V / 60 Ω to Pin 6' },
    { pin: 16, label: 'Battery Positive (B+)', spec: '12.4V–12.8V (Key OFF)' },
  ],

  ecmPinoutTable: [
    { pin: 'C1-12', circuit: 'Main Relay Power Supply (+B)', keyOnV: '12.4 – 12.8 V', idleV: '13.8 – 14.4 V' },
    { pin: 'C1-24', circuit: 'CKP Sensor Signal (+)', keyOnV: '0.0 V or 5.0 V', idleV: '1.5 – 2.5 V AC / Pulse' },
    { pin: 'C1-25', circuit: 'CMP Sensor Signal', keyOnV: '0.0 V or 5.0 V', idleV: '0.5 – 4.5 V Pulse' },
    { pin: 'C1-33', circuit: 'ECT Sensor Signal', keyOnV: '3.2 – 3.8 V (20°C)', idleV: '0.5 – 0.9 V (90°C)' },
    { pin: 'C1-41', circuit: 'TPS Track 1 Signal', keyOnV: '0.5 – 0.8 V (closed)', idleV: '0.6 – 0.9 V (idle)' },
    { pin: 'C1-42', circuit: 'TPS 5V Reference', keyOnV: '4.9 – 5.1 V', idleV: '4.9 – 5.1 V' },
    { pin: 'C2-05', circuit: 'Injector #1 Driver', keyOnV: '12.0 – 12.6 V', idleV: '13.5 – 14.2 V (3ms pulse)' },
    { pin: 'C2-18', circuit: 'Sensor Ground (SGND)', keyOnV: '< 0.1 V', idleV: '< 0.1 V' },
  ],

  faultPresets: [
    {
      id: 'ect_open_500',
      title: 'ECT High Resistance / Open Ground',
      module: 'ECM',
      affectedComponentId: 'ect',
      dtc: 'P0118',
      dtcDescription: 'Engine Coolant Temperature Sensor 1 Circuit High',
      injectedFault: '500 Ω resistance injected on ECT ground wire (Pin 2)',
      simulatedReading: { value: 4.95, unit: 'V', note: 'Signal stuck near 5V reference due to open/high-R ground' },
      socraticHint: 'You found code P0118. Before replacing the ECT sensor, what voltage should you measure at the connector with the key ON and sensor unplugged?',
    },
    {
      id: 'ckp_open',
      title: 'CKP Sensor Open Circuit',
      module: 'ECM',
      affectedComponentId: 'ckp',
      dtc: 'P0335',
      dtcDescription: 'Crankshaft Position Sensor "A" Circuit',
      injectedFault: 'CKP connector unplugged / open winding',
      simulatedReading: { value: 'OL', unit: 'Ω', note: 'Open loop across CKP pins 1 & 2 (expected 450–550 Ω)' },
      socraticHint: 'Code P0335 is stored and the engine cranks with no spark/fuel. Check CKP resistance with key OFF before condemning the ECM.',
    },
    {
      id: 'can_lost_comm',
      title: 'Lost Communication with ECM',
      module: 'ABS',
      affectedComponentId: 'can_bus',
      dtc: 'U0100',
      dtcDescription: 'Lost Communication With ECM/PCM "A"',
      injectedFault: 'One 120 Ω CAN termination resistor open',
      simulatedReading: { value: 120, unit: 'Ω', note: 'Measured 120 Ω across DLC Pin 6 & 14 instead of 60 Ω' },
      socraticHint: 'ABS reports U0100. With the battery disconnected, what resistance should you measure across DLC Pin 6 and Pin 14?',
    },
    {
      id: 'srs_driver_loop',
      title: 'Driver Airbag Squib High Resistance',
      module: 'SRS',
      affectedComponentId: 'srs_clockspring',
      dtc: 'B0001',
      dtcDescription: 'Driver Frontal Stage 1 Deployment Control',
      injectedFault: 'Clockspring high resistance (safety: never probe SRS squib with ohmmeter!)',
      simulatedReading: { value: 'OL', unit: 'Ω', note: 'SAFETY: Use scan tool live resistance data, never a multimeter on live SRS squibs' },
      socraticHint: 'SRS code B0001 is active. Why must you NEVER connect a standard multimeter in resistance mode directly to an airbag inflator?',
    },
  ] as DzireFaultPreset[],
} as const;
