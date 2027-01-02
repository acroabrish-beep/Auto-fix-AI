import type {
  CircuitSolution,
  MeasurementMode,
  MeasurementRequest,
  MeasurementResult,
  VehicleElectricalConfiguration,
} from './types';

function formatSigned(value: number, digits = 2): string {
  const rounded = Math.abs(value) < 0.005 ? 0 : value;
  return `${rounded >= 0 ? '' : '-'}${Math.abs(rounded).toFixed(digits)}`;
}

function nodeLabel(config: VehicleElectricalConfiguration, nodeId: string): string {
  return config.nodes.find((node) => node.id === nodeId)?.label ?? nodeId;
}

function solveLinear(matrix: number[][], rhs: number[]): { x: number[]; converged: boolean } {
  const n = rhs.length;
  const a = matrix.map((row) => [...row]);
  const b = [...rhs];
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let pivotAbs = Math.abs(a[col][col]);
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(a[row][col]) > pivotAbs) {
        pivotAbs = Math.abs(a[row][col]);
        pivotRow = row;
      }
    }
    if (pivotAbs < 1e-18) return { x: new Array(n).fill(0), converged: false };
    if (pivotRow !== col) {
      [a[col], a[pivotRow]] = [a[pivotRow], a[col]];
      [b[col], b[pivotRow]] = [b[pivotRow], b[col]];
    }
    for (let row = col + 1; row < n; row++) {
      const factor = a[row][col] / a[col][col];
      if (factor === 0) continue;
      for (let j = col; j < n; j++) a[row][j] -= factor * a[col][j];
      b[row] -= factor * b[col];
    }
  }
  const x = new Array(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    let sum = b[row];
    for (let col = row + 1; col < n; col++) sum -= a[row][col] * x[col];
    if (Math.abs(a[row][row]) < 1e-18) return { x, converged: false };
    x[row] = sum / a[row][row];
  }
  return {
    x: x.every((value) => Number.isFinite(value)) ? x : new Array(n).fill(0),
    converged: x.every((value) => Number.isFinite(value)),
  };
}

/**
 * Effective resistance between two nodes in the de-energized network
 * represented by the solution's passive elements. Energized voltage sources
 * are replaced by their internal resistance (with no EMF), matching the
 * standard "de-energized circuit" ohmmeter approximation used for teaching.
 */
export function equivalentResistance(
  config: VehicleElectricalConfiguration,
  solution: CircuitSolution,
  redNodeId: string,
  blackNodeId: string,
): number {
  if (redNodeId === blackNodeId) return 0;
  const referenceNode = blackNodeId;
  const unknownNodes = config.nodes.filter((node) => node.id !== referenceNode);
  const indexByNode = new Map<string, number>();
  unknownNodes.forEach((node, index) => indexByNode.set(node.id, index));
  const size = unknownNodes.length;
  const matrix: number[][] = Array.from({ length: size }, () => new Array(size).fill(0));

  const idx = (nodeId: string): number => {
    if (nodeId === referenceNode) return -1;
    return indexByNode.get(nodeId) ?? -1;
  };

  const stamp = (from: string, to: string, resistanceOhm: number): void => {
    if (!Number.isFinite(resistanceOhm) || resistanceOhm <= 0) return;
    const g = 1 / resistanceOhm;
    const i = idx(from);
    const j = idx(to);
    if (i >= 0) matrix[i][i] += g;
    if (j >= 0) matrix[j][j] += g;
    if (i >= 0 && j >= 0) {
      matrix[i][j] -= g;
      matrix[j][i] -= g;
    }
  };

  for (let i = 0; i < size; i++) matrix[i][i] += 1e-12;

  for (const element of solution.elements) {
    if (element.open) continue;
    if (element.resistanceOhm === null) continue;
    if (!Number.isFinite(element.resistanceOhm) || element.resistanceOhm <= 0) continue;
    stamp(element.fromNodeId, element.toNodeId, element.resistanceOhm);
  }

  const rhs = new Array(size).fill(0);
  const redIndex = idx(redNodeId);
  if (redIndex < 0) return 0;
  rhs[redIndex] += 1; // inject 1 A from the meter's internal source

  const solved = solveLinear(matrix, rhs);
  if (!solved.converged) return Number.POSITIVE_INFINITY;
  const voltage = solved.x[redIndex] ?? Number.POSITIVE_INFINITY;
  if (!Number.isFinite(voltage) || voltage <= 0) return Number.POSITIVE_INFINITY;
  return voltage;
}

function invalidResult(
  request: MeasurementRequest,
  unit: string,
  explanation: string,
  warning?: string,
): MeasurementResult {
  return {
    source: 'EDUCATIONAL_SIMULATION',
    mode: request.mode,
    redNodeId: request.redNodeId,
    blackNodeId: request.blackNodeId,
    valid: false,
    valueText: '---',
    numericValue: null,
    unit,
    status: 'invalid',
    explanation,
    warning,
    simulated: true,
  };
}

/**
 * Evaluate a simulated multimeter reading at two circuit nodes.
 * Readings are deterministic outputs of the shared solver; they are never
 * random noise and never represent a real measurement.
 */
export function measureElectricalCircuit(
  config: VehicleElectricalConfiguration,
  solution: CircuitSolution,
  request: MeasurementRequest,
): MeasurementResult {
  const redNode = config.registries.nodes.get(request.redNodeId);
  const blackNode = config.registries.nodes.get(request.blackNodeId);

  if (!redNode || !blackNode) {
    const missing = !redNode ? request.redNodeId : request.blackNodeId;
    return invalidResult(
      request,
      request.mode === 'resistance' || request.mode === 'continuity' ? 'Ω' : 'V',
      `Probe placement error: test point ${missing} does not exist in this circuit.`,
    );
  }

  const redV = solution.nodeVoltages[request.redNodeId] ?? 0;
  const blackV = solution.nodeVoltages[request.blackNodeId] ?? 0;
  const redLabel = nodeLabel(config, request.redNodeId);
  const blackLabel = nodeLabel(config, request.blackNodeId);

  switch (request.mode) {
    case 'dc_voltage': {
      const value = redV - blackV;
      if (request.redNodeId === request.blackNodeId) {
        return {
          source: 'EDUCATIONAL_SIMULATION',
          mode: request.mode,
          redNodeId: request.redNodeId,
          blackNodeId: request.blackNodeId,
          valid: true,
          valueText: '0.00 V',
          numericValue: 0,
          unit: 'V',
          status: 'normal',
          explanation: `Red and black probes are on the same test point (${redLabel}); the potential difference is 0 V.`,
          simulated: true,
        };
      }
      const reversed = value < -0.005;
      let warning: string | undefined;
      if (value > 15.6) warning = 'Reading is above the educational 12 V charging range; check for overcharging.';
      else if (reversed) warning = 'Negative reading: red and black probes are reversed relative to the measured polarity.';
      return {
        source: 'EDUCATIONAL_SIMULATION',
        mode: request.mode,
        redNodeId: request.redNodeId,
        blackNodeId: request.blackNodeId,
        valid: true,
        valueText: `${formatSigned(value)} V`,
        numericValue: value,
        unit: 'V',
        status: value > 15.6 ? 'high' : reversed ? 'low' : 'normal',
        explanation: `Red probe at ${redLabel} (${formatSigned(redV)} V), black probe at ${blackLabel} (${formatSigned(blackV)} V). Simulated DC voltage = ${formatSigned(value)} V. Key state: ${solution.keyState}.`,
        warning,
        simulated: true,
      };
    }

    case 'voltage_drop': {
      if (solution.keyState === 'off') {
        return invalidResult(
          request,
          'V',
          'Voltage-drop testing needs the circuit energized and current flowing. With the key OFF there is no load current in this model.',
          'Turn the key to the specified operating state (for example RUN or crank) before performing a voltage-drop test.',
        );
      }
      const drop = redV - blackV;
      const absDrop = Math.abs(drop);
      const limit = solution.keyState === 'crank' ? 0.5 : 0.3;
      const high = absDrop > limit;
      return {
        source: 'EDUCATIONAL_SIMULATION',
        mode: request.mode,
        redNodeId: request.redNodeId,
        blackNodeId: request.blackNodeId,
        valid: true,
        valueText: `${formatSigned(drop)} V`,
        numericValue: drop,
        unit: 'V',
        status: high ? 'high' : 'normal',
        explanation: `Simulated voltage drop from ${redLabel} to ${blackLabel} is ${formatSigned(drop)} V while ${solution.keyState}. Educational limit for this test: ${limit.toFixed(1)} V.`,
        warning: high
          ? 'Voltage drop is above the educational limit. Check cables, connectors, fuse holders and ground connections on that path.'
          : undefined,
        simulated: true,
      };
    }

    case 'ground_test': {
      if (solution.keyState === 'off') {
        return invalidResult(
          request,
          'V',
          'Ground-side voltage drop must be measured while the circuit is loaded. No current flows with the key OFF.',
          'Select crank or running (or another loaded state) and measure from the ground point to battery negative.',
        );
      }
      const drop = redV - blackV;
      const absDrop = Math.abs(drop);
      const limit = 0.25;
      const high = absDrop > limit;
      return {
        source: 'EDUCATIONAL_SIMULATION',
        mode: request.mode,
        redNodeId: request.redNodeId,
        blackNodeId: request.blackNodeId,
        valid: true,
        valueText: `${formatSigned(drop)} V`,
        numericValue: drop,
        unit: 'V',
        status: high ? 'high' : 'normal',
        explanation: `Simulated ground-side voltage drop from ${redLabel} to ${blackLabel} is ${formatSigned(drop)} V at ${Math.abs(solution.ground.currentA).toFixed(1)} A ground return current. Educational limit: ${limit.toFixed(2)} V.`,
        warning: high
          ? 'Ground-side drop is excessive. Inspect the engine ground strap, battery negative cable and chassis ground points.'
          : undefined,
        simulated: true,
      };
    }

    case 'resistance':
    case 'continuity': {
      const unit = 'Ω';
      if (solution.keyState !== 'off') {
        return invalidResult(
          request,
          unit,
          'Resistance and continuity measurements are only valid with the circuit de-energized (key OFF).',
          'Turn the ignition OFF before measuring resistance/continuity. In a real vehicle, isolate the component from the battery before using an ohmmeter.',
        );
      }
      if (request.redNodeId === request.blackNodeId) {
        if (request.mode === 'continuity') {
          return {
            source: 'EDUCATIONAL_SIMULATION',
            mode: request.mode,
            redNodeId: request.redNodeId,
            blackNodeId: request.blackNodeId,
            valid: true,
            valueText: '0.00 Ω — beep',
            numericValue: 0,
            unit,
            status: 'continuity',
            explanation: 'Both probes are on the same point; the meter sees a direct connection and beeps.',
            simulated: true,
          };
        }
        return {
          source: 'EDUCATIONAL_SIMULATION',
          mode: request.mode,
          redNodeId: request.redNodeId,
          blackNodeId: request.blackNodeId,
          valid: true,
          valueText: '0.00 Ω',
          numericValue: 0,
          unit,
          status: 'normal',
          explanation: 'Both probes are on the same point; resistance is 0 Ω.',
          simulated: true,
        };
      }

      const resistance = equivalentResistance(
        config,
        solution,
        request.redNodeId,
        request.blackNodeId,
      );
      // Power-circuit continuity tests treat multi-kilohm paths (for example
      // through an inactive alternator winding) as over-range/open.
      const open = !Number.isFinite(resistance) || resistance >= 2000;
      const acrossBattery =
        (request.redNodeId === 'BAT_POS' && request.blackNodeId === 'BAT_NEG') ||
        (request.redNodeId === 'BAT_NEG' && request.blackNodeId === 'BAT_POS');
      const batteryWarning = acrossBattery
        ? 'A real ohmmeter must never be connected across a live battery. This simulated reading only reflects the battery internal resistance in the de-energized model.'
        : undefined;

      if (request.mode === 'continuity') {
        if (open) {
          return {
            source: 'EDUCATIONAL_SIMULATION',
            mode: request.mode,
            redNodeId: request.redNodeId,
            blackNodeId: request.blackNodeId,
            valid: true,
            valueText: 'OL — no beep',
            numericValue: null,
            unit,
            status: 'no_continuity',
            explanation: `No continuous path between ${redLabel} and ${blackLabel} in the de-energized network. The simulated meter does not beep (open circuit).`,
            warning: batteryWarning ?? 'An open circuit was detected on this path.',
            simulated: true,
          };
        }
        const beep = resistance <= 2;
        return {
          source: 'EDUCATIONAL_SIMULATION',
          mode: request.mode,
          redNodeId: request.redNodeId,
          blackNodeId: request.blackNodeId,
          valid: true,
          valueText: `${resistance < 10 ? resistance.toFixed(3) : resistance.toFixed(2)} Ω — ${beep ? 'beep' : 'no beep'}`,
          numericValue: resistance,
          unit,
          status: beep ? 'continuity' : 'no_continuity',
          explanation: beep
            ? `Continuity detected between ${redLabel} and ${blackLabel}; simulated resistance is ${resistance.toFixed(3)} Ω (beep threshold ≤ 2 Ω).`
            : `A resistive path exists between ${redLabel} and ${blackLabel} (${resistance.toFixed(2)} Ω), above the 2 Ω continuity beep threshold.`,
          warning: batteryWarning,
          simulated: true,
        };
      }

      if (open) {
        return {
          source: 'EDUCATIONAL_SIMULATION',
          mode: request.mode,
          redNodeId: request.redNodeId,
          blackNodeId: request.blackNodeId,
          valid: true,
          valueText: 'OL',
          numericValue: null,
          unit,
          status: 'open',
          explanation: `Open circuit between ${redLabel} and ${blackLabel}: no finite path in the de-energized network (over-range / OL).`,
          warning: batteryWarning ?? 'High/over-range resistance indicates an open connection on this path.',
          simulated: true,
        };
      }

      return {
        source: 'EDUCATIONAL_SIMULATION',
        mode: request.mode,
        redNodeId: request.redNodeId,
        blackNodeId: request.blackNodeId,
        valid: true,
        valueText: `${resistance < 10 ? resistance.toFixed(3) : resistance.toFixed(2)} Ω`,
        numericValue: resistance,
        unit,
        status: resistance < 0.05 ? 'low' : 'normal',
        explanation: `Simulated equivalent resistance between ${redLabel} and ${blackLabel} with the key OFF is ${resistance.toFixed(3)} Ω. This includes every parallel path present in the connected network.`,
        warning: batteryWarning,
        simulated: true,
      };
    }

    default: {
      return invalidResult(
        request,
        'V',
        `Unsupported measurement mode: ${String(request.mode)}`,
      );
    }
  }
}

export function measurementModeLabel(mode: MeasurementMode): string {
  switch (mode) {
    case 'dc_voltage':
      return 'DC voltage';
    case 'resistance':
      return 'Resistance';
    case 'continuity':
      return 'Continuity';
    case 'voltage_drop':
      return 'Voltage drop';
    case 'ground_test':
      return 'Ground-side drop';
    default:
      return mode;
  }
}
