import type { PartDef } from '../../core/types';

const part = (
  id: string,
  en: string,
  am: string,
  system: string,
  fnEn: string,
  fnAm: string,
  safetyEn: string,
  safetyAm: string,
  linkedUnit: string,
  linkedPage: number,
): PartDef => ({
  id,
  name: { en, am },
  system,
  fn: { en: fnEn, am: fnAm },
  safety: { en: safetyEn, am: safetyAm },
  linkedUnit,
  linkedPage,
});

export const PARTS: PartDef[] = [
  part('hood', 'Hood', 'የሞተር ክዳን (Hood)', 'Exterior', 'Covers and gives access to the engine bay.', 'የሞተር ክፍሉን ይሸፍናል እና መዳረሻ ይሰጣል።', 'Support the hood securely before reaching into the bay.', 'ወደ ሞተር ክፍል ከመግባትዎ በፊት ክዳኑን በአስተማማኝ ሁኔታ ይደግፉ።', 'Unit 1', 1),
  part('door_fl', 'Front Left Door', 'የፊት ግራ በር (Front Left Door)', 'Exterior', 'Cabin access and side-impact protection.', 'የካቢኔ መግቢያና የጎን ጥበቃ።', 'Check for traffic before opening.', 'በሩን ከመክፈትዎ በፊት የትራፊክ እንቅስቃሴን ያረጋግጡ።', 'Unit 1', 1),
  part('door_fr', 'Front Right Door', 'የፊት ቀኝ በር (Front Right Door)', 'Exterior', 'Cabin access and side-impact protection.', 'የካቢኔ መግቢያና የጎን ጥበቃ።', 'Check for traffic before opening.', 'በሩን ከመክፈትዎ በፊት የትራፊክ እንቅስቃሴን ያረጋግጡ።', 'Unit 1', 1),
  part('trunk', 'Trunk / Hatch', 'የጭነት ሳጥን (Trunk)', 'Exterior', 'Luggage compartment access.', 'የሻንጣ መጫኛ ክፍል መዳረሻ።', 'Do not leave the engine running in an enclosed space with the hatch open.', 'በሩ ክፍት ሆኖ ሞተሩን በተዘጋ ቦታ አያስኪዱ።', 'Unit 1', 1),
  part('jack_points', 'Jack / Stand Points', 'የጃክና ስታንድ መደገፊያ (Jack Points)', 'Exterior', 'Reinforced frame-rail locations for lifting and supporting the car.', 'ማሽከርከሪያውን ለማንሳትና ለመደገፍ የተጠናከሩ የፍሬም መደገፊያዎች።', 'Never work under a vehicle supported only by a jack; use rated jack stands.', 'በጃክ ብቻ ተደግፎ በተሽከርካሪው ስር አይሰሩ፤ በተፈቀዱ ጃክ ስታንዶች ይደግፉ።', 'Unit 1', 2),
  part('engine_block', 'Engine Block', 'የሞተር ብሎክ (Engine Block)', 'Engine Bay', 'Houses the cylinders, crankshaft and coolant jackets.', 'ሲሊንደሮችን፣ ክራንክሻፍትንና የማቀዝቀዣ መተላለፊያዎችን ይይዛል።', 'Let the engine cool before opening pressurized cooling parts.', 'የግፊት ማቀዝቀዣ ክፍሎችን ከመክፈትዎ በፊት ሞተሩ እንዲቀዘቅዝ ያድርጉ።', 'Unit 4', 3),
  part('valve_cover', 'Valve Cover', 'የቫልቭ ክዳን (Valve Cover)', 'Engine Bay', 'Seals the cylinder head and camshaft area.', 'የሲሊንደር ራስንና ካምሻፍትን ይዘጋል።', 'Engine must be off and cool; keep dirt out of the head.', 'ሞተሩ ጠፍቶ መቀዝቀዝ አለበት፤ ቆሻሻ ወደ ራስ እንዳይገባ ይከላከሉ።', 'Unit 4', 3),
  part('pistons', 'Pistons', 'ፒስተኖች (Pistons)', 'Engine Bay', 'Convert combustion pressure into crankshaft rotation.', 'የቃጠሎ ግፊትን ወደ ክራንክሻፍት ሽክርክሪት ይቀይራሉ።', 'High temperature and moving parts — no physical access while running.', 'ከፍተኛ ሙቀትና የሚንቀሳቀሱ ክፍሎች — በሚሠራበት ጊዜ አይነኩ።', 'Unit 4', 3),
  part('crankshaft', 'Crankshaft', 'ክራንክሻፍት (Crankshaft)', 'Engine Bay', 'Transfers piston force to the flywheel and timing drive.', 'የፒስተን ኃይልን ወደ ፍላይዊልና ታይሚንግ ድራይቭ ያስተላልፋል።', 'Never rotate by hand with fingers near belts or pulleys.', 'በቀበቶና ፑሊዎች አጠገብ ጣትዎን አያስገቡ።', 'Unit 4', 3),
  part('valves', 'Intake / Exhaust Valves', 'ቫልቮች (Valves)', 'Engine Bay', 'Control air intake and exhaust gas flow.', 'የአየር መግቢያንና የጭስ መውጫን ይቆጣጠራሉ።', 'Timing-related — never turn the engine with the timing chain removed.', 'ከታይሚንግ ሰንሰለቱ ጋር በተገናኘ — ሰንሰለቱ ሳይኖር ሞተሩን አያዙሩ።', 'Unit 4', 3),
  part('ignition_coils', 'Coil-on-Plug Ignition Packs', 'የነጥብ ማቀጣጠል ኮይሎች (Ignition Coils)', 'Engine Bay', 'Step up 12V to fire each spark plug.', '12ቮልትን ከፍ አድርጎ የስፓርክ ፕላግን ያቀጣጥላል።', 'Switch ignition OFF before disconnecting coils; coil #2 fault causes P0302.', 'ኮይሎችን ከመንቀልዎ በፊት ቁልፉን ያጥፉ፤ የኮይል 2 ብልሽት P0302 ያስከትላል።', 'Unit 4', 5),
  part('spark_plugs', 'Spark Plugs', 'የስፓርክ ፕላጎች (Spark Plugs)', 'Engine Bay', 'Ignite the compressed air-fuel mixture.', 'የተጨመቀውን የአየር-ነዳጅ ድብልቅ ያቀጣጥላል።', 'Allow the engine to cool; torque to specification, never over-tighten.', 'ሞተሩ እንዲቀዘቅዝ ያድርጉ፤ በተገለጸው ቶርክ ያዙሩ።', 'Unit 4', 5),
  part('air_filter_box', 'Air Filter Box', 'የአየር ማጣሪያ ሳጥን (Air Filter Box)', 'Fuel', 'Houses the air filter before the MAF and throttle.', 'ከMAFና ትሮትል በፊት የአየር ማጣሪያውን ይይዛል።', 'A clogged filter causes P0101 and reduced power.', 'የተዘጋ ማጣሪያ P0101 እና የኃይል መቀነስ ያስከትላል።', 'Unit 4', 6),
  part('maf_sensor', 'MAF Sensor', 'የMAF ሴንሰር (Mass Air Flow Sensor)', 'Fuel', 'Measures intake air mass for fuel injection.', 'ለነዳጅ መርጫ የሚገባውን የአየር መጠን ይለካል።', 'Handle hot-wire sensor with care; use MAF cleaner only.', 'ሴንሰሩን በጥንቃቄ ያዙ፤ በMAF ማጽጃ ብቻ ያጽዱ።', 'Unit 4', 6),
  part('tps_throttle', 'Throttle Body / TPS', 'ትሮትል አካል (Throttle Body)', 'Fuel', 'Controls intake airflow; TPS reports throttle angle.', 'የአየር ፍሰትን ይቆጣጠራል፤ TPS የትሮትል አንግል ይነግራል።', 'Keep fingers clear of the electronic throttle plate.', 'ጣትዎን ከኤሌክትሮኒክ ትሮትል ንጣፍ ያርቁ።', 'Unit 4', 6),
  part('ckp_sensor', 'Crankshaft Position Sensor', 'የክራንክሻፍት ሴንሰር (CKP)', 'Engine Bay', 'Tells the ECM engine speed and crank position.', 'ለECM የሞተር ፍጥነትና የክራንክ አቀማመጥ ይነግራል።', 'An open CKP sensor causes a no-start with no spark or injection.', 'ክፍት CKP ሴንሰር ያለ ስፓርክና መርጫ እንዳይነሳ ያደርጋል።', 'Unit 4', 7),
  part('cmp_sensor', 'Camshaft Position Sensor', 'የካምሻፍት ሴንሰር (CMP)', 'Engine Bay', 'Identifies cylinder stroke for sequential injection and VVT-i.', 'ለተከታታይ መርጫና VVT-i የሲሊንደር ዑደት ይለያል።', 'Use the oscilloscope to compare CMP and CKP correlation.', 'CMP እና CKP ተዛማጅነትን በኦስሲሎስኮፕ ያወዳድሩ።', 'Unit 4', 7),
  part('ect_sensor', 'Engine Coolant Temperature Sensor', 'የማቀዝቀዣ ሙቀት ሴንሰር (ECT)', 'Cooling', 'Reports coolant temperature to the ECM and gauge.', 'የማቀዝቀዣ ሙቀትን ለECMና ለመለኪያ ይነግራል።', 'A stuck-closed thermostat causes overheating and P0128.', 'የተጣበቀ ቴርሞስታት መቅዘቅና P0128 ያስከትላል።', 'Unit 4', 8),
  part('radiator', 'Radiator', 'ራዲያተር (Radiator)', 'Cooling', 'Rejects engine heat to passing air.', 'የሞተር ሙቀትን ወደሚያልፈው አየር ያስወግዳል።', 'Never open the cap while the engine is hot.', 'ሞተሩ ሞቃት ሆኖ ክዳኑን አይክፈቱ።', 'Unit 4', 8),
  part('coolant_reservoir', 'Coolant Expansion Tank', 'የማቀዝቀዣ ማስፋፊያ ታንክ (Expansion Tank)', 'Cooling', 'Stores Toyota Super Long Life pink coolant as it expands.', 'ሮዛ ቀለም ያለው የቶዮታ ረጅም ዕድሜ ማቀዝቀዣ ሲሰፋ ያከማቻል።', 'Check level only when cold; use the specified coolant.', 'በቀዝቃዛ ጊዜ ብቻ ደረጃውን ያረጋግጡ።', 'Unit 4', 8),
  part('thermostat_housing', 'Thermostat Housing', 'የቴርሞስታት መኖሪያ (Thermostat Housing)', 'Cooling', 'Regulates coolant flow to keep the engine at operating temperature.', 'ሞተሩን በሚሠራበት ሙቀት ለመያዝ የማቀዝቀዣ ፍሰትን ይቆጣጠራል።', 'Stuck closed causes overheat; stuck open causes P0128.', 'ጠፍቶ ሲዘጋ ያሞቃል፤ ክፍት ሲሆን P0128 ያስከትላል።', 'Unit 4', 8),
  part('oil_filler_cap', 'Oil Filler Cap', 'የዘይት ማስገቢያ ክዳን (Oil Filler Cap)', 'Lubrication', 'Seals the engine oil fill port on the valve cover.', 'በቫልቭ ክዳን ላይ የዘይት መሙያውን ይዘጋል።', 'Refit the cap after filling to prevent oil spray.', 'ከመሙላት በኋላ ክዳኑን ይመልሱ።', 'Unit 1', 3),
  part('oil_dipstick', 'Oil Dipstick', 'የዘይት መለኪያ (Oil Dipstick)', 'Lubrication', 'Shows engine oil level between MIN and MAX.', 'የዘይት መጠንን በMIN እና MAX መካከል ያሳያል።', 'Check on level ground with the engine off and wiped clean.', 'በሚዛን መሬት ላይ ሞተሩ ጠፍቶ ያረጋግጡ።', 'Unit 1', 2),
  part('oil_filter', 'Oil Filter', 'የዘይት ማጣሪያ (Oil Filter)', 'Lubrication', 'Filters particles from engine oil before it reaches the bearings.', 'ዘይት ወደ ተሸካሚዎች ከመድረሱ በፊት ቅንጣቶችን ያጣራል።', 'Smear clean oil on the new gasket; tighten by hand plus spec.', 'በአዲሱ ጋስኬት ላይ ንጹህ ዘይት ይቀቡ፤ በእጅና በተገለጸው ያዙሩ።', 'Unit 1', 4),
  part('oil_drain_plug', 'Oil Drain Plug', 'የዘይት መውጫ መዝጊያ (Drain Plug)', 'Lubrication', 'Seals the oil pan drain hole.', 'የዘይት መያዣ መውጫቱን ቀዳዳ ይዘጋል።', 'Replace the crush washer and torque to 30 Nm — do not over-tighten.', 'የመጨፈሪያ ማሽን ይቀይሩና በ30 Nm ያዙሩ።', 'Unit 1', 4),
  part('battery', '12V Battery', '12ቮልት ባትሪ (12V Battery)', 'Electrical & OBD-II', 'Supplies power for starting and stores charging energy.', 'ለማስነሳት ኃይል ይሰጣል፤ የቻርጅ ኃይልን ያከማቻል።', 'Disconnect negative first and reconnect last; remove metal jewellery.', 'በመጀመሪያ ኔጌቲቭን ይንቀሉ፤ በመጨረሻ ይመልሱ፤ የብረት ጌጣጌጦችን ያስወግዱ።', 'Unit 2', 1),
  part('battery_neg', 'Battery Negative Terminal', 'የባትሪ ኔጌቲቭ ተርሚናል (Battery Negative)', 'Electrical & OBD-II', 'Chassis ground return connection.', 'የሰውነት መሬት መመለሻ ግንኙነት።', 'Always disconnect first to prevent accidental short circuits.', 'አጋጣሚ ምልሰውን ለመከላከል ሁልጊዜ በመጀመሪያ ይንቀሉ።', 'Unit 2', 2),
  part('battery_pos', 'Battery Positive Terminal', 'የባትሪ ፖዚቲቭ ተርሚናል (Battery Positive)', 'Electrical & OBD-II', 'Starter and main fuse feed with red protective boot.', 'የስታርተርና ዋና ፊውዝ መመገቢያ በቀይ መከላከያ ኮፍያ።', 'Never allow tools to bridge positive to ground.', 'መሣሪያዎች ፖዚቲቭንና መሬትን እንዳያገናኙ ይጠንቀቁ።', 'Unit 2', 2),
  part('alternator', 'Alternator', 'አልተርኔተር (Alternator)', 'Electrical & OBD-II', 'Generates charging current and regulates voltage via the ECM.', 'የቻርጅ ጅረት ያመነጫል፤ ቮልቴጅን በECM ይቆጣጠራል።', 'Charging voltage should be 13.8–14.2V; overcharge sets P0563.', 'የቻርጅ ቮልቴጅ 13.8–14.2V መሆን አለበት።', 'Unit 2', 4),
  part('voltage_regulator', 'Voltage Regulator', 'የቮልቴጅ ተቆጣጣሪ (Voltage Regulator)', 'Electrical & OBD-II', 'Limits alternator field current to hold target voltage.', 'የአልተርኔተር መግነጢሳዊ መስክን በመቆጣጠር ቮልቴጅን ይይዛል።', 'Overcharging can damage the battery and electronics.', 'ከመጠን በላይ ቻርጅ ባትሪውንና ኤሌክትሮኒክስን ሊጎዳ ይችላል።', 'Unit 2', 4),
  part('main_fuse', 'Main Fuse (40A)', 'ዋና ፊውዝ 40A (Main Fuse)', 'Electrical & OBD-II', 'Protects the main ignition and electrical feed circuit.', 'ዋናውን የነጥብ ማቀጣጠልና ኤሌክትሪክ ወረዳ ይጠብቃል።', 'Disconnect battery before replacing; use the same current rating.', 'ከመቀየርዎ በፊት ባትሪውን ያላቅቁ፤ ተመሳሳይ ደረጃ ይጠቀሙ።', 'Unit 2', 5),
  part('fusible_link', 'Fusible Link', 'ፊውዚብል ሊንክ (Fusible Link)', 'Electrical & OBD-II', 'Heavy-gauge battery protection for alternator and starter feeds.', 'ለአልተርኔተርና ስታርተር መመገቢያ የባትሪ ጥበቃ።', 'A blown fusible link stops charging flow to the battery.', 'የተቃጠለ ፊውዚብል ሊንክ የቻርጅ ፍሰትን ያቆማል።', 'Unit 2', 5),
  part('ignition_switch', 'Ignition Switch', 'የመንዳት መቀየሪያ (Ignition Switch)', 'Electrical & OBD-II', 'Selects OFF, ACC, RUN and CRANK circuits.', 'OFF፣ ACC፣ RUN እና CRANK ወረዳዎችን ይመርጣል።', 'Return to OFF before any electrical service.', 'ከማንኛውም የኤሌክትሪክ አገልግሎት በፊት ወደ OFF ይመልሱ።', 'Unit 2', 3),
  part('starter_relay', 'Starter Relay', 'የስታርተር ሪሌይ (Starter Relay)', 'Electrical & OBD-II', 'Low-current ECM signal that switches starter solenoid.', 'ከፍተኛ ጅረት ያለውን ስታርተር ሶሌኖይድ የሚቀይር ዝቅተኛ ጅረት ምልክት።', 'Listen for a click but no crank to diagnose relay vs battery.', 'ጠቅታ ግን ሽክርክሪት ከሌለ ሪሌዩንና ባትሪውን ይመርምሩ።', 'Unit 2', 3),
  part('starter_motor', 'Starter Motor', 'ስታርተር ሞተር (Starter Motor)', 'Electrical & OBD-II', 'Cranks the engine through the pinion and flywheel ring gear.', 'በፒንዮንና ፍላይዊል ጥርስ ሞተሩን ያሽከረክራል።', 'High current — ensure neutral/park and parking brake before cranking.', 'ከፍተኛ ጅረት — ከማሽከርከር በፊት ኒውትራልና ፓርኪንግ ብሬክ ያረጋግጡ።', 'Unit 2', 3),
  part('ground_strap', 'Ground Strap', 'የመሬት ገመድ (Ground Strap)', 'Electrical & OBD-II', 'Braided copper connection from battery negative to chassis/engine.', 'ከባትሪ ኔጌቲቭ ወደ ሰውነትና ሞተር የሚያገናኝ የመዳብ ገመድ።', 'Loose or corroded grounds cause voltage drop and no-crank; keep below 0.1V drop.', 'የላላ መሬት የቮልቴጅ መውረድና አለመንሳት ያስከትላል።', 'Unit 2', 2),
  part('fuel_pump', 'Fuel Pump', 'የነዳጅ ፓምፕ (Fuel Pump)', 'Fuel', 'Delivers fuel from the tank to the rail at regulated pressure.', 'ነዳጁን ከታንኩ ወደ ሬይሉ በተወሰነ ግፊት ያቀርባል።', 'Relieve fuel pressure before opening any fuel line; no sparks near fuel.', 'የነዳጅ መስመር ከመክፈትዎ በፊት ግፊቱን ያስወግዱ።', 'Unit 4', 6),
  part('fuel_injectors', 'Fuel Injectors', 'የነዳጅ መርጫዎች (Fuel Injectors)', 'Fuel', 'Atomize fuel into each intake port.', 'ነዳጁን ወደ እያንዳንዱ የመግቢያ በር ያበትናል።', 'Leaking injectors cause rich/lean codes and fire risk.', 'የሚያፈሱ መርጫዎች የነዳጅ ስህተቶችንና የእሳት አደጋን ያስከትላሉ።', 'Unit 4', 6),
  part('o2_sensor', 'O2 Lambda Sensor', 'የO2 ላምዳ ሴንሰር (O2 Sensor)', 'Fuel', 'Measures exhaust oxygen to correct fuel trim.', 'የጭስ ኦክሲጅንን ለነዳጅ ማስተካከያ ይለካል።', 'Hot exhaust — allow cooling; use the correct socket.', 'ሞቃት ጭስ — እንዲቀዘቅዝ ያድርጉ።', 'Unit 4', 6),
  part('ecm_ecu', 'Engine Control Module (ECM)', 'የሞተር መቆጣጠሪያ (ECM)', 'Electrical & OBD-II', 'Controls fuel, spark, VVT-i and stores DTCs/OBD-II freeze frames.', 'ነዳጅ፣ ስፓርክ፣ VVT-i ይቆጣጠራል፤ DTCዎችን ያከማቻል።', 'Clear codes only after the physical fault is repaired and verified.', 'አካላዊው ብልሽት ከተስተካከለ በኋላ ብቻ ኮዶችን ያጥፉ።', 'Unit 4', 7),
  part('dlc_port', 'OBD-II DLC Port (16-pin)', 'የOBD-II ዲኤልሲ ወደብ (DLC Port)', 'Electrical & OBD-II', 'Diagnostic connector under the dash; pin 16 is battery +.', 'ከዳሽ በታች ያለ የምርመራ ማገናኛ፤ ፒን 16 ባትሪ ፕላስ ነው።', 'Never short DLC pins; use a compatible scan tool.', 'የDLC ፒኖችን አያገናኙ፤ ተስማሚ ስካነር ይጠቀሙ።', 'Unit 4', 7),
  part('transmission', 'Transmission', 'ማርሽ ሳጥን (Transmission)', 'Transmission', 'Transfers engine torque through gear ratios to the drive wheels.', 'የሞተር ጉልበትን በማርሽ ብዛት ወደ ተሽከርካሪዎች ያስተላልፋል።', 'Chock wheels and set parking brake before driveline work.', 'ከማርሽ ስራ በፊት ጎማዎችን ያገዱና ፓርኪንግ ብሬክ ያድርጉ።', 'Unit 3', 5),
  part('exhaust', 'Exhaust & Catalytic Converter', 'ጭስ ማውጫና ካታሊቲክ ኮንቨርተር (Exhaust)', 'Engine Bay', 'Routes exhaust gases through the catalytic converter and muffler.', 'የጭስ ጋዞችን በካታሊቲክ ኮንቨርተርና ማፍሌር ያስተላልፋል።', 'Exhaust is extremely hot; support the car safely before underbody work.', 'ጭስ ማውጫው እጅግ ሞቃት ነው፤ ከመሬት በታች ከመሥራትዎ በፊት መኪናውን በአስተማማኝ ሁኔታ ይደግፉ።', 'Unit 3', 5),
  part('brake_caliper', 'Brake Caliper', 'የብሬክ ካሊፐር (Brake Caliper)', 'Brakes', 'Clamps the pads against the rotor.', 'ንጣፎቹን ወደ ሮተሩ ይጫናል።', 'Support the caliper so the brake hose is not stretched; torque bolts to spec.', 'የብሬክ ቱቦው እንዳይለጠጥ ካሊፐሩን ይደግፉ።', 'Unit 3', 2),
  part('brake_pads', 'Brake Pads', 'የብሬክ ንጣፎች (Brake Pads)', 'Brakes', 'Friction material that slows the rotor; replace as an axle set.', 'ሮተሩን የሚቀንስ የፍራግራንስ ቁሳቁስ፤ በዘንግ ስብስብ ይቀየራል።', 'Never let a caliper hang by the brake hose; pump the pedal before driving.', 'ካሊፐሩ በብሬክ ቱቦ እንዳይ hanging ያድርጉ፤ ከመንዳት በፊት ፔዳሉን ይጫኑ።', 'Unit 3', 3),
  part('wheel_fl', 'Front Left Wheel & Rotor', 'የፊት ግራ ጎማና ሮተር (Front Left Wheel)', 'Brakes', 'Tire, alloy rim and ventilated brake rotor assembly.', 'ጎማ፣ አሎይ ሪምና የአየር ማስተላለፊያ ቀዳዳ ያለው ብሬክ ሮተር።', 'Loosen wheel nuts slightly on the ground before lifting; torque to 103 Nm.', 'ከማንሳት በፊት ጎማዎቹን በመሬት ላይ ቀለል ያድርጉ፤ በ103 Nm ያዙሩ።', 'Unit 3', 4),
  part('starter_ignition', 'Ignition Switch & Immobilizer', 'የመንዳት መቀየሪያና ኢሞቢላይዘር (Ignition & Immobilizer)', 'Electrical & OBD-II', 'Authorises start and enables ignition relay.', 'ማስነሳትን ያረጋግጣል፤ የነጥብ ማቀጣጠል ሪሌይን ያነቃል።', 'Keep the key away from fuel vapours and moving parts.', 'ቁልፉን ከነዳጅ ትነትና ከሚንቀሳቀሱ ክፍሎች ያርቁ።', 'Unit 2', 3),
];

export function getPart(id: string): PartDef | undefined {
  return PARTS.find((item) => item.id === id);
}

export function partsBySystem(system: string): PartDef[] {
  return PARTS.filter((item) => item.system === system);
}
