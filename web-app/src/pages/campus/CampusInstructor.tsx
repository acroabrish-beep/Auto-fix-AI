import { useState, type FormEvent } from 'react';
import { useCampusStore, taskIdsForClass } from '../../core/campusStore';
import { scoreAttempt, attemptsToCsv } from '../../core/scoring';import { describeLog } from '../../core/stateMachine';
import type { Attempt, Language, MaterialPage, Quiz, QuizQuestion, Role } from '../../core/types';
import { TASKS, getPart, getTask, getTool } from '../../modules/automotive';
import { SYSTEMS } from '../../core/i18n';
import { parsePagesFromText } from '../../core/pageText';
import { Card, Pill, SectionHeading } from './CampusShell';

const DEMO_STUDENTS = [
  { id: 'student-1', name: 'Abebe Kebede', classId: 'class-auto-201' },
  { id: 'student-3', name: 'Hana Girma', classId: 'class-auto-201' },
  { id: 'student-2', name: 'Sara Tesfaye', classId: 'class-auto-202' },
];

type StaffTab = 'classes' | 'materials' | 'tasks' | 'quizzes' | 'students' | 'grades';

const STAFF_TABS: Array<{ id: StaffTab; en: string; am: string }> = [
  { id: 'classes', en: 'Classes', am: 'ክፍሎች' },
  { id: 'materials', en: 'Materials', am: 'ማቴሪያሎች' },
  { id: 'tasks', en: 'Tasks', am: 'ተግባራት' },
  { id: 'quizzes', en: 'Quizzes', am: 'ፈተናዎች' },
  { id: 'students', en: 'Students', am: 'ተማሪዎች' },
  { id: 'grades', en: 'Grades', am: 'ውጤቶች' },
];

function formatDateTime(iso: string, language: Language): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(language === 'am' ? 'am-ET' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function classCodeFor(classId: string, classes: Array<{ id: string; code: string }>): string {
  return classes.find((item) => item.id === classId)?.code ?? classId;
}

// ------------------------------------------------------------------ classes

function ClassesPanel({ language }: { language: Language }) {
  const classes = useCampusStore((state) => state.classes);
  const enrolled = useCampusStore((state) => state.enrolledClassIds);
  const materials = useCampusStore((state) => state.materials);
  const createClass = useCampusStore((state) => state.createClass);
  const regenerate = useCampusStore((state) => state.regenerateInviteCode);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('Automotive Technology');
  const [invite, setInvite] = useState('');
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState('');

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setNotice(language === 'am' ? 'እባክዎ የክፍል ስም ያስገቡ።' : 'Enter a class name to create a class.');
      return;
    }
    const created = createClass(name, unit, invite);
    setNotice(language === 'am' ? `ክፍል ተፈጥሯል፦ ${created.code}` : `Class created — invite code ${created.inviteCode}`);
    setName('');
    setInvite('');
  };

  const copyCode = (code: string) => {
    if (!navigator.clipboard) {
      setCopied(language === 'am' ? 'ኮፒ ማድረግ አይቻልም — ኮዱን በእጅ ይምረጡ።' : 'Clipboard unavailable — select and copy the code manually.');
      return;
    }
    navigator.clipboard
      .writeText(code)
      .then(() => setCopied(code))
      .catch(() => setCopied(language === 'am' ? 'ኮፒ አልተሳካም።' : 'Copy failed — select the code manually.'));
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
      <Card>
        <SectionHeading
          title={language === 'am' ? 'አዲስ ክፍል መፍጠር' : 'Create a class'}
          subtitle={language === 'am' ? 'የመግቢያ ኮድ ተማሪዎች በኮዱ እንዲቀላቀሉ ያስችላል።' : 'Share the invite code so students can enroll. Materials are isolated per class.'}
        />
        <form className="space-y-3" onSubmit={handleCreate}>
          <label className="block text-xs font-medium text-slate-400">
            {language === 'am' ? 'የክፍል ስም' : 'Class name'}
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="EV Systems Evening Group"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-500"
            />
          </label>
          <label className="block text-xs font-medium text-slate-400">
            {language === 'am' ? 'የትምህርት ክፍል' : 'Department / unit'}
            <input
              value={unit}
              onChange={(event) => setUnit(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500"
            />
          </label>
          <label className="block text-xs font-medium text-slate-400">
            {language === 'am' ? 'የመግቢያ ኮድ (ከተፈለገ)' : 'Invite code (optional)'}
            <input
              value={invite}
              onChange={(event) => setInvite(event.target.value)}
              placeholder="EV-101"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm uppercase text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-500"
            />
          </label>
          <button type="submit" className="w-full rounded-lg bg-cyan-500 px-3 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400">
            {language === 'am' ? 'ክፍል ፍጠር' : 'Create class'}
          </button>
        </form>
        {notice ? <p className="mt-3 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-200" role="status">{notice}</p> : null}
      </Card>

      <div className="space-y-3">
        {classes.length === 0 ? (
          <Card>
            <p className="text-sm text-slate-400">{language === 'am' ? 'እስካሁን ክፍል የለም።' : 'No classes yet. Create the first class to invite students.'}</p>
          </Card>
        ) : null}
        {classes.map((item) => {
          const classMaterials = materials.filter((material) => material.classId === item.id);
          const roster = DEMO_STUDENTS.filter((student) => student.classId === item.id).length + (enrolled.includes(item.id) ? 1 : 0);
          return (
            <Card key={item.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-slate-100">{item.name}</h3>
                    <Pill tone="cyan">{item.code}</Pill>
                    <Pill>{item.unit}</Pill>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {classMaterials.length} material{classMaterials.length === 1 ? '' : 's'} · {roster} enrolled learner{roster === 1 ? '' : 's'} (demo roster)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <code className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-sm font-bold tracking-wider text-amber-300">{item.inviteCode}</code>
                  <button
                    type="button"
                    onClick={() => copyCode(item.inviteCode)}
                    className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200"
                  >
                    {copied === item.inviteCode ? (language === 'am' ? 'ተቀድቷል' : 'Copied') : language === 'am' ? 'ኮፒ' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = regenerate(item.id);
                      if (next) setNotice(language === 'am' ? `አዲስ የመግቢያ ኮድ፦ ${next}` : `New invite code generated: ${next}`);
                    }}
                    className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-amber-500/50 hover:text-amber-200"
                  >
                    {language === 'am' ? 'ኮድ ቀይር' : 'Regenerate code'}
                  </button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ materials

function MaterialsPanel({ language }: { language: Language }) {
  const classes = useCampusStore((state) => state.classes);
  const materials = useCampusStore((state) => state.materials);
  const addMaterial = useCampusStore((state) => state.addMaterial);
  const toggleTaskMaterial = useCampusStore((state) => state.toggleTaskMaterial);
  const [classId, setClassId] = useState(classes[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [unit, setUnit] = useState<string>(SYSTEMS[0]);
  const [materialLanguage, setMaterialLanguage] = useState<Language>('en');
  const [pagesText, setPagesText] = useState('');
  const [source, setSource] = useState<'manual' | 'upload'>('manual');
  const [fileName, setFileName] = useState('');
  const [status, setStatus] = useState<{ tone: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);

  const handleFile = async (file: File | null) => {
    if (!file) return;
    setFileName(file.name);
    setPageIndex(0);
    const lowerName = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isDocx =
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || lowerName.endsWith('.docx');
    const isText = file.type.startsWith('text/') || /\.(txt|md|csv)$/.test(lowerName);

    if (!isPdf && !isDocx) {
      if (!isText) {
        setStatus({ tone: 'err', text: language === 'am' ? 'የማይደገፍ ፋይል አይነት። .pdf, .docx, .txt, .md ወይም .csv ይጠቀሙ።' : 'Unsupported file type. Use .pdf, .docx, .txt, .md or .csv.' });
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setStatus({ tone: 'err', text: language === 'am' ? 'ፋይሉ ከ5MB በላይ ነው። ትንሽ የጽሑፍ ፋይል ይጠቀሙ።' : 'File is larger than 5 MB. Use a smaller UTF-8 text file.' });
        return;
      }
      try {
        const text = await file.text();
        setPagesText(text);
        setSource('upload');
        setStatus({ tone: 'info', text: language === 'am' ? 'ጽሑፉ ተነብቧል። ገጾችን ለመለየት --- PAGE --- መለያ ይጠቀሙ።' : 'Text loaded into the page box. Use --- PAGE --- lines (or form-feed) to separate pages before saving.' });
      } catch {
        setStatus({ tone: 'err', text: language === 'am' ? 'ፋይሉን ማንበብ አልተቻለም።' : 'Could not read that text file. Choose a UTF-8 .txt, .md or .csv file.' });
      }
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setStatus({ tone: 'err', text: language === 'am' ? 'PDF/DOCX ከ20MB በላይ ነው።' : 'PDF/DOCX is larger than 20 MB and was not uploaded.' });
      return;
    }
    setExtracting(true);
    setStatus({ tone: 'info', text: language === 'am' ? 'የPDF/DOCX ጽሑፍ በሰርቨር ገጽ በገጽ እየተወጣ ነው…' : 'Extracting PDF/DOCX text page-by-page on the server…' });

    try {
      const form = new FormData();
      form.append('file', file);
      const response = await fetch('/api/campus/extract-pdf', { method: 'POST', body: form });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const serverError = data && typeof data === 'object' && 'error' in data ? String((data as { error: unknown }).error) : `HTTP ${response.status}`;
        throw new Error(serverError);
      }
      const rawPages = data && typeof data === 'object' && 'pages' in data ? (data as { pages: unknown }).pages : null;
      if (!Array.isArray(rawPages) || rawPages.length === 0) {
        throw new Error('The server returned no extractable pages.');
      }
      const extracted: MaterialPage[] = rawPages
        .map((item, index) => {
          if (item && typeof item === 'object') {
            const page = 'page' in item && typeof (item as { page: unknown }).page === 'number' ? (item as { page: number }).page : index + 1;
            const text = 'text' in item && typeof (item as { text: unknown }).text === 'string' ? (item as { text: string }).text : '';
            return { page, text };
          }
          return { page: index + 1, text: '' };
        })
        .filter((page) => page.text.trim().length > 0);
      if (extracted.length === 0) throw new Error('No text layer was found in this PDF/DOCX (it may be a scanned image).');
      setPagesText(extracted.map((page) => `--- PAGE ${page.page} ---\n${page.text}`).join('\n\n'));
      setSource('upload');
      setStatus({
        tone: 'ok',
        text:
          language === 'am'
            ? `ከPDF/DOCX ${extracted.length} ገጾች ተወጥተዋል። ይዘቱን ያረጋግጡና ያስቀምጡ።`
            : `Extracted ${extracted.length} page${extracted.length === 1 ? '' : 's'} with real page numbers. Review the text, then save the material.`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Server unavailable';
      setStatus({
        tone: 'err',
        text:
          language === 'am'
            ? `PDF/DOCX ጽሑፍ አልተወጣም (${message})። ምንም አልተፈጠረም — የTXT ፋይል ይስቀሉ ወይም ጽሑፉን በእጅ ይለጥፉ።`
            : `PDF/DOCX extraction failed (${message}). Nothing was fabricated — upload a .txt file or paste the page text manually instead.`,
      });
    } finally {
      setExtracting(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!classId) {
      setStatus({ tone: 'err', text: language === 'am' ? 'ክፍል ይምረጡ።' : 'Select a class for this material.' });
      return;
    }
    if (!title.trim()) {
      setStatus({ tone: 'err', text: language === 'am' ? 'የማቴሪያል ርዕስ ያስገቡ።' : 'Enter a material title.' });
      return;
    }
    const parsed = parsePagesFromText(pagesText);
    if (parsed.length === 0) {
      setStatus({ tone: 'err', text: language === 'am' ? 'ጽሑፍ ያስገቡ ወይም ፋይል ይስቀሉ።' : 'Paste page text or upload a text file first.' });
      return;
    }
    const created = addMaterial({ classId, title, unit, language: materialLanguage, pages: parsed, source: source === 'upload' && fileName ? 'upload' : 'manual' });
    setTitle('');
    setPagesText('');
    setFileName('');
    setSource('manual');
    setOpenId(created.id);
    setPageIndex(0);
    setStatus({
      tone: 'ok',
      text:
        language === 'am'
          ? `ማቴሪያል ተቀምጧል፦ ${created.title} (${created.pages.length} ገጾች)።`
          : `Material saved: ${created.title} (${created.pages.length} page${created.pages.length === 1 ? '' : 's'}).`,
    });
  };

  const openMaterial = materials.find((material) => material.id === openId) ?? null;

  return (
    <div className="grid gap-5 xl:grid-cols-[440px_1fr]">
      <Card>
        <SectionHeading
          title={language === 'am' ? 'ማቴሪያል መስቀል' : 'Upload / add material'}
          subtitle={
            language === 'am'
              ? 'PDF/DOCX ገጾች በሰርቨር ይወጣሉ፤ ከመስመር ውጭ የTXT ፋይል ወይም በእጅ የተለጠፈ ጽሑፍ ይጠቀሙ።'
              : 'PDF/DOCX text is extracted page-by-page on the server. Offline, use a .txt file or paste page text — nothing is invented.'
          }
        />
        <form className="space-y-3" onSubmit={handleSubmit}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-slate-400">
              {language === 'am' ? 'ክፍል' : 'Class'}
              <select value={classId} onChange={(event) => setClassId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500">
                {classes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} — {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-400">
              {language === 'am' ? 'ቋንቋ' : 'Language'}
              <select value={materialLanguage} onChange={(event) => setMaterialLanguage(event.target.value as Language)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500">
                <option value="en">English</option>
                <option value="am">አማርኛ (Amharic)</option>
              </select>
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-400">
            {language === 'am' ? 'ርዕስ' : 'Title'}
            <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Cooling System Service — Unit 5" className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-500" />
          </label>
          <label className="block text-xs font-medium text-slate-400">
            {language === 'am' ? 'የትምህርት ክፍል' : 'Unit'}
            <select value={unit} onChange={(event) => setUnit(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500">
              {SYSTEMS.map((system) => (
                <option key={system} value={system}>
                  {system}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-400">
            {language === 'am' ? 'ፋይል (.pdf, .docx, .txt, .md, .csv)' : 'Upload file (.pdf, .docx, .txt, .md, .csv)'}
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md,.csv,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/csv"
              onChange={(event) => {
                void handleFile(event.target.files?.[0] ?? null);
                event.target.value = '';
              }}
              className="mt-1 block w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-xs text-slate-300 file:mr-3 file:rounded-md file:border-0 file:bg-cyan-500/20 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-cyan-200"
            />
          </label>
          {extracting ? <p className="text-xs text-cyan-300">{language === 'am' ? 'በማውጣት ላይ…' : 'Extracting…'}</p> : null}
          <label className="block text-xs font-medium text-slate-400">
            {language === 'am' ? 'የገጽ ጽሑፍ (--- PAGE --- በመጠቀም ገጾችን ይለዩ)' : 'Page text (separate pages with a --- PAGE --- line)'}
            <textarea
              value={pagesText}
              onChange={(event) => {
                setPagesText(event.target.value);
                if (source !== 'upload') setSource('manual');
              }}
              rows={7}
              placeholder={'--- PAGE 1 ---\nThe oil drain plug torque is 30 Nm...\n\n--- PAGE 2 ---\nSupport the car on jack stands...'}
              className="mt-1 w-full resize-y rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 font-mono text-xs leading-relaxed text-slate-200 outline-none placeholder:text-slate-600 focus:border-cyan-500"
            />
          </label>
          <button type="submit" disabled={extracting} className="w-full rounded-lg bg-cyan-500 px-3 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50">
            {language === 'am' ? 'ማቴሪያል አስቀምጥ' : 'Save material for RAG & lessons'}
          </button>
        </form>
        {status ? (
          <p
            role="status"
            className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
              status.tone === 'err'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                : status.tone === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-200'
            }`}
          >
            {status.text}
          </p>
        ) : null}
      </Card>

      <div className="space-y-3">
        {materials.length === 0 ? (
          <Card>
            <p className="text-sm text-slate-400">{language === 'am' ? 'ምንም ማቴሪያል የለም። በግራ በኩል ይስቀሉ።' : 'No materials yet. Add one on the left so students can read and ask grounded questions.'}</p>
          </Card>
        ) : null}
        {materials.map((material) => {
          const isOpen = openId === material.id;
          const page = material.pages[Math.min(pageIndex, material.pages.length - 1)];
          return (
            <Card key={material.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-100">{material.title}</h3>
                    <Pill tone="cyan">{classCodeFor(material.classId, classes)}</Pill>
                    <Pill>{material.unit}</Pill>
                    <Pill tone="violet">{material.pages.length} pages</Pill>
                    <Pill>{material.language === 'am' ? 'አማርኛ' : 'English'}</Pill>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Source: {material.source === 'seed' ? 'demo seed lesson' : material.source} · indexed page-by-page for class-isolated RAG
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOpenId(isOpen ? null : material.id);
                    setPageIndex(0);
                  }}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200"
                >
                  {isOpen ? (language === 'am' ? 'ዝጋ' : 'Close preview') : language === 'am' ? 'ገጾችን ተመልከት' : 'Preview pages'}
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Linked tasks</span>
                {TASKS.map((task) => {
                  const linked = material.taskIds.includes(task.id);
                  return (
                    <button
                      key={task.id}
                      type="button"
                      aria-pressed={linked}
                      onClick={() => toggleTaskMaterial(material.id, task.id)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                        linked ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200' : 'border-slate-700 text-slate-400 hover:border-slate-500'
                      }`}
                    >
                      {linked ? '✓ ' : '+ '}
                      {task.title.en}
                    </button>
                  );
                })}
              </div>
              {isOpen && page ? (
                <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-cyan-300">
                      Page {page.page} of {material.pages.length}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button type="button" disabled={pageIndex <= 0} onClick={() => setPageIndex((value) => Math.max(0, value - 1))} className="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 disabled:opacity-40">
                        ← Prev
                      </button>
                      <button type="button" disabled={pageIndex >= material.pages.length - 1} onClick={() => setPageIndex((value) => Math.min(material.pages.length - 1, value + 1))} className="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 disabled:opacity-40">
                        Next →
                      </button>
                    </div>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-300">{page.text}</p>
                </div>
              ) : null}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ tasks

function TasksPanel({ language }: { language: Language }) {
  const materials = useCampusStore((state) => state.materials);
  const classes = useCampusStore((state) => state.classes);
  const taskAssignments = useCampusStore((state) => state.taskAssignments);
  const toggleTaskMaterial = useCampusStore((state) => state.toggleTaskMaterial);
  const toggleTaskAssignment = useCampusStore((state) => state.toggleTaskAssignment);

  return (
    <div className="space-y-4">
      <Card>
        <SectionHeading
          title={language === 'am' ? 'የተግባር መርሃ ግብር (6 ተግባራት)' : 'Practical tasks (6 data-driven state machines)'}
          subtitle={
            language === 'am'
              ? 'እያንዳንዱ ደረጃ ቅድመ ሁኔታ፣ አስፈላጊ መሣሪያ፣ ኢላማ ክፍልና የደህንነት ምልክት አለው። ማቴሪያሎችን ከተግባሮች ጋር ያገናኙ።'
              : 'Each step declares preconditions, required tool, target part, safety flag, points and penalties. Link PDF materials to tasks below.'
          }
        />
      </Card>
      {TASKS.map((task) => (
        <Card key={task.id}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-100">{task.title.en}</h3>
              <p className="text-sm text-slate-400">{task.title.am}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Pill tone="cyan">{task.unit}</Pill>
                <Pill>{task.steps.length} steps</Pill>
                <Pill tone="amber">{task.steps.reduce((sum, step) => sum + step.points, 0)} pts</Pill>
                <Pill>{task.timeMinutes} min</Pill>
                <Pill tone="rose">Safety: {task.steps.filter((step) => step.isSafetyStep).length} gated steps</Pill>
              </div>
              <p className="mt-2 text-xs text-rose-200/80">{language === 'am' ? task.safety.am : task.safety.en}</p>
            </div>
            <div className="w-full max-w-sm space-y-2">
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Assigned classes</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {classes.map((item) => {
                    const assigned = taskIdsForClass({ taskAssignments }, item.id).includes(task.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={assigned}
                        onClick={() => toggleTaskAssignment(item.id, task.id)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                          assigned ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200' : 'border-slate-700 text-slate-400 hover:border-slate-500'
                        }`}
                      >
                        {assigned ? '✓ ' : '+ '}
                        {item.code}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">Students only see tasks assigned to their class.</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Linked class materials</p>
                <div className="mt-2 space-y-1.5">
                  {materials.map((material) => {
                    const linked = material.taskIds.includes(task.id);
                    return (
                      <label key={material.id} className="flex cursor-pointer items-start gap-2 text-xs text-slate-300">
                        <input
                          type="checkbox"
                          checked={linked}
                          onChange={() => toggleTaskMaterial(material.id, task.id)}
                          className="mt-0.5 h-3.5 w-3.5 accent-cyan-500"
                        />
                        <span>
                          {material.title}
                          <span className="ml-1 text-slate-500">({classCodeFor(material.classId, classes)})</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
          <ol className="mt-4 grid gap-2 md:grid-cols-2">
            {task.steps.map((step, index) => (
              <li key={step.id} className="rounded-xl border border-slate-800 bg-slate-950/40 px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-slate-800 text-[10px] font-bold text-slate-300">{index + 1}</span>
                  <span className="font-semibold text-slate-200">{step.title.en}</span>
                  {step.isSafetyStep ? <Pill tone="rose">Safety</Pill> : null}
                  <span className="text-amber-300">+{step.points} / -{step.penalty}</span>
                </div>
                <p className="mt-1 text-slate-400">
                  {getTool(step.requiredTool).name.en} → {getPart(step.targetPart)?.name.en ?? step.targetPart}
                </p>
                <p className="mt-0.5 text-slate-500">{step.preconditions.length === 0 ? 'No prerequisite' : `Requires: ${step.preconditions.join(', ')}`}</p>
              </li>
            ))}
          </ol>
        </Card>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ quizzes

interface BuilderQuestion {
  key: string;
  prompt: string;
  options: [string, string, string, string];
  answerIndex: number;
  explanation: string;
}

function blankQuestion(): BuilderQuestion {
  return { key: `${Date.now()}-${Math.random()}`, prompt: '', options: ['', '', '', ''], answerIndex: 0, explanation: '' };
}

function QuizzesPanel({ language }: { language: Language }) {
  const classes = useCampusStore((state) => state.classes);
  const materials = useCampusStore((state) => state.materials);
  const quizzes = useCampusStore((state) => state.quizzes);
  const createQuiz = useCampusStore((state) => state.createQuiz);
  const approveQuiz = useCampusStore((state) => state.approveQuiz);
  const [quizClassId, setQuizClassId] = useState(classes[0]?.id ?? '');
  const [quizTitle, setQuizTitle] = useState('');
  const [quizMaterialId, setQuizMaterialId] = useState('');
  const [builder, setBuilder] = useState<BuilderQuestion[]>([blankQuestion()]);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const [generating, setGenerating] = useState(false);

  const resetBuilder = () => {
    setBuilder([blankQuestion()]);
    setQuizTitle('');
    setQuizMaterialId('');
  };

  const updateQuestion = (key: string, patch: Partial<BuilderQuestion>) => {
    setBuilder((items) => items.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    if (!quizClassId) {
      setNotice({ tone: 'err', text: 'Select a class for the quiz.' });
      return;
    }
    const valid: QuizQuestion[] = builder
      .map((item) => ({
        id: '',
        prompt: item.prompt.trim(),
        options: item.options.map((option) => option.trim()).filter((option) => option.length > 0),
        answerIndex: item.answerIndex,
        explanation: item.explanation.trim() || undefined,
      }))
      .filter((question) => question.prompt.length > 0 && question.options.length >= 2 && question.answerIndex < question.options.length);
    if (valid.length === 0) {
      setNotice({ tone: 'err', text: 'Add at least one question with a prompt, two or more non-empty options and a valid correct answer.' });
      return;
    }
    const created = createQuiz(quizClassId, quizTitle || 'Diagnostic Check', valid, quizMaterialId || undefined);
    resetBuilder();
    setNotice({
      tone: 'ok',
      text: `Draft created with ${created.questions.length} question${created.questions.length === 1 ? '' : 's'}. Review it below and approve to publish to students.`,
    });
  };

  const handleSuggest = async () => {
    const material = materials.find((item) => item.id === quizMaterialId);
    if (!material) {
      setNotice({ tone: 'err', text: 'Choose a material first so quiz suggestions can be grounded in that uploaded source.' });
      return;
    }
    setGenerating(true);
    setNotice({ tone: 'info', text: `Generating draft questions from “${material.title}”…` });
    try {
      const response = await fetch('/api/campus/suggest-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ material: { title: material.title, unit: material.unit, language: material.language, pages: material.pages } }),
      });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const serverError = data && typeof data === 'object' && 'error' in data ? String((data as { error: unknown }).error) : `HTTP ${response.status}`;
        throw new Error(serverError);
      }
      const rawQuestions = data && typeof data === 'object' && 'questions' in data ? (data as { questions: unknown }).questions : null;
      if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) throw new Error('The server returned no questions.');
      const drafts: BuilderQuestion[] = rawQuestions
        .map((item, index) => {
          if (!item || typeof item !== 'object') return null;
          const record = item as Record<string, unknown>;
          const prompt = typeof record.prompt === 'string' ? record.prompt.trim() : '';
          const rawOptions = Array.isArray(record.options) ? record.options.filter((option): option is string => typeof option === 'string').map((option) => option.trim()).filter(Boolean) : [];
          const answerIndex = typeof record.answerIndex === 'number' ? record.answerIndex : 0;
          if (!prompt || rawOptions.length < 2 || answerIndex < 0 || answerIndex >= rawOptions.length) return null;
          const options: [string, string, string, string] = [rawOptions[0] ?? '', rawOptions[1] ?? '', rawOptions[2] ?? '', rawOptions[3] ?? ''];
          return {
            key: `ai-${Date.now()}-${index}`,
            prompt,
            options,
            answerIndex,
            explanation: typeof record.explanation === 'string' ? record.explanation : '',
          };
        })
        .filter((item): item is BuilderQuestion => item !== null);
      if (drafts.length === 0) throw new Error('The server response did not contain valid questions.');
      setBuilder(drafts);
      setQuizTitle(`${material.title} — AI Draft`);
      setQuizClassId(material.classId);
      setNotice({
        tone: 'info',
        text: `Loaded ${drafts.length} AI-suggested question${drafts.length === 1 ? '' : 's'}. Review and edit them, then Create Draft and Approve. Nothing is published until you approve.`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Quiz suggestion endpoint unavailable';
      setNotice({
        tone: 'err',
        text: `AI quiz suggestion is unavailable (${message}). No questions were generated — build them manually above or check the server GEMINI_API_KEY.`,
      });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
      <Card>
        <SectionHeading
          title={language === 'am' ? 'ፈተና መፍጠር' : 'Create a quiz'}
          subtitle={language === 'am' ? 'በእጅ ይፍጠሩ ወይም AI ከተመረጠው PDF ረቂቅ እንዲያዘጋጅ ያድርጉ፤ ከዚያ ያጽድቁ።' : 'Build questions manually or ask AI for a draft grounded in one material, review it, then approve publishing.'}
        />
        <div className="mb-4 rounded-xl border border-slate-800 bg-slate-950/50 p-3">
          <p className="text-xs font-semibold text-slate-300">AI-Suggest Quiz from PDF (draft only)</p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <select
              value={quizMaterialId}
              onChange={(event) => {
                setQuizMaterialId(event.target.value);
                const material = materials.find((item) => item.id === event.target.value);
                if (material) setQuizClassId(material.classId);
              }}
              className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500"
              aria-label="Source material for quiz suggestion"
            >
              <option value="">Choose a PDF/material…</option>
              {materials.map((material) => (
                <option key={material.id} value={material.id}>
                  {material.title} ({classCodeFor(material.classId, classes)})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void handleSuggest()}
              disabled={generating || !quizMaterialId}
              className="rounded-lg border border-violet-500/50 bg-violet-500/15 px-3 py-2 text-sm font-semibold text-violet-200 transition hover:bg-violet-500/25 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {generating ? 'Generating…' : '✦ AI-Suggest Quiz from PDF'}
            </button>
          </div>
        </div>
        <form className="space-y-3" onSubmit={handleCreate}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-slate-400">
              Class
              <select value={quizClassId} onChange={(event) => setQuizClassId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500">
                {classes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} — {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-400">
              Quiz title
              <input value={quizTitle} onChange={(event) => setQuizTitle(event.target.value)} placeholder="Battery Safety Check" className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-500" />
            </label>
          </div>
          <div className="space-y-3">
            {builder.map((question, qIndex) => (
              <div key={question.key} className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-cyan-300">Question {qIndex + 1}</span>
                  {builder.length > 1 ? (
                    <button type="button" onClick={() => setBuilder((items) => items.filter((item) => item.key !== question.key))} className="text-xs text-rose-300 hover:text-rose-200">
                      Remove
                    </button>
                  ) : null}
                </div>
                <input
                  value={question.prompt}
                  onChange={(event) => updateQuestion(question.key, { prompt: event.target.value })}
                  placeholder="Question prompt"
                  aria-label={`Question ${qIndex + 1} prompt`}
                  className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-500"
                />
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {question.options.map((option, oIndex) => (
                    <div key={oIndex} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`answer-${question.key}`}
                        checked={question.answerIndex === oIndex}
                        onChange={() => updateQuestion(question.key, { answerIndex: oIndex })}
                        aria-label={`Mark option ${oIndex + 1} correct`}
                        className="h-3.5 w-3.5 accent-emerald-500"
                      />
                      <input
                        value={option}
                        onChange={(event) => {
                          const nextOptions = [...question.options] as [string, string, string, string];
                          nextOptions[oIndex] = event.target.value;
                          updateQuestion(question.key, { options: nextOptions });
                        }}
                        placeholder={`Option ${oIndex + 1}${question.answerIndex === oIndex ? ' (correct)' : ''}`}
                        aria-label={`Question ${qIndex + 1} option ${oIndex + 1}`}
                        className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950/70 px-2.5 py-1.5 text-xs text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-500"
                      />
                    </div>
                  ))}
                </div>
                <input
                  value={question.explanation}
                  onChange={(event) => updateQuestion(question.key, { explanation: event.target.value })}
                  placeholder="Explanation shown after submission (optional)"
                  aria-label={`Question ${qIndex + 1} explanation`}
                  className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-1.5 text-xs text-slate-200 outline-none placeholder:text-slate-600 focus:border-cyan-500"
                />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setBuilder((items) => [...items, blankQuestion()])} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200">
              + Add question
            </button>
            <button type="submit" className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400">
              Create Draft
            </button>
          </div>
        </form>
        {notice ? (
          <p
            role="status"
            className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
              notice.tone === 'err'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                : notice.tone === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-200'
            }`}
          >
            {notice.text}
          </p>
        ) : null}
      </Card>

      <div className="space-y-3">
        {quizzes.length === 0 ? (
          <Card>
            <p className="text-sm text-slate-400">No quizzes yet. Create a draft on the left.</p>
          </Card>
        ) : null}
        {[...quizzes].reverse().map((quiz) => (
          <QuizAdminCard key={quiz.id} quiz={quiz} classLabel={classCodeFor(quiz.classId, classes)} onApprove={() => approveQuiz(quiz.id)} language={language} />
        ))}
      </div>
    </div>
  );
}

function QuizAdminCard({ quiz, classLabel, onApprove, language }: { quiz: Quiz; classLabel: string; onApprove: () => void; language: Language }) {
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-100">{quiz.title}</h3>
            <Pill tone="cyan">{classLabel}</Pill>
            <Pill tone={quiz.status === 'published' ? 'emerald' : 'amber'}>{quiz.status === 'published' ? 'Published' : 'Draft'}</Pill>
            <Pill>{quiz.questions.length} question{quiz.questions.length === 1 ? '' : 's'}</Pill>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {quiz.status === 'published'
              ? language === 'am'
                ? 'ተማሪዎች በክፍላቸው ውስጥ ማየትና መፈተን ይችላሉ።'
                : 'Visible to students enrolled in this class only.'
              : language === 'am'
                ? 'ረቂቅ — እስኪጸድቅ ለተማሪዎች አይታይም።'
                : 'Draft — hidden from students until you approve it.'}
          </p>
        </div>
        {quiz.status === 'draft' ? (
          <button type="button" onClick={onApprove} className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400">
            Approve & publish
          </button>
        ) : null}
      </div>
      <ol className="mt-3 space-y-2">
        {quiz.questions.map((question, index) => (
          <li key={question.id} className="rounded-lg border border-slate-800 bg-slate-950/40 px-3 py-2 text-xs">
            <p className="font-medium text-slate-200">
              {index + 1}. {question.prompt}
            </p>
            <div className="mt-1.5 grid gap-1 sm:grid-cols-2">
              {question.options.map((option, optionIndex) => (
                <span key={optionIndex} className={optionIndex === question.answerIndex ? 'text-emerald-300' : 'text-slate-400'}>
                  {optionIndex === question.answerIndex ? '✓ ' : '· '}
                  {option}
                </span>
              ))}
            </div>
            {question.explanation ? <p className="mt-1 text-slate-500">{question.explanation}</p> : null}
          </li>
        ))}
      </ol>
    </Card>
  );
}

// ------------------------------------------------------------------ students

function StudentsPanel({ language }: { language: Language }) {
  const classes = useCampusStore((state) => state.classes);
  const materials = useCampusStore((state) => state.materials);
  const quizzes = useCampusStore((state) => state.quizzes);
  const quizAttempts = useCampusStore((state) => state.quizAttempts);
  const attempts = useCampusStore((state) => state.attempts);
  const lessonReads = useCampusStore((state) => state.lessonReads);
  const currentUserId = useCampusStore((state) => state.currentUserId);
  const currentUserName = useCampusStore((state) => state.currentUserName);
  const enrolledClassIds = useCampusStore((state) => state.enrolledClassIds);
  const [classFilter, setClassFilter] = useState('all');

  const roster: Array<{ id: string; name: string; classId: string }> = DEMO_STUDENTS.map((student) => ({ ...student }));
  if (!roster.some((student) => student.id === currentUserId)) {
    roster.push({ id: currentUserId, name: currentUserName, classId: enrolledClassIds[0] ?? classes[0]?.id ?? '' });
  }
  for (const classId of enrolledClassIds) {
    if (!roster.some((student) => student.id === currentUserId && student.classId === classId)) {
      roster.push({ id: currentUserId, name: currentUserName, classId });
    }
  }

  const rows = roster
    .filter((student) => classFilter === 'all' || student.classId === classFilter)
    .map((student) => {
      const classMaterials = materials.filter((material) => material.classId === student.classId);
      const classQuizzes = quizzes.filter((quiz) => quiz.classId === student.classId && quiz.status === 'published');
      const readIds = new Set(lessonReads.filter((read) => read.studentId === student.id).map((read) => read.materialId));
      const lessonsRead = classMaterials.filter((material) => readIds.has(material.id)).length;
      const studentQuizAttempts = quizAttempts.filter((attempt) => attempt.studentId === student.id && classQuizzes.some((quiz) => quiz.id === attempt.quizId));
      const quizAverage = studentQuizAttempts.length === 0 ? null : Math.round(studentQuizAttempts.reduce((sum, attempt) => sum + attempt.scorePct, 0) / studentQuizAttempts.length);
      const studentAttempts = attempts.filter((attempt) => attempt.studentId === student.id && attempt.classId === student.classId);
      const completed = studentAttempts.filter((attempt) => attempt.completed || attempt.status === 'approved').length;
      const mistakes = studentAttempts.reduce((sum, attempt) => sum + attempt.mistakes, 0);
      const violations = studentAttempts.reduce((sum, attempt) => sum + attempt.safetyViolations, 0);
      const minutes = Math.round(
        studentAttempts.reduce((sum, attempt) => {
          const end = attempt.submittedAt ? new Date(attempt.submittedAt).getTime() : attempt.status === 'in_progress' ? Date.now() : new Date(attempt.startedAt).getTime();
          return sum + Math.max(0, end - new Date(attempt.startedAt).getTime());
        }, 0) / 60000,
      );
      return {
        ...student,
        className: classes.find((item) => item.id === student.classId)?.name ?? student.classId,
        materialsTotal: classMaterials.length,
        lessonsRead,
        quizAverage,
        quizCount: studentQuizAttempts.length,
        attemptsCount: studentAttempts.length,
        completed,
        mistakes,
        violations,
        minutes,
      };
    });

  return (
    <Card>
      <SectionHeading
        title={language === 'am' ? 'የተማሪዎች ሂደት' : 'Student progress matrix'}
        subtitle={language === 'am' ? 'የተነበቡ ትምህርቶች፣ የፈተና አማካይ፣ የተጠናቀቁ ተግባራት፣ ስህተቶችና የደህንነት ጥሰቶች።' : 'Lessons read, quiz average, workshop tasks completed, mistakes, safety violations and time on task. Demo roster seeded locally.'}
        action={
          <select value={classFilter} onChange={(event) => setClassFilter(event.target.value)} className="rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-500" aria-label="Filter students by class">
            <option value="all">All classes</option>
            {classes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.code} — {item.name}
              </option>
            ))}
          </select>
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wide text-slate-500">
              <th className="px-3 py-2">Student</th>
              <th className="px-3 py-2">Class</th>
              <th className="px-3 py-2">Lessons read</th>
              <th className="px-3 py-2">Quiz average</th>
              <th className="px-3 py-2">Tasks completed</th>
              <th className="px-3 py-2">Mistakes</th>
              <th className="px-3 py-2">Safety violations</th>
              <th className="px-3 py-2">Time spent</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.id}-${row.classId}`} className="border-b border-slate-800/60 text-slate-300">
                <td className="px-3 py-2.5 font-medium text-slate-100">{row.name}</td>
                <td className="px-3 py-2.5 text-slate-400">{row.className}</td>
                <td className="px-3 py-2.5">
                  {row.lessonsRead}/{row.materialsTotal}
                </td>
                <td className="px-3 py-2.5">{row.quizAverage === null ? '—' : `${row.quizAverage}% (${row.quizCount})`}</td>
                <td className="px-3 py-2.5">{row.completed}</td>
                <td className="px-3 py-2.5">{row.mistakes}</td>
                <td className={`px-3 py-2.5 ${row.violations > 0 ? 'font-semibold text-rose-300' : ''}`}>{row.violations}</td>
                <td className="px-3 py-2.5">{row.minutes} min</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 ? <p className="mt-3 text-sm text-slate-400">No students in this class yet. Share the invite code so learners can join.</p> : null}
    </Card>
  );
}

// ------------------------------------------------------------------ grades

function GradeEditor({ attempt, language }: { attempt: Attempt; language: Language }) {
  const task = getTask(attempt.taskId);
  const classes = useCampusStore((state) => state.classes);
  const gradeAttempt = useCampusStore((state) => state.gradeAttempt);
  const [comment, setComment] = useState(attempt.instructorComment ?? '');
  const [saved, setSaved] = useState('');
  if (!task) return <Card><p className="text-sm text-rose-300">Unknown task: {attempt.taskId}</p></Card>;
  const score = scoreAttempt(attempt, task);
  const statusTone = attempt.status === 'approved' ? 'emerald' : attempt.status === 'returned' ? 'rose' : attempt.status === 'submitted' ? 'amber' : 'slate';
  const canGrade = attempt.status === 'submitted' || attempt.status === 'returned';

  const handleGrade = (status: 'approved' | 'returned') => {
    gradeAttempt(attempt.id, status, comment);
    setSaved(status === 'approved' ? 'Approved. Student will see your comment and grade.' : 'Returned for retry. Student can redo the task.');
  };

  return (
    <Card>
      <div id="grade-replay-report">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-100">{attempt.studentName}</h3>
            <p className="text-sm text-slate-400">
              {task.title.en} · {classCodeFor(attempt.classId, classes)}
            </p>
            <p className="text-xs text-slate-500">Attempt {attempt.id} · started {formatDateTime(attempt.startedAt, language)}{attempt.submittedAt ? ` · submitted ${formatDateTime(attempt.submittedAt, language)}` : ''}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={statusTone}>{attempt.status}</Pill>
            <Pill tone="cyan">{score.earned}/{score.totalPoints} pts · {score.percentage}% · {score.letter}</Pill>
            <Pill tone={score.passed ? 'emerald' : 'rose'}>{score.passed ? 'Pass' : 'Below 75%'}</Pill>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2 text-xs text-slate-400">
            Steps complete<div className="text-base font-semibold text-slate-100">{attempt.stepIndex}/{task.steps.length}</div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2 text-xs text-slate-400">
            Mistakes<div className="text-base font-semibold text-amber-300">{attempt.mistakes}</div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2 text-xs text-slate-400">
            Safety violations<div className="text-base font-semibold text-rose-300">{attempt.safetyViolations}</div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2 text-xs text-slate-400">
            Log entries<div className="text-base font-semibold text-slate-100">{attempt.log.length}</div>
          </div>
        </div>

        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Timestamped attempt replay</p>
          <ol className="mt-2 max-h-80 space-y-1.5 overflow-y-auto pr-1">
            {attempt.log.length === 0 ? <li className="text-xs text-slate-500">No actions recorded yet.</li> : null}
            {attempt.log.map((entry, index) => {
              const tool = entry.toolId ? getTool(entry.toolId) : null;
              const part = entry.partId ? getPart(entry.partId) : null;
              const tone =
                entry.action === 'safety_blocked'
                  ? 'border-rose-500/30 bg-rose-500/5'
                  : entry.action === 'wrong_tool' || entry.action === 'wrong_part'
                    ? 'border-amber-500/30 bg-amber-500/5'
                    : entry.action === 'step'
                      ? 'border-emerald-500/25 bg-emerald-500/5'
                      : 'border-slate-800 bg-slate-950/40';
              return (
                <li key={`${entry.at}-${index}`} className={`rounded-lg border px-3 py-2 text-xs ${tone}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-400">{formatDateTime(entry.at, language)}</span>
                    <span className="flex items-center gap-1.5">
                      <Pill tone={entry.pointsDelta > 0 ? 'emerald' : entry.pointsDelta < 0 ? 'rose' : 'slate'}>
                        {entry.action} {entry.pointsDelta >= 0 ? '+' : ''}{entry.pointsDelta}
                      </Pill>
                      <span className="text-slate-500">step {entry.stepIndex + 1}</span>
                    </span>
                  </div>
                  <p className="mt-1 text-slate-200">{language === 'am' ? entry.messageAm : entry.messageEn}</p>
                  <p className="mt-0.5 text-slate-500">
                    {tool ? `Tool: ${language === 'am' ? tool.name.am : tool.name.en}` : ''}
                    {tool && part ? ' · ' : ''}
                    {part ? `Part: ${language === 'am' ? part.name.am : part.name.en}` : ''}
                  </p>
                </li>
              );
            })}
          </ol>
        </div>

        <label className="mt-4 block text-xs font-medium text-slate-400">
          Instructor comment
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            rows={2}
            placeholder="Feedback for the student (bilingual summary recommended)"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-500"
          />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" disabled={!canGrade} onClick={() => handleGrade('approved')} className="rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40">
          Approve
        </button>
        <button type="button" disabled={!canGrade} onClick={() => handleGrade('returned')} className="rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-40">
          Return for Retry
        </button>
        <button type="button" onClick={() => window.print()} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200">
          Print / Save PDF Report
        </button>
      </div>
      {!canGrade ? <p className="mt-2 text-[11px] text-slate-500">Grading unlocks when the student submits the attempt.</p> : null}
      {saved ? <p className="mt-2 text-xs text-emerald-300" role="status">{saved}</p> : null}
      {attempt.status !== 'in_progress' ? <p className="mt-2 text-[11px] text-slate-500">{describeLog(attempt.log[attempt.log.length - 1] ?? { at: attempt.startedAt, stepIndex: 0, action: 'submit', pointsDelta: 0, messageEn: '', messageAm: '' })}</p> : null}
    </Card>
  );
}

function GradesPanel({ language }: { language: Language }) {
  const attempts = useCampusStore((state) => state.attempts);
  const classes = useCampusStore((state) => state.classes);
  const [selectedId, setSelectedId] = useState<string>(() => attempts.find((attempt) => attempt.status === 'submitted')?.id ?? attempts[0]?.id ?? '');
  const [exportNote, setExportNote] = useState('');
  const selected = attempts.find((attempt) => attempt.id === selectedId) ?? attempts[0] ?? null;

  const downloadCsv = () => {
    const csv = attemptsToCsv(attempts, TASKS);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `autofix-campus-grades-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportNote(`Exported ${attempts.length} attempt${attempts.length === 1 ? '' : 's'} to CSV.`);
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
      <div className="space-y-3">
        <Card>
          <SectionHeading
            title={language === 'am' ? 'የተማሪ ሙከራዎች' : 'Submitted attempts'}
            subtitle={language === 'am' ? 'ለመመርመር ሙከራ ይምረጡ።' : 'Select an attempt to replay every timestamped action.'}
          />
          <div className="mb-3 flex flex-wrap gap-2">
            <button type="button" onClick={downloadCsv} className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400">
              Download CSV
            </button>
            <button type="button" onClick={() => window.print()} className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200">
              Print / PDF Report
            </button>
          </div>
          {exportNote ? <p className="mb-2 text-xs text-cyan-300" role="status">{exportNote}</p> : null}
          <div className="space-y-2">
            {attempts.length === 0 ? <p className="text-sm text-slate-400">No workshop attempts yet. Complete a task in the 3D workshop and submit it.</p> : null}
            {attempts.map((attempt) => {
              const task = getTask(attempt.taskId);
              const isSelected = selected?.id === attempt.id;
              const tone = attempt.status === 'approved' ? 'emerald' : attempt.status === 'returned' ? 'rose' : attempt.status === 'submitted' ? 'amber' : 'slate';
              return (
                <button
                  key={attempt.id}
                  type="button"
                  onClick={() => setSelectedId(attempt.id)}
                  aria-pressed={isSelected}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${
                    isSelected ? 'border-cyan-500/60 bg-cyan-500/10' : 'border-slate-800 bg-slate-950/40 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-100">{attempt.studentName}</span>
                    <Pill tone={tone}>{attempt.status}</Pill>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{task?.title.en ?? attempt.taskId}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {classCodeFor(attempt.classId, classes)} · {attempt.earned} pts · {attempt.mistakes} mistakes · {attempt.safetyViolations} safety
                  </p>
                </button>
              );
            })}
          </div>
        </Card>
      </div>
      <div>{selected ? <GradeEditor key={selected.id} attempt={selected} language={language} /> : <Card><p className="text-sm text-slate-400">Nothing to grade yet.</p></Card>}</div>
    </div>
  );
}

// ------------------------------------------------------------------ staff home

export function InstructorHome({ role, language }: { role: Role; language: Language }) {
  const [tab, setTab] = useState<StaffTab>('classes');
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">{role === 'admin' ? 'Admin · AutoFix Campus' : language === 'am' ? 'የአስተማሪ ዳሽቦርድ' : 'Instructor Dashboard'}</h1>
          <p className="mt-1 text-sm text-slate-400">
            {role === 'admin'
              ? 'Full oversight of classes, materials, quizzes, learner progress and grades.'
              : 'Create classes and invite codes, upload page-indexed materials, review AI quiz drafts and grade workshop attempts.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-900/70 p-1" role="tablist" aria-label="Instructor sections">
          {STAFF_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === item.id ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {language === 'am' ? item.am : item.en}
            </button>
          ))}
        </div>
      </div>
      {tab === 'classes' ? <ClassesPanel language={language} /> : null}
      {tab === 'materials' ? <MaterialsPanel language={language} /> : null}
      {tab === 'tasks' ? <TasksPanel language={language} /> : null}
      {tab === 'quizzes' ? <QuizzesPanel language={language} /> : null}
      {tab === 'students' ? <StudentsPanel language={language} /> : null}
      {tab === 'grades' ? <GradesPanel language={language} /> : null}
    </div>
  );
}
