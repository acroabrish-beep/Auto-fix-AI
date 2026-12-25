import type { CorollaVehicleConfig } from './corollaData';

export type CorollaCircuitId = 'circuit_52' | 'circuit_56' | 'circuit_142' | 'circuit_154';

export interface CorollaWiringNode {
  code: string;
  labelEn: string;
  labelAm: string;
  role: 'power' | 'switch' | 'relay' | 'ecu' | 'actuator' | 'sensor' | 'ground';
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
  number: '52' | '56' | '142' | '154';
  titleEn: string;
  titleAm: string;
  pdfFilename: string;
  printedPages: string;
  transmissionGate: 'Both' | 'A245E';
  absGate?: 'equipped';
  coverageNoteEn: string;
  coverageNoteAm: string;
  nodes: CorollaWiringNode[];
  edges: CorollaWiringEdge[];
}

export const COROLLA_VERIFIED_CIRCUITS: CorollaCircuitDefinition[] = [
  {
    id: 'circuit_52',
    number: '52',
    titleEn: 'Starting and Ignition',
    titleAm: 'ማስነሻ እና ኢግኒሽን (Starting & Ignition)',
    pdfFilename: '52 starting and ignition.pdf',
    printedPages: '52–55',
    transmissionGate: 'Both',
    coverageNoteEn:
      'Verified for 1ZZ-FE. C59 clutch start switch (C8) is verified here; this does not imply full C59-only wiring coverage.',
    coverageNoteAm:
      'ለ 1ZZ-FE የተረጋገጠ። የ C59 ክላች ስታርት ስዊች (C8) እዚህ ተረጋግጧል፤ ነገር ግን ሙሉ የ C59 ሽቦ ሽፋን አይደለም።',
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
    pdfFilename: '56 charging.pdf',
    printedPages: '56–57',
    transmissionGate: 'Both',
    coverageNoteEn: 'Verified charging path from Generator G1(A)/G2(B) to Battery and Combination Meter (C9).',
    coverageNoteAm: 'ከጀነሬተር G1(A)/G2(B) ወደ ባትሪ እና ኮምቢኔሽን ሜትር (C9) የተረጋገጠ መስመር።',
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
    id: 'circuit_142',
    number: '142',
    titleEn: 'Electronically Controlled Transmission (A245E)',
    titleAm: 'ኤሌክትሮኒክ ትራንስሚሽን (A245E ብቻ)',
    pdfFilename: '142 electronically controlled transmisson.pdf',
    printedPages: '142–147',
    transmissionGate: 'A245E',
    coverageNoteEn: 'Applies exclusively to A245E automatic transaxle.',
    coverageNoteAm: 'ለ A245E አውቶማቲክ ትራንስአክስል ብቻ የሚያገለግል።',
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
    pdfFilename: '154 ABS.pdf',
    printedPages: '154–158',
    transmissionGate: 'Both',
    absGate: 'equipped',
    coverageNoteEn: 'Applies exclusively to ABS-equipped configurations.',
    coverageNoteAm: 'ABS ለተገጠመላቸው መኪኖች ብቻ የሚያገለግል።',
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
