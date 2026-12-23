import type { TaskDef, TaskStepDef } from '../core/types';
import {
  getTool,
  getWorkshopPart,
  type CameraView,
  type WorkshopPartId,
  type WorkshopToolId,
} from './workshopData';

/**
 * Eight bilingual practical activities for the 3D workshop.
 *
 * Steps use the shared data-driven task engine, so tool compatibility, step
 * ordering, safety gates, scoring and penalties are enforced by the same tested
 * state machine as the Campus workshop. All readings are simulated.
 */

const TOOL_AM: Record<WorkshopToolId, string> = {
  jack: 'ሃይድሮሊክ ጃክ',
  jackStand: 'የድጋፍ ማቆሚያ',
  drainPan: 'የማፍሰሻ ሳህን',
  wrench: 'የሶኬት ቁልፍ',
  filterWrench: 'የማጣሪያ ቁልፍ',
  funnel: 'መስፈንጠሪያ (funnel)',
  hand: 'እጅ / አዲስ ክፍል',
  ignitionKey: 'የመቀጠያ ቁልፍ',
  screwdriver: 'መጠውረጃ',
  torqueWrench: 'የቶርክ ቁልፍ',
  engineHoist: 'የሞተር ማንሻ',
  multimeter: 'ዲጂታል መለኪያ',
  obdScanner: 'የOBD-II ስካነር',
};

const PART_AM: Partial<Record<WorkshopPartId, string>> = {
  hood: 'ኮፈይድ',
  jackPoint: 'የጃክ ማንሻ ነጥብ',
  drainArea: 'የማፍሰሻ ቦታ',
  oilDrainPlug: 'የዘይት ማፍሰሻ መዝጊያ',
  oilFilter: 'የዘይት ማጣሪያ',
  oilFillerCap: 'የዘይት መሙያ ክዳን',
  battery: 'ባትሪ',
  batteryPositive: 'የባትሪ አዎንታዊ ተርሚናል',
  batteryNegative: 'የባትሪ አሉታዊ ተርሚናል',
  alternator: 'አልተርኔተር',
  alternatorBPlus: 'የአልተርኔተር B+ ተርሚናል',
  alternatorCase: 'የአልተርኔተር አካል/መሬት',
  starter: 'ስታርተር',
  starterSolenoid: 'የስታርተር ሶሌኖይድ',
  starterCase: 'የስታርተር አካል/መሬት',
  ignitionSwitch: 'የመቀጠያ ቁልፍ',
  fuseBox: 'የፊውዝና ሪሌይ ሳጥን',
  radiator: 'ራዲያተር',
  coolantReservoir: 'የቀዝቃዛ ፈሳሽ መያዣ',
  engineBlock: 'የሞተር ብሎክ',
  dashboard: 'ዳሽቦርድ',
  airFilterBox: 'የአየር ማጣሪያ ሳጥን',
  sparkPlug: 'ስፓርክ ፕላግ',
  brakeCaliper: 'የብሬክ ካሊፐር',
  brakeMasterCylinder: 'የብሬክ ዋና ሲሊንደር',
  frontWheel: 'የፊት ጎማ',
};

function toolLabel(toolId: WorkshopToolId): string {
  return getTool(toolId)?.label ?? toolId;
}

function partLabel(partId: WorkshopPartId): string {
  return getWorkshopPart(partId)?.label ?? partId;
}

interface StepInput {
  id: string;
  titleEn: string;
  titleAm: string;
  tool: WorkshopToolId;
  part: WorkshopPartId;
  safety?: boolean;
  points?: number;
  penalty?: number;
  preconditions?: string[];
  instructionEn?: string;
  instructionAm?: string;
  hintEn?: string;
  hintAm?: string;
  errorEn?: string;
  errorAm?: string;
  successEn?: string;
  successAm?: string;
}

function step(input: StepInput): TaskStepDef {
  const toolEn = toolLabel(input.tool);
  const toolAm = TOOL_AM[input.tool];
  const partEn = partLabel(input.part);
  const partAm = PART_AM[input.part] ?? partEn;
  return {
    id: input.id,
    title: { en: input.titleEn, am: input.titleAm },
    instruction: {
      en: input.instructionEn ?? `Select the ${toolEn} and use it on the ${partEn}.`,
      am: input.instructionAm ?? `${toolAm} ይምረጡና በ${partAm} ላይ ይጠቀሙ።`,
    },
    requiredTool: input.tool,
    targetPart: input.part,
    preconditions: input.preconditions ?? [],
    isSafetyStep: input.safety ?? false,
    points: input.points ?? 10,
    penalty: input.penalty ?? 5,
    errorEn: input.errorEn ?? `Check the tool and component for this step: ${toolEn} → ${partEn}.`,
    errorAm: input.errorAm ?? `የዚህን ደረጃ መሣሪያና ክፍል ያረጋግጡ፦ ${toolAm} → ${partAm}።`,
    hintEn: input.hintEn ?? `Select the ${toolEn}, then click the ${partEn}.`,
    hintAm: input.hintAm ?? `${toolAm} ይምረጡ፤ ከዚያ ${partAm} ይጫኑ።`,
    successEn: input.successEn ?? `${input.titleEn} completed (simulated).`,
    successAm: input.successAm ?? `${input.titleAm} ተጠናቅቋል (ማስመሰያ)።`,
  };
}

export interface WorkshopTrainingTask extends TaskDef {
  summaryEn: string;
  summaryAm: string;
  cameraView: CameraView;
  requiredTools: WorkshopToolId[];
  objectivesEn: string[];
  objectivesAm: string[];
}

export const ENGINE_BAY_TOUR_TASK_ID = 'engine_bay_tour';

export const WORKSHOP_TRAINING_TASKS: readonly WorkshopTrainingTask[] = [
  {
    id: 'training_oil_service',
    title: { en: 'Engine Oil & Filter Service', am: 'የሞተር ዘይትና ማጣሪያ አገልግሎት' },
    unit: 'Lubrication',
    timeMinutes: 20,
    cameraView: 'engine',
    summaryEn: 'Safety-first oil and filter workflow with drain pan, torque and waste-oil handling.',
    summaryAm: 'ደህንነትን የሚያስቀድም የዘይትና ማጣሪያ ሂደት፤ የማፍሰሻ ሳህን፣ ቶርክና የቆሻሻ ዘይት አያያዝ።',
    requiredTools: ['hand', 'jack', 'jackStand', 'drainPan', 'wrench', 'filterWrench', 'funnel', 'torqueWrench'],
    objectivesEn: ['Inspect the engine bay for leaks.', 'Support the vehicle before undercar work.', 'Complete the drain, filter and refill sequence.'],
    objectivesAm: ['የሞተር ክፍሉን ለዘይት ፍሰት መመርመር።', 'ከታች ከመሥራት በፊት ተሽከርካሪውን መደገፍ።', 'የማፍሰስ፣ የማጣሪያና የመሙላት ቅደም ተከተል ማጠናቀቅ።'],
    safety: {
      en: 'Engine off and cool, level ground, axle stands before going underneath. Used oil is hazardous waste.',
      am: 'ሞተሩ ጠፍቶና ቀዝቅዞ ሁኔታ፣ እኩል መሬት፣ ከታች ከመሥራት በፊት የድጋፍ ማቆሚያዎች። የድሮ ዘይት አደገኛ ቆሻሻ ነው።',
    },
    steps: [
      step({ id: 'oil-1-inspect', titleEn: 'Open the hood and inspect for leaks', titleAm: 'ኮፈይዱን ከፍተው ፍሳሽ ይመርምሩ', tool: 'hand', part: 'hood', points: 5 }),
      step({ id: 'oil-2-lift', titleEn: 'Lift at the reinforced jack point', titleAm: 'በተጠናከረው የጃክ ነጥብ ያንሱ', tool: 'jack', part: 'jackPoint', safety: true, points: 15, preconditions: ['oil-1-inspect'] }),
      step({ id: 'oil-3-stands', titleEn: 'Support on axle stands', titleAm: 'በድጋፍ ማቆሚያዎች ይደግፉ', tool: 'jackStand', part: 'jackPoint', safety: true, points: 15, preconditions: ['oil-2-lift'] }),
      step({ id: 'oil-4-pan', titleEn: 'Position the drain pan', titleAm: 'የማፍሰሻ ሳህኑን ያስቀምጡ', tool: 'drainPan', part: 'drainArea', preconditions: ['oil-3-stands'] }),
      step({ id: 'oil-5-drain', titleEn: 'Remove the drain plug and drain', titleAm: 'መዝጊያውን አውጥተው ያፍስሱ', tool: 'wrench', part: 'oilDrainPlug', preconditions: ['oil-4-pan'] }),
      step({ id: 'oil-6-filter', titleEn: 'Remove the old oil filter', titleAm: 'የድሮውን የዘይት ማጣሪያ ያውጡ', tool: 'filterWrench', part: 'oilFilter', preconditions: ['oil-5-drain'] }),
      step({ id: 'oil-7-fill', titleEn: 'Refill with the specified oil', titleAm: 'በተገለጸው ዘይት ይሙሉ', tool: 'funnel', part: 'oilFillerCap', preconditions: ['oil-6-filter'] }),
      step({ id: 'oil-8-torque', titleEn: 'Torque the drain plug', titleAm: 'የማፍሰሻ መዝጊያውን በቶርክ ያጥብቁ', tool: 'torqueWrench', part: 'oilDrainPlug', preconditions: ['oil-7-fill'], hintEn: 'Use the torque wrench, not the socket wrench, and never guess a torque value.', hintAm: 'ከሶኬት ቁልፍ ይልቅ የቶርክ ቁልፉን ይጠቀሙ፤ የቶርክ እሴት አትገምቱ።' }),
    ],
  },
  {
    id: 'training_battery',
    title: { en: '12V Battery Inspection & Voltage Test', am: 'የ12V ባትሪ መመርመርና የቮልቴጅ ሙከራ' },
    unit: 'Electrical',
    timeMinutes: 15,
    cameraView: 'engine',
    summaryEn: 'Inspect the battery, measure resting voltage and practise correct terminal disconnect order.',
    summaryAm: 'ባትሪውን መመርመር፣ የእረፍት ቮልቴጅ መለካትና ትክክለኛውን የተርሚናል ማቋረጫ ቅደም ተከተል መለማመድ።',
    requiredTools: ['hand', 'multimeter', 'wrench'],
    objectivesEn: ['Identify battery condition and terminals.', 'Measure simulated resting voltage.', 'Disconnect negative first and reconnect it last.'],
    objectivesAm: ['የባትሪ ሁኔታና ተርሚናሎችን መለየት።', 'የተመሰለውን የእረፍት ቮልቴጅ መለካት።', 'በመጀመሪያ ኔጌቲቭን ማቋረጥ፣ በመጨረሻም መመለስ።'],
    safety: {
      en: 'Ignition OFF, remove jewellery, wear eye protection. Disconnect negative first and reconnect it last.',
      am: 'ቁልፉ OFF፣ ጌጣጌጥ ያስወግዱ፣ የዓይን መከላከያ ይልበሱ። በመጀመሪያ ኔጌቲቭን ይንቀሉ፣ በመጨረሻም ይመልሱ።',
    },
    steps: [
      step({ id: 'bat-1-hood', titleEn: 'Open the hood', titleAm: 'ኮፈይዱን ይክፈቱ', tool: 'hand', part: 'hood', points: 5 }),
      step({ id: 'bat-2-inspect', titleEn: 'Inspect the case and terminals', titleAm: 'አካሉንና ተርሚናሎቹን ይመርምሩ', tool: 'hand', part: 'battery' }),
      step({ id: 'bat-3-voltage', titleEn: 'Measure resting voltage', titleAm: 'የእረፍት ቮልቴጅ ይለኩ', tool: 'multimeter', part: 'batteryPositive', hintEn: 'Red probe on the positive post and black probe on the negative post; key OFF.', hintAm: 'ቀዩ ፕሮብ አዎንታዊው ላይ፣ ጥቁሩ አሉታዊው ላይ፤ ቁልፉ OFF።' }),
      step({ id: 'bat-4-neg-off', titleEn: 'Disconnect the negative terminal first', titleAm: 'በመጀመሪያ ኔጌቲቭ ተርሚናሉን ያቋርጡ', tool: 'wrench', part: 'batteryNegative', safety: true, points: 15, preconditions: ['bat-3-voltage'] }),
      step({ id: 'bat-5-pos-off', titleEn: 'Disconnect the positive terminal', titleAm: 'ፖዚቲቭ ተርሚናሉን ያቋርጡ', tool: 'wrench', part: 'batteryPositive', safety: true, points: 15, preconditions: ['bat-4-neg-off'] }),
      step({ id: 'bat-6-clean', titleEn: 'Clean and inspect the terminals', titleAm: 'ተርሚናሎቹን ያጽዱና ይመርምሩ', tool: 'hand', part: 'battery' }),
      step({ id: 'bat-7-pos-on', titleEn: 'Reconnect the positive terminal', titleAm: 'ፖዚቲቭ ተርሚናሉን ይመልሱ', tool: 'wrench', part: 'batteryPositive', safety: true, points: 15, preconditions: ['bat-6-clean'] }),
      step({ id: 'bat-8-neg-on', titleEn: 'Reconnect the negative terminal last', titleAm: 'በመጨረሻ ኔጌቲቭ ተርሚናሉን ይመልሱ', tool: 'wrench', part: 'batteryNegative', safety: true, points: 15, preconditions: ['bat-7-pos-on'] }),
    ],
  },
  {
    id: 'training_charging',
    title: { en: 'Charging System & Alternator Diagnosis', am: 'የቻርጅ ስርዓትና የአልተርኔተር ምርመራ' },
    unit: 'Electrical',
    timeMinutes: 18,
    cameraView: 'engine',
    summaryEn: 'Inspect the belt and terminals, then evaluate simulated charging output and AC ripple.',
    summaryAm: 'ቀበቶውንና ተርሚናሎችን መመርመር፣ ከዚያ የተመሰለውን የቻርጅ ውጤትና AC ripple መገምገም።',
    requiredTools: ['hand', 'wrench', 'multimeter'],
    objectivesEn: ['Check the drive belt and B+ connections.', 'Read charging voltage and ripple.', 'Recognise an overcharge or rectifier fault.'],
    objectivesAm: ['የማሽከርከሪያ ቀበቶና B+ ግንኙነቶችን ማረጋገጥ።', 'የቻርጅ ቮልቴጅና ripple ማንበብ።', 'ከመጠን በላይ መሙላት ወይም የሬክቲፋየር ብልሽት መለየት።'],
    safety: {
      en: 'Engine OFF before touching the alternator. Keep hands clear of the belt and fan when running.',
      am: 'አልተርኔተሩን ከመንካት በፊት ሞተሩ OFF መሆን አለበት። በሚሠራበት ጊዜ ከቀበቶውና ከማራገቢያው ይራቁ።',
    },
    steps: [
      step({ id: 'chg-1-belt', titleEn: 'Inspect the accessory belt', titleAm: 'የመለዋወጫ ቀበቶውን ይመርምሩ', tool: 'hand', part: 'alternator' }),
      step({ id: 'chg-2-bplus', titleEn: 'Inspect the B+ fastener', titleAm: 'የB+ መያዣውን ይመርምሩ', tool: 'wrench', part: 'alternatorBPlus', safety: true, points: 15, preconditions: ['chg-1-belt'] }),
      step({ id: 'chg-3-ground', titleEn: 'Inspect the alternator ground', titleAm: 'የአልተርኔተሩን መሬት ይመርምሩ', tool: 'wrench', part: 'alternatorCase', safety: true, points: 15, preconditions: ['chg-1-belt'] }),
      step({ id: 'chg-4-output', titleEn: 'Read regulated output', titleAm: 'የተቆጣጠረውን ውጤት ያንብቡ', tool: 'multimeter', part: 'alternatorBPlus' }),
      step({ id: 'chg-5-ripple', titleEn: 'Check AC ripple', titleAm: 'AC ripple ያረጋግጡ', tool: 'multimeter', part: 'alternatorCase', hintEn: 'Use AC voltage mode; high ripple suggests a rectifier fault.', hintAm: 'የAC ቮልቴጅ ሁነታ ይጠቀሙ፤ ከፍተኛ ripple የሬክቲፋየር ብልሽትን ያመለክታል።' }),
      step({ id: 'chg-6-battery', titleEn: 'Compare voltage at the battery', titleAm: 'ከባትሪው ላይ ያለውን ቮልቴጅ ያወዳድሩ', tool: 'multimeter', part: 'batteryPositive' }),
    ],
  },
  {
    id: 'training_starter',
    title: { en: 'Starter Circuit Diagnosis', am: 'የስታርተር ወረዳ ምርመራ' },
    unit: 'Electrical',
    timeMinutes: 18,
    cameraView: 'engine',
    summaryEn: 'Safely lift and support the car, then test starter control and ground points.',
    summaryAm: 'ተሽከርካሪውን በአስተማማኝ ሁኔታ ማንሳትና መደገፍ፣ ከዚያ የስታርተር መቆጣጠሪያና መሬት ነጥቦችን መፈተሽ።',
    requiredTools: ['hand', 'jack', 'jackStand', 'multimeter', 'wrench'],
    objectivesEn: ['Secure the vehicle on stands.', 'Measure solenoid and case paths.', 'Tighten the terminal safely.'],
    objectivesAm: ['ተሽከርካሪውን በድጋፍ ማቆሚያዎች ማስተካከል።', 'የሶሌኖይድና የአካል መሬት መንገዶችን መለካት።', 'ተርሚናሉን በአስተማማኝ ሁኔታ ማጥበቅ።'],
    safety: {
      en: 'Axle stands required before undercar work. Disconnect battery negative before starter terminal work.',
      am: 'ከታች ከመሥራት በፊት የድጋፍ ማቆሚያዎች ያስፈልጋሉ። በስታርተር ተርሚናል ላይ ከመሥራት በፊት የባትሪውን ኔጌቲቭ ይንቀሉ።',
    },
    steps: [
      step({ id: 'str-1-hood', titleEn: 'Open the hood', titleAm: 'ኮፈይዱን ይክፈቱ', tool: 'hand', part: 'hood', points: 5 }),
      step({ id: 'str-2-lift', titleEn: 'Lift at the reinforced point', titleAm: 'በተጠናከረው ነጥብ ያንሱ', tool: 'jack', part: 'jackPoint', safety: true, points: 15, preconditions: ['str-1-hood'] }),
      step({ id: 'str-3-stands', titleEn: 'Support on axle stands', titleAm: 'በድጋፍ ማቆሚያዎች ይደግፉ', tool: 'jackStand', part: 'jackPoint', safety: true, points: 15, preconditions: ['str-2-lift'] }),
      step({ id: 'str-4-solenoid', titleEn: 'Measure the starter solenoid', titleAm: 'የስታርተር ሶሌኖይድ ይለኩ', tool: 'multimeter', part: 'starterSolenoid', preconditions: ['str-3-stands'] }),
      step({ id: 'str-5-ground', titleEn: 'Measure the starter case ground', titleAm: 'የስታርተር አካል መሬት ይለኩ', tool: 'multimeter', part: 'starterCase', preconditions: ['str-3-stands'] }),
      step({ id: 'str-6-tighten', titleEn: 'Check the terminal fastener', titleAm: 'የተርሚናል መያዣውን ያረጋግጡ', tool: 'wrench', part: 'starterSolenoid', safety: true, points: 15, preconditions: ['str-4-solenoid'] }),
    ],
  },
  {
    id: 'training_fuse_relay',
    title: { en: 'Fuse & Relay Inspection', am: 'የፊውዝና ሪሌይ መመርመር' },
    unit: 'Electrical',
    timeMinutes: 15,
    cameraView: 'engine',
    summaryEn: 'Practise key-off and battery-disconnect safety before testing fuses and relays.',
    summaryAm: 'ፊውዞችንና ሪሌዮችን ከመፈተሽ በፊት ቁልፍ ማጥፋትና ባትሪ መንቀል ደህንነትን ይለማመዱ።',
    requiredTools: ['hand', 'wrench', 'multimeter'],
    objectivesEn: ['Isolate the circuit safely.', 'Inspect fuses and relay condition.', 'Reconnect the battery last.'],
    objectivesAm: ['ወረዳውን በአስተማማኝ ሁኔታ መነጠል።', 'የፊውዝና ሪሌይ ሁኔታን መመርመር።', 'ባትሪውን በመጨረሻ መመለስ።'],
    safety: {
      en: 'Ignition OFF and battery negative disconnected before opening the fuse box. Never bridge a fuse.',
      am: 'የፊውዝ ሳጥኑን ከመክፈት በፊት ቁልፉ OFF እና የባትሪው ኔጌቲቭ ተነቅሎ መሆን አለበት። ፊውዝን በፍጹም አታሳልፉ።',
    },
    steps: [
      step({ id: 'fuse-1-key', titleEn: 'Switch the ignition OFF', titleAm: 'ቁልፉን OFF ያድርጉ', tool: 'hand', part: 'ignitionSwitch', safety: true, points: 15 }),
      step({ id: 'fuse-2-battery', titleEn: 'Disconnect battery negative', titleAm: 'የባትሪ ኔጌቲቭ ይንቀሉ', tool: 'wrench', part: 'batteryNegative', safety: true, points: 15, preconditions: ['fuse-1-key'] }),
      step({ id: 'fuse-3-open', titleEn: 'Open the fuse/relay box', titleAm: 'የፊውዝ/ሪሌይ ሳጥኑን ይክፈቱ', tool: 'hand', part: 'fuseBox', preconditions: ['fuse-2-battery'] }),
      step({ id: 'fuse-4-test', titleEn: 'Test the main fuse', titleAm: 'ዋናውን ፊውዝ ይፈትኑ', tool: 'multimeter', part: 'fuseBox', preconditions: ['fuse-3-open'] }),
      step({ id: 'fuse-5-relay', titleEn: 'Inspect the relay seating', titleAm: 'የሪሌዩን መቀመጥ ይመርምሩ', tool: 'hand', part: 'fuseBox' }),
      step({ id: 'fuse-6-reconnect', titleEn: 'Reconnect battery negative last', titleAm: 'በመጨረሻ የባትሪ ኔጌቲቭ ይመልሱ', tool: 'wrench', part: 'batteryNegative', safety: true, points: 15, preconditions: ['fuse-2-battery'] }),
    ],
  },
  {
    id: 'training_cooling',
    title: { en: 'Cooling System Inspection', am: 'የቀዝቃዛ ስርዓት መመርመር' },
    unit: 'Cooling',
    timeMinutes: 15,
    cameraView: 'engine',
    summaryEn: 'Cold-engine inspection of the radiator, reservoir, hoses and simulated temperature.',
    summaryAm: 'በቀዝቃዛ ሞተር ሁኔታ ራዲያተሩን፣ መያዣውን፣ ቱቦዎችንና የተመሰለውን ሙቀት መመርመር።',
    requiredTools: ['hand'],
    objectivesEn: ['Respect the hot-system safety rule.', 'Check coolant level and fins.', 'Inspect hoses and the fan area.'],
    objectivesAm: ['የሞቃታማ ስርዓት ደህንነት ደንብ ማክበር።', 'የቀዝቃዛ ፈሳሽ ደረጃና ፊንሶችን ማረጋገጥ።', 'ቱቦዎችንና የማራገቢያ አካባቢን መመርመር።'],
    safety: {
      en: 'Never open a hot pressurized cooling system. Inspect only when the engine is cold.',
      am: 'ሞቃታማና ግፊት ያለውን የቀዝቃዛ ስርዓት በፍጹም አትክፈቱ። ሞተሩ ቀዝቅዞ ሲሆን ብቻ ይመርምሩ።',
    },
    steps: [
      step({ id: 'cool-1-cap', titleEn: 'Confirm the engine is cold before the cap', titleAm: 'ክዳኑን ከመክፈትዎ ሞተሩ ቀዝቅዞ መሆኑን ያረጋግጡ', tool: 'hand', part: 'radiator', safety: true, points: 15 }),
      step({ id: 'cool-2-level', titleEn: 'Check the reservoir level', titleAm: 'የመያዣውን ደረጃ ያረጋግጡ', tool: 'hand', part: 'coolantReservoir', preconditions: ['cool-1-cap'] }),
      step({ id: 'cool-3-fins', titleEn: 'Inspect radiator fins for damage', titleAm: 'የራዲያተር ፊንሶችን ለጉዳት ይመልከቱ', tool: 'hand', part: 'radiator' }),
      step({ id: 'cool-4-fan', titleEn: 'Check fan and thermostat area clearance', titleAm: 'የማራገቢያና ተርሞስታት አካባቢን ያረጋግጡ', tool: 'hand', part: 'engineBlock' }),
      step({ id: 'cool-5-hoses', titleEn: 'Inspect hoses and clamps', titleAm: 'ቱቦዎችንና መያዣዎችን ይመርምሩ', tool: 'hand', part: 'radiator' }),
    ],
  },
  {
    id: 'training_obd',
    title: { en: 'OBD-II Fault-Code Interpretation', am: 'የOBD-II የብልሽት ኮድ ትርጓሜ' },
    unit: 'Electrical',
    timeMinutes: 18,
    cameraView: 'interior',
    summaryEn: 'Connect the scanner, read simulated codes and correlate P0171/P0301 with intake and ignition checks.',
    summaryAm: 'ስካነሩን ማገናኘት፣ የተመሰሉ ኮዶችን ማንበብና P0171/P0301 ን ከአየር መግቢያና ኢግኒሽን ምርመራ ጋር ማገናኘት።',
    requiredTools: ['hand', 'obdScanner'],
    objectivesEn: ['Power the DLC correctly.', 'Read and interpret stored codes.', 'Inspect likely causes before clearing.'],
    objectivesAm: ['DLC በትክክል ማግበር።', 'የተቀመጡ ኮዶችን ማንበብና መተርጎም።', 'ከማጥፋት በፊት ሊሆኑ የሚችሉ ምክንያቶችን መመርመር።'],
    safety: {
      en: 'Do not clear codes before repairing the fault. Keep hands away from moving engine parts.',
      am: 'ብልሽቱን ከመጠገን በፊት ኮዶችን አታጥፉ። እጆችዎን ከሚንቀሳቀሱ የሞተር ክፍሎች ያርቁ።',
    },
    steps: [
      step({ id: 'obd-1-key', titleEn: 'Switch ignition to Accessory', titleAm: 'ቁልፉን Accessory ያድርጉ', tool: 'hand', part: 'ignitionSwitch' }),
      step({ id: 'obd-2-connect', titleEn: 'Connect the scan tool to the DLC', titleAm: 'ስካነሩን ከDLC ያገናኙ', tool: 'obdScanner', part: 'dashboard', preconditions: ['obd-1-key'] }),
      step({ id: 'obd-3-read', titleEn: 'Read stored codes and freeze frame', titleAm: 'የተቀመጡ ኮዶችንና freeze frame ያንብቡ', tool: 'obdScanner', part: 'engineBlock', preconditions: ['obd-2-connect'] }),
      step({ id: 'obd-4-intake', titleEn: 'Inspect the intake for a lean-code cause', titleAm: 'ለ lean ኮድ ምክንያት አየር መግቢያውን ይመርምሩ', tool: 'hand', part: 'airFilterBox', preconditions: ['obd-3-read'] }),
      step({ id: 'obd-5-ignition', titleEn: 'Inspect coil/plug for a misfire cause', titleAm: 'ለማቃጠል ስህተት ኮይል/ፕላግ ይመርምሩ', tool: 'hand', part: 'sparkPlug', preconditions: ['obd-3-read'] }),
      step({ id: 'obd-6-verify', titleEn: 'Verify codes after repair', titleAm: 'ከጥገና በኋላ ኮዶችን ያረጋግጡ', tool: 'obdScanner', part: 'dashboard', preconditions: ['obd-4-intake', 'obd-5-ignition'] }),
    ],
  },
  {
    id: 'training_brakes_tyres',
    title: { en: 'Brake & Tyre Inspection', am: 'የብሬክና ጎማ መመርመር' },
    unit: 'Brakes',
    timeMinutes: 20,
    cameraView: 'brakes',
    summaryEn: 'Lift and support safely, remove the wheel and inspect pads, fluid and tyre condition.',
    summaryAm: 'በአስተማማኝ ሁኔታ ማንሳትና መደገፍ፣ ጎማ ማውጣትና ንጣፎችን፣ ፈሳሽንና ጎማውን መመርመር።',
    requiredTools: ['jack', 'jackStand', 'wrench', 'hand'],
    objectivesEn: ['Support the car before wheel removal.', 'Inspect pad and fluid condition.', 'Check tyre tread and sidewall.'],
    objectivesAm: ['ጎማ ከማውጣት በፊት ተሽከርካሪውን መደገፍ።', 'የንጣፍና የፈሳሽ ሁኔታን መመርመር።', 'የጎማ ጥልቀትና የጎን ግድግዳ ማረጋገጥ።'],
    safety: {
      en: 'Chock the rear wheels. Lift at the jack point and support on axle stands before removing a wheel. Never rely on the jack.',
      am: 'የኋላ ጎማዎችን ያግዱ። ጎማ ከማውጣት በፊት በጃክ ነጥብ ያንሱና በድጋፍ ማቆሚያዎች ይደግፉ። በጃክ ብቻ አይተማመኑ።',
    },
    steps: [
      step({ id: 'brk-1-lift', titleEn: 'Lift at the reinforced jack point', titleAm: 'በተጠናከረው የጃክ ነጥብ ያንሱ', tool: 'jack', part: 'jackPoint', safety: true, points: 15 }),
      step({ id: 'brk-2-stands', titleEn: 'Support on axle stands', titleAm: 'በድጋፍ ማቆሚያዎች ይደግፉ', tool: 'jackStand', part: 'jackPoint', safety: true, points: 15, preconditions: ['brk-1-lift'] }),
      step({ id: 'brk-3-wheel', titleEn: 'Remove the front left wheel', titleAm: 'የፊት ግራ ጎማውን ያውጡ', tool: 'wrench', part: 'frontWheel', preconditions: ['brk-2-stands'] }),
      step({ id: 'brk-4-pads', titleEn: 'Inspect brake pad thickness', titleAm: 'የብሬክ ንጣፍ ውፍረትን ይመርምሩ', tool: 'hand', part: 'brakeCaliper' }),
      step({ id: 'brk-5-fluid', titleEn: 'Check brake fluid level', titleAm: 'የብሬክ ፈሳሽ ደረጃ ያረጋግጡ', tool: 'hand', part: 'brakeMasterCylinder' }),
      step({ id: 'brk-6-tread', titleEn: 'Inspect tyre tread and sidewall', titleAm: 'የጎማ ጥልቀትና ጎን ግድግዳ ይመርምሩ', tool: 'hand', part: 'frontWheel' }),
    ],
  },
  {
    id: ENGINE_BAY_TOUR_TASK_ID,
    title: { en: 'Guided Engine Bay Tour', am: 'የሞተር ክፍል የሚመራ ጉብኝት' },
    unit: 'Engine bay orientation',
    timeMinutes: 15,
    cameraView: 'engine',
    summaryEn: 'Identify the main service points in order, with camera focus and bilingual explanations. Identification only.',
    summaryAm: 'ዋናዎቹን የአገልግሎት ነጥቦች በቅደም ተከተል ይለዩ፤ ካሜራ ያተኩራል፣ በእንግሊዝኛና በአማርኛ ያብራራል። መለየት ብቻ ነው።',
    requiredTools: ['hand'],
    objectivesEn: ['Locate each major engine-bay component.', 'Read its function and safety note.', 'Complete all identification steps in order.'],
    objectivesAm: ['እያንዳንዱን ዋና የሞተር ክፍል አካል መፈለግ።', 'ተግባሩንና የደህንነት ማስታወሻውን ማንበብ።', 'ሁሉንም የመለያ ደረጃዎች በቅደም ተከተል ማጠናቀቅ።'],
    safety: {
      en: 'Engine OFF and cool. This is an identification tour only: do not remove covers, open the cooling system, or touch electrical terminals.',
      am: 'ሞተሩ OFF እና ቀዝቅዞ መሆን አለበት። ይህ የመለያ ጉብኝት ብቻ ነው፦ ክዳኖችን አያስወግዱ፣ የቀዝቃዛ ስርዓቱን አትክፈቱ፣ የኤሌክትሪክ ተርሚናሎችንም አይንኩ።',
    },
    steps: [
      step({ id: 'tour-battery', titleEn: 'Identify the 12V battery', titleAm: 'የ12V ባትሪውን ይለዩ', tool: 'hand', part: 'battery', points: 5, penalty: 2, instructionEn: 'Locate the battery box in the engine bay. It stores energy for starting and stabilises system voltage.', instructionAm: 'በሞተር ክፍሉ ውስጥ ያለውን የባትሪ ሳጥን ይፈልጉ። ለማስነሳት ኃይል ያከማቻል፤ የስርዓት ቮልቴጅንም ያረጋጋል።' }),
      step({ id: 'tour-battery-positive', titleEn: 'Identify the positive terminal', titleAm: 'አዎንታዊውን ተርሚናል ይለዩ', tool: 'hand', part: 'batteryPositive', points: 5, penalty: 2, instructionEn: 'Find the positive terminal, usually with a red cover or marking. Disconnect the negative first in real service.', instructionAm: 'ብዙውን ጊዜ ቀይ ክዳን ወይም ምልክት ያለውን አዎንታዊ ተርሚናል ያግኙ። በእውነተኛ አገልግሎት መጀመሪያ ኔጌቲቭን ይንቀሉ።' }),
      step({ id: 'tour-battery-negative', titleEn: 'Identify the negative terminal', titleAm: 'አሉታዊውን ተርሚናል ይለዩ', tool: 'hand', part: 'batteryNegative', points: 5, penalty: 2, instructionEn: 'Find the negative terminal, usually black and marked NEG or −. It is the first terminal to disconnect.', instructionAm: 'ብዙውን ጊዜ ጥቁር ሆኖ NEG ወይም − የተጻፈበትን አሉታዊ ተርሚናል ያግኙ። በመጀመሪያ የሚነቀለው ተርሚናል ነው።' }),
      step({ id: 'tour-alternator', titleEn: 'Identify the alternator', titleAm: 'አልተርኔተሩን ይለዩ', tool: 'hand', part: 'alternator', points: 5, penalty: 2, instructionEn: 'Find the belt-driven alternator. It generates charging current when the engine runs.', instructionAm: 'በቀበቶ የሚሽከረከረውን አልተርኔተር ያግኙ። ሞተሩ ሲሰራ የቻርጅ ጅረት ያመነጫል።' }),
      step({ id: 'tour-starter', titleEn: 'Identify the starter motor', titleAm: 'ስታርተሩን ይለዩ', tool: 'hand', part: 'starter', points: 5, penalty: 2, instructionEn: 'Locate the starter motor near the transmission bell housing. It cranks the engine.', instructionAm: 'በማርሽ ሳጥን ደወል አጠገብ ያለውን ስታርተር ይፈልጉ። ሞተሩን ያሽከረክራል።' }),
      step({ id: 'tour-fuse-box', titleEn: 'Identify the fuse and relay box', titleAm: 'የፊውዝና ሪሌይ ሳጥኑን ይለዩ', tool: 'hand', part: 'fuseBox', points: 5, penalty: 2, instructionEn: 'Find the fuse/relay box. It protects circuits and switches high-current loads.', instructionAm: 'የፊውዝ/ሪሌይ ሳጥኑን ያግኙ። ወረዳዎችን ይከላከላል፤ ከፍተኛ ጅረት የሚጠቀሙ ጫናዎችንም ያቀያይራል።' }),
      step({ id: 'tour-air-filter', titleEn: 'Identify the air filter housing', titleAm: 'የአየር ማጣሪያ ሳጥኑን ይለዩ', tool: 'hand', part: 'airFilterBox', points: 5, penalty: 2, instructionEn: 'Find the air filter box. It cleans intake air before the engine.', instructionAm: 'የአየር ማጣሪያ ሳጥኑን ያግኙ። አየር ወደ ሞተሩ ከመግባቱ በፊት ያጣራል።' }),
      step({ id: 'tour-throttle', titleEn: 'Identify the throttle body', titleAm: 'የስሮትል አካሉን ይለዩ', tool: 'hand', part: 'throttleBody', points: 5, penalty: 2, instructionEn: 'Find the throttle body between the intake hose and manifold. It controls airflow.', instructionAm: 'በአየር መግቢያ ቱቦና በማነጣጠሪያው መካከል ያለውን የስሮትል አካል ያግኙ። የአየር ፍሰትን ይቆጣጠራል።' }),
      step({ id: 'tour-radiator', titleEn: 'Identify the radiator', titleAm: 'ራዲያተሩን ይለዩ', tool: 'hand', part: 'radiator', points: 5, penalty: 2, instructionEn: 'Find the radiator at the front of the engine bay. It releases coolant heat. Never open the cap when hot.', instructionAm: 'በሞተር ክፍሉ ፊት ያለውን ራዲያተር ያግኙ። የቀዝቃዛ ፈሳሽ ሙቀትን ያስወጣል። ሞቃት ሳለ ክዳኑን በፍጹም አትክፈቱ።' }),
      step({ id: 'tour-coolant-reservoir', titleEn: 'Identify the coolant reservoir', titleAm: 'የቀዝቃዛ ፈሳሽ መያዣውን ይለዩ', tool: 'hand', part: 'coolantReservoir', points: 5, penalty: 2, instructionEn: 'Find the translucent coolant reservoir. Check its level only when the engine is cold.', instructionAm: 'ግልጽ የሆነውን የቀዝቃዛ ፈሳሽ መያዣ ያግኙ። ደረጃውን የሚመረምሩት ሞተሩ ቀዝቅዞ ሲሆን ብቻ ነው።' }),
      step({ id: 'tour-oil-filler', titleEn: 'Identify the oil filler cap', titleAm: 'የዘይት መሙያ ክዳኑን ይለዩ', tool: 'hand', part: 'oilFillerCap', points: 5, penalty: 2, instructionEn: 'Find the oil filler cap on the engine top. Clean around it before opening in real service.', instructionAm: 'በሞተሩ አናት ላይ ያለውን የዘይት መሙያ ክዳን ያግኙ። በእውነተኛ አገልግሎት ከመክፈትዎ በፊት አካባቢውን ያጽዱ።' }),
      step({ id: 'tour-oil-filter', titleEn: 'Identify the oil filter', titleAm: 'የዘይት ማጣሪያውን ይለዩ', tool: 'hand', part: 'oilFilter', points: 5, penalty: 2, instructionEn: 'Find the oil filter canister on the engine side. It filters engine oil.', instructionAm: 'በሞተሩ ጎን ያለውን የዘይት ማጣሪያ ጣሳ ያግኙ። የሞተር ዘይትን ያጣራል።' }),
      step({ id: 'tour-oil-pan', titleEn: 'Identify the oil sump', titleAm: 'የዘይት ማጠራቀሚያውን ይለዩ', tool: 'hand', part: 'oilPan', points: 5, penalty: 2, instructionEn: 'Locate the oil pan under the engine. It stores the oil returned by the pump.', instructionAm: 'ከሞተሩ በታች ያለውን የዘይት ማጠራቀሚያ ይፈልጉ። በፓምፑ የተመለሰውን ዘይት ያከማቻል።' }),
      step({ id: 'tour-drain-plug', titleEn: 'Identify the oil drain plug', titleAm: 'የዘይት ማፍሰሻ መዝጊያውን ይለዩ', tool: 'hand', part: 'oilDrainPlug', points: 5, penalty: 2, instructionEn: 'Find the drain plug at the lowest point of the oil pan. Undercar access requires jack stands, never a jack alone.', instructionAm: 'በዘይት ማጠራቀሚያው ዝቅተኛ ነጥብ ላይ ያለውን መዝጊያ ያግኙ። ከታች መሥራት የጃክ ስታንዶች ይፈልጋል፤ በጃክ ብቻ አይደለም።' }),
    ],
  },
];

export function getTrainingTask(taskId: string): WorkshopTrainingTask | undefined {
  return WORKSHOP_TRAINING_TASKS.find((task) => task.id === taskId);
}
