import type { Bilingual, Language } from './types';

/** Classroom-facing bilingual copy. Technical terms keep the English in brackets. */
export const CAMPUS_TEXT = {
  campus: { en: 'AutoFix Campus', am: 'አውቶፊክስ ካምፓስ' },
  dashboard: { en: 'Campus Dashboard', am: 'የካምፓስ ዳሽቦርድ' },
  workshop: { en: '3D Campus Workshop', am: 'የ3ር ካምፓስ አውደ ሥራ' },
  tutor: { en: 'AI Tutor', am: 'የAI አስተማሪ' },
  classes: { en: 'Classes', am: 'ክፍሎች' },
  materials: { en: 'Materials', am: 'ማቴሪያሎች' },
  tasks: { en: 'Tasks', am: 'ተግባራት' },
  quizzes: { en: 'Quizzes', am: 'ፈተናዎች' },
  students: { en: 'Students', am: 'ተማሪዎች' },
  grades: { en: 'Grades', am: 'ውጤቶች' },
  progress: { en: 'Progress', am: 'ሂደት' },
  points: { en: 'Points', am: 'ነጥብ' },
  mistakes: { en: 'Mistakes', am: 'ስህተቶች' },
  safetyViolations: { en: 'Safety violations', am: 'የደህንነት ጥሰቶች' },
  hint: { en: 'Hint', am: 'ጠቃሚ ፍንጭ' },
  submit: { en: 'Submit to Instructor', am: 'ለአስተማሪ አስገባ' },
  tools: { en: 'Tools', am: 'መሣሪያዎች' },
  offlineNotice: {
    en: 'Offline mode: cached lessons and the local 3D workshop are available. AI answers use the built-in retrieval engine.',
    am: 'ከመስመር ውጭ ሁነታ፦ የተቀመጡ ትምህርቶችና የአካባቢው 3ር አውደ ሥራ ይገኛሉ። የAI መልሶች የአካባቢ ፍለጋ ስርዓትን ይጠቀማሉ።',
  },
  roleStudent: { en: 'Student', am: 'ተማሪ' },
  roleInstructor: { en: 'Instructor', am: 'አስተማሪ' },
  roleAdmin: { en: 'Admin', am: 'አስተዳዳሪ' },
  roleSwitcher: { en: 'Role', am: 'ሚና' },
  language: { en: 'Language', am: 'ቋንቋ' },
  notFound: {
    en: 'Not found in the uploaded material for your class.',
    am: 'በክፍልዎ የተሰቀለ ማቴሪያል ውስጥ አልተገኘም።',
  },
} satisfies Record<string, Bilingual>;

export function pick(text: Bilingual, language: Language): string {
  return language === 'am' ? text.am : text.en;
}

export const TUTOR_MODES = [
  { id: 'explain', label: { en: 'Explain', am: 'አብራራ' } },
  { id: 'quiz', label: { en: 'Quiz Me', am: 'ፈትነኝ' } },
  { id: 'steps', label: { en: 'Step Guide', am: 'ደረጃ መመሪያ' } },
  { id: 'why_wrong', label: { en: 'Why Wrong?', am: 'ለምን ስህተት?' } },
] as const;

export type TutorMode = (typeof TUTOR_MODES)[number]['id'];

export const SYSTEMS = [
  'Exterior',
  'Interior',
  'Engine Bay',
  'Cooling',
  'Lubrication',
  'Fuel',
  'Brakes',
  'Suspension',
  'Steering',
  'Transmission',
  'Electrical & OBD-II',
] as const;
