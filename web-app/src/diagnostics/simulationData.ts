import type {
  DiagnosticScenario,
  PidDefinition,
  PidId,
  PidReading,
  PidSnapshot,
  ReadinessMonitor,
  ReadinessStatus,
} from './types';
import { ewdRef, rmDiagnosticRef, rmRepairRef } from './manualAssets';

export const SIMULATION_SOURCE_NOTE =
  'Simulated training value — not a reading from a real vehicle ECU and not an OEM specification.';

export const PID_DEFINITIONS: PidDefinition[] = [
  {
    id: 'rpm',
    name: 'Engine RPM',
    unit: 'rpm',
    category: 'Engine',
    description: 'Simulated engine rotational speed.',
  },
  {
    id: 'vehicleSpeed',
    name: 'Vehicle Speed',
    unit: 'km/h',
    category: 'Engine',
    description: 'Simulated road speed reported by the vehicle speed signal.',
  },
  {
    id: 'coolantTemp',
    name: 'Engine Coolant Temperature',
    unit: '°C',
    category: 'Temperature',
    description: 'Simulated engine coolant temperature input.',
  },
  {
    id: 'intakeAirTemp',
    name: 'Intake Air Temperature',
    unit: '°C',
    category: 'Temperature',
    description: 'Simulated intake air temperature input.',
  },
  {
    id: 'engineLoad',
    name: 'Calculated Engine Load',
    unit: '%',
    category: 'Engine',
    description: 'Simulated calculated engine load.',
  },
  {
    id: 'throttlePosition',
    name: 'Throttle Position',
    unit: '%',
    category: 'Air & Fuel',
    description: 'Simulated throttle opening.',
  },
  {
    id: 'maf',
    name: 'Mass Air Flow',
    unit: 'g/s',
    category: 'Air & Fuel',
    description: 'Simulated mass air flow sensor reading.',
  },
  {
    id: 'shortFuelTrim',
    name: 'Short-Term Fuel Trim (Bank 1)',
    unit: '%',
    category: 'Air & Fuel',
    description: 'Simulated short-term closed-loop fuel compensation.',
  },
  {
    id: 'longFuelTrim',
    name: 'Long-Term Fuel Trim (Bank 1)',
    unit: '%',
    category: 'Air & Fuel',
    description: 'Simulated long-term fuel compensation learning value.',
  },
  {
    id: 'o2Bank1Sensor1',
    name: 'Heated Oxygen Sensor B1S1',
    unit: 'V',
    category: 'Oxygen Sensor',
    description: 'Simulated upstream heated oxygen sensor voltage.',
  },
  {
    id: 'o2Bank1Sensor2',
    name: 'Heated Oxygen Sensor B1S2',
    unit: 'V',
    category: 'Oxygen Sensor',
    description: 'Simulated downstream heated oxygen sensor voltage.',
  },
  {
    id: 'controlModuleVoltage',
    name: 'Control Module Voltage',
    unit: 'V',
    category: 'Electrical',
    description: 'Simulated control module supply voltage.',
  },
];

const SNAPSHOT_FIELDS: Record<PidId, keyof PidSnapshot> = {
  rpm: 'rpm',
  vehicleSpeed: 'speedKph',
  coolantTemp: 'coolantTempC',
  intakeAirTemp: 'intakeAirTempC',
  engineLoad: 'engineLoadPct',
  throttlePosition: 'throttlePositionPct',
  maf: 'mafGps',
  shortFuelTrim: 'shortFuelTrimPct',
  longFuelTrim: 'longFuelTrimPct',
  o2Bank1Sensor1: 'o2Bank1Sensor1V',
  o2Bank1Sensor2: 'o2Bank1Sensor2V',
  controlModuleVoltage: 'controlModuleVoltageV',
};

export function buildPidReadings(snapshot: PidSnapshot, scenarioId: string): PidReading[] {
  return PID_DEFINITIONS.map((definition) => ({
    ...definition,
    value: snapshot[SNAPSHOT_FIELDS[definition.id]],
    scenarioId,
    simulated: true,
    sourceNote: SIMULATION_SOURCE_NOTE,
  }));
}

export function createReadinessProfile(
  overrides: Partial<Record<string, ReadinessStatus>> = {},
): ReadinessMonitor[] {
  const monitors: Array<{ id: string; name: string; defaultStatus: ReadinessStatus; note: string }> = [
    {
      id: 'misfire',
      name: 'Misfire Monitor',
      defaultStatus: 'complete',
      note: 'Simulated OBD-II readiness profile.',
    },
    {
      id: 'fuelSystem',
      name: 'Fuel System Monitor',
      defaultStatus: 'complete',
      note: 'Simulated OBD-II readiness profile.',
    },
    {
      id: 'comprehensive',
      name: 'Comprehensive Components Monitor',
      defaultStatus: 'complete',
      note: 'Simulated OBD-II readiness profile.',
    },
    {
      id: 'catalyst',
      name: 'Catalyst Monitor',
      defaultStatus: 'complete',
      note: 'Simulated OBD-II readiness profile.',
    },
    {
      id: 'evaporative',
      name: 'Evaporative System Monitor',
      defaultStatus: 'complete',
      note: 'Simulated OBD-II readiness profile.',
    },
    {
      id: 'oxygenSensor',
      name: 'Oxygen Sensor Monitor',
      defaultStatus: 'complete',
      note: 'Simulated OBD-II readiness profile.',
    },
    {
      id: 'oxygenSensorHeater',
      name: 'Oxygen Sensor Heater Monitor',
      defaultStatus: 'complete',
      note: 'Simulated OBD-II readiness profile.',
    },
    {
      id: 'secondaryAir',
      name: 'Secondary Air System Monitor',
      defaultStatus: 'not_supported',
      note: 'Not supported in the simulated training profile; no OEM support claim is made.',
    },
  ];

  return monitors.map((monitor) => ({
    id: monitor.id,
    name: monitor.name,
    status: overrides[monitor.id] ?? monitor.defaultStatus,
    note: monitor.note,
  }));
}

const CHOICE_FEEDBACK_NO_SHORTCUT =
  'Correct. The DTC identifies a detected condition, not a failed part. Use the referenced manual checks and confirm the root cause before repair.';

export const DIAGNOSTIC_SCENARIOS: DiagnosticScenario[] = [
  {
    id: 'misfire_cyl1',
    dtcCode: 'P0301',
    title: 'Cylinder 1 Misfire Diagnosis',
    complaint:
      'Customer reports rough idle, noticeable shaking at stops, and a flashing check-engine light during acceleration.',
    initialInspection: [
      'Confirm vehicle identity (2004 Corolla ZZE130, 1ZZ-FE) and record the customer complaint before testing.',
      'With the engine off, visually inspect the engine bay for disconnected hoses, harness damage, or loose connectors.',
      'Check related DTCs and freeze frame data before any clearing action; follow RM1037U safety precautions.',
    ],
    simulatedDtcCodes: ['P0301'],
    dtcInterpretation:
      'P0301 says the ECM detected misfire on cylinder 1. It does not by itself prove that an ignition coil, injector, sensor, or mechanical component has failed.',
    relevantPidIds: [
      'rpm',
      'engineLoad',
      'maf',
      'shortFuelTrim',
      'longFuelTrim',
      'o2Bank1Sensor1',
      'controlModuleVoltage',
    ],
    snapshot: {
      rpm: 720,
      speedKph: 0,
      coolantTempC: 88,
      intakeAirTempC: 32,
      engineLoadPct: 24,
      throttlePositionPct: 13,
      mafGps: 2.0,
      shortFuelTrimPct: 1.5,
      longFuelTrimPct: 2.3,
      o2Bank1Sensor1V: 0.68,
      o2Bank1Sensor2V: 0.62,
      controlModuleVoltageV: 13.9,
    },
    captureLabel: 'Simulated capture — warm idle',
    readiness: createReadinessProfile(),
    decisionTree: [
      {
        id: 'misfire_step_1',
        title: 'Step 1 — Start with evidence',
        prompt: 'What is the best first diagnostic action after capturing the complaint?',
        hint: 'Think about preserving scan data and doing safe visual checks before replacing parts.',
        choices: [
          {
            id: 'review_data',
            label: 'Record related DTCs/freeze frame and perform safe visual inspections first.',
            isCorrect: true,
            feedback:
              'Correct. RM1037U procedures begin with confirmed DTC/data and targeted checks; recording freeze frame before clearing preserves evidence.',
          },
          {
            id: 'replace_coil',
            label: 'Replace the cylinder 1 ignition coil immediately.',
            isCorrect: false,
            feedback:
              'Not yet. P0301 does not prove the coil failed; other ignition, fuel, air, or mechanical causes remain possible.',
          },
          {
            id: 'clear_first',
            label: 'Clear all codes first and see whether the light stays off.',
            isCorrect: false,
            feedback:
              'Avoid clearing first. RM1037U notes that clearing erases DTC and freeze frame data, and an active fault can return.',
          },
        ],
      },
      {
        id: 'misfire_step_2',
        title: 'Step 2 — Narrow the cause',
        prompt: 'Which approach best narrows a cylinder 1 misfire without assuming a failed part?',
        hint: 'Use the trouble-area list from RM1037U 05-149–05-162.',
        choices: [
          {
            id: 'systematic_checks',
            label:
              'Check ignition/injector operation, intake/vacuum/PCV hoses, fuel pressure, and mechanical condition as directed by the manual.',
            isCorrect: true,
            feedback: CHOICE_FEEDBACK_NO_SHORTCUT,
          },
          {
            id: 'swap_all_parts',
            label: 'Replace all four coils and all four injectors as a set.',
            isCorrect: false,
            feedback:
              'Parts swapping is not root-cause confirmation and may introduce new faults or hide the actual cause.',
          },
          {
            id: 'ignore_other_cylinders',
            label: 'Ignore everything else because P0301 names a single cylinder.',
            isCorrect: false,
            feedback:
              'A single-cylinder code narrows the misfire location, not the failed component; multiple trouble areas remain.',
          },
        ],
      },
      {
        id: 'misfire_step_3',
        title: 'Step 3 — Confirm root cause',
        prompt: 'What evidence is needed before repairing or replacing a component?',
        hint: 'A repeatable inspection or measurement must identify the cause.',
        choices: [
          {
            id: 'confirmed_measurement',
            label:
              'A repeatable component/system test or measurement that identifies the cylinder 1 fault, following the manual procedure.',
            isCorrect: true,
            feedback:
              'Correct. Repair planning starts only after the root cause is confirmed with evidence.',
          },
          {
            id: 'dtc_only',
            label: 'The presence of P0301 alone is sufficient confirmation.',
            isCorrect: false,
            feedback:
              'No. A DTC reports a detected condition; it does not establish which component caused it.',
          },
          {
            id: 'clear_and_hope',
            label: 'Clear the code and assume the repair worked if the lamp goes out.',
            isCorrect: false,
            feedback:
              'Code clearing does not repair a fault and can mask an active problem until the monitor runs again.',
          },
        ],
      },
      {
        id: 'misfire_step_4',
        title: 'Step 4 — Verify the repair',
        prompt: 'How should the learner verify the repair after the confirmed fault is corrected?',
        hint: 'Use RM1037U DTC check/clear and readiness monitor guidance.',
        choices: [
          {
            id: 'post_repair_verify',
            label:
              'After repair, clear/check codes per RM1037U 05-9, perform applicable post-repair checks, complete readiness monitors per 05-29, and rescan.',
            isCorrect: true,
            feedback:
              'Correct. Post-repair verification confirms the original fault does not return under the applicable operating conditions.',
          },
          {
            id: 'lamp_only',
            label: 'Assume success as soon as the warning lamp is off.',
            isCorrect: false,
            feedback:
              'The lamp alone does not prove the monitor ran or that the fault is absent.',
          },
          {
            id: 'disconnect_battery',
            label: 'Disconnect the battery to erase memory and finish without a rescan.',
            isCorrect: false,
            feedback:
              'Disconnecting power is not verification; readiness monitors reset and the fault may return without diagnosis.',
          },
        ],
      },
    ],
    requiredChecks: [
      'Record freeze frame and related DTCs before clearing (RM1037U 05-9).',
      'Inspect engine wire/connectors, vacuum and PCV hoses, ignition/injector operation, fuel pressure, and mechanical condition per RM1037U 05-149–05-162.',
      'Confirm cylinder 1 fault with repeatable test results; do not rely on the DTC alone.',
    ],
    rootCauseConfirmation:
      'Root cause must be confirmed by a repeatable inspection or measurement. This training scenario does not assert a specific failed part until that evidence is recorded.',
    repairProcedure: {
      status: 'source_referenced',
      summary:
        'After confirming the root cause, follow the applicable RM1037U repair section for the failed item. Bundled inspection references are available; replacement steps depend on the confirmed fault.',
      references: [
        rmRepairRef('18-1 on vehicle inspection.pdf', '18-1'),
        rmRepairRef('11-9 fuel injectors1.pdf', '11-9–11-10'),
        rmRepairRef('10-2 inspection.pdf', '10-2'),
      ],
    },
    postRepairVerification: [
      'Reconnect/restore the vehicle and record all results before clearing codes.',
      'Clear/check codes per RM1037U 05-9 and verify P0301 does not return.',
      'Complete applicable readiness monitors per RM1037U 05-29 and rescan.',
    ],
    sensorReference:
      'Crankshaft/camshaft and ECM signal path is described in RM1037U 05-149–05-162. Physical sensor locations are not invented in this build.',
    componentIds: ['cor_eng_1zzfe', 'cor_eng_cyl_head', 'cor_ign_coils', 'cor_elec_ecm'],
    wiringCircuitIds: ['circuit_52', 'circuit_56'],
    references: [
      rmDiagnosticRef('5-149  PO300 - 304.pdf', '05-149–05-162'),
      rmDiagnosticRef('5-9  dtc clear and check.pdf', '05-9–05-10'),
      rmDiagnosticRef('5-29 readiness monitor drive patterns.pdf', '05-29–05-34'),
    ],
  },
  {
    id: 'lean_bank1',
    dtcCode: 'P0171',
    title: 'Bank 1 Lean Fuel Mixture Diagnosis',
    complaint:
      'Customer reports intermittent rough running and reduced fuel economy; no recent repairs are reported.',
    initialInspection: [
      'Confirm vehicle identity and record the complaint and operating conditions.',
      'Inspect air induction system, vacuum hoses, PCV hose/valve, and visible exhaust leaks with the engine off.',
      'Check fuel level and record all DTCs/freeze frame before clearing anything.',
    ],
    simulatedDtcCodes: ['P0171'],
    dtcInterpretation:
      'P0171 records that closed-loop fuel trim shifted substantially lean after warm-up. It does not prove a sensor, injector, or ECM has failed.',
    relevantPidIds: [
      'rpm',
      'vehicleSpeed',
      'coolantTemp',
      'engineLoad',
      'maf',
      'shortFuelTrim',
      'longFuelTrim',
      'o2Bank1Sensor1',
      'o2Bank1Sensor2',
    ],
    snapshot: {
      rpm: 2100,
      speedKph: 48,
      coolantTempC: 90,
      intakeAirTempC: 35,
      engineLoadPct: 32,
      throttlePositionPct: 22,
      mafGps: 9.8,
      shortFuelTrimPct: 12.5,
      longFuelTrimPct: 18,
      o2Bank1Sensor1V: 0.22,
      o2Bank1Sensor2V: 0.35,
      controlModuleVoltageV: 13.9,
    },
    captureLabel: 'Simulated capture — warmed cruise',
    readiness: createReadinessProfile(),
    decisionTree: [
      {
        id: 'lean_step_1',
        title: 'Step 1 — Interpret fuel trim',
        prompt: 'What does the shown simulated data suggest before any parts are replaced?',
        hint: 'Both short- and long-term trims are positive in this scenario; think lean feedback.',
        choices: [
          {
            id: 'lean_possible_causes',
            label:
              'A lean feedback condition is present; inspect air induction, PCV/vacuum, fuel pressure, MAF/ECT data, exhaust leaks, and HO2S as directed.',
            isCorrect: true,
            feedback:
              'Correct. Positive fuel trims alone do not identify a failed component; the RM1037U trouble-area list must be worked systematically.',
          },
          {
            id: 'replace_o2',
            label: 'Replace the upstream oxygen sensor immediately.',
            isCorrect: false,
            feedback:
              'Not yet. An oxygen sensor reading, a vacuum leak, fuel pressure, MAF, or other causes can produce P0171.',
          },
          {
            id: 'replace_ecm',
            label: 'Replace the ECM first because fuel trim is ECM-controlled.',
            isCorrect: false,
            feedback:
              'ECM is a possible trouble area, not the default conclusion; basic air, fuel, and sensor checks must come first.',
          },
        ],
      },
      {
        id: 'lean_step_2',
        title: 'Step 2 — Check for unmetered air',
        prompt: 'Which inspection is a high-value early check for a lean condition?',
        hint: 'Look for places where unmetered air can enter after the MAF sensor.',
        choices: [
          {
            id: 'inspect_induction',
            label: 'Inspect the air induction system and vacuum/PCV hoses for leaks or disconnected lines.',
            isCorrect: true,
            feedback:
              'Correct. Air induction system and PCV/vacuum hoses are listed trouble areas in RM1037U 05-136–05-148.',
          },
          {
            id: 'raise_fuel_pressure',
            label: 'Assume fuel pressure is too high and replace the fuel pump.',
            isCorrect: false,
            feedback:
              'Lean operation would more likely relate to low fuel delivery, not high pressure; verify with measurements first.',
          },
          {
            id: 'ignore_maf',
            label: 'Ignore the MAF sensor because there is no MAF DTC.',
            isCorrect: false,
            feedback:
              'The MAF sensor is a listed possible cause of P0171 and should be evaluated through data and the manual procedure.',
          },
        ],
      },
      {
        id: 'lean_step_3',
        title: 'Step 3 — Confirm before repair',
        prompt: 'What qualifies as root-cause confirmation for this lean scenario?',
        hint: 'Use data and targeted checks, not a single trouble-area guess.',
        choices: [
          {
            id: 'confirmed_lean_cause',
            label:
              'A repeatable test or measurement ties the lean condition to a specific cause, following the RM1037U diagnostic procedure.',
            isCorrect: true,
            feedback:
              'Correct. Repair only after evidence isolates the cause.',
          },
          {
            id: 'assume_vacuum_leak',
            label: 'Treat the first suspected vacuum leak as confirmed without testing.',
            isCorrect: false,
            feedback:
              'A visible suspect still needs confirmation; multiple causes can coexist.',
          },
          {
            id: 'clear_lean',
            label: 'Clear P0171 and declare the repair complete if it does not return immediately.',
            isCorrect: false,
            feedback:
              'The monitor may take a drive cycle to run; no immediate code does not confirm a repair.',
          },
        ],
      },
      {
        id: 'lean_step_4',
        title: 'Step 4 — Post-repair verification',
        prompt: 'Which verification plan is appropriate after repairing the confirmed cause?',
        hint: 'Check DTC memory, fuel-trim response, and readiness.',
        choices: [
          {
            id: 'verify_trim_readiness',
            label:
              'Clear/check codes per RM1037U 05-9, verify responsive fuel-trim feedback, complete applicable readiness monitors per 05-29, and rescan.',
            isCorrect: true,
            feedback:
              'Correct. Post-repair verification checks both the stored code and closed-loop system behavior.',
          },
          {
            id: 'only_clear_code',
            label: 'Only clear the code; no data review or rescan is needed.',
            isCorrect: false,
            feedback:
              'Clearing without verification can miss an unresolved lean condition.',
          },
          {
            id: 'remove_thermostat',
            label: 'Disable closed-loop feedback and finish.',
            isCorrect: false,
            feedback:
              'That is not a valid repair or verification method and would prevent the monitor from confirming the fix.',
          },
        ],
      },
    ],
    requiredChecks: [
      'Record freeze frame and related DTCs before clearing anything.',
      'Check air induction, vacuum/PCV hoses, exhaust gas leakage, fuel pressure, MAF/ECT data, and heated oxygen sensor operation per RM1037U 05-136–05-148.',
      'Confirm the specific cause with repeatable test results before replacing parts.',
    ],
    rootCauseConfirmation:
      'A specific leak, sensor, fuel-delivery, exhaust, or control fault must be demonstrated by the manual checks; P0171 alone is not confirmation.',
    repairProcedure: {
      status: 'source_referenced',
      summary:
        'After confirming the root cause, use the applicable RM1037U repair section. Bundled inspection references cover engine control inspection and fuel injector service; the confirmed fault determines the repair.',
      references: [
        rmRepairRef('10-2 inspection.pdf', '10-2'),
        rmRepairRef('11-9 fuel injectors1.pdf', '11-9–11-10'),
      ],
    },
    postRepairVerification: [
      'Record pre-repair data and confirm repair visually/functionally.',
      'Clear/check codes per RM1037U 05-9 and verify responsive fuel-trim feedback.',
      'Complete applicable readiness monitors per RM1037U 05-29 and rescan for P0171.',
    ],
    sensorReference:
      'The manual data list (RM1037U 05-17) includes MAF, ECT, oxygen sensor, and fuel-trim parameters. Use the verified manual for physical sensor locations.',
    componentIds: ['cor_eng_1zzfe', 'cor_eng_cyl_head', 'cor_elec_ecm'],
    wiringCircuitIds: ['circuit_52', 'circuit_56'],
    references: [
      rmDiagnosticRef('5-136  PO171, 72.pdf', '05-136–05-148'),
      rmDiagnosticRef('5-17  data list for active test.pdf', '05-17–05-21'),
      rmDiagnosticRef('5-9  dtc clear and check.pdf', '05-9–05-10'),
      rmDiagnosticRef('5-29 readiness monitor drive patterns.pdf', '05-29–05-34'),
    ],
  },
  {
    id: 'ect_sensor_circuit',
    dtcCode: 'P0115',
    title: 'Engine Coolant Temperature Circuit Fault',
    complaint:
      'Customer reports unusual cold-start behavior and a check-engine light; the temperature reading appears abnormal.',
    initialInspection: [
      'Confirm vehicle identity and record the complaint and ambient conditions.',
      'Check coolant level and look for obvious leaks or damaged sensor wiring with the engine off.',
      'Record DTC and freeze frame data before clearing; note whether the engine is overheating.',
    ],
    simulatedDtcCodes: ['P0115'],
    dtcInterpretation:
      'P0115 indicates an engine coolant temperature sensor circuit range fault. It does not prove whether the sensor, harness, connector, or ECM is at fault.',
    relevantPidIds: [
      'rpm',
      'coolantTemp',
      'intakeAirTemp',
      'engineLoad',
      'shortFuelTrim',
      'longFuelTrim',
      'controlModuleVoltage',
    ],
    snapshot: {
      rpm: 760,
      speedKph: 0,
      coolantTempC: -40,
      intakeAirTempC: 28,
      engineLoadPct: 20,
      throttlePositionPct: 12,
      mafGps: 2.0,
      shortFuelTrimPct: 0,
      longFuelTrimPct: 0,
      o2Bank1Sensor1V: 0.45,
      o2Bank1Sensor2V: 0.42,
      controlModuleVoltageV: 13.8,
    },
    captureLabel: 'Simulated capture — warm idle with simulated open-circuit reading',
    readiness: createReadinessProfile(),
    decisionTree: [
      {
        id: 'ect_step_1',
        title: 'Step 1 — Recognize the fault pattern',
        prompt: 'The simulated coolant temperature reads -40 °C while the engine is warm. What should the learner do next?',
        hint: 'RM1037U 05-80 associates extreme displayed coolant temperatures with circuit conditions; still verify rather than guess.',
        choices: [
          {
            id: 'follow_circuit_diag',
            label:
              'Record the data, then follow RM1037U 05-80–05-84 to inspect the sensor circuit, sensor, and ECM as directed.',
            isCorrect: true,
            feedback:
              'Correct. An extreme simulated reading supports a circuit-range concern, but testing must distinguish wiring, sensor, and ECM causes.',
          },
          {
            id: 'replace_sensor_only',
            label: 'Replace the coolant temperature sensor without circuit testing.',
            isCorrect: false,
            feedback:
              'The sensor is only one possible trouble area; an open wire or connector can look identical in data.',
          },
          {
            id: 'ignore_cold_engine',
            label: 'Ignore the value because the engine starts.',
            isCorrect: false,
            feedback:
              'An implausible coolant-temperature input affects fuel control and other systems even if the engine starts.',
          },
        ],
      },
      {
        id: 'ect_step_2',
        title: 'Step 2 — Test the circuit carefully',
        prompt: 'Which action matches a safe, evidence-based circuit diagnostic?',
        hint: 'Use the manual procedure and do not disturb the harness without checking connectors and wiring first.',
        choices: [
          {
            id: 'inspect_and_measure',
            label:
              'Inspect connector/wiring condition and perform the manual circuit/sensor checks before condemning a part.',
            isCorrect: true,
            feedback:
              'Correct. The RM1037U procedure separates circuit, sensor, and ECM checks.',
          },
          {
            id: 'short_to_ground',
            label: 'Bypass the sensor with a jumper to force a normal reading.',
            isCorrect: false,
            feedback:
              'Do not bypass a sensor to fake a reading; follow the verified test procedure.',
          },
          {
            id: 'ecm_first',
            label: 'Replace the ECM first because it receives the coolant-temperature signal.',
            isCorrect: false,
            feedback:
              'ECM is listed as a possible trouble area after circuit and sensor checks; it is not the first assumption.',
          },
        ],
      },
      {
        id: 'ect_step_3',
        title: 'Step 3 — Confirm the failed item',
        prompt: 'What is required before repairing or replacing the sensor or ECM?',
        hint: 'The manual provides specific circuit checks.',
        choices: [
          {
            id: 'confirm_circuit_or_sensor',
            label:
              'Complete the manual circuit/sensor checks and confirm which item actually fails.',
            isCorrect: true,
            feedback:
              'Correct. Only test evidence should determine whether the repair is a harness, sensor, or ECM issue.',
          },
          {
            id: 'code_means_sensor',
            label: 'P0115 directly proves the sensor is faulty.',
            isCorrect: false,
            feedback:
              'No. P0115 identifies a circuit-range condition with several possible trouble areas.',
          },
          {
            id: 'no_test_needed',
            label: 'No testing is needed if the gauge moves.',
            isCorrect: false,
            feedback:
              'A moving gauge is not sufficient evidence for the sensor circuit range fault.',
          },
        ],
      },
      {
        id: 'ect_step_4',
        title: 'Step 4 — Verify after repair',
        prompt: 'How should the repair be verified?',
        hint: 'Check the reading response, DTC memory, and readiness.',
        choices: [
          {
            id: 'verify_temp_response',
            label:
              'After repairing the confirmed item, check the coolant-temperature reading response, clear/check codes per RM1037U 05-9, and verify readiness/rescan.',
            isCorrect: true,
            feedback:
              'Correct. Verification checks both the electrical repair and the ECM\'s observed temperature input.',
          },
          {
            id: 'clear_only',
            label: 'Clear P0115 and assume normal operation.',
            isCorrect: false,
            feedback:
              'Clearing does not prove the sensor input is plausible or the fault is repaired.',
          },
          {
            id: 'leave_wiring_exposed',
            label: 'Leave the harness disconnected and finish.',
            isCorrect: false,
            feedback:
              'That leaves an open circuit and is not a completed repair.',
          },
        ],
      },
    ],
    requiredChecks: [
      'Record freeze frame and DTC before clearing (RM1037U 05-9).',
      'Review Engine Coolant Temperature on the Data List and follow RM1037U 05-80–05-84.',
      'Inspect/test the engine coolant temperature sensor circuit, sensor, and ECM as directed by the manual.',
    ],
    rootCauseConfirmation:
      'Confirmation must identify whether the engine coolant temperature sensor circuit, sensor, or ECM is responsible using the manual checks. The DTC alone is insufficient.',
    repairProcedure: {
      status: 'source_unavailable',
      summary:
        'The verified diagnostic procedure is bundled. A verified sensor/harness replacement procedure page is not bundled in this build — SOURCE NOT AVAILABLE. Consult the RM1037U archive section for the confirmed item.',
      references: [rmDiagnosticRef('5-80  PO115, 117, 118.pdf', '05-80–05-84')],
    },
    postRepairVerification: [
      'Confirm the coolant-temperature reading on the Data List responds plausibly after repair.',
      'Clear/check codes per RM1037U 05-9 and verify P0115 does not return.',
      'Complete applicable readiness monitors per RM1037U 05-29 and rescan.',
    ],
    sensorReference:
      'Engine Coolant Temperature Sensor circuit and ECM signal path are referenced in RM1037U 05-80 and EWD533U 58 engine control.pdf (pp. 58–60). Physical sensor placement is not fabricated here.',
    componentIds: ['cor_eng_cyl_head', 'cor_cool_thermostat', 'cor_elec_ecm'],
    wiringCircuitIds: [],
    references: [
      rmDiagnosticRef('5-80  PO115, 117, 118.pdf', '05-80–05-84'),
      ewdRef('58 engine control.pdf', '58–60'),
      rmDiagnosticRef('5-9  dtc clear and check.pdf', '05-9–05-10'),
      rmDiagnosticRef('5-29 readiness monitor drive patterns.pdf', '05-29–05-34'),
    ],
  },
  {
    id: 'catalyst_efficiency',
    dtcCode: 'P0420',
    title: 'Catalyst Efficiency Below Threshold Diagnosis',
    complaint:
      'Customer reports the check-engine light is on with no obvious driveability complaint; an emissions test is due.',
    initialInspection: [
      'Confirm vehicle identity, record the complaint, and check service/repair history.',
      'Inspect the exhaust system for obvious leaks or damage with the vehicle safely supported.',
      'Record all DTCs and freeze frame data before clearing; check for other emission or fuel-control codes.',
    ],
    simulatedDtcCodes: ['P0420'],
    dtcInterpretation:
      'P0420 indicates the ECM observed catalyst efficiency below threshold on bank 1. It does not prove the catalytic converter has failed; exhaust leaks or oxygen sensor issues are also listed trouble areas.',
    relevantPidIds: [
      'rpm',
      'vehicleSpeed',
      'coolantTemp',
      'intakeAirTemp',
      'engineLoad',
      'maf',
      'shortFuelTrim',
      'longFuelTrim',
      'o2Bank1Sensor1',
      'o2Bank1Sensor2',
    ],
    snapshot: {
      rpm: 2250,
      speedKph: 72,
      coolantTempC: 92,
      intakeAirTempC: 34,
      engineLoadPct: 38,
      throttlePositionPct: 25,
      mafGps: 11.2,
      shortFuelTrimPct: 2,
      longFuelTrimPct: 3,
      o2Bank1Sensor1V: 0.72,
      o2Bank1Sensor2V: 0.69,
      controlModuleVoltageV: 13.9,
    },
    captureLabel: 'Simulated capture — warmed cruise',
    readiness: createReadinessProfile(),
    decisionTree: [
      {
        id: 'catalyst_step_1',
        title: 'Step 1 — Avoid the parts cannon',
        prompt: 'What is the correct first response to P0420?',
        hint: 'Catalyst efficiency depends on exhaust integrity and oxygen sensor signals too.',
        choices: [
          {
            id: 'record_and_check',
            label:
              'Record related DTCs/freeze frame, inspect for exhaust leaks, and review upstream/downstream oxygen sensor data per RM1037U 05-186–05-192.',
            isCorrect: true,
            feedback:
              'Correct. The manual lists exhaust gas leakage, heated oxygen sensors, and the three-way catalytic converter as trouble areas.',
          },
          {
            id: 'replace_cat',
            label: 'Replace the catalytic converter immediately.',
            isCorrect: false,
            feedback:
              'P0420 does not by itself prove the converter failed; an exhaust leak or oxygen sensor issue can set the code.',
          },
          {
            id: 'clear_and_sell',
            label: 'Clear the code and return the vehicle without verification.',
            isCorrect: false,
            feedback:
              'Clearing erases evidence and does not repair an emissions fault; the monitor may set the code again.',
          },
        ],
      },
      {
        id: 'catalyst_step_2',
        title: 'Step 2 — Check exhaust integrity',
        prompt: 'Why is an exhaust leak inspection important for P0420?',
        hint: 'The manual trouble area includes gas leakage in the exhaust system.',
        choices: [
          {
            id: 'leak_can_distort',
            label:
              'An exhaust leak can affect oxygen sensor readings and must be ruled out before condemning the converter.',
            isCorrect: true,
            feedback:
              'Correct. Exhaust gas leakage is a listed RM1037U trouble area for P0420.',
          },
          {
            id: 'leak_unrelated',
            label: 'Exhaust leaks never affect oxygen sensor readings.',
            isCorrect: false,
            feedback:
              'A leak before or near a sensor can admit air or distort exhaust sampling.',
          },
          {
            id: 'leak_only_noise',
            label: 'A leak matters only if the exhaust is loud.',
            isCorrect: false,
            feedback:
              'A small leak may be quiet yet still affect sensor readings.',
          },
        ],
      },
      {
        id: 'catalyst_step_3',
        title: 'Step 3 — Confirm root cause',
        prompt: 'What evidence is needed before replacing the catalytic converter?',
        hint: 'Compare oxygen sensor behavior, leak checks, and the manual catalyst monitor path.',
        choices: [
          {
            id: 'confirm_catalyst_vs_other',
            label:
              'Confirmed exhaust leak and oxygen sensor checks must identify the actual cause; only then should a catalyst fault be concluded.',
            isCorrect: true,
            feedback:
              'Correct. Do not condemn the converter until the other trouble areas are evaluated with evidence.',
          },
          {
            id: 'code_confirms_cat',
            label: 'P0420 is sufficient proof of a failed converter.',
            isCorrect: false,
            feedback:
              'No. The code reports efficiency below threshold, not a specific failed component.',
          },
          {
            id: 'replace_o2_and_cat',
            label: 'Replace both oxygen sensors and the converter together to save time.',
            isCorrect: false,
            feedback:
              'Replacing multiple parts without confirmation is not evidence-based diagnosis.',
          },
        ],
      },
      {
        id: 'catalyst_step_4',
        title: 'Step 4 — Verify emissions repair',
        prompt: 'What is the appropriate post-repair verification?',
        hint: 'Catalyst monitoring runs under specific conditions; readiness matters.',
        choices: [
          {
            id: 'verify_catalyst_monitor',
            label:
              'After the confirmed repair, clear/check codes per RM1037U 05-9, run applicable readiness monitors per 05-29, and verify P0420 does not return.',
            isCorrect: true,
            feedback:
              'Correct. Verification requires the catalyst monitor to run and the code to stay absent.',
          },
          {
            id: 'no_road_test',
            label: 'Verify only by checking that the light is off in the bay.',
            isCorrect: false,
            feedback:
              'The catalyst monitor needs applicable operating conditions; a bay check does not confirm the repair.',
          },
          {
            id: 'clear_without_record',
            label: 'Clear codes immediately without recording pre-repair data.',
            isCorrect: false,
            feedback:
              'Clearing first destroys useful freeze frame evidence.',
          },
        ],
      },
    ],
    requiredChecks: [
      'Record all DTCs and freeze frame data before clearing anything.',
      'Inspect the exhaust system for gas leakage and check for other DTCs per RM1037U 05-186–05-192.',
      'Evaluate upstream/downstream heated oxygen sensor operation and catalyst monitor conditions as directed by the manual.',
      'Confirm the actual cause before replacing the catalytic converter or oxygen sensors.',
    ],
    rootCauseConfirmation:
      'Exhaust leak, oxygen sensor, and catalyst efficiency must be evaluated with the manual procedure. P0420 by itself does not prove the converter failed.',
    repairProcedure: {
      status: 'source_unavailable',
      summary:
        'The verified P0420 diagnostic procedure is bundled. A verified catalytic-converter replacement procedure page is not bundled in this build — SOURCE NOT AVAILABLE. Repair only the cause confirmed through the manual procedure.',
      references: [rmDiagnosticRef('5-186  PO420.pdf', '05-186–05-192')],
    },
    postRepairVerification: [
      'Clear/check codes per RM1037U 05-9 and confirm no other emission/fuel-control codes are present.',
      'Complete applicable readiness monitors per RM1037U 05-29, including the catalyst monitor under the specified conditions.',
      'Rescan and verify P0420 does not return.',
    ],
    sensorReference:
      'Upstream and downstream heated oxygen sensor monitoring is described in RM1037U 05-186–05-192. Physical sensor locations are not fabricated here.',
    componentIds: ['cor_eng_1zzfe', 'cor_elec_ecm'],
    wiringCircuitIds: [],
    references: [
      rmDiagnosticRef('5-186  PO420.pdf', '05-186–05-192'),
      rmDiagnosticRef('5-17  data list for active test.pdf', '05-17–05-21'),
      rmDiagnosticRef('5-9  dtc clear and check.pdf', '05-9–05-10'),
      rmDiagnosticRef('5-29 readiness monitor drive patterns.pdf', '05-29–05-34'),
    ],
  },
];

export function getDiagnosticScenario(id: string): DiagnosticScenario | undefined {
  return DIAGNOSTIC_SCENARIOS.find((scenario) => scenario.id === id);
}
