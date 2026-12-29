import type { DtcDefinition } from './types';
import { rmDiagnosticRef } from './manualAssets';

const MISFIRE_REF = rmDiagnosticRef('5-149  PO300 - 304.pdf', '05-149–05-162');
const LEAN_REF = rmDiagnosticRef('5-136  PO171, 72.pdf', '05-136–05-148');
const ECT_REF = rmDiagnosticRef('5-80  PO115, 117, 118.pdf', '05-80–05-84');
const CATALYST_REF = rmDiagnosticRef('5-186  PO420.pdf', '05-186–05-192');
const MAF_REF = rmDiagnosticRef('5-72  PO101.pdf', '05-72–05-73');
const DATA_LIST_REF = rmDiagnosticRef('5-17  data list for active test.pdf', '05-17–05-21');
const CLEAR_CHECK_REF = rmDiagnosticRef('5-9  dtc clear and check.pdf', '05-9–05-10');
const READINESS_REF = rmDiagnosticRef(
  '5-29 readiness monitor drive patterns.pdf',
  '05-29–05-34',
);

const MISFIRE_CAUSES = [
  'Open or short in engine wire or connector connection (RM1037U trouble area)',
  'Vacuum hose or PCV hose/valve connection',
  'Ignition system or injector',
  'Fuel pressure, mass air flow sensor, or engine coolant temperature sensor',
  'Compression pressure, valve clearance, or valve timing',
  'ECM',
];

const MISFIRE_CHECKS = [
  'Record freeze frame and all related DTCs before clearing anything (RM1037U 05-9).',
  'Check for other DTCs and follow the applicable diagnostic path in RM1037U 05-149–05-162.',
  'Inspect ignition/injector operation, engine wire/connectors, intake/vacuum/PCV hoses, fuel pressure, and mechanical condition as directed by the manual.',
  'Confirm the fault with repeatable measurements; do not condemn a coil, injector, or sensor from the DTC alone.',
];

export const DTC_LIBRARY: DtcDefinition[] = [
  {
    code: 'P0300',
    title: 'Random/Multiple Cylinder Misfire Detected',
    description:
      'The ECM monitors crankshaft speed variation and camshaft/crankshaft signals to detect misfiring across random or multiple cylinders.',
    system: 'Ignition / Misfire',
    severity: 'High',
    possibleCauses: MISFIRE_CAUSES,
    requiredChecks: MISFIRE_CHECKS,
    references: [MISFIRE_REF, DATA_LIST_REF, CLEAR_CHECK_REF],
    repairVerificationSteps: [
      'Record freeze frame data and diagnostic results before clearing codes.',
      'Repair only the fault confirmed by the verified diagnostic procedure.',
      'After repair, clear/check codes per RM1037U 05-9, perform applicable post-repair checks, and verify the DTC does not return.',
      'Complete relevant readiness monitors per RM1037U 05-29 and rescan.',
    ],
    educationalNote:
      'P0300 reports a detected misfire pattern. It does not prove a specific coil, injector, sensor, or mechanical fault has failed.',
  },
  {
    code: 'P0301',
    title: 'Cylinder 1 Misfire Detected',
    description:
      'The ECM identifies misfire on cylinder 1 using crankshaft rotation variation referenced to the camshaft signal.',
    system: 'Ignition / Misfire',
    severity: 'High',
    possibleCauses: MISFIRE_CAUSES,
    requiredChecks: MISFIRE_CHECKS,
    references: [MISFIRE_REF, DATA_LIST_REF, CLEAR_CHECK_REF],
    repairVerificationSteps: [
      'Record freeze frame data and diagnostic results before clearing codes.',
      'Confirm the cylinder 1 root cause with a repeatable test before replacing parts.',
      'After repair, clear/check codes per RM1037U 05-9 and confirm P0301 does not return under the original conditions.',
      'Complete relevant readiness monitors per RM1037U 05-29 and rescan.',
    ],
    educationalNote:
      'P0301 localizes the detected misfire to cylinder 1, but it does not by itself identify the failed component.',
    scenarioId: 'misfire_cyl1',
  },
  {
    code: 'P0171',
    title: 'System Too Lean (Bank 1)',
    description:
      'The ECM detects that closed-loop fuel trim has shifted substantially to the lean side after warm-up.',
    system: 'Fuel & Air Metering',
    severity: 'Medium',
    possibleCauses: [
      'Air induction system leak or restriction',
      'Injector blockage',
      'Mass air flow sensor',
      'Engine coolant temperature sensor',
      'Fuel pressure',
      'Gas leakage in exhaust system',
      'Heated oxygen sensor (bank 1 sensor 1), its circuit, or heater',
      'EFI relay',
      'PCV valve, PCV hose, or PCV hose connection',
      'ECM',
    ],
    requiredChecks: [
      'Record freeze frame and related DTCs before clearing anything.',
      'Check for other DTCs and review MAF, ECT, oxygen sensor, and fuel-trim data per RM1037U 05-17.',
      'Inspect the air induction system, vacuum/PCV hoses, exhaust gas leaks, fuel pressure, and heated oxygen sensor operation as directed by RM1037U 05-136–05-148.',
      'Confirm the cause before replacing any sensor, injector, or ECM.',
    ],
    references: [LEAN_REF, DATA_LIST_REF, CLEAR_CHECK_REF],
    repairVerificationSteps: [
      'Record freeze frame and diagnostic results before clearing codes.',
      'Repair the confirmed cause from the verified diagnostic procedure.',
      'After repair, clear/check codes per RM1037U 05-9, verify fuel-trim feedback returns to a normal response, and confirm P0171 does not return.',
      'Complete relevant readiness monitors per RM1037U 05-29 and rescan.',
    ],
    educationalNote:
      'P0171 indicates a lean closed-loop fuel-trim condition. It does not prove a particular sensor, injector, or ECM is defective.',
    scenarioId: 'lean_bank1',
  },
  {
    code: 'P0115',
    title: 'Engine Coolant Temperature Circuit',
    description:
      'The ECM detects an open or short in the engine coolant temperature sensor circuit range.',
    system: 'Cooling / Sensors',
    severity: 'High',
    possibleCauses: [
      'Open or short in engine coolant temperature sensor circuit',
      'Engine coolant temperature sensor',
      'ECM',
    ],
    requiredChecks: [
      'Confirm DTC and record freeze frame data before clearing anything.',
      'Review Engine Coolant Temperature on the Data List and follow the RM1037U 05-80–05-84 diagnostic flow.',
      'Inspect the engine coolant temperature sensor circuit, sensor, and ECM as directed by the manual.',
      'Do not assume the sensor is defective before circuit testing confirms the fault.',
    ],
    references: [ECT_REF, DATA_LIST_REF, CLEAR_CHECK_REF],
    repairVerificationSteps: [
      'Record freeze frame and diagnostic results before clearing codes.',
      'Repair the confirmed circuit, sensor, or ECM fault using the applicable verified repair section.',
      'Clear/check codes per RM1037U 05-9 and verify the coolant-temperature reading responds appropriately on the Data List.',
      'Complete relevant readiness monitors per RM1037U 05-29 and rescan.',
    ],
    educationalNote:
      'P0115 indicates a coolant-temperature circuit range fault. The manual procedure is required to distinguish a sensor, harness, or ECM cause.',
    scenarioId: 'ect_sensor_circuit',
  },
  {
    code: 'P0420',
    title: 'Catalyst System Efficiency Below Threshold (Bank 1)',
    description:
      'The ECM compares upstream and downstream heated oxygen sensor waveforms to monitor three-way catalytic converter oxygen storage efficiency.',
    system: 'Emissions / Catalyst',
    severity: 'Medium',
    possibleCauses: [
      'Gas leakage in exhaust system',
      'Heated oxygen sensor (bank 1 sensor 1 or sensor 2)',
      'Three-way catalytic converter',
    ],
    requiredChecks: [
      'Record freeze frame and related DTCs before clearing anything.',
      'Check other DTCs and inspect the exhaust system for gas leakage as directed by RM1037U 05-186–05-192.',
      'Review upstream and downstream heated oxygen sensor operation; confirm catalyst efficiency monitoring conditions.',
      'Do not replace the catalytic converter based on P0420 alone.',
    ],
    references: [CATALYST_REF, DATA_LIST_REF, CLEAR_CHECK_REF],
    repairVerificationSteps: [
      'Record freeze frame and diagnostic results before clearing codes.',
      'Repair the confirmed exhaust leak, oxygen sensor issue, or catalyst fault using the applicable verified repair section.',
      'Clear/check codes per RM1037U 05-9 and confirm P0420 does not return after the applicable catalyst monitor runs.',
      'Complete relevant readiness monitors per RM1037U 05-29 and rescan.',
    ],
    educationalNote:
      'P0420 points to catalyst efficiency monitoring on bank 1. It does not by itself prove the catalytic converter has failed.',
    scenarioId: 'catalyst_efficiency',
  },
  {
    code: 'P0101',
    title: 'Mass or Volume Air Flow Circuit Range/Performance Problem',
    description:
      'The ECM detects a mass air flow sensor output that is outside the expected range or performance for the operating conditions.',
    system: 'Fuel & Air Metering',
    severity: 'Medium',
    possibleCauses: ['Mass air flow sensor (per RM1037U P0101 trouble area)'],
    requiredChecks: [
      'Record freeze frame and read all current DTCs first.',
      'Follow RM1037U 05-72–05-73: if P0101 is accompanied by other DTCs, diagnose those first as directed.',
      'Inspect the mass air flow sensor and intake airflow path as directed by the verified manual.',
      'Do not treat P0101 as proof of a failed sensor without completing the manual checks.',
    ],
    references: [MAF_REF, DATA_LIST_REF, CLEAR_CHECK_REF],
    repairVerificationSteps: [
      'Record freeze frame and diagnostic results before clearing codes.',
      'Repair the confirmed cause from the verified diagnostic procedure.',
      'Clear/check codes per RM1037U 05-9 and verify MAF-related live data responds appropriately.',
      'Complete relevant readiness monitors per RM1037U 05-29 and rescan.',
    ],
    educationalNote:
      'P0101 is a range/performance fault. The manual directs checking other DTCs and verifying the sensor/system before replacement.',
  },
];

export function getDtcDefinition(code: string): DtcDefinition | undefined {
  return DTC_LIBRARY.find((dtc) => dtc.code === code);
}
