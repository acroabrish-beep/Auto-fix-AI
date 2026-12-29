import type { WorkshopPartId } from '../workshopData';
import type { VitzFaultId } from './vitzData';

/**
 * Educational Vitz sensor / signal metadata.
 *
 * These entries are mapped onto existing 3D engine-bay teaching parts. They are
 * educational placements only: no OEM connector pinout, terminal number, wire
 * colour, resistance value or voltage specification is claimed. No OEM wiring
 * diagram is bundled for the Vitz model; harness routing is shown with the 3D
 * wire-flow view and every circuit label is marked as an approximation.
 */
export interface VitzSensorDetail {
  /** Matches the 3D part id and the oscilloscope signal componentId. */
  id: WorkshopPartId;
  code: string;
  name: string;
  system: string;
  functionEn: string;
  locationEn: string;
  locationAccuracy: 'Approximate educational placement';
  signalId: string;
  signalModel: string;
  harnessPart: WorkshopPartId;
  circuitLabel: string;
  harnessNote: string;
  relatedFaults: VitzFaultId[];
  faultBehavior: string;
  testingMethod: string;
}

const VITZ_HARNESS_NOTE =
  'Educational approximation — no OEM connector pinout, terminal number, wire colour or wiring diagram is claimed.';

export const VITZ_SENSOR_DETAILS: readonly VitzSensorDetail[] = [
  {
    id: 'crankshaft',
    code: 'CKP',
    name: 'Crankshaft Position Sensor (educational placement)',
    system: 'Engine control / ignition timing',
    functionEn:
      'Reports crankshaft rotational speed and position so the simulated ECM can calculate engine speed and ignition/injection timing.',
    locationEn:
      'Approximate teaching position on the crankshaft / front of the engine block. Exact OEM mounting and air gap are not modelled.',
    locationAccuracy: 'Approximate educational placement',
    signalId: 'vitz_ckp',
    signalModel:
      'Educational pulse pattern whose frequency follows simulated RPM; the signal drops out when the open-CKP fault is selected.',
    harnessPart: 'mainHarness',
    circuitLabel: 'Engine control harness — CKP signal (educational approximation)',
    harnessNote: VITZ_HARNESS_NOTE,
    relatedFaults: ['open_ckp'],
    faultBehavior:
      'Open CKP: waveform disappears, simulated ECM loses engine-speed reference and the engine cannot start or run reliably.',
    testingMethod:
      'Inspect the sensor and trigger wheel area for damage, then verify a speed signal with the oscilloscope channel (simulated).',
  },
  {
    id: 'valveCover',
    code: 'CMP',
    name: 'Camshaft Position Sensor (educational placement)',
    system: 'Engine control / valve timing',
    functionEn:
      'Reports camshaft position so the simulated ECM can identify the engine cycle and synchronise fuel and ignition events.',
    locationEn:
      'Approximate teaching position at the valve cover / cylinder head. Exact OEM mounting is not modelled.',
    locationAccuracy: 'Approximate educational placement',
    signalId: 'vitz_cmp',
    signalModel:
      'Educational pulse pattern at half crankshaft frequency, used for cylinder identification in this teaching model.',
    harnessPart: 'mainHarness',
    circuitLabel: 'Engine control harness — CMP signal (educational approximation)',
    harnessNote: VITZ_HARNESS_NOTE,
    relatedFaults: [],
    faultBehavior:
      'No dedicated CMP fault is provided; the channel follows RPM and stops when the simulated engine stops.',
    testingMethod:
      'Compare the CMP pulse rhythm with CKP while cranking or running on the oscilloscope (simulated).',
  },
  {
    id: 'thermostatHousing',
    code: 'ECT',
    name: 'Engine Coolant Temperature Sensor (educational placement)',
    system: 'Cooling / engine control',
    functionEn:
      'Reports coolant temperature so the simulated ECM can adjust fuel, fan command and temperature warning behaviour.',
    locationEn:
      'Approximate teaching position on the thermostat housing / coolant outlet. Exact OEM location and thread are not modelled.',
    locationAccuracy: 'Approximate educational placement',
    signalId: 'vitz_ect',
    signalModel:
      'Educational analog voltage that changes with simulated coolant temperature; the trace reacts when the stuck-thermostat fault heats the coolant.',
    harnessPart: 'mainHarness',
    circuitLabel: 'Engine control harness — ECT signal (educational approximation)',
    harnessNote: VITZ_HARNESS_NOTE,
    relatedFaults: ['stuck_thermostat'],
    faultBehavior:
      'Stuck-closed thermostat: coolant climbs above normal, the ECT signal shifts with the simulated temperature and the temperature warning lamp may illuminate.',
    testingMethod:
      'Compare the ECT reading on the cluster with the oscilloscope trace as the simulated engine warms up.',
  },
  {
    id: 'airFilterBox',
    code: 'MAF',
    name: 'Mass Air Flow Sensor (educational placement)',
    system: 'Air intake / engine control',
    functionEn:
      'Reports intake air flow so the simulated ECM can estimate engine load and fuel delivery.',
    locationEn:
      'Approximate teaching position in the air-filter-to-throttle intake tract. Exact OEM housing and sensor geometry are not modelled.',
    locationAccuracy: 'Approximate educational placement',
    signalId: 'vitz_maf',
    signalModel:
      'Educational analog voltage that rises with simulated RPM and throttle opening; restricted airflow under the clogged-filter fault lowers the trace.',
    harnessPart: 'mainHarness',
    circuitLabel: 'Engine control harness — MAF signal (educational approximation)',
    harnessNote: VITZ_HARNESS_NOTE,
    relatedFaults: ['clogged_air_filter'],
    faultBehavior:
      'Clogged air filter: the simulated MAF signal is reduced at a given throttle/RPM and the trouble code P0101 is stored in simulation.',
    testingMethod:
      'Compare MAF behaviour with throttle and RPM on the oscilloscope, then inspect the air filter element.',
  },
  {
    id: 'throttleBody',
    code: 'TPS',
    name: 'Throttle Position Sensor (educational placement)',
    system: 'Air intake / engine control',
    functionEn:
      'Reports throttle opening so the simulated ECM can calculate load and respond to the accelerator.',
    locationEn:
      'Approximate teaching position on the throttle body. Exact OEM mounting and pinout are not modelled.',
    locationAccuracy: 'Approximate educational placement',
    signalId: 'vitz_tps',
    signalModel:
      'Educational analog voltage that sweeps upward as the simulated throttle percentage increases.',
    harnessPart: 'mainHarness',
    circuitLabel: 'Engine control harness — TPS signal (educational approximation)',
    harnessNote: VITZ_HARNESS_NOTE,
    relatedFaults: [],
    faultBehavior:
      'No dedicated TPS fault is provided; move the simulated throttle slider and watch the trace respond.',
    testingMethod:
      'Sweep the simulated throttle from 0 to 100% and confirm a smooth upward change on the scope.',
  },
  {
    id: 'sparkPlug',
    code: 'IGN',
    name: 'Ignition Coil / Spark Plug — primary switching (educational placement)',
    system: 'Ignition',
    functionEn:
      'Represents the primary switching events that trigger ignition coils in the simulated engine.',
    locationEn:
      'Approximate teaching position at the spark plug / coil area on the cylinder head. Exact coil-on-plug arrangement is not modelled.',
    locationAccuracy: 'Approximate educational placement',
    signalId: 'vitz_ignition',
    signalModel:
      'Educational ignition pulse train whose rate follows RPM; cylinder 2 pulses drop or distort under the faulty-coil fault.',
    harnessPart: 'mainHarness',
    circuitLabel: 'Ignition harness — coil primary switching (educational approximation)',
    harnessNote: VITZ_HARNESS_NOTE,
    relatedFaults: ['faulty_coil_2'],
    faultBehavior:
      'Faulty ignition coil #2: cylinder 2 misfire pulses drop out, simulated RPM becomes uneven and the engine shakes; DTC P0302 appears in simulation.',
    testingMethod:
      'Compare the ignition pulse pattern across RPM and during the simulated coil fault using the oscilloscope.',
  },
  {
    id: 'intakeManifold',
    code: 'INJ',
    name: 'Fuel Injector Pulse (educational placement)',
    system: 'Fuel injection',
    functionEn:
      'Represents injector pulse activity that the simulated ECM uses to deliver fuel.',
    locationEn:
      'Approximate teaching position at the intake manifold / injector area. Exact OEM injector placement and pinout are not modelled.',
    locationAccuracy: 'Approximate educational placement',
    signalId: 'vitz_injector',
    signalModel:
      'Educational injector pulse train whose rate follows RPM; pulse availability reduces under the faulty-fuel-pump fault.',
    harnessPart: 'mainHarness',
    circuitLabel: 'Engine control harness — injector pulse (educational approximation)',
    harnessNote: VITZ_HARNESS_NOTE,
    relatedFaults: ['faulty_fuel_pump'],
    faultBehavior:
      'Faulty fuel pump: simulated rail pressure is low and the engine may stumble or stall; DTC P0087 appears in simulation.',
    testingMethod:
      'Check injector pulse activity on the oscilloscope while crank/running and compare with the simulated fuel-pressure symptom list.',
  },
  {
    id: 'alternatorBPlus',
    code: 'CHG',
    name: 'Alternator AC Ripple (charging test signal)',
    system: 'Charging',
    functionEn:
      'Represents the alternating-current ripple on the generator output/B+ path as a teaching signal for charging-system diagnosis.',
    locationEn:
      'Approximate teaching position at the alternator B+ output terminal. No mounted sensor is claimed; this is an electrical test channel.',
    locationAccuracy: 'Approximate educational placement',
    signalId: 'vitz_ripple',
    signalModel:
      'Educational AC ripple waveform whose amplitude follows simulated RPM and charging state; it collapses with the blown main fuse or loose ground and changes under overcharge.',
    harnessPart: 'mainHarness',
    circuitLabel: 'Charging circuit — alternator B+ ripple (educational approximation)',
    harnessNote: VITZ_HARNESS_NOTE,
    relatedFaults: [
      'weak_battery',
      'main_fuse_blown',
      'loose_ground',
      'alternator_overcharge',
    ],
    faultBehavior:
      'Weak battery, blown main fuse, loose ground or alternator overcharge change the simulated charging voltage/ripple and illuminate the battery warning lamp.',
    testingMethod:
      'Compare the charging ripple with battery voltage while the simulated engine runs, using the multimeter and oscilloscope together.',
  },
];

export function getVitzSensorDetails(partId: string | null | undefined): VitzSensorDetail | undefined {
  if (!partId) return undefined;
  return VITZ_SENSOR_DETAILS.find((sensor) => sensor.id === partId);
}

export function getVitzFaultBehaviorForSensor(
  sensor: VitzSensorDetail | undefined,
  fault: VitzFaultId,
): string {
  if (!sensor) return 'Select a sensor to view its simulated fault behavior.';
  if (fault === 'healthy') {
    return 'Healthy baseline: the simulated signal follows RPM, throttle and coolant normally.';
  }
  if (sensor.relatedFaults.includes(fault)) {
    return sensor.faultBehavior;
  }
  return `The active simulated fault (${fault.replace(/_/g, ' ')}) does not directly target this sensor; its signal may still change indirectly with RPM/coolant.`;
}
