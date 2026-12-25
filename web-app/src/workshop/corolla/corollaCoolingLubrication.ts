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

export const COROLLA_COOLING_LUBRICATION: CoolingLubricationTopic[] = [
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
    sourceRef: 'RM1037U Sec. 16 (16-10 water pump1.pdf, 16-11 thermostat.pdf, 16-13 radiator.pdf, 16-6 cooling fan1.pdf)',
  },
  {
    id: 'cl_lubrication_circuit',
    system: 'Lubrication',
    titleEn: '1ZZ-FE Engine Lubrication System',
    titleAm: 'የ 1ZZ-FE ሞተር ዘይት ማዘዋወሪያ (Lubrication) ሲስተም',
    summaryEn:
      'Delivers pressurized engine oil from the oil pump through the spin-on oil filter to bearings, camshafts, and valvetrain.',
    summaryAm:
      'ከዘይት ፓምፕ የሚወጣውን ዘይት በዘይት ማጣሪያ አሳልፎ ወደ ሞተር ተንቀሳቃሽ ክፍሎች ያደርሳል።',
    keyFactsEn: [
      'Components: Oil Pump Assembly, Spin-On Oil Filter',
      'Sealing: Timing Chain Oil Seal & Engine Rear Oil Seal prevent external leaks',
    ],
    keyFactsAm: [
      'ዋና ክፍሎች: የዘይት ፓምፕ፣ የዘይት ማጣሪያ (Oil Filter)',
      'ማሸጊያ: የታይሚንግ ቼይን እና የኋላ ዘይት ሲሎች መፍሰስን ይከላከላሉ',
    ],
    componentIds: ['cor_lube_oil_filter'],
    sourceRef: 'RM1037U Sec. 17 (17-3 oil pump1.pdf, 17-10 oil filter.pdf)',
  },
];
