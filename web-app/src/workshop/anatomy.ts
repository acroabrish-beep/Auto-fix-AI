import {
  WORKSHOP_PARTS,
  type CameraView,
  type WorkshopPartId,
  type WorkshopSystemId,
} from './workshopData';

/**
 * Full-vehicle anatomy catalogue used by the System Tour.
 *
 * Every entry either points at a real 3D part that exists in WorkshopScene
 * (`partId`) or is explicitly marked `missing3d`. Nothing here claims that a
 * decorative mesh is a complete mechanical model.
 */

export type AnatomyGroupId =
  | 'body_frame'
  | 'engine_subsystems'
  | 'transmission_drivetrain'
  | 'suspension_wheels'
  | 'control_systems'
  | 'electrical_equipment';

export interface AnatomyEntry {
  id: string;
  label: string;
  labelAm?: string;
  function: string;
  functionAm?: string;
  /** Existing interactive 3D part, when the anatomy item is modelled. */
  partId?: WorkshopPartId;
  /** Set when no 3D model exists in this prototype. */
  missing3d?: boolean;
  cameraView: CameraView;
  workshopSystem: WorkshopSystemId;
}

export interface AnatomyGroup {
  id: AnatomyGroupId;
  label: string;
  labelAm: string;
  summary: string;
  summaryAm: string;
  entries: AnatomyEntry[];
}

export const ANATOMY_GROUPS: readonly AnatomyGroup[] = [
  {
    id: 'body_frame',
    label: 'Body & Frame',
    labelAm: 'አካልና ቻሲስ',
    summary: 'Body shell, doors, hood, trunk and the structural concept of the chassis.',
    summaryAm: 'የመኪናው አካል፣ በሮች፣ ካፖርት፣ ትራንክና የቻሲስ መዋቅር።',
    entries: [
      { id: 'hood', label: 'Bonnet / hood', labelAm: 'ካፖርት', function: 'Covers the engine bay and gives service access.', functionAm: 'የሞተር ክፍሉን የሚሸፍንና ለአገልግሎት መክፈቻ የሚሰጥ።', partId: 'hood', cameraView: 'exterior', workshopSystem: 'body' },
      { id: 'left-door', label: 'Left door', labelAm: 'የግራ በር', function: 'Cabin access, window regulator and side-impact beam.', functionAm: 'የካቢን መግቢያ፣ የመስኮት ማንሻና የጎን ድንጋጤ መከላከያ።', partId: 'leftDoor', cameraView: 'exterior', workshopSystem: 'body' },
      { id: 'right-door', label: 'Right door', labelAm: 'የቀኝ በር', function: 'Cabin access and window control.', functionAm: 'የካቢን መግቢያና የመስኮት መቆጣጠሪያ።', partId: 'rightDoor', cameraView: 'exterior', workshopSystem: 'body' },
      { id: 'trunk', label: 'Boot / trunk', labelAm: 'ትራንክ', function: 'Luggage compartment and rear electrical access.', functionAm: 'የሸክላ ማስቀመጫና የኋላ ኤሌክትሪክ መዳረሻ።', partId: 'trunk', cameraView: 'exterior', workshopSystem: 'body' },
      { id: 'unibody', label: 'Unibody structure', labelAm: 'ዩኒቦዲ መዋቅር', function: 'Welded body-and-floor structure used by most passenger cars.', functionAm: 'አብዛኞቹ ተሳፋሪ መኪኖች የሚጠቀሙበት የተጣበቀ አካልና ወለል መዋቅር።', missing3d: true, cameraView: 'exterior', workshopSystem: 'body' },
      { id: 'body-on-frame', label: 'Body-on-frame chassis', labelAm: 'ቦዲ-ኦን-ፍሬም ቻሲስ', function: 'Separate ladder frame under the body, common on trucks.', functionAm: 'ከአካሉ በታች የተለየ የመሰላል ፍሬም፣ በተለይ በጭነት መኪኖች ላይ።', missing3d: true, cameraView: 'underbody', workshopSystem: 'underbody' },
      { id: 'body-mounts', label: 'Body mounting points', labelAm: 'የአካል ማጣበቂያ ነጥቦች', function: 'Rubber-isolated mounts that connect body to frame.', functionAm: 'አካሉንና ፍሬሙን የሚያገናኙ የጎማ ማጣበቂያዎች።', missing3d: true, cameraView: 'underbody', workshopSystem: 'underbody' },
    ],
  },
  {
    id: 'engine_subsystems',
    label: 'Engine & Subsystems',
    labelAm: 'ሞተርና ንዑስ ስርዓቶች',
    summary: 'Four-cylinder four-stroke engine, intake, exhaust, fuel, cooling and lubrication.',
    summaryAm: 'አራት ሲሊንደር አራት-ስትሮክ ሞተር፣ የአየር መግቢያ፣ ማስወጫ፣ ነዳጅ፣ ማቀዝቀዣና ቅባት ስርዓቶች።',
    entries: [
      { id: 'engine-block', label: 'Cylinder block', labelAm: 'ሲሊንደር ብሎክ', function: 'Houses cylinders, crankshaft and coolant passages.', functionAm: 'ሲሊንደሮችን፣ ክራንክሻፍትንና የቀዘቀዣ መስመሮችን የሚይዝ።', partId: 'engineBlock', cameraView: 'engine', workshopSystem: 'engine' },
      { id: 'valve-cover', label: 'Valve cover', labelAm: 'የቫልቭ ክዳን', function: 'Seals the cylinder head and mounts the oil filler cap.', functionAm: 'የሲሊንደር ራስን የሚዘጋና የዘይት መሙያ ክዳን የሚሰካበት።', partId: 'valveCover', cameraView: 'engine', workshopSystem: 'engine' },
      { id: 'spark-plug', label: 'Spark plug', labelAm: 'ስፓርክ ፕላግ', function: 'Ignites the compressed air/fuel mixture.', functionAm: 'የተጨመቀውን የአየር/ነዳጅ ድብልቅ የሚያቀጣጥል።', partId: 'sparkPlug', cameraView: 'engine', workshopSystem: 'engine' },
      { id: 'pistons', label: 'Pistons (4)', labelAm: 'ፒስቶኖች (4)', function: 'Convert combustion pressure into linear motion.', functionAm: 'የቃጠሎ ግፊትን ወደ መስመራዊ እንቅስቃሴ የሚቀይሩ።', partId: 'pistons', cameraView: 'engine', workshopSystem: 'engine' },
      { id: 'crankshaft', label: 'Crankshaft & pulley', labelAm: 'ክራንክሻፍትና ፑሊ', function: 'Converts linear piston motion into rotation.', functionAm: 'የፒስቶኖችን መስመራዊ እንቅስቃሴ ወደ ማሽከርከር የሚቀይር።', partId: 'crankshaft', cameraView: 'engine', workshopSystem: 'engine' },
      { id: 'valves', label: 'Intake & exhaust valves', labelAm: 'የመግቢያና ማስወጫ ቫልቮች', function: 'Control gas flow for each four-stroke phase.', functionAm: 'ለእያንዳንዱ አራት-ስትሮክ ደረጃ የጋዝ ፍሰትን የሚቆጣጠሩ።', partId: 'valves', cameraView: 'engine', workshopSystem: 'engine' },
      { id: 'radiator', label: 'Radiator', labelAm: 'ራዲያተር', function: 'Rejects engine heat to the air.', functionAm: 'የሞተሩን ሙቀት ወደ አየር የሚያስወጣ።', partId: 'radiator', cameraView: 'engine', workshopSystem: 'cooling' },
      { id: 'air-filter-housing', label: 'Air filter housing', labelAm: 'የአየር ማጣሪያ ሳጥን', function: 'Holds the intake air filter.', functionAm: 'የአየር ማጣሪያውን የሚይዝ።', partId: 'airFilterBox', cameraView: 'engine', workshopSystem: 'air' },
      { id: 'oil-pan', label: 'Oil pan and drain plug', labelAm: 'የዘይት ሳጥንና ማስወጫ', function: 'Stores engine oil; lowest point for draining.', functionAm: 'የሞተር ዘይት የሚቀመጥበት፤ ለማፍሰስ ዝቅተኛው ነጥብ።', partId: 'oilPan', cameraView: 'underbody', workshopSystem: 'lubrication' },
      { id: 'oil-filter', label: 'Oil filter', labelAm: 'የዘይት ማጣሪያ', function: 'Filters abrasive particles from engine oil.', functionAm: 'በሞተር ዘይት ውስጥ ያሉ ቆሻሻዎችን የሚያጣራ።', partId: 'oilFilter', cameraView: 'engine', workshopSystem: 'lubrication' },
      { id: 'flywheel', label: 'Flywheel', labelAm: 'ፍላይዊል', function: 'Smooths rotation and transfers torque to the clutch.', functionAm: 'ማሽከርከሩን የሚያስተካክልና ማሽከርከሪያውን ወደ ክላች የሚያስተላልፍ።', missing3d: true, cameraView: 'underbody', workshopSystem: 'engine' },
      { id: 'intake-manifold', label: 'Intake manifold', labelAm: 'የአየር መግቢያ ማንፎልድ', function: 'Distributes filtered air to each cylinder.', functionAm: 'የተጣራ አየርን ወደ እያንዳንዱ ሲሊንደር የሚያከፋፍል።', missing3d: true, cameraView: 'engine', workshopSystem: 'engine' },
      { id: 'exhaust-manifold', label: 'Exhaust manifold', labelAm: 'የጭስ ማስወጫ ማንፎልድ', function: 'Collects exhaust gas from the cylinders.', functionAm: 'ከሲሊንደሮች የሚወጣውን የጭስ ጋዝ የሚሰበስብ።', missing3d: true, cameraView: 'engine', workshopSystem: 'engine' },
      { id: 'fuel-injectors', label: 'Fuel injectors and rail', labelAm: 'የነዳጅ ኢንጀክተሮችና ሬል', function: 'Atomise fuel into the intake ports.', functionAm: 'ነዳጁን ወደ መግቢያ ቱቦዎች በትንኝነት የሚረጭ።', missing3d: true, cameraView: 'engine', workshopSystem: 'engine' },
    ],
  },
  {
    id: 'transmission_drivetrain',
    label: 'Transmission & Drivetrain',
    labelAm: 'ትራንስሚሽንና ማሽከርከሪያ',
    summary: 'Gearbox, clutch, differential, axles and FWD/RWD/AWD layout concepts.',
    summaryAm: 'ጊርቦክስ፣ ክላች፣ ዲፈረንሻል፣ አክሰሎችና የFWD/RWD/AWD አቀማመጥ።',
    entries: [
      { id: 'transmission', label: 'Transmission / gearbox', labelAm: 'ትራንስሚሽን / ጊርቦክስ', function: 'Transfers engine torque to the wheels through gear ratios.', functionAm: 'የሞተርን ማሽከርከሪያ በጊር ሬሾ ወደ ጎማዎች የሚያስተላልፍ።', partId: 'transmission', cameraView: 'underbody', workshopSystem: 'engine' },
      { id: 'clutch', label: 'Clutch', labelAm: 'ክላች', function: 'Connects and disconnects engine from the manual gearbox.', functionAm: 'ሞተሩንና የእጅ ጊርቦክሱን የሚያገናኝና የሚለያይ።', missing3d: true, cameraView: 'underbody', workshopSystem: 'underbody' },
      { id: 'manual-gearbox', label: 'Manual gearbox', labelAm: 'የእጅ ጊርቦክስ', function: 'Driver-selected gear ratios through a clutch pedal.', functionAm: 'በክላች ፔዳል አማካኝነት የሚመረጡ የጊር ሬሾዎች።', missing3d: true, cameraView: 'underbody', workshopSystem: 'underbody' },
      { id: 'automatic-gearbox', label: 'Automatic gearbox', labelAm: 'አውቶማቲክ ጊርቦክስ', function: 'Hydraulic/torque-converter gear shifting without a clutch pedal.', functionAm: 'ያለ ክላች ፔዳል በሃይድሮሊክ/ቶርክ ኮንቨርተር የሚቀያየር ጊርቦክስ።', missing3d: true, cameraView: 'underbody', workshopSystem: 'underbody' },
      { id: 'differential', label: 'Differential', labelAm: 'ዲፈረንሻል', function: 'Lets drive wheels turn at different speeds in a turn.', functionAm: 'በመታጠፊያ ጊዜ ጎማዎች በተለያየ ፍጥነት እንዲንቀሳቀሱ የሚያደርግ።', missing3d: true, cameraView: 'underbody', workshopSystem: 'underbody' },
      { id: 'axle-shafts', label: 'Axle / half shafts', labelAm: 'አክሰል / ሃፍ ሻፍት', function: 'Transmit torque from differential to wheel hubs.', functionAm: 'ከዲፈረንሻል ወደ ጎማ ሃብ ማሽከርከሪያውን የሚያስተላልፍ።', missing3d: true, cameraView: 'underbody', workshopSystem: 'underbody' },
      { id: 'drivetrain-layout', label: 'FWD / RWD / AWD layout', labelAm: 'የFWD/RWD/AWD አቀማመጥ', function: 'Which wheels are driven: front, rear or all four.', functionAm: 'የትኞቹ ጎማዎች እንደሚነዱ፦ ፊት፣ ኋላ ወይም አራቱም።', missing3d: true, cameraView: 'underbody', workshopSystem: 'underbody' },
    ],
  },
  {
    id: 'suspension_wheels',
    label: 'Suspension, Wheels & Tires',
    labelAm: 'ስስቴመንት፣ ጎማና ታይር',
    summary: 'Struts, control arms, springs, steering knuckles and tyre concepts.',
    summaryAm: 'ስትራቶች፣ ኮንትሮል አርሞች፣ ስፕሪንግ፣ ንክልና የጎማ ፅንሰ-ሀሳቦች።',
    entries: [
      { id: 'strut', label: 'Suspension strut', labelAm: 'የስስቴመንት ስትራት', function: 'Carries the spring and damper; supports the corner of the vehicle.', functionAm: 'ስፕሪንግና ዳምፐርን የሚይዝ፤ የተሽከርካሪውን ጥግ የሚደግፍ።', partId: 'suspensionStrut', cameraView: 'underbody', workshopSystem: 'suspension' },
      { id: 'macpherson', label: 'MacPherson strut design', labelAm: 'የማክፈርሰን ስትራት ንድፍ', function: 'Combined spring, damper and upper suspension pivot used on many cars.', functionAm: 'በብዙ መኪኖች የሚጠቀሙበት ስፕሪንግ፣ ዳምፐርና የላይኛው መገጣጠሚያ አንድ ላይ ያለበት ንድፍ።', missing3d: true, cameraView: 'underbody', workshopSystem: 'suspension' },
      { id: 'coil-spring', label: 'Coil spring', labelAm: 'ኮይል ስፕሪንግ', function: 'Supports vehicle weight and absorbs bumps.', functionAm: 'የተሽከርካሪውን ክብደት የሚደግፍና ድንጋጤዎችን የሚስብ።', missing3d: true, cameraView: 'underbody', workshopSystem: 'suspension' },
      { id: 'shock-absorber', label: 'Shock absorber / damper', labelAm: 'ሻክ አብዘርበር', function: 'Damps spring oscillation for tyre contact.', functionAm: 'የስፕሪንጉን መንቀጥቀጥ በመቀነስ ጎማው መሬት እንዲይዝ ያደርጋል።', missing3d: true, cameraView: 'underbody', workshopSystem: 'suspension' },
      { id: 'control-arm', label: 'Control arm', labelAm: 'ኮንትሮል አርም', function: 'Connects knuckle to subframe and controls wheel geometry.', functionAm: 'ንክሉንና ሱብፍሬሙን የሚያገናኝና የጎማውን ጂኦሜትሪ የሚቆጣጠር።', missing3d: true, cameraView: 'underbody', workshopSystem: 'suspension' },
      { id: 'anti-roll-bar', label: 'Anti-roll bar', labelAm: 'አንቲ-ሮል ባር', function: 'Reduces body roll in corners.', functionAm: 'በመታጠፊያ ጊዜ የመኪናውን መወዛወዝ የሚቀንስ።', missing3d: true, cameraView: 'underbody', workshopSystem: 'suspension' },
      { id: 'subframe', label: 'Subframe & bushings', labelAm: 'ሱብፍሬምና ቡሺንጎች', function: 'Mounts suspension and isolates vibration from the body.', functionAm: 'ስስቴመንቱን የሚሰካና ንዝረትን ከአካሉ የሚለይ።', missing3d: true, cameraView: 'underbody', workshopSystem: 'suspension' },
      { id: 'knuckle-hub', label: 'Steering knuckle & wheel hub', labelAm: 'ንክልና ዊል ሃብ', function: 'Carries the wheel bearing, brake and steering pivot.', functionAm: 'የጎማ ቤሪንግ፣ ብሬክና የስቲሪንግ መገጣጠሚያ የሚይዝ።', missing3d: true, cameraView: 'underbody', workshopSystem: 'suspension' },
      { id: 'torsion-bar', label: 'Torsion bar', labelAm: 'ቶርሽን ባር', function: 'Uses metal twist as a spring on some vehicles.', functionAm: 'በአንዳንድ መኪኖች የብረት መጠመዝ እንደ ስፕሪንግ የሚያገለግልበት።', missing3d: true, cameraView: 'underbody', workshopSystem: 'suspension' },
    ],
  },
  {
    id: 'control_systems',
    label: 'Control Systems',
    labelAm: 'መቆጣጠሪያ ስርዓቶች',
    summary: 'Steering, braking, throttle/engine control and gear selection.',
    summaryAm: 'ስቲሪንግ፣ ብሬክ፣ ትሮትል/የሞተር ቁጥጥርና የጊር ምርጫ።',
    entries: [
      { id: 'steering-wheel', label: 'Steering wheel', labelAm: 'ስቲሪንግ ዊል', function: 'Driver input to the steering system.', functionAm: 'የአሽከርካሪው የስቲሪንግ ግብዓት።', partId: 'steeringWheel', cameraView: 'interior', workshopSystem: 'body' },
      { id: 'dashboard', label: 'Instrument cluster', labelAm: 'ዳሽቦርድ መለኪያ', function: 'Shows speed, warnings and battery status.', functionAm: 'ፍጥነት፣ ማስጠንቀቂያዎችና የባትሪ ሁኔታ ያሳያል።', partId: 'dashboard', cameraView: 'interior', workshopSystem: 'body' },
      { id: 'ignition-switch', label: 'Ignition switch', labelAm: 'የመቀጣጠያ ቁልፍ', function: 'Selects Off, Accessory, Crank and Run.', functionAm: 'Off፣ Accessory፣ Crank እና Run ሁኔታዎችን ይመርጣል።', partId: 'ignitionSwitch', cameraView: 'interior', workshopSystem: 'body' },
      { id: 'brake-master', label: 'Brake master cylinder', labelAm: 'የብሬክ ማስተር ሲሊንደር', function: 'Pressurises hydraulic brake fluid.', functionAm: 'የብሬክ ፈሳሹን በግፊት ያስተላልፋል።', partId: 'brakeMasterCylinder', cameraView: 'engine', workshopSystem: 'brakes' },
      { id: 'steering-rack', label: 'Steering rack', labelAm: 'የስቲሪንግ ራክ', function: 'Converts wheel rotation into lateral tie-rod movement.', functionAm: 'የስቲሪንግ ዊሉን ማሽከርከር ወደ ጎን እንቅስቃሴ ይቀይራል።', missing3d: true, cameraView: 'underbody', workshopSystem: 'suspension' },
      { id: 'throttle-control', label: 'Throttle / engine control', labelAm: 'ትሮትል / የሞተር ቁጥጥር', function: 'Pedal input to the throttle body or electronic actuator.', functionAm: 'የፔዳል ግብዓት ወደ ትሮትል ቦዲ ወይም ኤሌክትሮኒክ አንቀሳቃሽ።', missing3d: true, cameraView: 'engine', workshopSystem: 'engine' },
      { id: 'gear-selector', label: 'Gear selector', labelAm: 'የጊር መምረጫ', function: 'Driver-selected transmission range.', functionAm: 'አሽከርካሪው የሚመርጠው የትራንስሚሽን ክልል።', missing3d: true, cameraView: 'interior', workshopSystem: 'body' },
    ],
  },
  {
    id: 'electrical_equipment',
    label: 'Electrical Equipment',
    labelAm: 'ኤሌክትሪክ መሣሪያዎች',
    summary: 'Battery, alternator, starter, harnesses, fuses, relays, switches and consumers.',
    summaryAm: 'ባትሪ፣ አልተርኔተር፣ ስታርተር፣ ሃርነሶች፣ ፊውዞች፣ ሪሌዮች፣ ስዊቾችና ተጠቃሚዎች።',
    entries: [
      { id: 'battery', label: '12 V battery', labelAm: '12V ባትሪ', function: 'Stores energy for starting and accessories.', functionAm: 'ለማስነሳትና ለኤሌክትሪክ መሣሪያዎች ኃይል ያከማቻል።', partId: 'battery', cameraView: 'engine', workshopSystem: 'electrical' },
      { id: 'bat-pos', label: 'Battery positive terminal', labelAm: 'ባትሪ አዎንታዊ ተርሚናል', function: 'Main positive feed and BAT_POS test point.', functionAm: 'ዋናው አዎንታዊ መስመርና BAT_POS የመለኪያ ነጥብ።', partId: 'batteryPositive', cameraView: 'engine', workshopSystem: 'electrical' },
      { id: 'bat-neg', label: 'Battery negative terminal', labelAm: 'ባትሪ አሉታዊ ተርሚናል', function: 'Vehicle ground reference and BAT_NEG test point.', functionAm: 'የተሽከርካሪው መሬት ማጣቀሻና BAT_NEG የመለኪያ ነጥብ።', partId: 'batteryNegative', cameraView: 'engine', workshopSystem: 'electrical' },
      { id: 'starter', label: 'Starter motor', labelAm: 'ስታርተር ሞተር', function: 'Cranks the engine with high current.', functionAm: 'ከፍተኛ ጅረት በመጠቀም ሞተሩን ያሽከረክራል።', partId: 'starter', cameraView: 'engine', workshopSystem: 'electrical' },
      { id: 'starter-pos', label: 'Starter solenoid terminal', labelAm: 'የስታርተር ሶሌኖይድ ተርሚናል', function: 'STARTER_POS test point and high-current switch output.', functionAm: 'STARTER_POS የመለኪያ ነጥብና የከፍተኛ ጅረት ስዊች ውጤት።', partId: 'starterSolenoid', cameraView: 'engine', workshopSystem: 'electrical' },
      { id: 'starter-body', label: 'Starter case / ground', labelAm: 'የስታርተር አካል / መሬት', function: 'STARTER_BODY return path to battery negative.', functionAm: 'የSTARTER_BODY መመለሻ መንገድ ወደ ባትሪ አሉታዊ።', partId: 'starterCase', cameraView: 'engine', workshopSystem: 'electrical' },
      { id: 'alternator', label: 'Alternator / generator', labelAm: 'አልተርኔተር / ጀነሬተር', function: 'Charges the battery while the engine runs.', functionAm: 'ሞተሩ ሲሰራ ባትሪውን ይሞላል።', partId: 'alternator', cameraView: 'engine', workshopSystem: 'electrical' },
      { id: 'alt-bplus', label: 'Alternator B+ stud', labelAm: 'የአልተርኔተር B+ ስተድ', function: 'ALT_BPLUS charging output test point.', functionAm: 'ALT_BPLUS የቻርጅ ውጤት የመለኪያ ነጥብ።', partId: 'alternatorBPlus', cameraView: 'engine', workshopSystem: 'electrical' },
      { id: 'alt-ground', label: 'Alternator case ground', labelAm: 'የአልተርኔተር አካል መሬት', function: 'ALT_GND return path to the engine block.', functionAm: 'የALT_GND መመለሻ ወደ ሞተር ብሎክ።', partId: 'alternatorCase', cameraView: 'engine', workshopSystem: 'electrical' },
      { id: 'headlights', label: 'Headlights (consumer)', labelAm: 'መብራቶች (ተጠቃሚ)', function: 'High-current lighting load on the battery/charging system.', functionAm: 'በባትሪ/በቻርጅ ስርዓት ላይ ከፍተኛ ጅረት የሚወስድ የመብራት ጫና።', missing3d: true, cameraView: 'exterior', workshopSystem: 'electrical' },
      { id: 'relay-fuse-box', label: 'Relay & fuse box', labelAm: 'የሪሌይና ፊውዝ ሳጥን', function: 'Distributes power and protects circuits.', functionAm: 'ኃይልን ያከፋፍላል፤ ዑደቶችን ይጠብቃል።', missing3d: true, cameraView: 'engine', workshopSystem: 'electrical' },
      { id: 'ecu', label: 'ECU / PCM', labelAm: 'ECU / PCM', function: 'Engine control computer that reads sensors and drives actuators.', functionAm: 'ሴንሰሮችን የሚያነብና አንቀሳቃሾችን የሚያስኬድ የሞተር መቆጣጠሪያ ኮምፒውተር።', missing3d: true, cameraView: 'engine', workshopSystem: 'electrical' },
      { id: 'harness', label: 'Wiring harness', labelAm: 'የውድድር ሃርነስ', function: 'Bundled wires, connectors and grounds between components.', functionAm: 'በክፍሎች መካከል ያሉ ገመዶች፣ ኮኔክተሮችና መሬቶች።', missing3d: true, cameraView: 'engine', workshopSystem: 'electrical' },
    ],
  },
];

export function anatomyGroup(groupId: AnatomyGroupId): AnatomyGroup | undefined {
  return ANATOMY_GROUPS.find((group) => group.id === groupId);
}

export function anatomyEntry(entryId: string): AnatomyEntry | undefined {
  for (const group of ANATOMY_GROUPS) {
    const entry = group.entries.find((item) => item.id === entryId);
    if (entry) return entry;
  }
  return undefined;
}

/** Entries that really exist in the 3D scene. */
export function modelledEntries(group: AnatomyGroup): AnatomyEntry[] {
  return group.entries.filter((entry) => Boolean(entry.partId));
}

/** Entries that are catalogued but have no 3D model yet. */
export function missingEntries(group: AnatomyGroup): AnatomyEntry[] {
  return group.entries.filter((entry) => !entry.partId);
}

export function pickAnatomyText(language: string, english: string, amharic?: string): string {
  return language === 'am' && amharic ? amharic : english;
}

/** Sanity check used by the unit tests: every referenced part exists in the scene data. */
export function referencedPartIds(): WorkshopPartId[] {
  return ANATOMY_GROUPS.flatMap((group) =>
    group.entries.map((entry) => entry.partId).filter((id): id is WorkshopPartId => Boolean(id))
  );
}

export function anatomyPartExists(partId: WorkshopPartId): boolean {
  return WORKSHOP_PARTS.some((part) => part.id === partId);
}
