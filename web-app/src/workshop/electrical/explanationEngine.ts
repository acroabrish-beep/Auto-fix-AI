import { FAULT_CATALOG, repairActionForFault } from './faultCatalog';
import { describeFault } from './faults';
import { solveElectricalCircuit } from './solver';
import type {
  CircuitSolution,
  DiagnosticExplanation,
  ElectricalFaultType,
  FaultInstance,
  RepairAction,
  VehicleElectricalConfiguration,
} from './types';

function repairActionLabel(action: RepairAction): string {
  switch (action) {
    case 'repair_wiring':
      return 'Repair/replace wiring and terminals';
    case 'replace_fuse':
      return 'Replace fuse / fusible link';
    case 'replace_relay':
      return 'Replace relay';
    case 'replace_starter':
      return 'Replace/repair starter motor';
    case 'replace_battery':
      return 'Charge or replace battery';
    case 'repair_ground':
      return 'Repair ground strap/connections';
    case 'replace_alternator':
      return 'Repair/replace alternator or voltage regulator';
    case 'replace_ignition_switch':
      return 'Replace ignition switch';
    default:
      return action;
  }
}

function principleFor(type: ElectricalFaultType): string {
  switch (type) {
    case 'open_circuit':
      return 'Current needs a complete closed loop. A break raises the branch resistance toward infinity, so current falls to zero; the source voltage still appears across the break and the downstream load loses supply.';
    case 'short_to_ground':
      return 'An unintended path to chassis ground bypasses the normal load resistance, so current rises to V/R_short. Protection devices open, or the supply voltage collapses if the path is upstream of protection.';
    case 'short_between_nodes':
      return 'Two nodes forced to the same potential can back-feed one another. Current takes the low-resistance unintended bridge instead of following the designed branches.';
    case 'high_resistance':
    case 'loose_connection':
    case 'corroded_terminal':
      return 'Under load, Ohm’s law gives V_drop = I × R. Extra resistance in a cable or terminal produces excessive voltage drop, heat and reduced voltage at the load; at low current the drop may be hard to see.';
    case 'blown_fuse':
      return 'A fuse or fusible link is a deliberate weak point that opens on overcurrent to protect wiring. Once open, its resistance is effectively infinite and downstream nodes lose supply while the upstream side stays at source voltage.';
    case 'failed_starter_relay':
      return 'The relay separates a small control current (coil) from a large load current (contact). If the contact fails to close, the coil can click and draw current while the starter circuit stays open.';
    case 'starter_motor_fault':
      return 'A starter motor draws heavy current through its windings. Abnormal winding/brush resistance or a mechanical fault changes current draw and motor voltage, reducing cranking torque even when battery and cables are good.';
    case 'weak_battery':
      return 'A battery with lower open-circuit voltage and higher internal resistance sags by ΔV = I × R_internal under cranking current. The solenoid/relay may still click, but the starter receives too little voltage and current for normal cranking.';
    case 'poor_ground':
      return 'The return path is part of the circuit. Resistance in the ground strap or battery negative cable lifts the ground-side voltage under current (V = I × R_ground), subtracting from the voltage available to loads and the starter.';
    case 'alternator_undercharging':
      return 'Charging requires the alternator’s regulated voltage to exceed battery open-circuit voltage. Too-low regulation means charging current falls toward zero or reverses, so the battery supplies the loads and discharges over time.';
    case 'alternator_overcharging':
      return 'If voltage regulation fails high, the charging source drives excessive voltage and current into the battery and loads. Real vehicles risk battery gassing, overheating and bulb/electronics damage.';
    case 'charging_voltage_drop':
      return 'Charging current flows from alternator B+ to the battery. Extra resistance in that path gives V_drop = I_charge × R_extra: alternator voltage can look normal while battery voltage and charging current are too low.';
    case 'ignition_switch_fault':
      return 'The ignition switch routes battery voltage to ACC, RUN and START contacts. High contact resistance or an open contact removes power or control voltage from the selected circuits even though battery voltage is present at the switch feed.';
    default:
      return 'Automotive circuits require a source, a protected path and a return path. Measure voltage under load and resistance with the circuit de-energized to localize the fault.';
  }
}

function targetWire(
  config: VehicleElectricalConfiguration,
  fault: FaultInstance,
): VehicleElectricalConfiguration['wires'][number] | undefined {
  if (fault.targetWireId) return config.wires.find((wire) => wire.id === fault.targetWireId);
  if (fault.targetConnectorId) {
    return config.wires.find((wire) => wire.connectorIds.includes(fault.targetConnectorId!));
  }
  if (fault.type === 'poor_ground') {
    return config.wires.find((wire) => wire.role === 'ground_strap');
  }
  if (fault.type === 'charging_voltage_drop') {
    return config.wires.find((wire) => wire.role === 'alternator_charge');
  }
  return undefined;
}

function nextTestFor(
  config: VehicleElectricalConfiguration,
  solution: CircuitSolution,
  fault: FaultInstance,
): string {
  const wire = targetWire(config, fault);
  switch (fault.type) {
    case 'open_circuit': {
      if (!wire) return 'Key OFF: check continuity along the suspect branch to find the break (expect OL).';
      return `Key OFF: isolate both ends if possible and measure continuity/resistance from ${wire.fromNodeId} → ${wire.toNodeId}. Expected finding: OL / no beep. Also measure voltage drop under load to confirm no current flows.`;
    }
    case 'short_to_ground': {
      const node = fault.targetNodeId ?? 'MAIN_FUSE_OUT';
      return `Key OFF: measure resistance from ${node} → CHASSIS_GND; an abnormal low value confirms the short. With the key ON, measure DC voltage at ${node} to CHASSIS_GND (expect near 0 V if the protection device is open, or collapse while the short persists).`;
    }
    case 'short_between_nodes': {
      return `Key OFF: measure resistance from ${fault.targetNodeId ?? 'MAIN_FUSE_OUT'} → ${fault.targetNodeBId ?? 'CHASSIS_GND'} (expect abnormally low). Then check that both nodes should be electrically separate with the fault repaired.`;
    }
    case 'high_resistance':
    case 'loose_connection':
    case 'corroded_terminal': {
      if (!wire) return 'With the circuit loaded, measure voltage drop across the suspect cable/connector; compare with the healthy reference.';
      return `With the circuit loaded (${solution.keyState}), measure voltage drop from ${wire.fromNodeId} (red) → ${wire.toNodeId} (black) and compare with the healthy reference. Key OFF continuity/resistance can confirm an elevated cable/terminal resistance once isolated.`;
    }
    case 'poor_ground': {
      const fromNode = wire?.fromNodeId ?? 'ENGINE_GND';
      const toNode = wire?.toNodeId ?? 'BAT_NEG';
      return `Crank or run the engine under load; measure ground-side voltage drop from ${fromNode} (red) → ${toNode} (black). Expected finding: excessive drop (>0.25 V educational limit in this model). Key OFF resistance across the ground strap should also be elevated or open.`;
    }
    case 'blown_fuse': {
      const fuse = config.fuses.find(
        (item) => item.componentId === fault.targetComponentId || item.id === fault.targetComponentId,
      );
      if (!fuse) return 'Key OFF: check continuity across the suspect fuse/link (expect OL if open).';
      return `Key OFF: measure continuity/resistance across ${fuse.fromNodeId} (red) → ${fuse.toNodeId} (black) — expected finding for an open fuse is OL/no beep. Also measure DC voltage on the supply side versus the load side with the circuit energized. Repair the cause of the overcurrent before replacing the fuse.`;
    }
    case 'failed_starter_relay': {
      return `Key at START/CRANK: measure DC voltage at STARTER_B (red) → ENGINE_GND (black). Expected finding: near 0 V even though the relay coil clicks / IGN_START has voltage. Also test relay contact continuity with the relay removed and commanded.`;
    }
    case 'starter_motor_fault': {
      return `Key at START/CRANK: measure DC voltage from STARTER_B (red) → ENGINE_GND (black) and compare starter current with the healthy reference (${solution.starter.currentA.toFixed(1)} A currently). Expected: relay output present, but motor current/voltage abnormal for the failure mode.`;
    }
    case 'weak_battery': {
      return `Key OFF: measure DC voltage BAT_POS (red) → BAT_NEG (black) for resting voltage. Then key at START/CRANK and repeat to observe sag: expected below the healthy reference (${solution.battery.voltageV.toFixed(2)} V currently).`;
    }
    case 'alternator_undercharging':
    case 'alternator_overcharging': {
      return `Engine running: measure DC voltage BAT_POS (red) → BAT_NEG (black), and ALT_B_PLUS (red) → ENGINE_GND (black). Expected: ${fault.type === 'alternator_undercharging' ? 'charging voltage below the healthy regulated range' : 'charging voltage above the healthy regulated range'} (${solution.alternator.outputVoltageV.toFixed(2)} V alternator output currently).`;
    }
    case 'charging_voltage_drop': {
      return `Engine running: measure voltage drop from ALT_B_PLUS (red) → BAT_POS (black) while charging. Expected finding: excessive drop between alternator output and battery positive. Key OFF resistance across the charging cable/link can confirm the high-resistance section.`;
    }
    case 'ignition_switch_fault': {
      const activeNode =
        solution.keyState === 'acc' ? 'IGN_ACC' : solution.keyState === 'crank' ? 'IGN_START' : 'IGN_RUN';
      return `Key in the selected position: measure DC voltage from ${activeNode} (red) → CHASSIS_GND (black); expected finding is near 0 V or low voltage despite battery voltage at MAIN_FUSE_OUT. Key OFF continuity across the switch contacts can confirm high resistance/open.`;
    }
    default:
      return 'Use a systematic test sequence: supply voltage under load, voltage drop along the path, then isolated resistance/continuity with the key OFF.';
  }
}

function healthyReferenceText(config: VehicleElectricalConfiguration, solution: CircuitSolution): string {
  const baseline = solveElectricalCircuit(config, { keyState: solution.keyState, faults: [] });
  const parts = [
    `battery ${baseline.battery.voltageV.toFixed(2)} V (${baseline.battery.dischargeCurrentA.toFixed(1)} A supply)`,
    `starter ${baseline.starter.currentA.toFixed(1)} A at ${baseline.starter.motorVoltageV.toFixed(2)} V`,
    `alternator ${baseline.alternator.outputVoltageV.toFixed(2)} V / ${baseline.alternator.outputCurrentA.toFixed(1)} A (${baseline.alternator.state})`,
    `ground drop ${baseline.ground.dropV.toFixed(3)} V`,
  ];
  if (baseline.triggeredAutoBlownFuseIds.length > 0) {
    parts.push(`note: healthy pass also opened ${baseline.triggeredAutoBlownFuseIds.join(', ')}`);
  }
  return `${parts.join('; ')}.`;
}

function dynamicSymptoms(solution: CircuitSolution): string[] {
  const symptoms = [
    `Simulated battery: ${solution.battery.voltageV.toFixed(2)} V, ${solution.battery.dischargeCurrentA >= 0 ? 'supplying' : 'receiving'} ${Math.abs(solution.battery.dischargeCurrentA).toFixed(1)} A (${solution.battery.state}).`,
    `Simulated starter: ${solution.starter.currentA.toFixed(1)} A, motor voltage ${solution.starter.motorVoltageV.toFixed(2)} V${solution.starter.outcome ? `, outcome: ${solution.starter.outcome.outcome}` : ''}.`,
    `Simulated charging: alternator ${solution.alternator.outputVoltageV.toFixed(2)} V / ${solution.alternator.outputCurrentA.toFixed(1)} A (${solution.alternator.state}).`,
  ];
  const blown = Object.values(solution.fuseStates).filter((fuse) => fuse.blown);
  if (blown.length > 0) {
    symptoms.push(`Open protection: ${blown.map((fuse) => fuse.label).join(', ')}.`);
  }
  const faultedWires = Object.values(solution.wireStates).filter((wire) => wire.faulted);
  if (faultedWires.length > 0) {
    symptoms.push(
      `Faulted wire(s): ${faultedWires
        .map(
          (wire) =>
            `${wire.label} (${wire.open ? 'open' : `${wire.resistanceOhm.toFixed(3)} Ω`})`,
        )
        .join(', ')}.`,
    );
  }
  return symptoms;
}

function buildEnglishExplanation(
  config: VehicleElectricalConfiguration,
  solution: CircuitSolution,
  fault: FaultInstance | null,
  allFaults: FaultInstance[],
): DiagnosticExplanation {
  const healthyReference = healthyReferenceText(config, solution);

  if (!fault) {
    const circular =
      solution.battery.dischargeCurrentA < 0.05 && solution.battery.dischargeCurrentA > -0.05
        ? 'resting'
        : solution.battery.dischargeCurrentA > 0.05
          ? 'supplying current'
          : 'receiving charge';
    return {
      source: 'EDUCATIONAL_SIMULATION',
      faultInstanceId: null,
      sections: {
        whatHappened: `No active fault is injected in this simulation. Current state: ${solution.keyState}. The battery is ${circular}, the starter draws ${solution.starter.currentA.toFixed(1)} A${solution.starter.outcome ? ` (crank outcome: ${solution.starter.outcome.outcome})` : ''}, and the alternator is ${solution.alternator.state} at ${solution.alternator.outputVoltageV.toFixed(2)} V.`,
        affectedCircuit: `${config.displayName}: ${config.circuitName}.`,
        affectedComponent: 'None — circuit is in the healthy simulation state for the selected key position.',
        whyItHappened: 'All modelled switches, fuses, relays, cables and ground paths are intact and the key state is being applied normally.',
        electricalPrinciple:
          solution.keyState === 'running'
            ? 'While running, the alternator supplies the loads and charges the battery; the battery acceptance resistance limits charge current in this teaching model.'
            : solution.keyState === 'crank'
              ? 'During cranking, the ignition START contact energizes the relay coil; the relay contact connects battery B+ to the starter motor, producing a large current and normal battery voltage sag.'
              : solution.keyState === 'off'
                ? 'With the key OFF, the ignition switch isolates the ACC/RUN/START loads, leaving the battery near its open-circuit voltage.'
                : 'In ACC/RUN the ignition switch supplies the selected loads from the main fuse; current is small compared with cranking.',
        symptoms: dynamicSymptoms(solution),
        nextTest:
          'Use the test controls to measure battery voltage, switched ignition voltages and ground-side drop; compare with the healthy reference shown in the measurement explanation.',
        expectedMeasurement: `Healthy reference for key state "${solution.keyState}": ${healthyReference}`,
        appropriateRepair: 'No repair is required. Use this state as a baseline before fault injection or while verifying a repair.',
        verification: 'A repaired circuit should match this healthy reference within educational tolerances and have no active faults or open protection devices.',
      },
      hints: [
        'No fault is active in this simulation. Confirm the key state and baseline battery voltage first.',
        'Compare your measured values with the healthy reference in the expected-measurement section.',
        'If this state follows a repair, verify that the fault list is empty and no fuse remains open.',
      ],
      lang: 'en',
    };
  }

  const entry = FAULT_CATALOG[fault.type];
  const repairAction = repairActionForFault(fault.type);
  const extraFaultNote =
    allFaults.length > 1
      ? ` There are ${allFaults.length} active faults in this scenario; isolate them one at a time.`
      : '';
  const targetDescription = describeFault(fault, config);
  const dynamic = dynamicSymptoms(solution);

  return {
    source: 'EDUCATIONAL_SIMULATION',
    faultInstanceId: fault.instanceId,
    sections: {
      whatHappened: `${entry.label} is active in this simulated ${config.displayName}. ${targetDescription}. With the key at ${solution.keyState}, battery voltage is ${solution.battery.voltageV.toFixed(2)} V, starter current is ${solution.starter.currentA.toFixed(1)} A${solution.starter.outcome ? ` (${solution.starter.outcome.explanation})` : ''}, alternator output is ${solution.alternator.outputVoltageV.toFixed(2)} V (${solution.alternator.state}) and ground-side drop is ${solution.ground.dropV.toFixed(3)} V.${extraFaultNote}`,
      affectedCircuit: `${config.displayName}: ${config.circuitName}. All wiring and component IDs are shared with the schematic, connector and 3D scene mapping.`,
      affectedComponent: `${targetDescription} (${entry.defaultSeverity} severity in this scenario).`,
      whyItHappened: `${entry.description} In this educational model the fault is injected explicitly by the operator and applied deterministically to the shared circuit solver; it is not a prediction about a real vehicle.`,
      electricalPrinciple: principleFor(fault.type),
      symptoms: [...entry.symptoms, ...dynamic].slice(0, 7),
      nextTest: nextTestFor(config, solution, fault),
      expectedMeasurement: `${entry.expectedMeasurementNotes.join(' ')} Healthy reference for key state "${solution.keyState}": ${healthyReference}`,
      appropriateRepair: `${repairActionLabel(repairAction)}: ${entry.repairInstructions}${allFaults.length > 1 ? ' Repair other active faults as well.' : ''}`,
      verification: `${entry.verificationCriteria.join(' ')} In this simulation, re-run the same key state after the repair and confirm the battery/starter/alternator values are back within educational tolerance of the healthy reference.`,
    },
    hints: [
      `Start with the symptom and circuit area. Compare the measured ${solution.keyState} battery, starter and charging values with the healthy reference, then prove the fault with a loaded voltage-drop or off-state continuity/resistance test.`,
      `Isolate the circuit under the right condition, then measure: ${nextTestFor(config, solution, fault)}`,
      `The simulated fault is "${entry.label}" on ${targetDescription.replace(/^[^:]+:\s*/, '')}. Appropriate repair: ${repairActionLabel(repairAction)}. After repair, re-run the scenario and verify the healthy reference values.`,
    ],
    lang: 'en',
  };
}

function buildAmharicSummary(
  config: VehicleElectricalConfiguration,
  solution: CircuitSolution,
  fault: FaultInstance | null,
  english: DiagnosticExplanation,
): DiagnosticExplanation {
  if (!fault) {
    return {
      source: 'EDUCATIONAL_SIMULATION',
      faultInstanceId: null,
      sections: {
        whatHappened: `በዚህ ማስመሰያ ውስጥ ንቁ ብልሽት የለም። የቁልፍ ሁኔታ፦ ${solution.keyState}። የባትሪ ቮልቴጅ ${solution.battery.voltageV.toFixed(2)} V፣ የማስነሻ ጅረት ${solution.starter.currentA.toFixed(1)} A፣ የአልተርኔተር ውጤት ${solution.alternator.outputVoltageV.toFixed(2)} V።`,
        affectedCircuit: `${config.displayName}: ${config.circuitName}`,
        affectedComponent: 'ምንም ብልሽት አልተጨመረም።',
        whyItHappened: 'ሁሉም የወረዳ ክፍሎች በጤናማ ሁኔታ ላይ ናቸው።',
        electricalPrinciple:
          'የባትሪ፣ ማስነሻ፣ ቻርጅ እና መሬት መንገዶች በተለመደ ሁኔታ ይሰራሉ። ይህ የትምህርት ማስመሰያ ብቻ ነው።',
        symptoms: english.sections.symptoms,
        nextTest: english.sections.nextTest,
        expectedMeasurement: english.sections.expectedMeasurement,
        appropriateRepair: 'ጥገና አያስፈልግም። እንደ መነሻ ማጣቀሻ ይጠቀሙበት።',
        verification: english.sections.verification,
      },
      hints: english.hints,
      lang: 'am',
    };
  }
  const entry = FAULT_CATALOG[fault.type];
  const repair = repairActionForFault(fault.type);
  return {
    source: 'EDUCATIONAL_SIMULATION',
    faultInstanceId: fault.instanceId,
    sections: {
      whatHappened: `${entry.labelAm} (${entry.label}) በማስመሰያው ውስጥ ንቁ ነው። ባትሪ ${solution.battery.voltageV.toFixed(2)} V፣ ማስነሻ ${solution.starter.currentA.toFixed(1)} A፣ አልተርኔተር ${solution.alternator.outputVoltageV.toFixed(2)} V።`,
      affectedCircuit: `${config.displayName}: ${config.circuitName}`,
      affectedComponent: describeFault(fault, config),
      whyItHappened: entry.labelAm + '፦ ' + entry.description,
      electricalPrinciple: entry.description,
      symptoms: english.sections.symptoms,
      nextTest: english.sections.nextTest,
      expectedMeasurement: english.sections.expectedMeasurement,
      appropriateRepair: `${repairActionLabel(repair)}: ${entry.repairInstructions}`,
      verification: entry.verificationCriteria.join(' '),
    },
    hints: english.hints,
    lang: 'am',
  };
}

/**
 * Deterministic explanation generator for the active fault (or healthy state).
 * It uses actual solver output for every numeric value and never invents a
 * measurement or calls an external AI service.
 */
export function buildDiagnosticExplanation(
  config: VehicleElectricalConfiguration,
  solution: CircuitSolution,
  faults: FaultInstance[],
  lang: 'en' | 'am' = 'en',
): DiagnosticExplanation {
  const active = faults.filter((fault) => solution.activeFaultInstanceIds.includes(fault.instanceId));
  const primary = active[0] ?? faults[0] ?? null;
  const english = buildEnglishExplanation(config, solution, primary, active.length > 0 ? active : faults);
  if (lang === 'am') return buildAmharicSummary(config, solution, primary, english);
  return english;
}

export const EXPLANATION_SECTION_LABELS = [
  ['whatHappened', 'What happened'],
  ['affectedCircuit', 'Affected circuit'],
  ['affectedComponent', 'Affected component'],
  ['whyItHappened', 'Why it happened'],
  ['electricalPrinciple', 'Electrical principle'],
  ['symptoms', 'Symptoms'],
  ['nextTest', 'Next test'],
  ['expectedMeasurement', 'Expected measurement'],
  ['appropriateRepair', 'Appropriate repair'],
  ['verification', 'Verification'],
] as const;
