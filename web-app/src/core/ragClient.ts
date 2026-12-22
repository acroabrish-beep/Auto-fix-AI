import { answerRagQuery, type RagAnswer, type RagDocument } from './rag';
import type { Language, Material } from './types';
import type { TutorMode } from './i18n';

export interface TutorRequest {
  query: string;
  mode: TutorMode;
  classId: string;
  enrolledClassIds: readonly string[];
  materials: readonly Material[];
  language: Language;
  lastMistake?: { en: string; am: string } | null;
}

export interface TutorReply extends RagAnswer {
  mode: TutorMode;
  /** True when the question was out of scope or unsafe and no material was used. */
  refused: boolean;
}

/**
 * Converts persisted class materials into RAG documents. The class code on each
 * document is the class id, so retrieval cannot cross class boundaries even if
 * a caller passes a larger material list.
 */
export function materialsToRagDocuments(materials: readonly Material[]): RagDocument[] {
  return materials.map((material) => ({
    id: material.id,
    title: material.title,
    classCode: material.classId,
    pages: material.pages.map((page) => ({ page: page.page, text: page.text })),
  }));
}

export function askCampusTutor(request: TutorRequest): TutorReply {
  const language = request.language;
  const classAllowed = request.enrolledClassIds.includes(request.classId);
  if (!classAllowed) {
    return {
      answer:
        language === 'am'
          ? 'ይህ ክፍል በምዝገባዎ ውስጥ አይደለም። ከማቴሪያሉ ምንም መረጃ ማግኘት አይቻልም።'
          : 'You are not enrolled in this class, so no material from it can be searched.',
      citations: [],
      grounded: false,
      refusedReason: 'no_class_material',
      mode: request.mode,
      refused: true,
    };
  }

  const query = request.query.trim();
  if (!query) {
    return {
      answer: language === 'am' ? 'እባክዎ ጥያቄ ይጻፉ።' : 'Please type a question.',
      citations: [],
      grounded: false,
      refused: true,
      mode: request.mode,
    };
  }

  if (request.mode === 'why_wrong' && !request.lastMistake) {
    return {
      answer:
        language === 'am'
          ? 'እስካሁን የተመዘገበ ስህተት የለም። በአውደ ሥራው ውስጥ አንድ ደረጃ ይሞክሩና እንደገና ይጠይቁ።'
          : 'No workshop mistake has been recorded yet. Try a step in the 3D workshop and ask again.',
      citations: [],
      grounded: false,
      refused: true,
      mode: request.mode,
    };
  }

  const contextQuery =
    request.mode === 'why_wrong' && request.lastMistake ? `${query} ${request.lastMistake.en}` : query;
  const documents = materialsToRagDocuments(request.materials);
  const result = answerRagQuery({
    query: contextQuery,
    documents,
    classCode: request.classId,
    language,
    topK: 2,
  });

  const prefixByMode: Record<TutorMode, { en: string; am: string }> = {
    explain: { en: '', am: '' },
    steps: {
      en: 'Step-guide summary: ',
      am: 'የደረጃ መመሪያ ማጠቃለያ፦ ',
    },
    quiz: {
      en: 'Quiz-me prompt from your material: ',
      am: 'ከማቴሪያልዎ የፈተና ጥያቄ፦ ',
    },
    why_wrong: {
      en: 'Why that step was blocked: ',
      am: 'ያ ደረጃ ለምን ተከልክሏል፦ ',
    },
  };

  const prefix = result.grounded ? prefixByMode[request.mode][language] : '';
  return {
    ...result,
    answer: `${prefix}${result.answer}`,
    mode: request.mode,
    refused: !result.grounded,
  };
}

/** Client helper for an optional server-side RAG endpoint; falls back locally. */
export async function tryServerRag(
  request: TutorRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<TutorReply | null> {
  try {
    const response = await fetchImpl('/api/campus/rag-answer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: request.query,
        mode: request.mode,
        classId: request.classId,
        language: request.language,
        materials: request.materials
          .filter((material) => request.enrolledClassIds.includes(material.classId))
          .map((material) => ({
            id: material.id,
            title: material.title,
            classId: material.classId,
            pages: material.pages,
          })),
      }),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<TutorReply>;
    if (typeof data.answer !== 'string') return null;
    return {
      answer: data.answer,
      citations: Array.isArray(data.citations) ? data.citations : [],
      grounded: Boolean(data.grounded),
      refusedReason: data.refusedReason,
      mode: request.mode,
      refused: !data.grounded,
    };
  } catch {
    return null;
  }
}
