export interface FuelIgnitionTopic {
  id: string;
  system: 'Fuel' | 'Ignition';
  titleEn: string;
  titleAm: string;
  summaryEn: string;
  summaryAm: string;
  keyFactsEn: string[];
  keyFactsAm: string[];
  componentIds: string[];
  sourceRef: string;
}

export const COROLLA_FUEL_IGNITION: FuelIgnitionTopic[] = [
  {
    id: 'fi_sfi_fuel_system',
    system: 'Fuel',
    titleEn: '1ZZ-FE Sequential Multiport Fuel Injection (SFI)',
    titleAm: 'የ 1ZZ-FE የነዳጅ ሲስተም (SFI)',
    summaryEn:
      'Electronic SFI system delivers metered fuel from the 50 L (13.2 US gal) fuel tank to each cylinder intake port under ECM control.',
    summaryAm:
      'የ SFI ሲስተም ከ 50 ሊትር የነዳጅ ታንክ ነዳጅን በ ECM ቁጥጥር ወደ እያንዳንዱ ሲሊንደር ያደርሳል።',
    keyFactsEn: [
      'Fuel System: SFI (Sequential Multiport Fuel Injection)',
      'Fuel Tank Capacity: 50 L (13.2 US gal, 11.0 Imp gal)',
      'Octane Rating: 87 or Higher (unleaded gasoline)',
    ],
    keyFactsAm: [
      'የነዳጅ ሲስተም: SFI (Sequential Multiport Fuel Injection)',
      'የነዳጅ ታንክ መጠን: 50 ሊትር (13.2 US gal)',
      'የነዳጅ ደረጃ: 87 ወይም ከዚያ በላይ (Unleaded)',
    ],
    componentIds: ['cor_elec_ecm'],
    sourceRef: 'EWD533U Major Technical Specifications.pdf, p. 138; RM1037U Sec. 11',
  },
  {
    id: 'fi_coil_on_plug_ignition',
    system: 'Ignition',
    titleEn: 'Coil-on-Plug Ignition (I2–I5) & ECM Feedback',
    titleAm: 'ኮይል-ኦን-ፕላግ ኢግኒሽን (I2–I5) እና ECM ቁጥጥር',
    summaryEn:
      'Each cylinder uses an individual Ignition Coil and Igniter (I2–I5) triggered by ECM (E3/E4) via IGT1–IGT4 with shared IGF confirmation.',
    summaryAm:
      'እያንዳንዱ ሲሊንደር የራሱ ኢግኒሽን ኮይል እና ኢግናይተር (I2–I5) አለው፤ በ ECM (IGT1–IGT4) ይነሳሳል።',
    keyFactsEn: [
      'Coils: I2 (No. 1), I3 (No. 2), I4 (No. 3), I5 (No. 4)',
      'Noise Filter (N1) suppresses ignition radio interference',
      'Grounds: EC (Left Side of Cylinder Head)',
    ],
    keyFactsAm: [
      'ኮይሎች: I2 (No. 1), I3 (No. 2), I4 (No. 3), I5 (No. 4)',
      'ኖይዝ ፊልተር (N1) የሬዲዮ ድምፅ መረበሽን ይቀንሳል',
      'ግራውንድ: EC (Left Side of Cylinder Head)',
    ],
    componentIds: ['cor_ign_coils', 'cor_elec_ecm'],
    sourceRef: 'EWD533U 52 starting and ignition.pdf, pp. 53–54; RM1037U Sec. 18',
  },
];
