import type { CorollaVehicleConfig } from './corollaData';

export type CorollaCircuitId = 'circuit_52' | 'circuit_56' | 'circuit_58' | 'circuit_142' | 'circuit_154';

export interface CorollaWiringNode {
  code: string;
  labelEn: string;
  labelAm: string;
  role: 'power' | 'switch' | 'relay' | 'ecu' | 'actuator' | 'sensor' | 'ground' | 'harness';
  transmissionGate?: 'C59' | 'A245E';
}

export interface CorollaWiringEdge {
  from: string;
  to: string;
  relationshipEn: string;
  relationshipAm: string;
  transmissionGate?: 'C59' | 'A245E';
}

export interface CorollaCircuitDefinition {
  id: CorollaCircuitId;
  number: '52' | '56' | '58' | '142' | '154';
  titleEn: string;
  titleAm: string;
  manualId: 'EWD533U';
  pdfFilename: string;
  assetPath?: string;
  printedPages: string;
  transmissionGate: 'Both' | 'A245E';
  absGate?: 'equipped';
  coverageNoteEn: string;
  coverageNoteAm: string;
  connectorIds: string[];
  fuseRelayReferences: string[];
  ecuSignalReferences: string[];
  nodes: CorollaWiringNode[];
  edges: CorollaWiringEdge[];
}

export const COROLLA_VERIFIED_CIRCUITS: CorollaCircuitDefinition[] = [
  {
    id: 'circuit_52',
    number: '52',
    titleEn: 'Starting and Ignition',
    titleAm: 'ማስነሻ እና ኢግኒሽን (Starting & Ignition)',
    manualId: 'EWD533U',
    pdfFilename: '52 starting and ignition.pdf',
    assetPath: '/manuals/corolla-2003-2008/EWD533U/52 starting and ignition.pdf',
    printedPages: '52–55',
    transmissionGate: 'Both',
    coverageNoteEn:
      'Verified for 1ZZ-FE. C59 clutch start switch (C8) is verified here; this does not imply full C59-only wiring coverage.',
    coverageNoteAm:
      'ለ 1ZZ-FE የተረጋገጠ። የ C59 ክላች ስታርት ስዊች (C8) እዚህ ተረጋግጧል፤ ነገር ግን ሙሉ የ C59 ሽቦ ሽፋን አይደለም።',
    connectorIds: ['I10', 'C8', 'A2', 'S2/S3', 'E3/E4', 'I2-I5', 'EC/IE'],
    fuseRelayReferences: ['30A MAIN fuse', '15A AM2 feed', 'ST Relay'],
    ecuSignalReferences: ['E3/E4: IGT1–IGT4 ignition trigger and IGF feedback (source edge)'],
    nodes: [
      { code: 'Battery', labelEn: 'Battery (12V)', labelAm: 'ባትሪ (12V)', role: 'power' },
      { code: 'I10', labelEn: 'Ignition SW (I10)', labelAm: 'ኢግኒሽን ስዊች (I10)', role: 'switch' },
      { code: 'ST Relay', labelEn: 'ST Relay', labelAm: 'ST ሪሌይ', role: 'relay' },
      { code: 'C8', labelEn: 'Clutch Start SW (C8, M/T)', labelAm: 'ክላች ስታርት ስዊች (C8, M/T)', role: 'switch', transmissionGate: 'C59' },
      { code: 'A2', labelEn: 'Park/Neutral Position SW (A2, A/T)', labelAm: 'ፓርክ/ኒውትራል ስዊች (A2, A/T)', role: 'switch', transmissionGate: 'A245E' },
      { code: 'S2/S3', labelEn: 'Starter (S2/S3)', labelAm: 'ስታርተር (S2/S3)', role: 'actuator' },
      { code: 'E3/E4', labelEn: 'ECM (E3/E4)', labelAm: 'ECM (E3/E4)', role: 'ecu' },
      { code: 'I2-I5', labelEn: 'Ignition Coils 1–4 (I2–I5)', labelAm: 'ኢግኒሽን ኮይል 1–4 (I2–I5)', role: 'actuator' },
      { code: 'EC/IE', labelEn: 'Grounds EC & IE', labelAm: 'ግራውንድ EC እና IE', role: 'ground' },
    ],
    edges: [
      { from: 'Battery', to: 'I10', relationshipEn: '30A MAIN / 15A AM2 feed', relationshipAm: '30A MAIN / 15A AM2 ኃይል' },
      { from: 'I10', to: 'C8', relationshipEn: 'ST2 crank signal (C59 M/T)', relationshipAm: 'ST2 የማስነሻ ምልክት (C59 M/T)', transmissionGate: 'C59' },
      { from: 'I10', to: 'A2', relationshipEn: 'ST2 crank signal (A245E A/T)', relationshipAm: 'ST2 የማስነሻ ምልክት (A245E A/T)', transmissionGate: 'A245E' },
      { from: 'ST Relay', to: 'S2/S3', relationshipEn: 'Energizes starter solenoid', relationshipAm: 'ስታርተር ሶሌኖይድን ያነሳሳል' },
      { from: 'E3/E4', to: 'I2-I5', relationshipEn: 'IGT1–IGT4 ignition trigger & IGF feedback', relationshipAm: 'IGT1–IGT4 የኢግኒሽን ምልክት' },
    ],
  },
  {
    id: 'circuit_56',
    number: '56',
    titleEn: 'Charging',
    titleAm: 'ቻርጂንግ ሲስተም (Charging)',
    manualId: 'EWD533U',
    pdfFilename: '56 charging.pdf',
    assetPath: '/manuals/corolla-2003-2008/EWD533U/56 charging.pdf',
    printedPages: '56–57',
    transmissionGate: 'Both',
    coverageNoteEn: 'Verified charging path from Generator G1(A)/G2(B) to Battery and Combination Meter (C9).',
    coverageNoteAm: 'ከጀነሬተር G1(A)/G2(B) ወደ ባትሪ እና ኮምቢኔሽን ሜትር (C9) የተረጋገጠ መስመር።',
    connectorIds: ['G1/G2', 'C9', 'Battery'],
    fuseRelayReferences: ['100A ALT fusible link'],
    ecuSignalReferences: ['C9 combination meter: charge warning lamp signal (source edge)'],
    nodes: [
      { code: 'G1/G2', labelEn: 'Generator (G1/G2, 960W)', labelAm: 'ጀነሬተር (G1/G2, 960W)', role: 'power' },
      { code: '100A ALT', labelEn: '100A ALT Fusible Link', labelAm: '100A ALT ፊውዝ', role: 'power' },
      { code: 'C9', labelEn: 'Combination Meter (C9 Charge Lamp)', labelAm: 'ኮምቢኔሽን ሜትር (C9)', role: 'ecu' },
      { code: 'Battery', labelEn: 'Battery (12V)', labelAm: 'ባትሪ (12V)', role: 'power' },
    ],
    edges: [
      { from: 'G1/G2', to: '100A ALT', relationshipEn: 'Charging output B+ to battery', relationshipAm: 'B+ የቻርጅ ውጤት ወደ ባትሪ' },
      { from: '100A ALT', to: 'Battery', relationshipEn: 'Charges 12V battery', relationshipAm: '12V ባትሪን ይሞላል' },
      { from: 'G1/G2', to: 'C9', relationshipEn: 'Terminal L charge warning indicator', relationshipAm: 'የቻርጅ ማስጠንቀቂያ መብራት' },
    ],
  },
  {
    id: 'circuit_58',
    number: '58',
    titleEn: 'Engine Control — Sensors and ECM Inputs (Educational Topology Summary)',
    titleAm: 'የሞተር መቆጣጠሪያ — ሴንሰሮች እና ECM ግብዓቶች',
    manualId: 'EWD533U',
    pdfFilename: '58 engine control.pdf',
    assetPath: '/manuals/corolla-2003-2008/EWD533U/58 engine control.pdf',
    printedPages: '58–60',
    transmissionGate: 'Both',
    coverageNoteEn:
      'The bundled EWD533U 58 engine control source and the existing E2/T1 to ECM E3–E6 relationships are verified. CKP, CMP, MAF, Knock and O2 nodes are educational functional labels only; their terminal numbers, pinouts, voltages and wire colours are not expanded or claimed here.',
    coverageNoteAm:
      'የEWD533U 58 የሞተር መቆጣጠሪያ ምንጭ እና የ E2/T1 ወደ ECM E3–E6 ግንኙነቶች የተረጋገጡ ናቸው። ሌሎቹ ኖዶች ትምህርታዊ ተግባራዊ ስያሜዎች ብቻ ናቸው፤ ትርሚናል ቁጥርና ፒንአውት አይገለጹም።',
    connectorIds: ['E3–E6', 'E2', 'T1'],
    fuseRelayReferences: [],
    ecuSignalReferences: [
      'E2 → E3–E6: engine coolant temperature input (THW) as referenced in EWD533U engine control scope',
      'T1 → E3–E6: throttle position input as referenced in EWD533U engine control/transmission scope',
      'CKP/CMP/MAF/KNOCK/O2 B1S1/B1S2 → ECM: functional educational signal branches; terminal identifiers not expanded here',
    ],
    nodes: [
      { code: 'ECM', labelEn: 'ECM (E3–E6)', labelAm: 'ECM (E3–E6)', role: 'ecu' },
      { code: 'E2', labelEn: 'ECT Sensor (E2)', labelAm: 'ECT ሴንሰር (E2)', role: 'sensor' },
      { code: 'T1', labelEn: 'Throttle Position Sensor (T1)', labelAm: 'TPS ሴንሰር (T1)', role: 'sensor' },
      { code: 'CKP', labelEn: 'Crankshaft Position Sensor (educational label)', labelAm: 'CKP ሴንሰር (ትምህርታዊ)', role: 'sensor' },
      { code: 'CMP', labelEn: 'Camshaft Position Sensor (educational label)', labelAm: 'CMP ሴንሰር (ትምህርታዊ)', role: 'sensor' },
      { code: 'MAF', labelEn: 'Mass Air Flow Sensor (educational label)', labelAm: 'MAF ሴንሰር (ትምህርታዊ)', role: 'sensor' },
      { code: 'KNOCK', labelEn: 'Knock Sensor (educational label)', labelAm: 'ኖክ ሴንሰር (ትምህርታዊ)', role: 'sensor' },
      { code: 'O2S1', labelEn: 'Upstream O2 B1S1 (educational label)', labelAm: 'የፊት O2 B1S1 (ትምህርታዊ)', role: 'sensor' },
      { code: 'O2S2', labelEn: 'Downstream O2 B1S2 (educational label)', labelAm: 'የኋላ O2 B1S2 (ትምህርታዊ)', role: 'sensor' },
      { code: 'HARNESS', labelEn: 'Engine Sensor Harness Branch (educational)', labelAm: 'የሴንሰር ሽቦ ማሰሪያ (ትምህርታዊ)', role: 'harness' },
    ],
    edges: [
      { from: 'E2', to: 'ECM', relationshipEn: 'Coolant temperature (THW) input', relationshipAm: 'የማቀዝቀዣ ሙቀት (THW) ግብዓት' },
      { from: 'T1', to: 'ECM', relationshipEn: 'Throttle position input', relationshipAm: 'የትሮትል አቀማመጥ ግብዓት' },
      { from: 'CKP', to: 'ECM', relationshipEn: 'Engine speed/position pulse input (functional branch; terminal not expanded)', relationshipAm: 'የሞተር ፍጥነት/አቀማመጥ ግብዓት (ተግባራዊ)' },
      { from: 'CMP', to: 'ECM', relationshipEn: 'Camshaft position pulse input (functional branch; terminal not expanded)', relationshipAm: 'የካምሻፍት አቀማመጥ ግብዓት (ተግባራዊ)' },
      { from: 'MAF', to: 'ECM', relationshipEn: 'Intake air mass signal input (functional branch; terminal not expanded)', relationshipAm: 'የአየር ብዛት ምልክት ግብዓት (ተግባራዊ)' },
      { from: 'KNOCK', to: 'ECM', relationshipEn: 'Knock vibration input (functional branch; terminal not expanded)', relationshipAm: 'የኖክ ንዝረት ግብዓት (ተግባራዊ)' },
      { from: 'O2S1', to: 'ECM', relationshipEn: 'Upstream oxygen sensor feedback (functional branch; terminal not expanded)', relationshipAm: 'የፊት ኦክሲጅን ሴንሰር ግብዓት (ተግባራዊ)' },
      { from: 'O2S2', to: 'ECM', relationshipEn: 'Downstream oxygen sensor feedback (functional branch; terminal not expanded)', relationshipAm: 'የኋላ ኦክሲጅን ሴንሰር ግብዓት (ተግባራዊ)' },
      { from: 'HARNESS', to: 'ECM', relationshipEn: 'Grouped sensor harness branch in 3D (educational routing)', relationshipAm: 'በ3D የተሰበሰበ የሴንሰር ሽቦ ማሰሪያ (ትምህርታዊ)' },
    ],
  },
  {
    id: 'circuit_142',
    number: '142',
    titleEn: 'Electronically Controlled Transmission (A245E)',
    titleAm: 'ኤሌክትሮኒክ ትራንስሚሽን (A245E ብቻ)',
    manualId: 'EWD533U',
    pdfFilename: '142 electronically controlled transmisson.pdf',
    assetPath: '/manuals/corolla-2003-2008/EWD533U/142 electronically controlled transmisson.pdf',
    printedPages: '142–147',
    transmissionGate: 'A245E',
    coverageNoteEn: 'Applies exclusively to A245E automatic transaxle.',
    coverageNoteAm: 'ለ A245E አውቶማቲክ ትራንስአክስል ብቻ የሚያገለግል።',
    connectorIds: ['E3-E6', 'E1', 'A2', 'A10', 'E2', 'T1'],
    fuseRelayReferences: [],
    ecuSignalReferences: [
      'E3–E6 → E1: SLT+, SLT-, S1, SL, S2 solenoid control (source edge)',
      'A2 → E3–E6: shift range signals L, 2, R (source edge)',
      'A10 → E3–E6: ODMS overdrive cancel request (source edge)',
    ],
    nodes: [
      { code: 'E3-E6', labelEn: 'ECM (E3–E6)', labelAm: 'ECM (E3–E6)', role: 'ecu' },
      { code: 'E1', labelEn: 'ECT Solenoid (E1)', labelAm: 'ECT ሶሌኖይድ (E1)', role: 'actuator' },
      { code: 'A2', labelEn: 'A/T Shift Lever Position SW (A2)', labelAm: 'A/T ሺፍት ሌቨር ስዊች (A2)', role: 'switch' },
      { code: 'A10', labelEn: 'O/D Main SW (A10)', labelAm: 'O/D ሜይን ስዊች (A10)', role: 'switch' },
      { code: 'E2', labelEn: 'Engine Coolant Temp Sensor (E2)', labelAm: 'የሞተር ሙቀት ሴንሰር (E2)', role: 'sensor' },
      { code: 'T1', labelEn: 'Throttle Position Sensor (T1)', labelAm: 'ትሮትል ፖዚሽን ሴንሰር (T1)', role: 'sensor' },
    ],
    edges: [
      { from: 'E3-E6', to: 'E1', relationshipEn: 'Controls SLT+, SLT-, S1, SL, S2 solenoids', relationshipAm: 'SLT+, SLT-, S1, SL, S2 ሶሌኖይዶችን ይቆጣጠራል' },
      { from: 'A2', to: 'E3-E6', relationshipEn: 'Shift range signals (L, 2, R)', relationshipAm: 'የማርሽ አቀማመጥ ምልክቶች' },
      { from: 'A10', to: 'E3-E6', relationshipEn: 'Overdrive cancel request (ODMS)', relationshipAm: 'የ O/D መቆጣጠሪያ ምልክት' },
    ],
  },
  {
    id: 'circuit_154',
    number: '154',
    titleEn: 'ABS (Anti-Lock Brake System)',
    titleAm: 'ABS (Anti-Lock Brake System)',
    manualId: 'EWD533U',
    pdfFilename: '154 ABS.pdf',
    assetPath: '/manuals/corolla-2003-2008/EWD533U/154 ABS.pdf',
    printedPages: '154–158',
    transmissionGate: 'Both',
    absGate: 'equipped',
    coverageNoteEn: 'Applies exclusively to ABS-equipped configurations.',
    coverageNoteAm: 'ABS ለተገጠመላቸው መኪኖች ብቻ የሚያገለግል።',
    connectorIds: ['S1', 'A3/A4', 'A19/A20', 'S9', 'EA/ED/IE'],
    fuseRelayReferences: [],
    ecuSignalReferences: [
      'S1: FL+/FL-, FR+/FR- front wheel speed inputs (source edge)',
      'S1: RL+/RL-, RR+/RR- rear wheel speed inputs (source edge)',
      'S1: STP brake pedal input from S9 (source edge)',
    ],
    nodes: [
      { code: 'S1', labelEn: 'Skid Control ECU with Actuator (S1)', labelAm: 'ስኪድ ኮንትሮል ECU (S1)', role: 'ecu' },
      { code: 'A3/A4', labelEn: 'Front Speed Sensors (A3, A4)', labelAm: 'የፊት ፍጥነት ሴንሰሮች (A3, A4)', role: 'sensor' },
      { code: 'A19/A20', labelEn: 'Rear Speed Sensors (A19, A20)', labelAm: 'የኋላ ፍጥነት ሴንሰሮች (A19, A20)', role: 'sensor' },
      { code: 'S9', labelEn: 'Stop Light SW (S9)', labelAm: 'ስቶፕ ላይት ስዊች (S9)', role: 'switch' },
      { code: 'EA/ED/IE', labelEn: 'Grounds EA, ED, IE', labelAm: 'ግራውንድ EA, ED, IE', role: 'ground' },
    ],
    edges: [
      { from: 'A3/A4', to: 'S1', relationshipEn: 'Front wheel speed signals (FL+/FL-, FR+/FR-)', relationshipAm: 'የፊት ጎማ ፍጥነት ምልክቶች' },
      { from: 'A19/A20', to: 'S1', relationshipEn: 'Rear wheel speed signals (RL+/RL-, RR+/RR-)', relationshipAm: 'የኋላ ጎማ ፍጥነት ምልክቶች' },
      { from: 'S9', to: 'S1', relationshipEn: 'Brake pedal applied input (STP)', relationshipAm: 'የፍሬን መረገጥ ምልክት' },
    ],
  },
];

export function filterCorollaCircuits(config: CorollaVehicleConfig): CorollaCircuitDefinition[] {
  return COROLLA_VERIFIED_CIRCUITS.filter((c) => {
    if (c.transmissionGate !== 'Both' && c.transmissionGate !== config.transmission) return false;
    if (c.absGate === 'equipped' && config.abs !== 'equipped') return false;
    return true;
  });
}
