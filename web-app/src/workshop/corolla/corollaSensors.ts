import type { CorollaSourceRef } from './corollaData';
import type { CorollaCircuitId } from './corollaElectrical';

export interface CorollaSensorDetails {
  id: string;
  code: string;
  name: string;
  system: 'Engine' | 'Air intake' | 'Emission control';
  functionEn: string;
  locationEn: string;
  locationAccuracy: 'Approximate educational placement';
  signal: string;
  ecuPurpose: string;
  failureSymptoms: readonly string[];
  testingMethod: string;
  harnessBranchId: string;
  circuits: readonly CorollaCircuitId[];
  sourceRefs: readonly CorollaSourceRef[];
}

const ENGINE_CONTROL_REF: CorollaSourceRef = {
  manualId: 'EWD533U',
  pdfFilename: '58 engine control.pdf',
  printedPage: '58–60',
};

/**
 * Educational metadata for the 1ZZ-FE engine sensors. Names and engine
 * control relationships follow the verified EWD533U engine-control scope;
 * 3D positions are intentionally labelled approximate and no pin numbers,
 * terminal voltages, resistance values, or OEM wire colours are invented.
 */
export const COROLLA_SENSOR_DETAILS: readonly CorollaSensorDetails[] = [
  {
    id: 'cor_sensor_ckp',
    code: 'CKP',
    name: 'Crankshaft Position Sensor',
    system: 'Engine',
    functionEn: 'Reports crankshaft rotational speed and position so the ECM can calculate engine speed and ignition/injection timing.',
    locationEn: 'Approximate educational placement on the right-hand end of the 1ZZ-FE block near the crankshaft. Exact OEM mounting and air gap are not modelled.',
    locationAccuracy: 'Approximate educational placement',
    signal: 'Pulse signal related to crankshaft rotation (functional description only; waveform and voltage are not specified here).',
    ecuPurpose: 'Engine speed reference, ignition timing and fuel injection synchronisation; a missing CKP signal can prevent the ECM from starting the engine.',
    failureSymptoms: ['No-start or extended cranking', 'Engine speed reading missing or erratic on a scan tool', 'Possible stall or rough running'],
    testingMethod: 'Inspect the sensor and reluctor area per RM1037U, then verify signal presence with a scan tool or oscilloscope using the manufacturer procedure. Do not assume a resistance or voltage value from this simulator.',
    harnessBranchId: 'cor_harness_sensor',
    circuits: ['circuit_58'],
    sourceRefs: [ENGINE_CONTROL_REF],
  },
  {
    id: 'cor_sensor_cmp',
    code: 'CMP',
    name: 'Camshaft Position Sensor',
    system: 'Engine',
    functionEn: 'Identifies camshaft position so the ECM can distinguish engine cycle position and synchronise sequential control.',
    locationEn: 'Approximate educational placement on the right-hand end of the cylinder head near the camshaft. Exact OEM mounting is not modelled.',
    locationAccuracy: 'Approximate educational placement',
    signal: 'Pulse signal related to camshaft rotation (functional description only).',
    ecuPurpose: 'Cylinder identification and sequential fuel/ignition timing; used alongside CKP information.',
    failureSymptoms: ['Extended cranking or no-start', 'Incorrect cylinder or cam timing control', 'Cam/crank correlation diagnostic trouble codes'],
    testingMethod: 'Inspect the sensor and target per RM1037U and verify cam signal with a scan tool or oscilloscope. Waveform, voltage and resistance are not supplied by this simulator.',
    harnessBranchId: 'cor_harness_sensor',
    circuits: ['circuit_58'],
    sourceRefs: [ENGINE_CONTROL_REF],
  },
  {
    id: 'cor_sensor_ect',
    code: 'ECT',
    name: 'Engine Coolant Temperature Sensor',
    system: 'Engine',
    functionEn: 'Measures engine coolant temperature for fuel control, ignition correction and cooling-fan strategy.',
    locationEn: 'Approximate educational placement on the thermostat/water-outlet housing at the right-front of the engine. Exact thread, connector and immersion depth are not modelled.',
    locationAccuracy: 'Approximate educational placement',
    signal: 'Temperature-dependent electrical signal (functional description only; voltage and resistance values are not specified here).',
    ecuPurpose: 'Cold-start enrichment, warm-up fuel trim, idle speed and cooling-fan control. Verified EWD533U engine control topology shows the coolant temperature input from E2 to the ECM (E3–E6).',
    failureSymptoms: ['Hard cold start or poor warm-up driveability', 'Incorrect fan operation or temperature gauge reading', 'Coolant temperature sensor circuit diagnostic trouble code'],
    testingMethod: 'Follow the RM1037U engine-coolant inspection procedure and compare scan-tool coolant temperature with actual engine temperature. Do not use a guessed resistance specification.',
    harnessBranchId: 'cor_harness_sensor',
    circuits: ['circuit_58', 'circuit_142'],
    sourceRefs: [ENGINE_CONTROL_REF],
  },
  {
    id: 'cor_sensor_maf',
    code: 'MAF',
    name: 'Mass Air Flow Sensor',
    system: 'Air intake',
    functionEn: 'Measures the mass of air entering the engine so the ECM can calculate the base fuel injection quantity.',
    locationEn: 'Approximate educational placement in the intake air tract between the air cleaner housing and throttle body. Exact housing geometry and sensing element are not reproduced.',
    locationAccuracy: 'Approximate educational placement',
    signal: 'Air-flow measurement signal proportional to intake airflow (functional description only).',
    ecuPurpose: 'Load calculation, base fuel injection and shift/fuel-trim strategy.',
    failureSymptoms: ['Poor idle or lean/rich running', 'Reduced power or poor fuel economy', 'MAF circuit or fuel-trim diagnostic trouble codes'],
    testingMethod: 'Inspect the intake tract and sensor per RM1037U and compare scan-tool air-flow readings through the recommended procedure. No voltage or resistance specification is claimed here.',
    harnessBranchId: 'cor_harness_sensor',
    circuits: ['circuit_58'],
    sourceRefs: [ENGINE_CONTROL_REF],
  },
  {
    id: 'cor_sensor_tps',
    code: 'TPS',
    name: 'Throttle Position Sensor',
    system: 'Air intake',
    functionEn: 'Reports throttle plate opening angle so the ECM can determine driver demand and throttle control.',
    locationEn: 'Approximate educational placement on the throttle body. Verified EWD533U engine control topology identifies the T1 throttle-position connection; connector shape and pinout are not invented here.',
    locationAccuracy: 'Approximate educational placement',
    signal: 'Throttle-angle signal (functional description only; calibration values are not specified here).',
    ecuPurpose: 'Throttle opening feedback for fuel and ignition control and electronic throttle monitoring.',
    failureSymptoms: ['Limp-home or reduced power', 'Poor acceleration or unstable idle', 'Throttle position circuit diagnostic trouble codes'],
    testingMethod: 'Inspect the throttle body and sensor per RM1037U and observe throttle position on a scan tool through a smooth pedal sweep. Do not assume terminal voltages from this model.',
    harnessBranchId: 'cor_harness_sensor',
    circuits: ['circuit_58', 'circuit_142'],
    sourceRefs: [ENGINE_CONTROL_REF],
  },
  {
    id: 'cor_sensor_knock',
    code: 'KNK',
    name: 'Knock Sensor',
    system: 'Engine',
    functionEn: 'Detects abnormal combustion vibration so the ECM can retard ignition timing and protect the engine.',
    locationEn: 'Approximate educational placement on the cylinder block beneath the intake manifold. Exact mounting location and tightening torque are not modelled.',
    locationAccuracy: 'Approximate educational placement',
    signal: 'Vibration/knock signal to the ECM (functional description only).',
    ecuPurpose: 'Knock detection and ignition-timing retard correction.',
    failureSymptoms: ['Reduced performance or timing retard', 'Audible knock without correction', 'Knock sensor circuit diagnostic trouble code'],
    testingMethod: 'Inspect the sensor mounting and wiring per RM1037U; use a scan tool or oscilloscope to verify knock signal behavior under the manufacturer procedure. No voltage or resistance values are claimed.',
    harnessBranchId: 'cor_harness_sensor',
    circuits: ['circuit_58'],
    sourceRefs: [ENGINE_CONTROL_REF],
  },
  {
    id: 'cor_sensor_o2_up',
    code: 'O2 B1S1',
    name: 'Heated Oxygen Sensor (Bank 1 Sensor 1, Upstream)',
    system: 'Emission control',
    functionEn: 'Measures exhaust oxygen content upstream of the catalytic converter to provide closed-loop air/fuel ratio feedback.',
    locationEn: 'Approximate educational placement on the exhaust manifold collector. Exact boss angle and sensor body are not reproduced.',
    locationAccuracy: 'Approximate educational placement',
    signal: 'Oxygen-content feedback signal (functional description only; voltage behavior is not specified here).',
    ecuPurpose: 'Closed-loop fuel-trim correction upstream of the catalyst.',
    failureSymptoms: ['Poor fuel economy or unstable fuel trim', 'Failed emissions or catalyst efficiency symptoms', 'Oxygen sensor heater or circuit diagnostic trouble codes'],
    testingMethod: 'Inspect the exhaust and sensor per RM1037U (including exhaust-gas/oxygen sensor checks where listed) and observe fuel trim and upstream oxygen-sensor response with a scan tool.',
    harnessBranchId: 'cor_harness_o2',
    circuits: ['circuit_58'],
    sourceRefs: [
      ENGINE_CONTROL_REF,
      { manualId: 'RM1037U', pdfFilename: '5-136  PO171, 72.pdf', printedPage: '05-136–05-148' },
    ],
  },
  {
    id: 'cor_sensor_o2_down',
    code: 'O2 B1S2',
    name: 'Heated Oxygen Sensor (Bank 1 Sensor 2, Downstream)',
    system: 'Emission control',
    functionEn: 'Monitors exhaust oxygen content after the catalytic converter to support catalyst-efficiency monitoring.',
    locationEn: 'Approximate educational placement on the exhaust pipe behind the catalytic converter under the floor. Exact pipe location and sensor orientation are approximate.',
    locationAccuracy: 'Approximate educational placement',
    signal: 'Downstream oxygen-content signal (functional description only).',
    ecuPurpose: 'Catalyst efficiency monitoring and long-term fuel-control diagnostics.',
    failureSymptoms: ['Catalyst efficiency or oxygen sensor circuit diagnostic trouble codes', 'Failed emissions test', 'Poor fuel trim or catalyst-monitor readiness issues'],
    testingMethod: 'Inspect the exhaust pipe and sensor per RM1037U and review downstream oxygen sensor and catalyst monitor data with a scan tool.',
    harnessBranchId: 'cor_harness_o2',
    circuits: ['circuit_58'],
    sourceRefs: [
      ENGINE_CONTROL_REF,
      { manualId: 'RM1037U', pdfFilename: '5-186  PO420.pdf', printedPage: '05-186–05-192' },
    ],
  },
];

export function getCorollaSensorDetails(componentId: string | null | undefined): CorollaSensorDetails | undefined {
  if (!componentId) return undefined;
  return COROLLA_SENSOR_DETAILS.find((sensor) => sensor.id === componentId);
}

export function isCorollaSensor(componentId: string | null | undefined): boolean {
  return Boolean(getCorollaSensorDetails(componentId));
}
