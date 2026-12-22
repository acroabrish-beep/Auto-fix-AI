import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useCampusStore } from '../../core/campusStore';
import { TUTOR_MODES, pick, type TutorMode } from '../../core/i18n';
import { AM_EN_GLOSSARY } from '../../core/rag';
import { askCampusTutor, type TutorReply } from '../../core/ragClient';
import { CampusShell, Card, Pill, SectionHeading } from './CampusShell';
import { useOnlineStatus } from './useOnlineStatus';
import type { Language } from '../../core/types';

interface ChatMessage {
  id: string;
  sender: 'user' | 'tutor';
  text: string;
  reply?: TutorReply;
}

const SAMPLE_QUESTIONS: Record<'en' | 'am', string[]> = {
  en: [
    'What is the oil drain plug torque?',
    'How should I support the car before working underneath?',
    'Why can a cracked intake boot cause P0171?',
    'What charging voltage should the alternator produce?',
  ],
  am: [
    'የዘይት መውጫ መዝጊያ ቶርክ ስንት ነው?',
    'ከመኪናው በታች ከመሥራቴ በፊት እንዴት ማድረግ አለብኝ?',
    'የባትሪ ቮልቴጅ መለካት እንዴት ነው?',
  ],
};

function refusalLabel(reply: TutorReply, language: Language): { label: string; tone: 'rose' | 'amber' | 'slate' } {
  if (reply.refusedReason === 'unsafe') return { label: language === 'am' ? 'የደህንነት እምቢታ' : 'Safety refusal', tone: 'rose' };
  if (reply.refusedReason === 'no_class_material') return { label: language === 'am' ? 'ክፍል አልተመዘገበም' : 'Class not enrolled / no material', tone: 'amber' };
  if (reply.refusedReason === 'not_found') return { label: language === 'am' ? 'በማቴሪያል ውስጥ አልተገኘም' : 'Not found in uploaded material', tone: 'amber' };
  return { label: language === 'am' ? 'ምላሽ አልተሰጠም' : 'No grounded answer', tone: 'slate' };
}

function TutorContent({ language }: { language: Language }) {
  const role = useCampusStore((state) => state.role);
  const classes = useCampusStore((state) => state.classes);
  const materials = useCampusStore((state) => state.materials);
  const enrolledClassIds = useCampusStore((state) => state.enrolledClassIds);
  const lastMistake = useCampusStore((state) => state.lastMistake);
  const online = useOnlineStatus();

  const allowedClasses = useMemo(
    () => (role === 'student' ? classes.filter((item) => enrolledClassIds.includes(item.id)) : classes),
    [classes, enrolledClassIds, role],
  );
  const [selectedClassId, setSelectedClassId] = useState(allowedClasses[0]?.id ?? '');
  const activeClass = allowedClasses.find((item) => item.id === selectedClassId) ?? allowedClasses[0] ?? null;
  const activeClassId = activeClass?.id ?? '';
  const allowedIds = allowedClasses.map((item) => item.id);
  const classMaterials = useMemo(
    () => materials.filter((material) => material.classId === activeClassId),
    [materials, activeClassId],
  );
  const pageCount = classMaterials.reduce((sum, material) => sum + material.pages.length, 0);

  const [mode, setMode] = useState<TutorMode>('explain');
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages]);

  useEffect(() => {
    setMessages([]);
  }, [activeClassId]);

  const ask = (rawQuery: string) => {
    const query = rawQuery.trim();
    if (!query || !activeClass) return;
    const reply = askCampusTutor({
      query,
      mode,
      classId: activeClassId,
      enrolledClassIds: allowedIds,
      materials,
      language,
      lastMistake,
    });
    const now = Date.now();
    setMessages((current) => [
      ...current,
      { id: `u-${now}`, sender: 'user', text: query },
      { id: `t-${now + 1}`, sender: 'tutor', text: reply.answer, reply },
    ]);
    setDraft('');
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    ask(draft);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {language === 'am' ? 'የክፍል ማቴሪያል AI አስተማሪ (RAG)' : 'Class-Grounded AI Tutor (RAG)'}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">
            {language === 'am'
              ? 'መልሶች የሚመጡት ከተመዘገቡት ክፍል ማቴሪያሎች ብቻ ነው፤ ሁልጊዜም [PDF ርዕስ፣ ገጽ] ይጠቅሳል። ማቴሪያሉ መልስ ከሌለው በታማኝነት ይከለክላል።'
              : 'Answers come only from uploaded materials in your enrolled class using deterministic lexical + vector retrieval. Every grounded answer cites [PDF Title, p.X]; when the material does not contain the answer, the tutor refuses instead of inventing facts.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={online ? 'emerald' : 'amber'}>{online ? 'Online' : 'Offline — local RAG engine'}</Pill>
          <Pill tone="cyan">Class-isolated retrieval</Pill>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="flex min-h-[600px] flex-col !p-0">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 px-4 py-3">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-400">
              {language === 'am' ? 'ክፍል' : 'Class'}
              <select
                value={activeClassId}
                onChange={(event) => setSelectedClassId(event.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-500"
              >
                {allowedClasses.length === 0 ? <option value="">No enrolled classes</option> : null}
                {allowedClasses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} — {item.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="ml-auto flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-950/60 p-1" role="group" aria-label="Tutor mode">
              {TUTOR_MODES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={mode === item.id}
                  onClick={() => setMode(item.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    mode === item.id ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  {pick(item.label, language)}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
            {messages.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/30 p-5">
                <p className="text-sm font-medium text-slate-200">
                  {language === 'am' ? `ከ${activeClass?.code ?? '—'} ማቴሪያሎች ብቻ ይጠይቁ` : `Ask a question grounded in ${activeClass?.code ?? 'your class'} materials only`}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {language === 'am'
                    ? 'የሚገኙት ማቴሪያሎች በቀኝ በኩል ይታያሉ። ከማቴሪያሉ ውጪ ያለ ጥያቄ "በተሰቀለ ማቴሪያል ውስጥ አልተገኘም" ተብሎ ይመለሳል።'
                    : 'Available sources are listed on the right. Off-document questions return an honest “Not found in the uploaded material for your class.” refusal, and unsafe workshop requests are blocked before retrieval.'}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {SAMPLE_QUESTIONS[language].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => ask(sample)}
                      className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300 transition hover:border-cyan-500/50 hover:text-cyan-200"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {messages.map((message) =>
              message.sender === 'user' ? (
                <div key={message.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-cyan-500/20 px-4 py-2.5 text-sm text-cyan-50">
                    {message.text}
                  </div>
                </div>
              ) : (
                <div key={message.id} className="flex justify-start">
                  <div className="max-w-[92%] rounded-2xl rounded-bl-sm border border-slate-800 bg-slate-950/70 px-4 py-3">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-cyan-300">AutoFix Tutor</span>
                      {message.reply && message.reply.refused ? <Pill tone={refusalLabel(message.reply, language).tone}>{refusalLabel(message.reply, language).label}</Pill> : null}
                      {message.reply && message.reply.grounded ? <Pill tone="emerald">Grounded in material</Pill> : null}
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200">{message.text}</p>
                    {message.reply && message.reply.citations.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {message.reply.citations.map((citation) => (
                          <span key={`${citation.title}-${citation.page}`} className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 text-[11px] font-medium text-cyan-200">
                            [{citation.title}, p.{citation.page}]
                          </span>
                        ))}
                      </div>
                    ) : null}
                    {message.reply && message.reply.grounded && message.reply.mode === 'quiz' ? (
                      <p className="mt-2 text-[11px] text-slate-500">Quiz-me prompts are drawn directly from the cited classroom material, not generated from outside knowledge.</p>
                    ) : null}
                  </div>
                </div>
              ),
            )}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={handleSubmit} className="border-t border-slate-800 p-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    if (draft.trim()) ask(draft);
                  }
                }}
                rows={2}
                placeholder={
                  mode === 'why_wrong'
                    ? lastMistake
                      ? `Why was this blocked? ${lastMistake.en}`
                      : language === 'am'
                        ? 'አስቀድሞ ስህተት አልተመዘገበም — ጥያቄዎን ይጻፉ…'
                        : 'No workshop mistake yet — ask a question…'
                    : language === 'am'
                      ? 'ስለ ማቴሪያሉ ጥያቄዎን ይጻፉ…'
                      : 'Ask about the uploaded class material… (Enter to send, Shift+Enter for newline)'
                }
                className="min-h-[56px] flex-1 resize-y rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-500"
              />
              <button
                type="submit"
                disabled={!draft.trim() || !activeClass}
                className="rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {language === 'am' ? 'ጠይቅ' : 'Ask Tutor'}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              {language === 'am'
                ? 'መልሶች በአካባቢያዊ ፍለጋ የተመሠረቱ ናቸው፤ ከመስመር ውጭም ይሠራሉ።'
                : 'Deterministic local retrieval (hybrid lexical + dense vector) — works offline. Base URL: no external calls are needed for grounded answers.'}
              {mode === 'why_wrong' && lastMistake ? ` Last mistake: ${language === 'am' ? lastMistake.am : lastMistake.en}` : ''}
            </p>
          </form>
        </Card>

        <div className="space-y-4">
          <Card>
            <SectionHeading
              title={language === 'am' ? 'የRAG ምንጮች' : 'RAG sources for this class'}
              subtitle={
                activeClass
                  ? `${activeClass.code} · ${classMaterials.length} material${classMaterials.length === 1 ? '' : 's'} · ${pageCount} page${pageCount === 1 ? '' : 's'} indexed`
                  : 'No class selected'
              }
            />
            {classMaterials.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-800 px-3 py-4 text-xs text-slate-500">
                {language === 'am'
                  ? 'በዚህ ክፍል ውስጥ ማቴሪያል የለም። አስተማሪው ማቴሪያል እስኪሰቅል ድረስ ጥያቄዎች በታማኝነት ይከለከላሉ።'
                  : 'No materials in this class yet. Questions are refused honestly until an instructor uploads material.'}
              </p>
            ) : (
              <ul className="space-y-2">
                {classMaterials.map((material) => (
                  <li key={material.id} className="rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2">
                    <p className="text-xs font-medium text-slate-200">{material.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {material.unit} · {material.pages.length} page{material.pages.length === 1 ? '' : 's'} · cited as [{material.title}, p.X]
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-[11px] text-slate-500">
              {language === 'am'
                ? 'ሌሎች ክፍሎች ማቴሪያሎች ለፍለጋ አይካተቱም።'
                : 'Materials from other classes are never included in retrieval, even if they exist in this browser.'}
            </p>
          </Card>

          <Card>
            <SectionHeading title="Bilingual glossary" subtitle="Amharic terms mapped to English source words during retrieval" />
            <dl className="grid max-h-64 gap-1.5 overflow-y-auto pr-1 text-xs">
              {Object.entries(AM_EN_GLOSSARY).map(([amharic, english]) => (
                <div key={amharic} className="flex items-start justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/40 px-2.5 py-1.5">
                  <dt className="font-medium text-slate-200">{amharic}</dt>
                  <dd className="text-right text-slate-400">{english.join(', ')}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[11px] text-slate-500">Used so an Amharic question can match English PDF text without a network call.</p>
          </Card>

          <Card>
            <SectionHeading title="Safety guard" subtitle="Refused before retrieval" />
            <ul className="space-y-1.5 text-xs text-slate-300">
              <li>⛔ Live high-voltage / orange HV cable work</li>
              <li>⛔ Working under a car supported only by a jack</li>
              <li>⛔ Spark or open-flame tests near fuel or ignition</li>
            </ul>
            <p className="mt-3 text-[11px] text-slate-500">
              These requests receive an immediate bilingual safety refusal with no citations.
            </p>
          </Card>

          <Card>
            <SectionHeading title="Last workshop mistake" subtitle="Used by “Why Wrong?” mode" />
            {lastMistake ? (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
                <p>{language === 'am' ? lastMistake.am : lastMistake.en}</p>
                <p className="mt-1 text-[11px] text-amber-200/70">{new Date(lastMistake.at).toLocaleString()}</p>
              </div>
            ) : (
              <p className="text-xs text-slate-500">No mistake logged yet. Make an attempt in the 3D Campus Workshop and “Why Wrong?” will explain the block using your class PDFs.</p>
            )}
          </Card>

          <Card>
            <SectionHeading title="Modes" />
            <ul className="space-y-1.5 text-xs text-slate-400">
              {TUTOR_MODES.map((item) => (
                <li key={item.id} className={mode === item.id ? 'text-cyan-200' : ''}>
                  <span className="font-semibold">{pick(item.label, language)}</span> —{' '}
                  {item.id === 'explain'
                    ? 'Direct answer with citation from your material.'
                    : item.id === 'quiz'
                      ? 'Quiz-me prompt grounded in a cited sentence.'
                      : item.id === 'steps'
                        ? 'Procedural step summary from the cited page.'
                        : 'Explains the blocked workshop step using the last mistake plus course material.'}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function CampusTutor() {
  const language = useCampusStore((state) => state.language);
  return (
    <CampusShell active="tutor">
      <TutorContent language={language} />
    </CampusShell>
  );
}
