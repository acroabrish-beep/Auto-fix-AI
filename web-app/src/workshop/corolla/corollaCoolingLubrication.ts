export interface CoolingLubricationTopic {
  id: string;
  system: 'Cooling' | 'Lubrication';
  titleEn: string;
  titleAm: string;
  summaryEn: string;
  summaryAm: string;
  keyFactsEn: string[];
  keyFactsAm: string[];
  componentIds: string[];
  sourceRef: string;
}

export const COROLLA_COOLING_SYSTEM: CoolingLubricationTopic[] = [
  {
    id: 'cl_cooling_circuit',
    system: 'Cooling',
    titleEn: '1ZZ-FE Pressurized Cooling Circuit',
    titleAm: 'የ 1ZZ-FE ሞተር ማቀዝቀዣ ሲስተም',
    summaryEn:
      'Circulates coolant through the cylinder block and head via the belt-driven water pump, regulated by the thermostat and cooled by the front radiator and electric fan.',
    summaryAm:
      'በቀበቶ በሚነዳው የውሃ ፓምፕ አማካኝነት ማቀዝቀዣ ፈሳሽን በሞተሩ ውስጥ ያዘዋውራል፤ በቴርሞስታት፣ ራዲያተር እና ፋን ይቆጣጠራል።',
    keyFactsEn: [
      'Components: Radiator, Water Pump, Thermostat, Electric Cooling Fan',
      'Engine Coolant Temp Sensor (E2) provides THW input to ECM (E3–E6)',
    ],
    keyFactsAm: [
      'ዋና ክፍሎች: ራዲያተር፣ የውሃ ፓምፕ፣ ቴርሞስታት፣ የኤሌክትሪክ ማቀዝቀዣ ፋን',
      'የሞተር ሙቀት ሴንሰር (E2) ለ ECM (E3–E6) መረጃ ይሰጣል',
    ],
    componentIds: ['cor_cool_radiator', 'cor_cool_water_pump', 'cor_cool_thermostat', 'cor_cool_fan'],
    sourceRef:
      'RM1037U 16-1 inspection2.pdf (pp. 16-1–16-2), 16-6 cooling fan1.pdf (p. 16-6), 16-10 water pump1.pdf (p. 16-10), 16-11 thermostat.pdf (pp. 16-11–16-12), 16-13 radiator.pdf (p. 16-13); EWD533U 58 engine control.pdf (p. 60, THW–E2 to ECM E3–E6)',
  },
];

export const COROLLA_LUBRICATION_SYSTEM: CoolingLubricationTopic[] = [
  {
    id: 'cl_lubrication_circuit',
    system: 'Lubrication',
    titleEn: '1ZZ-FE Engine Lubrication System',
    titleAm: 'የ 1ZZ-FE ሞተር ዘይት ማዘዋወሪያ (Lubrication) ሲስተም',
    summaryEn:
      'The oil pump pressurizes engine oil, which passes through the oil filter to lubricate moving engine parts. Service checks verify oil level, quality, leaks, and pressure.',
    summaryAm:
      'የዘይት ፓምፑ የሞተርን ዘይት በግፊት ወደ ዘይት ማጣሪያ ያስተላልፋል፤ ዘይቱም ተንቀሳቃሽ የሞተር ክፍሎችን ያቀባል። የአገልግሎት ፍተሻዎች የዘይት መጠን፣ ጥራት፣ መፍሰስ እና ግፊትን ያረጋግጣሉ።',
    keyFactsEn: [
      'Components: Oil Pump Assembly, Oil Filter Sub-assy',
      'Sealing: Timing Chain Oil Seal & Engine Rear Oil Seal prevent oil leaks',
      'Oil pressure: 29 kPa or more at idle; 294–539 kPa at 3,000 rpm',
    ],
    keyFactsAm: [
      'ዋና ክፍሎች: የዘይት ፓምፕ (Oil Pump Assembly)፣ የዘይት ማጣሪያ (Oil Filter Sub-assy)',
      'ማሸጊያ: የታይሚንግ ቼይን ዘይት ሲል እና የሞተር የኋላ ዘይት ሲል ዘይት እንዳይፈስ ይከላከላሉ',
      'የዘይት ግፊት: በ idle 29 kPa ወይም ከዚያ በላይ፤ በ 3,000 rpm 294–539 kPa',
    ],
    componentIds: ['cor_lube_oil_filter'],
    sourceRef:
      'RM1037U 17-1 on vehicle inspection.pdf (pp. 17-1–17-2), 17-3 oil pump1.pdf (pp. 17-3–17-6), 17-10 oil filter.pdf (pp. 17-10–17-11), 14-128 timing chain oil seal.pdf (pp. 14-128–14-129), 14-130 engine rear oil seal.pdf (pp. 14-130–14-132)',
  },
];

export const COROLLA_COOLING_LUBRICATION: CoolingLubricationTopic[] = [
  ...COROLLA_COOLING_SYSTEM,
  ...COROLLA_LUBRICATION_SYSTEM,
];
