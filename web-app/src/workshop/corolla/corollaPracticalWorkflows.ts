export interface CorollaPracticalWorkflowStep {
  id: string;
  titleEn: string;
  titleAm: string;
  instructionEn: string;
  instructionAm: string;
}

export interface CorollaPracticalWorkflow {
  id: string;
  code: 'A' | 'B' | 'C' | 'D' | 'E';
  titleEn: string;
  titleAm: string;
  objectiveEn: string;
  objectiveAm: string;
  focusComponentId?: string;
  steps: readonly CorollaPracticalWorkflowStep[];
}

export const COROLLA_PRACTICAL_WORKFLOWS: readonly CorollaPracticalWorkflow[] = [
  {
    id: 'wf_start_engine',
    code: 'A',
    titleEn: 'Start Engine',
    titleAm: 'ሞተሩን ማስነሳት',
    objectiveEn: 'Complete the simulated start sequence and observe starter, RPM and running feedback.',
    objectiveAm: 'የማስነሻ ቅደም ተከተሉን በማስመሰያ ያጠናቅቁ፤ ስታርተር፣ RPM እና የሩጫ ምላሽን ይመልከቱ።',
    focusComponentId: 'cor_eng_1zzfe',
    steps: [
      {
        id: 'open_engine_service',
        titleEn: 'Open Engine Service',
        titleAm: 'የሞተር አገልግሎት ክፈት',
        instructionEn: 'Open the Engine Service panel and view the engine bay so the start controls are visible.',
        instructionAm: 'የሞተር አገልግሎት ክፍልን ክፈቱና የሞተር ክፍሉን ይመልከቱ።',
      },
      {
        id: 'key_on',
        titleEn: 'Turn Ignition ON',
        titleAm: 'ኢግኒሽን አብራ',
        instructionEn: 'Press Key ON. The ignition state must be IGNITION ON before START will be accepted.',
        instructionAm: 'Key ON ን ይጫኑ። START ከመቀበሉ በፊት ኢግኒሽን በ IGNITION ON መሆን አለበት።',
      },
      {
        id: 'prepare_interlock',
        titleEn: 'Prepare start interlock',
        titleAm: 'የማስነሻ መከላከያን አዘጋጅ',
        instructionEn: 'For C59 press and hold the clutch pedal; for A245E select P or N. Ensure the simulated fault is None.',
        instructionAm: 'ለC59 ክላች ፔዳሉን ተጭነው ይያዙ፤ ለA245E P ወይም N ይምረጡ። የማስመሰያ ስህተቱ None መሆኑን ያረጋግጡ።',
      },
      {
        id: 'starter_engaged',
        titleEn: 'Engage starter',
        titleAm: 'ስታርተሩን አስገባ',
        instructionEn: 'Press Key START and observe CRANKING with the starter engaged and RPM moving.',
        instructionAm: 'Key START ን ይጫኑ፤ ስታርተሩ ተሰርቶ CRANKING እና RPM ሲንቀሳቀስ ይመልከቱ።',
      },
      {
        id: 'engine_running',
        titleEn: 'Confirm engine running',
        titleAm: 'ሞተሩ መሮጡን አረጋግጥ',
        instructionEn: 'Wait for the simulated start to finish and confirm the RUNNING state with the internal mechanism active.',
        instructionAm: 'የማስመሰያው ማስነሻ እስኪጠናቀቅ ይጠብቁ፤ ሞተሩ RUNNING መሆኑንና ውስጣዊ ዘዴው እንደሚንቀሳቀስ ያረጋግጡ።',
      },
    ],
  },
  {
    id: 'wf_identify_sensors',
    code: 'B',
    titleEn: 'Identify Engine Sensors',
    titleAm: 'የሞተር ሴንሰሮችን መለየት',
    objectiveEn: 'Select and focus the main engine sensors in the 3D engine bay and review their educational role.',
    objectiveAm: 'በ3D የሞተር ክፍል ውስጥ ዋና ሴንሰሮችን መርጠው ተግባራቸውን ይመልከቱ።',
    focusComponentId: 'cor_sensor_ckp',
    steps: [
      {
        id: 'select_ckp_3d',
        titleEn: 'Locate CKP',
        titleAm: 'CKP ን ፈልግ',
        instructionEn: 'Select the Crankshaft Position Sensor in the 3D engine bay or component list.',
        instructionAm: 'የክራንክሻፍት አቀማመጥ ሴንሰርን (CKP) ይምረጡ።',
      },
      {
        id: 'select_cmp_3d',
        titleEn: 'Locate CMP',
        titleAm: 'CMP ን ፈልግ',
        instructionEn: 'Select the Camshaft Position Sensor near the cylinder head.',
        instructionAm: 'በሲሊንደር ሄድ አጠገብ ያለውን የካምሻፍት አቀማመጥ ሴንሰር (CMP) ይምረጡ።',
      },
      {
        id: 'select_ect_3d',
        titleEn: 'Locate ECT',
        titleAm: 'ECT ን ፈልግ',
        instructionEn: 'Select the Engine Coolant Temperature sensor at the thermostat/water outlet.',
        instructionAm: 'በቴርሞስታት/የውሃ መውጫ ላይ ያለውን ECT ሴንሰር ይምረጡ።',
      },
      {
        id: 'select_air_3d',
        titleEn: 'Locate an intake sensor',
        titleAm: 'የአየር መግቢያ ሴንሰር ፈልግ',
        instructionEn: 'Select either the MAF sensor in the intake tract or the TPS on the throttle body.',
        instructionAm: 'MAF ወይም TPS ሴንሰርን ይምረጡ።',
      },
      {
        id: 'select_o2_3d',
        titleEn: 'Locate an oxygen sensor',
        titleAm: 'የኦክሲጅን ሴንሰር ፈልግ',
        instructionEn: 'Select the upstream or downstream heated oxygen sensor.',
        instructionAm: 'የፊት ወይም የኋላ ሙቀት-ኦክሲጅን ሴንሰርን ይምረጡ።',
      },
      {
        id: 'focus_sensor',
        titleEn: 'Focus a sensor',
        titleAm: 'ሴንሰርን አትኩር',
        instructionEn: 'Use Focus Camera on a selected sensor to inspect its approximate 3D position.',
        instructionAm: 'የተመረጠውን ሴንሰር በ Focus Camera በማየት ግምታዊ ቦታውን ይመልከቱ።',
      },
    ],
  },
  {
    id: 'wf_inspect_harness',
    code: 'C',
    titleEn: 'Inspect Wiring Harness',
    titleAm: 'የሽቦ ማሰሪያውን መመርመር',
    objectiveEn: 'Inspect routed branches, wires, connectors and sensors and synchronize the selected item with the EWD533U viewer.',
    objectiveAm: 'የተሰሩ የሽቦ ቅርንጫፎችን፣ ማገናኛዎችንና ሴንሰሮችን ይመርምሩ፤ ከEWD533U ማሳያ ጋር ያመሳስሉ።',
    focusComponentId: 'cor_harness_main',
    steps: [
      {
        id: 'open_harness_view',
        titleEn: 'Open harness view',
        titleAm: 'የሽቦ ማሰሪያ እይታ ክፈት',
        instructionEn: 'Use Wiring Harness View or select View modes → Internal mechanism with Harness Overlay.',
        instructionAm: 'Wiring Harness View ን ይጠቀሙ ወይም Internal mechanism እና Harness Overlay ን ይምረጡ።',
      },
      {
        id: 'select_wire_3d',
        titleEn: 'Select a harness branch',
        titleAm: 'የሽቦ ቅርንጫፍ ምረጥ',
        instructionEn: 'Click a colored harness wire in 3D or select a branch chip in Wiring Mode.',
        instructionAm: 'በ3D የቀለም ሽቦ ይጫኑ ወይም በ Wiring Mode የቅርንጫፍ ምርጫ ይጠቀሙ።',
      },
      {
        id: 'select_connector_3d',
        titleEn: 'Select a connector',
        titleAm: 'ማገናኛ ምረጥ',
        instructionEn: 'Select one of the harness connector markers (ECM, relay, battery, starter, alternator, coils, injectors or sensor junction).',
        instructionAm: 'የማገናኛ ምልክቶችን (ECM፣ ሪሌይ፣ ባትሪ፣ ስታርተር፣ አልተርኔተር፣ ኮይል፣ ኢንጀክተር ወይም ሴንሰር መገናኛ) ይምረጡ።',
      },
      {
        id: 'select_sensor_3d',
        titleEn: 'Select a sensor',
        titleAm: 'ሴንሰር ምረጥ',
        instructionEn: 'Click an engine sensor to see its connected harness branch highlight amber.',
        instructionAm: 'የሞተር ሴንሰር ይጫኑ፤ የተገናኘው የሽቦ ቅርንጫፍ በብርቱካን ቀለም ይታያል።',
      },
      {
        id: 'sync_diagram',
        titleEn: 'Synchronize the diagram',
        titleAm: 'ሥዕሉን አመሳስል',
        instructionEn: 'Open Wiring Mode from the selected component/branch to review the synchronized circuit and EWD533U source.',
        instructionAm: 'ከተመረጠው ክፍል/ቅርንጫፍ Wiring Mode ን ከፍተው የተመሳሰለውን ሰርኪውትና EWD533U ምንጭ ይመልከቱ።',
      },
    ],
  },
  {
    id: 'wf_diagnose_start',
    code: 'D',
    titleEn: 'Diagnose Starting Problem',
    titleAm: 'የማስነሻ ችግርን መመርመር',
    objectiveEn: 'Inject a simulated fault, observe the failed start, inspect a related component and recover to RUNNING.',
    objectiveAm: 'የማስመሰያ ስህተት አስገብተው ያልተሳካ ማስነሻን ይመልከቱ፣ ተዛማጅ ክፍል ይመርምሩ፣ ከዚያ ወደ RUNNING ይመልሱ።',
    focusComponentId: 'cor_start_starter',
    steps: [
      {
        id: 'inject_fault',
        titleEn: 'Inject a simulated fault',
        titleAm: 'የማስመሰያ ስህተት አስገባ',
        instructionEn: 'In Engine Service, choose a fault other than None (for example Weak battery or Starter control circuit fault).',
        instructionAm: 'በ Engine Service ውስጥ ከ None ውጪ ያለ ስህተት ይምረጡ።',
      },
      {
        id: 'attempt_start',
        titleEn: 'Attempt to start',
        titleAm: 'ማስነሳት ሞክር',
        instructionEn: 'Turn Key ON and press Key START with the fault active.',
        instructionAm: 'Key ON ን አድርገው ስህተቱ እያለ Key START ን ይጫኑ።',
      },
      {
        id: 'observe_stalled',
        titleEn: 'Observe failed start',
        titleAm: 'ያልተሳካውን ማስነሻ ተመልከት',
        instructionEn: 'Review the stalled state and educational explanation showing which condition failed.',
        instructionAm: 'የ STALLED ሁኔታና የትኛው ሁኔታ እንዳልተሟላ የሚያሳየውን ማብራሪያ ይመልከቱ።',
      },
      {
        id: 'inspect_related_3d',
        titleEn: 'Inspect related component',
        titleAm: 'ተዛማጅ ክፍል መርምር',
        instructionEn: 'Select a related 3D component or wiring branch for the selected fault (starter/battery for start faults, ignition/sensor branch for crank-no-fire).',
        instructionAm: 'ከስህተቱ ጋር የተዛመደ የ3D ክፍል ወይም የሽቦ ቅርንጫፍ ይምረጡ።',
      },
      {
        id: 'recover_running',
        titleEn: 'Recover to RUNNING',
        titleAm: 'ወደ RUNNING መልስ',
        instructionEn: 'Set the fault back to None and complete a healthy start.',
        instructionAm: 'ስህተቱን ወደ None ይመልሱና ጤናማ ማስነሻ ያጠናቅቁ።',
      },
    ],
  },
  {
    id: 'wf_inspect_internal',
    code: 'E',
    titleEn: 'Inspect Internal Engine Movement',
    titleAm: 'የሞተር ውስጣዊ እንቅስቃሴን መመልከት',
    objectiveEn: 'Run the engine, change views and throttle, and observe pistons, crankshaft, cams, valves, timing chain and oil circulation.',
    objectiveAm: 'ሞተሩን አስነስተው እይታና ትሮትል ይቀይሩ፤ ፒስተኖችን፣ ክራንክሻፍትን፣ ካሞችን፣ ቫልቮችን፣ ቻይንና ዘይት ዝውውርን ይመልከቱ።',
    focusComponentId: 'cor_eng_1zzfe',
    steps: [
      {
        id: 'engine_running',
        titleEn: 'Run the engine',
        titleAm: 'ሞተሩን አስኪድ',
        instructionEn: 'Start the engine and confirm RUNNING with RPM above idle.',
        instructionAm: 'ሞተሩን አስነስተው RUNNING መሆኑንና RPM ከአለፍ በላይ መሆኑን ያረጋግጡ።',
      },
      {
        id: 'open_cutaway',
        titleEn: 'Open Cutaway view',
        titleAm: 'Cutaway እይታ ክፈት',
        instructionEn: 'Switch to View modes → Cutaway view to see the engine casing become transparent.',
        instructionAm: 'ወደ Cutaway view ይቀይሩ፤ የሞተር ካዝናው ግልጽ ሆኖ ይታያል።',
      },
      {
        id: 'open_internal',
        titleEn: 'Open Internal mechanism view',
        titleAm: 'Internal mechanism እይታ ክፈት',
        instructionEn: 'Switch to View modes → Internal mechanism to hide the casing and occluding ancillaries.',
        instructionAm: 'ወደ Internal mechanism ይቀይሩ፤ ካዝናውና የሚከላከሉ ክፍሎች ይደበቃሉ።',
      },
      {
        id: 'adjust_throttle',
        titleEn: 'Raise throttle',
        titleAm: 'ትሮትል ከፍ አድርግ',
        instructionEn: 'Increase the simulated throttle above 0% and observe faster piston/crankshaft motion.',
        instructionAm: 'የማስመሰያውን ትሮትል ከ0% በላይ ከፍ አድርጉ፤ የፒስተን/ክራንክሻፍት እንቅስቃሴ ፍጥነት ይጨምራል።',
      },
      {
        id: 'open_xray_or_exploded',
        titleEn: 'Compare another view',
        titleAm: 'ሌላ እይታ አወዳድር',
        instructionEn: 'Compare X-ray or Exploded view, then review the labeled educational approximation note.',
        instructionAm: 'X-ray ወይም Exploded እይታን ያወዳድሩ፤ ስያሜው ትምህርታዊ ግምት መሆኑን ያስታውሱ።',
      },
    ],
  },
];

export function getCorollaPracticalWorkflow(id: string | null | undefined): CorollaPracticalWorkflow | undefined {
  if (!id) return undefined;
  return COROLLA_PRACTICAL_WORKFLOWS.find((workflow) => workflow.id === id);
}

export function getDefaultWorkflowSteps(): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const workflow of COROLLA_PRACTICAL_WORKFLOWS) {
    result[workflow.id] = [];
  }
  return result;
}
