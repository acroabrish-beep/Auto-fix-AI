import type { CorollaVehicleConfig } from './corollaData';

export interface CorollaTrainingTask {
  id: string;
  titleEn: string;
  titleAm: string;
  objectiveEn: string;
  objectiveAm: string;
  instructionsEn: string;
  instructionsAm: string;
  expectedOutcomeEn: string;
  expectedOutcomeAm: string;
  transmissionGate: 'Both' | 'C59' | 'A245E';
  absGate?: 'equipped';
  componentIds: string[];
  sourceRef: string;
}

export const COROLLA_TRAINING_TASKS: CorollaTrainingTask[] = [
  {
    id: 'cor_task_1zzfe_id',
    titleEn: 'Identify 1ZZ-FE Engine & Cooling Core',
    titleAm: 'የ 1ZZ-FE ሞተር እና ማቀዝቀዣ ክፍሎችን መለየት',
    objectiveEn: 'Locate the 1ZZ-FE cylinder head, block, radiator, water pump, and thermostat.',
    objectiveAm: 'የ 1ZZ-FE ሲሊንደር ሄድ፣ ብሎክ፣ ራዲያተር፣ የውሃ ፓምፕ እና ቴርሞስታትን መለየት።',
    instructionsEn: 'Select each engine and cooling component in the 3D workshop or 2D list and review its RM1037U section.',
    instructionsAm: 'በ 3D ወይም 2D ዝርዝር ውስጥ እያንዳንዱን የሞተር እና ማቀዝቀዣ ክፍል ይምረጡ።',
    expectedOutcomeEn: 'Learner can distinguish engine mechanical and cooling assemblies on the 2004 ZZE130.',
    expectedOutcomeAm: 'ተማሪው የ 2004 ZZE130 ሞተር እና ማቀዝቀዣ ክፍሎችን ይለያል።',
    transmissionGate: 'Both',
    componentIds: ['cor_eng_1zzfe', 'cor_cool_radiator', 'cor_cool_water_pump', 'cor_cool_thermostat'],
    sourceRef:
      'RM1037U 14-1 engine assembly.pdf (pp. 14-1–14-3), 14-133 cylinder head1.pdf (p. 14-133), 14-146 cylinder block1.pdf (p. 14-146), 16-10 water pump1.pdf (p. 16-10), 16-11 thermostat.pdf (pp. 16-11–16-12), 16-13 radiator.pdf (p. 16-13); EWD533U Major Technical Specifications.pdf (pp. 138–140)',
  },
  {
    id: 'cor_task_c59_start',
    titleEn: 'C59 Manual Transaxle & Clutch Start Interlock',
    titleAm: 'C59 ማኑዋል ትራንስአክስል እና ክላች ስታርት ስዊች',
    objectiveEn: 'Understand how C8 Clutch Start SW gates starter cranking on C59 manual vehicles.',
    objectiveAm: 'በ C59 ማኑዋል መኪኖች ላይ C8 ክላች ስታርት ስዊች እንዴት ሞተር ማስነሳትን እንደሚቆጣጠር መረዳት።',
    instructionsEn: 'Select C59 transmission, inspect C8 Clutch Start SW, and review Circuit 52.',
    instructionsAm: 'C59 ትራንስሚሽን ይምረጡ፣ C8 ስዊችን እና ሰርኪውት 52 ን ይመልከቱ።',
    expectedOutcomeEn: 'Learner explains why starter cranking requires clutch pedal depression on C59.',
    expectedOutcomeAm: 'ተማሪው በ C59 ላይ ክላች ሳይረገጥ ሞተር የማይነሳበትን ምክንያት ያብራራል።',
    transmissionGate: 'C59',
    componentIds: ['cor_mt_c59', 'cor_mt_clutch_disc', 'cor_mt_clutch_start_sw'],
    sourceRef: 'EWD533U 52 starting and ignition.pdf, pp. 52, 54',
  },
  {
    id: 'cor_task_a245e_ect',
    titleEn: 'A245E Automatic Transaxle & ECT Solenoids',
    titleAm: 'A245E አውቶማቲክ ትራንስአክስል እና ECT ሶሌኖይድ',
    objectiveEn: 'Identify A245E torque converter, PNP switch (A2), and ECT solenoid (E1).',
    objectiveAm: 'የ A245E ቶርክ ኮንቨርተር፣ PNP ስዊች (A2) እና ECT ሶሌኖይድ (E1) መለየት።',
    instructionsEn: 'Switch transaxle to A245E and inspect Circuit 142 in Wiring Mode.',
    instructionsAm: 'ትራንስሚሽኑን ወደ A245E ይቀይሩ እና ሰርኪውት 142 ን ይመልከቱ።',
    expectedOutcomeEn: 'Learner explains how ECM (E3–E6) controls A245E shift solenoids.',
    expectedOutcomeAm: 'ተማሪው ECM እንዴት A245E ሶሌኖይዶችን እንደሚቆጣጠር ያብራራል።',
    transmissionGate: 'A245E',
    componentIds: ['cor_at_a245e', 'cor_at_torque_conv', 'cor_at_ect_solenoid', 'cor_at_pnp_sw'],
    sourceRef: 'EWD533U 142 electronically controlled transmisson.pdf, pp. 142–147',
  },
  {
    id: 'cor_task_abs_sensors',
    titleEn: 'ABS Skid Control ECU & Wheel Speed Sensors',
    titleAm: 'ABS ስኪድ ኮንትሮል ECU እና የጎማ ፍጥነት ሴንሰሮች',
    objectiveEn: 'Locate Skid Control ECU (S1) and all four wheel speed sensors (A3, A4, A19, A20).',
    objectiveAm: 'ስኪድ ኮንትሮል ECU (S1) እና አራቱን የጎማ ፍጥነት ሴንሰሮች መለየት።',
    instructionsEn: 'Set ABS to Equipped and inspect Circuit 154.',
    instructionsAm: 'ABS ን "የተገጠመ" ላይ ያድርጉ እና ሰርኪውት 154 ን ይመልከቱ።',
    expectedOutcomeEn: 'Learner identifies ABS-only components and their resistance specs.',
    expectedOutcomeAm: 'ተማሪው የ ABS ክፍሎችን ይለያል።',
    transmissionGate: 'Both',
    absGate: 'equipped',
    componentIds: ['cor_abs_ecu', 'cor_abs_sensors'],
    sourceRef: 'EWD533U 154 ABS.pdf (pp. 154–158; sensor resistances p. 156)',
  },
];

export function filterCorollaTrainingTasks(config: CorollaVehicleConfig): CorollaTrainingTask[] {
  return COROLLA_TRAINING_TASKS.filter((t) => {
    if (t.transmissionGate !== 'Both' && t.transmissionGate !== config.transmission) return false;
    if (t.absGate === 'equipped' && config.abs !== 'equipped') return false;
    return true;
  });
}
