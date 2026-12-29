import { COROLLA_EXTRA_COMPONENTS } from './corollaExtraComponents';

export type CorollaTransmission = 'C59' | 'A245E';
export type CorollaGradeSelection = 'Select Grade' | 'CE' | 'LE' | 'S' | 'All';
export type CorollaEquipmentState = 'unknown' | 'equipped' | 'not_equipped';

export interface CorollaVehicleConfig {
  transmission: CorollaTransmission;
  grade: CorollaGradeSelection;
  abs: CorollaEquipmentState;
  moonRoof: CorollaEquipmentState;
}

export type CorollaComponentClassification =
  | 'Physical'
  | 'Electrical'
  | 'Configuration'
  | 'Equipment'
  | 'Educational'
  | 'Diagnostics';

export type CorollaVerificationStatus = 'Verified' | 'Unverified' | 'Educational';

export interface CorollaSourceRef {
  manualId: 'RM1037U' | 'EWD533U' | 'Educational';
  pdfFilename: string;
  printedPage: string;
}

export interface CorollaComponentRecord {
  id: string;
  name: string;
  nameAm: string;
  classification: CorollaComponentClassification;
  transmission: 'C59' | 'A245E' | 'Both';
  gradeGate: 'Base' | 'CE' | 'LE' | 'S';
  absGate?: 'equipped' | 'not_equipped';
  moonRoofGate?: 'equipped';
  status: CorollaVerificationStatus;
  educationalGeometry?: boolean;
  descriptionEn: string;
  descriptionAm: string;
  sceneNodeId?: string;
  sources: CorollaSourceRef[];
}

export const COROLLA_STORAGE_KEY = 'autofix.corolla-2004-training.v1';

export const COROLLA_DEFAULT_CONFIG: CorollaVehicleConfig = {
  transmission: 'C59',
  grade: 'Select Grade',
  abs: 'unknown',
  moonRoof: 'unknown',
};

export const COROLLA_VEHICLE_IDENTITY = {
  year: 2004,
  make: 'Toyota',
  model: 'Corolla',
  modelFamily: 'ZZE130',
  engine: '1ZZ-FE',
  displacementCc: 1794,
  valvetrain: '16-Valve DOHC, SFI',
  bodyType: '4-Door Sedan',
  steering: 'Left-Hand Drive (LHD)',
  markets: ['U.S.A.', 'Canada'] as const,
  grades: ['CE', 'LE', 'S'] as const,
  manuals: ['RM1037U', 'EWD533U'] as const,
};

export const COROLLA_COMPONENTS: CorollaComponentRecord[] = [
  {
    id: 'cor_eng_1zzfe',
    name: '1ZZ-FE Engine Assembly (1.8L DOHC 16V)',
    nameAm: '1ZZ-FE ሞተር ስብስብ (1.8L DOHC 16V)',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: '1794 cc 4-cylinder 16-valve DOHC SFI engine (97.0 kW / 130 HP @ 6000 rpm, 170 N·m @ 4200 rpm).',
    descriptionAm: '1794 ሲሲ ባለ 4-ሲሊንደር 16-ቫልቭ DOHC SFI ሞተር።',
    sceneNodeId: 'cor_eng_1zzfe',
    sources: [
      { manualId: 'RM1037U', pdfFilename: '14-1 engine assembly.pdf', printedPage: '14-1–14-3' },
      { manualId: 'EWD533U', pdfFilename: 'Major Technical Specifications.pdf', printedPage: '138–140' },
    ],
  },
  {
    id: 'cor_eng_cyl_head',
    name: 'Cylinder Head & Valvetrain (16-Valve DOHC)',
    nameAm: 'ሲሊንደር ሄድ እና ቫልቭትሬን (16-Valve DOHC)',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'DOHC 16-valve cylinder head assembly.',
    descriptionAm: 'DOHC ባለ 16-ቫልቭ ሲሊንደር ሄድ ስብስብ።',
    sceneNodeId: 'cor_eng_cyl_head',
    sources: [{ manualId: 'RM1037U', pdfFilename: '14-133 cylinder head1.pdf', printedPage: '14-133' }],
  },
  {
    id: 'cor_eng_cyl_block',
    name: 'Cylinder Block & Crankcase',
    nameAm: 'ሲሊንደር ብሎክ እና ክራንክኬዝ',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: '1ZZ-FE cylinder block (79.0 x 91.5 mm bore x stroke).',
    descriptionAm: 'የ 1ZZ-FE ሲሊንደር ብሎክ (ቦር x ስትሮክ 79.0 x 91.5 mm)።',
    sceneNodeId: 'cor_eng_cyl_block',
    sources: [
      { manualId: 'RM1037U', pdfFilename: '14-146 cylinder block1.pdf', printedPage: '14-146' },
      { manualId: 'EWD533U', pdfFilename: 'Major Technical Specifications.pdf', printedPage: '138–140' },
    ],
  },
  {
    id: 'cor_cool_radiator',
    name: 'Radiator Assembly',
    nameAm: 'ራዲያተር ስብስብ',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Engine coolant heat exchanger mounted at front of engine bay.',
    descriptionAm: 'በሞተር ክፍል ፊት ለፊት የሚገኝ የሞተር ማቀዝቀዣ ራዲያተር።',
    sceneNodeId: 'cor_cool_radiator',
    sources: [{ manualId: 'RM1037U', pdfFilename: '16-13 radiator.pdf', printedPage: '16-13' }],
  },
  {
    id: 'cor_cool_water_pump',
    name: 'Water Pump Assembly',
    nameAm: 'የውሃ ፓምፕ ስብስብ',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Belt-driven coolant circulation pump.',
    descriptionAm: 'በቀበቶ የሚነዳ የማቀዝቀዣ ፈሳሽ ፓምፕ።',
    sceneNodeId: 'cor_cool_water_pump',
    sources: [{ manualId: 'RM1037U', pdfFilename: '16-10 water pump1.pdf', printedPage: '16-10' }],
  },
  {
    id: 'cor_cool_thermostat',
    name: 'Thermostat',
    nameAm: 'ቴርሞስታት',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Coolant temperature regulating valve.',
    descriptionAm: 'የማቀዝቀዣ ፈሳሽ ሙቀት መቆጣጠሪያ ቫልቭ።',
    sceneNodeId: 'cor_cool_thermostat',
    sources: [{ manualId: 'RM1037U', pdfFilename: '16-11 thermostat.pdf', printedPage: '16-11–16-12' }],
  },
  {
    id: 'cor_cool_fan',
    name: 'Cooling Fan Assembly',
    nameAm: 'የማቀዝቀዣ ፋን ስብስብ',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Electric radiator cooling fan.',
    descriptionAm: 'የኤሌክትሪክ ራዲያተር ማቀዝቀዣ ፋን።',
    sceneNodeId: 'cor_cool_fan',
    sources: [{ manualId: 'RM1037U', pdfFilename: '16-6 cooling fan1.pdf', printedPage: '16-6' }],
  },
  {
    id: 'cor_lube_oil_filter',
    name: 'Oil Filter',
    nameAm: 'የዘይት ማጣሪያ (Oil Filter)',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Engine lubrication oil filter sub-assy.',
    descriptionAm: 'የሞተር ዘይት ማጣሪያ ንዑስ ስብስብ።',
    sceneNodeId: 'cor_lube_oil_filter',
    sources: [{ manualId: 'RM1037U', pdfFilename: '17-10 oil filter.pdf', printedPage: '17-10–17-11' }],
  },
  {
    id: 'cor_start_battery',
    name: 'Battery (12V 48Ah 5HR, 12-48)',
    nameAm: 'ባትሪ (12V 48Ah 5HR)',
    classification: 'Electrical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: '12V 48Ah (5HR) automotive starting and auxiliary battery.',
    descriptionAm: '12V 48Ah (5HR) የመኪና ባትሪ።',
    sceneNodeId: 'cor_start_battery',
    sources: [
      { manualId: 'EWD533U', pdfFilename: 'Major Technical Specifications.pdf', printedPage: '138–140' },
      { manualId: 'EWD533U', pdfFilename: '52 starting and ignition.pdf', printedPage: '52' },
    ],
  },
  {
    id: 'cor_start_starter',
    name: 'Starter Assembly (1.6 kW, S2/S3)',
    nameAm: 'ስታርተር (Starter, 1.6 kW)',
    classification: 'Electrical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: '1.6 kW starting motor controlled via ST Relay and Clutch Start SW (C59) or PNP SW (A245E).',
    descriptionAm: '1.6 kW የሞተር ማስነሻ ስታርተር።',
    sceneNodeId: 'cor_start_starter',
    sources: [
      { manualId: 'RM1037U', pdfFilename: '19-3 starter1.pdf', printedPage: '19-3' },
      { manualId: 'EWD533U', pdfFilename: 'Major Technical Specifications.pdf', printedPage: '138–140' },
      { manualId: 'EWD533U', pdfFilename: '52 starting and ignition.pdf', printedPage: '52' },
    ],
  },
  {
    id: 'cor_chg_alternator',
    name: 'Generator / Alternator (960 W, G1/G2)',
    nameAm: 'ጀነሬተር / አልተርኔተር (960 W)',
    classification: 'Electrical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: '960 W IC-regulated alternator (13.2–14.0 V @ 5000 rpm, 115°C).',
    descriptionAm: '960 W አልተርኔተር (IC Regulator ያለው)።',
    sceneNodeId: 'cor_chg_alternator',
    sources: [
      { manualId: 'RM1037U', pdfFilename: '19-17 generator1.pdf', printedPage: '19-17' },
      { manualId: 'EWD533U', pdfFilename: 'Major Technical Specifications.pdf', printedPage: '138–140' },
      { manualId: 'EWD533U', pdfFilename: '56 charging.pdf', printedPage: '56–57' },
    ],
  },
  {
    id: 'cor_ign_coils',
    name: 'Ignition Coils & Igniters No. 1–4 (I2–I5)',
    nameAm: 'ኢግኒሽን ኮይል እና ኢግናይተር 1–4 (I2–I5)',
    classification: 'Electrical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: '4-cylinder individual ignition coils with integrated igniters.',
    descriptionAm: 'ባለ 4-ሲሊንደር ነጠላ ኢግኒሽን ኮይሎች ከተካተቱ ኢግናይተሮች ጋር።',
    sceneNodeId: 'cor_ign_coils',
    sources: [{ manualId: 'EWD533U', pdfFilename: '52 starting and ignition.pdf', printedPage: '53' }],
  },
  {
    id: 'cor_elec_ecm',
    name: 'Engine Control Module (E3–E6)',
    nameAm: 'የሞተር መቆጣጠሪያ ሞጁል (ECM, E3–E6)',
    classification: 'Electrical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Main powertrain ECU managing ignition, fuel, and (on A245E) ECT solenoids.',
    descriptionAm: 'የሞተር እና (በ A245E ላይ) የትራንስሚሽን መቆጣጠሪያ ኮምፒውተር።',
    sceneNodeId: 'cor_elec_ecm',
    sources: [
      { manualId: 'EWD533U', pdfFilename: '52 starting and ignition.pdf', printedPage: '53' },
      { manualId: 'EWD533U', pdfFilename: '142 electronically controlled transmisson.pdf', printedPage: '142' },
    ],
  },
  {
    id: 'cor_elec_er_rb',
    name: 'Engine Room R/B & J/B (1A–1D)',
    nameAm: 'የሞተር ክፍል ሪሌይ እና ጃንክሽን ቦክስ (1A–1D)',
    classification: 'Electrical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Engine compartment left relay and junction block housing MAIN, EFI, ALT, and ABS fuses.',
    descriptionAm: 'በሞተር ክፍል ግራ በኩል የሚገኝ ፊውዝ እና ሪሌይ ቦክስ።',
    sceneNodeId: 'cor_elec_er_rb',
    sources: [{ manualId: 'EWD533U', pdfFilename: '20 relay locations.pdf', printedPage: '20, 22' }],
  },
  {
    id: 'cor_mt_c59',
    name: 'C59 5-Speed Manual Transaxle',
    nameAm: 'C59 ባለ 5-ፍጥነት ማኑዋል ትራንስአክስል',
    classification: 'Configuration',
    transmission: 'C59',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: '5-speed manual floor-shift transaxle (Diff ratio 3.941). Mutually exclusive with A245E.',
    descriptionAm: 'ባለ 5-ፍጥነት ማኑዋል ትራንስአክስል (ከ A245E ጋር በአንድ ጊዜ አይገጠምም)።',
    sceneNodeId: 'cor_mt_c59',
    sources: [
      { manualId: 'RM1037U', pdfFilename: '41-25 manual transaxle1.pdf', printedPage: '41-25–41-27' },
      { manualId: 'EWD533U', pdfFilename: 'Major Technical Specifications.pdf', printedPage: '138–140' },
    ],
  },
  {
    id: 'cor_mt_clutch_disc',
    name: 'Dry Single-Plate Diaphragm Clutch',
    nameAm: 'ደረቅ ነጠላ-ፕሌት ዲያፍራም ክላች',
    classification: 'Configuration',
    transmission: 'C59',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Manual transaxle clutch assembly.',
    descriptionAm: 'የማኑዋል ትራንስአክስል ክላች ስብስብ።',
    sceneNodeId: 'cor_mt_clutch_disc',
    sources: [{ manualId: 'EWD533U', pdfFilename: 'Major Technical Specifications.pdf', printedPage: '138–140' }],
  },
  {
    id: 'cor_mt_clutch_start_sw',
    name: 'Clutch Start Switch (C8)',
    nameAm: 'ክላች ስታርት ስዊች (C8)',
    classification: 'Configuration',
    transmission: 'C59',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Safety interlock switch requiring clutch pedal depression to crank starter (Circuit 52).',
    descriptionAm: 'ሞተር ለማስነሳት ክላች መረገጡን የሚያረጋግጥ ስዊች።',
    sceneNodeId: 'cor_mt_clutch_start_sw',
    sources: [{ manualId: 'EWD533U', pdfFilename: '52 starting and ignition.pdf', printedPage: '52, 54' }],
  },
  {
    id: 'cor_at_a245e',
    name: 'A245E 4-Speed Automatic Transaxle',
    nameAm: 'A245E ባለ 4-ፍጥነት አውቶማቲክ ትራንስአክስል',
    classification: 'Configuration',
    transmission: 'A245E',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: '4-speed electronically controlled automatic transaxle (Diff ratio 2.962). Mutually exclusive with C59.',
    descriptionAm: 'ባለ 4-ፍጥነት አውቶማቲክ ትራንስአክስል (ከ C59 ጋር በአንድ ጊዜ አይገጠምም)።',
    sceneNodeId: 'cor_at_a245e',
    sources: [
      { manualId: 'RM1037U', pdfFilename: '40-1 precautions.pdf', printedPage: '40-1' },
      { manualId: 'EWD533U', pdfFilename: 'Major Technical Specifications.pdf', printedPage: '138–140' },
    ],
  },
  {
    id: 'cor_at_torque_conv',
    name: 'Torque Converter',
    nameAm: 'ቶርክ ኮንቨርተር (Torque Converter)',
    classification: 'Configuration',
    transmission: 'A245E',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Hydraulic fluid coupling for A245E automatic transaxle.',
    descriptionAm: 'ለ A245E አውቶማቲክ ትራንስአክስል የሚያገለግል ቶርክ ኮንቨርተር።',
    sceneNodeId: 'cor_at_torque_conv',
    sources: [
      { manualId: 'RM1037U', pdfFilename: '40-20 torque converter inspection.pdf', printedPage: '40-20–40-21' },
    ],
  },
  {
    id: 'cor_at_ect_solenoid',
    name: 'ECT Solenoid (E1: SLT+, SLT-, S1, SL, S2)',
    nameAm: 'ECT ሶሌኖይድ (E1)',
    classification: 'Configuration',
    transmission: 'A245E',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Electronically controlled transmission shift and line-pressure solenoids (Circuit 142).',
    descriptionAm: 'በኤሌክትሮኒክስ የሚቆጣጠር የአውቶማቲክ ትራንስሚሽን ሶሌኖይድ።',
    sceneNodeId: 'cor_at_ect_solenoid',
    sources: [{ manualId: 'EWD533U', pdfFilename: '142 electronically controlled transmisson.pdf', printedPage: '142, 145' }],
  },
  {
    id: 'cor_at_pnp_sw',
    name: 'Park/Neutral & Shift Lever Position SW (A2)',
    nameAm: 'ፓርክ/ኒውትራል እና ሺፍት ሌቨር ስዊች (A2)',
    classification: 'Configuration',
    transmission: 'A245E',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Allows starter cranking only in P or N and reports shift range (LL, 2L, RL) to ECM.',
    descriptionAm: 'ሞተር በ P ወይም N ብቻ እንዲነሳ የሚፈቅድ ስዊች።',
    sceneNodeId: 'cor_at_pnp_sw',
    sources: [
      { manualId: 'EWD533U', pdfFilename: '52 starting and ignition.pdf', printedPage: '52' },
      { manualId: 'EWD533U', pdfFilename: '142 electronically controlled transmisson.pdf', printedPage: '143' },
    ],
  },
  {
    id: 'cor_susp_front_strut',
    name: 'Front MacPherson Strut Suspension',
    nameAm: 'የፊት ማክፈርሰን ስትራት ሰስፔንሽን',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Independent MacPherson strut front suspension with standard stabilizer bar.',
    descriptionAm: 'የፊት ማክፈርሰን ስትራት ሰስፔንሽን።',
    sceneNodeId: 'cor_susp_front_strut',
    sources: [{ manualId: 'EWD533U', pdfFilename: 'Major Technical Specifications.pdf', printedPage: '138–140' }],
  },
  {
    id: 'cor_susp_rear_beam',
    name: 'Rear Torsion Beam Suspension',
    nameAm: 'የኋላ ቶርሽን ቢም ሰስፔንሽን',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Torsion beam rear suspension with standard stabilizer bar.',
    descriptionAm: 'የኋላ ቶርሽን ቢም ሰስፔንሽን።',
    sceneNodeId: 'cor_susp_rear_beam',
    sources: [{ manualId: 'EWD533U', pdfFilename: 'Major Technical Specifications.pdf', printedPage: '138–140' }],
  },
  {
    id: 'cor_brk_front_disc',
    name: 'Front Ventilated Disc Brakes',
    nameAm: 'የፊት ቬንቲሌትድ ዲስክ ፍሬን',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Ventilated front disc brake assemblies.',
    descriptionAm: 'የፊት ዲስክ ፍሬን ስብስብ።',
    sceneNodeId: 'cor_brk_front_disc',
    sources: [{ manualId: 'EWD533U', pdfFilename: 'Major Technical Specifications.pdf', printedPage: '138–140' }],
  },
  {
    id: 'cor_brk_rear_drum',
    name: 'Rear Drum Brakes (Duo-Servo Parking Brake)',
    nameAm: 'የኋላ ድራም ፍሬን',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Rear drum brakes with duo-servo parking brake.',
    descriptionAm: 'የኋላ ድራም ፍሬን እና የእጅ ፍሬን።',
    sceneNodeId: 'cor_brk_rear_drum',
    sources: [{ manualId: 'EWD533U', pdfFilename: 'Major Technical Specifications.pdf', printedPage: '138–140' }],
  },
  {
    id: 'cor_steer_rack',
    name: 'Rack & Pinion Integral Power Steering (19.5:1)',
    nameAm: 'ራክ እና ፒኒየን ፓወር ስቲሪንግ (19.5:1)',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Verified',
    descriptionEn: 'Integral-type rack & pinion power steering gear.',
    descriptionAm: 'ራክ እና ፒኒየን ፓወር ስቲሪንግ።',
    sceneNodeId: 'cor_steer_rack',
    sources: [{ manualId: 'EWD533U', pdfFilename: 'Major Technical Specifications.pdf', printedPage: '138–140' }],
  },
  {
    id: 'cor_abs_ecu',
    name: 'Skid Control ECU with Actuator (S1)',
    nameAm: 'ABS ስኪድ ኮንትሮል ECU እና አክቹዌተር (S1)',
    classification: 'Equipment',
    transmission: 'Both',
    gradeGate: 'Base',
    absGate: 'equipped',
    status: 'Verified',
    descriptionEn: 'ABS hydraulic actuator and control unit (ABS-equipped vehicles only, Circuit 154).',
    descriptionAm: 'ABS ሃይድሮሊክ አክቹዌተር እና መቆጣጠሪያ (ABS ላላቸው ብቻ)።',
    sceneNodeId: 'cor_abs_ecu',
    sources: [
      { manualId: 'EWD533U', pdfFilename: '154 ABS.pdf', printedPage: '155–156' },
      { manualId: 'EWD533U', pdfFilename: '20 relay locations.pdf', printedPage: '20' },
    ],
  },
  {
    id: 'cor_abs_sensors',
    name: 'ABS Wheel Speed Sensors (A3, A4, A19, A20)',
    nameAm: 'ABS የጎማ ፍጥነት ሴንሰሮች (A3, A4, A19, A20)',
    classification: 'Equipment',
    transmission: 'Both',
    gradeGate: 'Base',
    absGate: 'equipped',
    status: 'Verified',
    descriptionEn: '4-wheel speed sensors (Front 0.92–1.22 kΩ, Rear 1.0–1.4 kΩ @ 25°C).',
    descriptionAm: '4 የጎማ ፍጥነት ሴንሰሮች (ABS ላላቸው ብቻ)።',
    sceneNodeId: 'cor_abs_sensors',
    sources: [{ manualId: 'EWD533U', pdfFilename: '154 ABS.pdf', printedPage: '155–156' }],
  },
  {
    id: 'cor_noabs_prop_valve',
    name: 'Dual-P Proportioning Valve',
    nameAm: 'Dual-P ፕሮፖርሽኒንግ ቫልቭ',
    classification: 'Equipment',
    transmission: 'Both',
    gradeGate: 'Base',
    absGate: 'not_equipped',
    status: 'Verified',
    descriptionEn: 'Brake proportioning valve fitted on vehicles without ABS.',
    descriptionAm: 'ABS ለሌላቸው መኪኖች የሚገጠም የፍሬን ግፊት መቆጣጠሪያ ቫልቭ።',
    sceneNodeId: 'cor_noabs_prop_valve',
    sources: [{ manualId: 'EWD533U', pdfFilename: 'Major Technical Specifications.pdf', printedPage: '138–140' }],
  },
  {
    id: 'cor_opt_moonroof',
    name: 'Moon Roof Assembly (Control Relay & Motor)',
    nameAm: 'ሙን ሩፍ (Moon Roof) ስብስብ',
    classification: 'Equipment',
    transmission: 'Both',
    gradeGate: 'Base',
    moonRoofGate: 'equipped',
    status: 'Verified',
    descriptionEn: 'Optional sliding moon roof (reduces front head room from 992 mm to 960 mm).',
    descriptionAm: 'አማራጭ የጣሪያ መስኮት (Moon Roof)።',
    sceneNodeId: 'cor_opt_moonroof',
    sources: [
      { manualId: 'EWD533U', pdfFilename: 'Major Technical Specifications.pdf', printedPage: '138–140' },
      { manualId: 'EWD533U', pdfFilename: '140 moon roof.pdf', printedPage: '140–141' },
      { manualId: 'EWD533U', pdfFilename: '32 part locations.pdf', printedPage: '37' },
    ],
  },
  {
    id: 'cor_edu_body_shell',
    name: 'Educational 4-Door Sedan Body Approximation',
    nameAm: 'ትምህርታዊ ባለ 4-በር ሴዳን የውጭ አካል (ግምታዊ)',
    classification: 'Educational',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Educational',
    educationalGeometry: true,
    descriptionEn: 'Simulated educational 3D body shell for spatial orientation; not OEM CAD geometry.',
    descriptionAm: 'ለትምህርታዊ እይታ የተዘጋጀ ግምታዊ 3D የመኪና አካል።',
    sceneNodeId: 'cor_edu_body_shell',
    sources: [{ manualId: 'Educational', pdfFilename: 'Procedural Three.js Mesh', printedPage: 'N/A' }],
  },
  {
    id: 'cor_diag_dtc_module',
    name: 'OBD-II / DTC Diagnostic Procedures',
    nameAm: 'OBD-II / DTC የምርመራ ሂደቶች',
    classification: 'Diagnostics',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Unverified',
    descriptionEn: 'OBD-II / DTC diagnostics are outside the current verified Corolla workshop lesson scope.',
    descriptionAm: 'የ OBD-II / DTC ምርመራ በአሁኑ የተረጋገጠ የኮሮላ ወርክሾፕ ትምህርት ወሰን ውጭ ነው።',
    sources: [
      {
        manualId: 'RM1037U',
        pdfFilename: '05 - Diagnostics (present in archive; outside current lesson scope)',
        printedPage: 'Not in current scope',
      },
    ],
  },
  // Educational location / interior records added for 3D interaction. These
  // deliberately avoid inventing OEM part numbers, dimensions or pinouts.
  {
    id: 'cor_air_filter_box',
    name: 'Air Filter Box / Air Cleaner Housing (Educational Location)',
    nameAm: 'የአየር ማጣሪያ ሳጥን (ትምህርታዊ ቦታ)',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Educational',
    educationalGeometry: true,
    descriptionEn:
      'Educational 3D approximation of the air cleaner housing and intake tract. Internal element geometry is simplified; no OEM part number or service clearance is specified.',
    descriptionAm: 'የአየር ማጣሪያ ሳጥንና የአየር መግቢያ መስመር ትምህርታዊ ግምታዊ ሞዴል።',
    sceneNodeId: 'cor_air_filter_box',
    sources: [{ manualId: 'Educational', pdfFilename: 'Procedural Three.js Mesh', printedPage: 'N/A' }],
  },
  {
    id: 'cor_intake_manifold',
    name: 'Intake Manifold & Throttle Body (Educational Location)',
    nameAm: 'የአየር መግቢያ ማኒፎልድ እና ትሮትል ቦዲ (ትምህርታዊ ቦታ)',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Educational',
    educationalGeometry: true,
    descriptionEn:
      'Educational placement approximation of the intake manifold runners and throttle body. Runner routing and connector details are not OEM CAD data.',
    descriptionAm: 'የአየር መግቢያ ማኒፎልድና ትሮትል ቦዲ ትምህርታዊ ግምታዊ ሞዴል።',
    sceneNodeId: 'cor_intake_manifold',
    sources: [{ manualId: 'Educational', pdfFilename: 'Procedural Three.js Mesh', printedPage: 'N/A' }],
  },
  {
    id: 'cor_exhaust_manifold',
    name: 'Exhaust Manifold (Educational Location)',
    nameAm: 'የጭስ ማስወጫ ማኒፎልድ (ትምህርታዊ ቦታ)',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Educational',
    educationalGeometry: true,
    descriptionEn:
      'Educational placement approximation of the exhaust manifold. No exhaust flange dimensions, torque values or oxygen-sensor pinout are specified.',
    descriptionAm: 'የጭስ ማስወጫ ማኒፎልድ ትምህርታዊ ግምታዊ ሞዴል።',
    sceneNodeId: 'cor_exhaust_manifold',
    sources: [{ manualId: 'Educational', pdfFilename: 'Procedural Three.js Mesh', printedPage: 'N/A' }],
  },
  {
    id: 'cor_cool_reservoir',
    name: 'Coolant Reservoir (Educational Location)',
    nameAm: 'የማቀዝቀዣ ፈሳሽ ማጠራቀሚያ (ትምህርታዊ ቦታ)',
    classification: 'Physical',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Educational',
    educationalGeometry: true,
    descriptionEn:
      'Educational approximation of the coolant overflow reservoir and cap. Capacity markings and hose routing are not represented as verified specifications.',
    descriptionAm: 'የማቀዝቀዣ ፈሳሽ ማጠራቀሚያ ትምህርታዊ ግምታዊ ሞዴል።',
    sceneNodeId: 'cor_cool_reservoir',
    sources: [{ manualId: 'Educational', pdfFilename: 'Procedural Three.js Mesh', printedPage: 'N/A' }],
  },
  {
    id: 'cor_int_dashboard',
    name: 'Dashboard & Instrument Panel (Educational Interior)',
    nameAm: 'ዳሽቦርድ እና የመሳሪያ ፓነል (ትምህርታዊ የውስጥ ክፍል)',
    classification: 'Educational',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Educational',
    educationalGeometry: true,
    descriptionEn:
      'Educational LHD dashboard approximation with driver-oriented binnacle and center stack. It is not OEM interior CAD.',
    descriptionAm: 'የ LHD ዳሽቦርድ ትምህርታዊ ግምታዊ ሞዴል።',
    sceneNodeId: 'cor_int_dashboard',
    sources: [{ manualId: 'Educational', pdfFilename: 'Procedural Three.js Mesh', printedPage: 'N/A' }],
  },
  {
    id: 'cor_int_steering',
    name: 'Steering Wheel & Column (Educational Interior)',
    nameAm: 'የስቲሪንግ ጎማ እና አምድ (ትምህርታዊ የውስጥ ክፍል)',
    classification: 'Educational',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Educational',
    educationalGeometry: true,
    descriptionEn:
      'Educational left-hand-drive steering wheel and column approximation. Switching, stalk labels and airbag details are not specified.',
    descriptionAm: 'የግራ እጅ መንገድ ስቲሪንግ ጎማና አምድ ትምህርታዊ ግምታዊ ሞዴል።',
    sceneNodeId: 'cor_int_steering',
    sources: [{ manualId: 'Educational', pdfFilename: 'Procedural Three.js Mesh', printedPage: 'N/A' }],
  },
  {
    id: 'cor_int_cluster',
    name: 'Instrument Cluster (Educational Interior)',
    nameAm: 'የመሳሪያ ክላስተር (ትምህርታዊ የውስጥ ክፍል)',
    classification: 'Educational',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Educational',
    educationalGeometry: true,
    descriptionEn:
      'Educational instrument cluster face with dials. Gauge readings are simulated training indicators, not live vehicle telemetry.',
    descriptionAm: 'ትምህርታዊ የመሳሪያ ክላስተር፤ ንባቦቹ ማሰልጠኛ ማስመሰያ እንጂ ቀጥተኛ የመኪና መረጃ አይደሉም።',
    sceneNodeId: 'cor_int_cluster',
    sources: [{ manualId: 'Educational', pdfFilename: 'Procedural Three.js Mesh', printedPage: 'N/A' }],
  },
  {
    id: 'cor_int_seats',
    name: 'Front & Rear Seats (Educational Interior)',
    nameAm: 'የፊት እና የኋላ መቀመጫዎች (ትምህርታዊ የውስጥ ክፍል)',
    classification: 'Educational',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Educational',
    educationalGeometry: true,
    descriptionEn:
      'Educational sedan seating layout with two front seats and a rear bench. Material, trim and seat-dimension details are not specified.',
    descriptionAm: 'ባለ ሁለት ፊት መቀመጫና የኋላ ወንበር ያለው ትምህርታዊ የሴዳን ውስጥ አቀማመጥ።',
    sceneNodeId: 'cor_int_seats',
    sources: [{ manualId: 'Educational', pdfFilename: 'Procedural Three.js Mesh', printedPage: 'N/A' }],
  },
  {
    id: 'cor_int_console',
    name: 'Center Console (Educational Interior)',
    nameAm: 'ማዕከላዊ ኮንሶል (ትምህርታዊ የውስጥ ክፍል)',
    classification: 'Educational',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Educational',
    educationalGeometry: true,
    descriptionEn:
      'Educational center console and storage tunnel approximation between the front seats.',
    descriptionAm: 'በፊት መቀመጫዎች መካከል የሚገኝ ትምህርታዊ ማዕከላዊ ኮንሶል።',
    sceneNodeId: 'cor_int_console',
    sources: [{ manualId: 'Educational', pdfFilename: 'Procedural Three.js Mesh', printedPage: 'N/A' }],
  },
  {
    id: 'cor_int_pedals',
    name: 'Foot Pedals (Educational Interior)',
    nameAm: 'የእግር ፔዳሎች (ትምህርታዊ የውስጥ ክፍል)',
    classification: 'Educational',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Educational',
    educationalGeometry: true,
    descriptionEn:
      'Educational pedal box layout. C59 manual vehicles show a clutch pedal; A245E automatic vehicles show brake and accelerator pedals only.',
    descriptionAm: 'ትምህርታዊ የፔዳል አቀማመጥ፤ C59 ክላች ፔዳል ያካትታል፣ A245E ብሬክና አኮስልሬተር ብቻ ያሳያል።',
    sceneNodeId: 'cor_int_pedals',
    sources: [{ manualId: 'Educational', pdfFilename: 'Procedural Three.js Mesh', printedPage: 'N/A' }],
  },
  {
    id: 'cor_int_shifter',
    name: 'Gear Selector (Educational Interior)',
    nameAm: 'የማርሽ መምረጫ (ትምህርታዊ የውስጥ ክፍል)',
    classification: 'Educational',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Educational',
    educationalGeometry: true,
    descriptionEn:
      'Educational gear selector shape that changes between a manual shift lever and an automatic selector according to the selected transaxle configuration.',
    descriptionAm: 'በተመረጠው ትራንስአክስል መሠረት በእጅ ማርሽ ማንቀሳቀሻና አውቶማቲክ መምረጫ መካከል የሚቀያየር ትምህርታዊ ሞዴል።',
    sceneNodeId: 'cor_int_shifter',
    sources: [{ manualId: 'Educational', pdfFilename: 'Procedural Three.js Mesh', printedPage: 'N/A' }],
  },
  {
    id: 'cor_int_door_panels',
    name: 'Interior Door Panels (Educational Interior)',
    nameAm: 'የውስጥ የበር ፓነሎች (ትምህርታዊ የውስጥ ክፍል)',
    classification: 'Educational',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Educational',
    educationalGeometry: true,
    descriptionEn:
      'Educational inner door trim panels shown on the four passenger doors; hardware and trim finish are not specified.',
    descriptionAm: 'በአራቱ የመንገደኞች በሮች ላይ የሚታዩ ትምህርታዊ የውስጥ የበር ፓነሎች።',
    sceneNodeId: 'cor_int_door_panels',
    sources: [{ manualId: 'Educational', pdfFilename: 'Procedural Three.js Mesh', printedPage: 'N/A' }],
  },
  {
    id: 'cor_edu_wheels',
    name: 'Four Wheel & Tire Assemblies (Educational)',
    nameAm: 'አራት የጎማና ዊል ስብስቦች (ትምህርታዊ)',
    classification: 'Educational',
    transmission: 'Both',
    gradeGate: 'Base',
    status: 'Educational',
    educationalGeometry: true,
    descriptionEn:
      'Educational model of four sedan wheels, tires and rims. Tire size, rim dimensions and wheel fastener torque are not specified.',
    descriptionAm: 'አራት የሴዳን ጎማዎችና ሪሞች ትምህርታዊ ሞዴል፤ የጎማ መጠንና ማጠፊያ ማሽከርከሪያ አልተገለጸም።',
    sceneNodeId: 'cor_edu_wheels',
    sources: [{ manualId: 'Educational', pdfFilename: 'Procedural Three.js Mesh', printedPage: 'N/A' }],
  },
  ...COROLLA_EXTRA_COMPONENTS,
];

export function filterCorollaComponents(
  config: CorollaVehicleConfig,
  includeUnverified = false,
): CorollaComponentRecord[] {
  return COROLLA_COMPONENTS.filter((item) => {
    if (!includeUnverified && item.status === 'Unverified') return false;
    if (item.transmission !== 'Both' && item.transmission !== config.transmission) return false;
    if (item.absGate === 'equipped' && config.abs !== 'equipped') return false;
    if (item.absGate === 'not_equipped' && config.abs !== 'not_equipped') return false;
    if (item.moonRoofGate === 'equipped' && config.moonRoof !== 'equipped') return false;
    if (
      config.grade !== 'Select Grade' &&
      config.grade !== 'All' &&
      item.gradeGate !== 'Base' &&
      item.gradeGate !== config.grade
    ) {
      return false;
    }
    return true;
  });
}

export function getUnavailableReason(
  item: CorollaComponentRecord,
  config: CorollaVehicleConfig,
): string | null {
  if (item.status === 'Unverified') {
    return 'Outside the current verified Corolla workshop lesson scope.';
  }
  if (item.transmission !== 'Both' && item.transmission !== config.transmission) {
    return `Requires ${item.transmission} transaxle (currently ${config.transmission}).`;
  }
  if (item.absGate === 'equipped' && config.abs !== 'equipped') {
    return 'Requires ABS-equipped configuration (ABS is currently not confirmed).';
  }
  if (item.absGate === 'not_equipped' && config.abs !== 'not_equipped') {
    return 'Applies only to vehicles without ABS.';
  }
  if (item.moonRoofGate === 'equipped' && config.moonRoof !== 'equipped') {
    return 'Requires Moon Roof-equipped configuration.';
  }
  return null;
}
