import type { CorollaComponentRecord, CorollaSourceRef } from './corollaData';
import { COROLLA_SENSOR_DETAILS } from './corollaSensors';
import { COROLLA_HARNESS_BRANCHES, COROLLA_HARNESS_CONNECTORS } from './corollaHarness';

const ENGINE_REF: CorollaSourceRef = {
  manualId: 'EWD533U',
  pdfFilename: '58 engine control.pdf',
  printedPage: '58–60',
};
const START_REF: CorollaSourceRef = {
  manualId: 'EWD533U',
  pdfFilename: '52 starting and ignition.pdf',
  printedPage: '52–55',
};
const CHARGE_REF: CorollaSourceRef = {
  manualId: 'EWD533U',
  pdfFilename: '56 charging.pdf',
  printedPage: '56–57',
};
const RELAY_REF: CorollaSourceRef = {
  manualId: 'EWD533U',
  pdfFilename: '20 relay locations.pdf',
  printedPage: '20',
};
const TRANSMISSION_REF: CorollaSourceRef = {
  manualId: 'EWD533U',
  pdfFilename: '142 electronically controlled transmisson.pdf',
  printedPage: '142–147',
};
const GEOMETRY_REF: CorollaSourceRef = {
  manualId: 'Educational',
  pdfFilename: 'Procedural Three.js Mesh',
  printedPage: 'N/A',
};

function circuitRefs(circuits: readonly string[]): CorollaSourceRef[] {
  const refs: CorollaSourceRef[] = [];
  if (circuits.includes('circuit_58')) refs.push(ENGINE_REF);
  if (circuits.includes('circuit_52')) refs.push(START_REF);
  if (circuits.includes('circuit_56')) refs.push(CHARGE_REF);
  if (circuits.includes('circuit_142')) refs.push(TRANSMISSION_REF);
  if (circuits.includes('circuit_52') || circuits.includes('circuit_56')) refs.push(RELAY_REF);
  refs.push(GEOMETRY_REF);
  return refs;
}

const SENSOR_AMHARIC: Record<string, string> = {
  cor_sensor_ckp: 'የክራንክሻፍት አቀማመጥ ሴንሰር (CKP)',
  cor_sensor_cmp: 'የካምሻፍት አቀማመጥ ሴንሰር (CMP)',
  cor_sensor_ect: 'የሞተር ማቀዝቀዣ ሙቀት ሴንሰር (ECT)',
  cor_sensor_maf: 'የአየር ብዛት መፍሰሻ ሴንሰር (MAF)',
  cor_sensor_tps: 'የትሮትል አቀማመጥ ሴንሰር (TPS)',
  cor_sensor_knock: 'የኖክ ሴንሰር',
  cor_sensor_o2_up: 'የፊት ሙቀት-ኦክሲጅን ሴንሰር (B1S1)',
  cor_sensor_o2_down: 'የኋላ ሙቀት-ኦክሲጅን ሴንሰር (B1S2)',
};

const sensorComponents: CorollaComponentRecord[] = COROLLA_SENSOR_DETAILS.map((sensor) => ({
  id: sensor.id,
  name: sensor.name,
  nameAm: SENSOR_AMHARIC[sensor.id] ?? `${sensor.name} — ትምህርታዊ`,
  classification: 'Electrical',
  transmission: 'Both',
  gradeGate: 'Base',
  status: 'Educational',
  educationalGeometry: true,
  descriptionEn: `${sensor.functionEn} Location is an approximate educational 3D placement, not OEM CAD. Structured sensor details are available in the component panel.`,
  descriptionAm: `${SENSOR_AMHARIC[sensor.id] ?? sensor.name} — ትምህርታዊ የ3D ቦታ ግምታዊ ነው፤ ዝርዝር መረጃ በክፍሉ አቀራረብ ይታያል።`,
  sceneNodeId: sensor.id,
  sources: [...sensor.sourceRefs],
}));

const injectorComponent: CorollaComponentRecord = {
  id: 'cor_fuel_injectors',
  name: 'Fuel Injectors (4-Cylinder, Educational Positions)',
  nameAm: 'የነዳጅ ኢንጀክተሮች (4-ሲሊንደር ትምህርታዊ)',
  classification: 'Electrical',
  transmission: 'Both',
  gradeGate: 'Base',
  status: 'Educational',
  educationalGeometry: true,
  descriptionEn:
    'Four educational injector markers on the intake side of the 1ZZ-FE cylinder head. Geometry, connector shape, pinout and OEM part details are approximate and not specified.',
  descriptionAm: 'በ1ZZ-FE ሲሊንደር ሄድ የአየር መግቢያ ጎን ላይ ያሉ አራት ትምህርታዊ የነዳጅ ኢንጀክተር ምልክቶች።',
  sceneNodeId: 'cor_fuel_injectors',
  sources: [
    ENGINE_REF,
    { manualId: 'RM1037U', pdfFilename: '11-9 fuel injectors1.pdf', printedPage: '11-9' },
    GEOMETRY_REF,
  ],
};

const branchComponents: CorollaComponentRecord[] = COROLLA_HARNESS_BRANCHES.map((branch) => ({
  id: branch.id,
  name: branch.name,
  nameAm: `${branch.shortName} — ትምህርታዊ የሽቦ ማሰሪያ`,
  classification: 'Electrical',
  transmission: 'Both',
  gradeGate: 'Base',
  status: 'Educational',
  educationalGeometry: true,
  descriptionEn: `${branch.circuitName}. ${branch.purpose} Routing and colors are plausible educational approximations only; no OEM harness geometry, connector pinout or OEM wire colors are claimed.`,
  descriptionAm: `${branch.shortName} — ትምህርታዊ የሽቦ መንገድ ግምት፤ የOEM ሽቦ ቀለም ወይም ፒን አይገለጽም።`,
  sceneNodeId: branch.id,
  sources: circuitRefs(branch.circuits),
}));

const connectorComponents: CorollaComponentRecord[] = COROLLA_HARNESS_CONNECTORS.map((connector) => {
  const branch = COROLLA_HARNESS_BRANCHES.find((item) => item.id === connector.branchId);
  return {
    id: connector.id,
    name: connector.name,
    nameAm: `${connector.shortName} — ትምህርታዊ ማገናኛ`,
    classification: 'Electrical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Educational',
    educationalGeometry: true,
    descriptionEn: `${connector.locationNote} ${branch ? `Associated harness branch: ${branch.shortName}.` : ''}`,
    descriptionAm: `${connector.shortName} — ትምህርታዊ የማገናኛ ምልክት፤ ትክክለኛ የOEM ማገናኛ ቅርጽ ወይም ፒን አይደለም።`,
    sceneNodeId: connector.id,
    sources: circuitRefs(branch?.circuits ?? []),
  };
});

/** Sensor, injector, harness branch and connector records appended to the Corolla catalogue. */
export const COROLLA_EXTRA_COMPONENTS: CorollaComponentRecord[] = [
  ...sensorComponents,
  injectorComponent,
  ...branchComponents,
  ...connectorComponents,
];
