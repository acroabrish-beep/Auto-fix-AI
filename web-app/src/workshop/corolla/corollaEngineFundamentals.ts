export interface EngineFundamentalTopic {
  id: string;
  titleEn: string;
  titleAm: string;
  summaryEn: string;
  summaryAm: string;
  keyFactsEn: string[];
  keyFactsAm: string[];
  componentIds: string[];
  sourceRef: string;
}

export const COROLLA_ENGINE_FUNDAMENTALS: EngineFundamentalTopic[] = [
  {
    id: 'ef_1zzfe_architecture',
    titleEn: '1ZZ-FE Architecture & Specifications',
    titleAm: 'የ 1ZZ-FE ሞተር አወቃቀር እና መግለጫዎች',
    summaryEn:
      'The 2004 Corolla (ZZE130) uses the 1ZZ-FE 1,794 cc inline 4-cylinder, 16-valve DOHC engine with Sequential Multiport Fuel Injection (SFI).',
    summaryAm:
      'የ 2004 ኮሮላ (ZZE130) 1,794 ሲሲ ባለ 4-ሲሊንደር 16-ቫልቭ DOHC ሞተር (SFI) ይጠቀማል።',
    keyFactsEn: [
      'Displacement: 1,794 cm³ (109.5 cu.in.)',
      'Bore x Stroke: 79.0 x 91.5 mm (3.11 x 3.60 in.)',
      'Compression Ratio: 10.1 : 1',
      'Max Output (SAE-NET): 97.0 kW / 6000 rpm (130 HP @ 6000 rpm)',
      'Max Torque (SAE-NET): 170 N·m / 4200 rpm (125 lb-ft @ 4200 rpm)',
    ],
    keyFactsAm: [
      'የሞተር መጠን: 1,794 cm³ (109.5 cu.in.)',
      'ቦር x ስትሮክ: 79.0 x 91.5 mm',
      'ኮምፕሬሽን ሬሾ: 10.1 : 1',
      'ከፍተኛ ኃይል: 97.0 kW @ 6000 rpm (130 HP)',
      'ከፍተኛ ቶርክ: 170 N·m @ 4200 rpm (125 lb-ft)',
    ],
    componentIds: ['cor_eng_1zzfe', 'cor_eng_cyl_head', 'cor_eng_cyl_block'],
    sourceRef: 'EWD533U Major Technical Specifications.pdf, p. 138; RM1037U Sec. 14',
  },
  {
    id: 'ef_valvetrain_sealing',
    titleEn: 'Cylinder Head, Block & Oil Sealing',
    titleAm: 'ሲሊንደር ሄድ፣ ብሎክ እና የዘይት ማሸጊያ (Sealing)',
    summaryEn:
      'The 16-valve DOHC cylinder head sits atop an aluminum cylinder block, sealed by the cylinder head gasket, timing chain oil seal, and engine rear oil seal.',
    summaryAm:
      'ባለ 16-ቫልቭ DOHC ሲሊንደር ሄድ በአልሙኒየም ሲሊንደር ብሎክ ላይ ተቀምጦ በሄድ ጋስኬት እና በዘይት ሲሎች ይታሸጋል።',
    keyFactsEn: [
      'Valve Mechanism: 16-Valve, DOHC',
      'Fuel System: SFI (Sequential Multiport Fuel Injection)',
      'Octane Rating: 87 or Higher (unleaded gasoline)',
    ],
    keyFactsAm: [
      'የቫልቭ አሠራር: 16-Valve, DOHC',
      'የነዳጅ ሲስተም: SFI (Sequential Multiport Fuel Injection)',
      'የነዳጅ ደረጃ: 87 ወይም ከዚያ በላይ (Unleaded)',
    ],
    componentIds: ['cor_eng_cyl_head', 'cor_eng_cyl_block'],
    sourceRef: 'RM1037U 14-108 cylinder head gasket1.pdf, 14-128 timing chain oil seal.pdf, 14-130 engine rear oil seal.pdf',
  },
];
