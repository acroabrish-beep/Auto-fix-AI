import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useCampusStore, visibleQuizzes, taskIdsForClass } from '../../core/campusStore';
import { scoreAttempt } from '../../core/scoring';
import type { Language, Material, Quiz, QuizAttempt } from '../../core/types';
import { TASKS, getTask } from '../../modules/automotive';
import { CampusShell, Card, Pill, SectionHeading } from './CampusShell';
import { InstructorHome } from './CampusInstructor';

function formatWhen(iso: string, language: Language): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(language === 'am' ? 'am-ET' : 'en-US', { month: 'short', day: 'numeric' });
}

function StudentQuizCard({ quiz, language }: { quiz: Quiz; language: Language }) {
  const recordQuizAttempt = useCampusStore((state) => state.recordQuizAttempt);
  const quizAttempts = useCampusStore((state) => state.quizAttempts);
  const currentUserId = useCampusStore((state) => state.currentUserId);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<QuizAttempt | null>(null);
  const [error, setError] = useState('');
  const past = quizAttempts.filter((attempt) => attempt.quizId === quiz.id && attempt.studentId === currentUserId);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const answerList = quiz.questions.map((question) => answers[question.id] ?? -1);
    if (answerList.some((answer) => answer < 0)) {
      setError(language === 'am' ? 'እባክዎ ሁሉንም ጥያቄዎች ይመልሱ።' : 'Answer every question before submitting.');
      return;
    }
    setError('');
    const attempt = recordQuizAttempt(quiz.id, answerList);
    if (!attempt) {
      setError('This quiz is not available for submission.');
      return;
    }
    setResult(attempt);
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">{quiz.title}</h3>
          <p className="text-xs text-slate-500">
            {quiz.questions.length} question{quiz.questions.length === 1 ? '' : 's'}
            {past.length > 0 ? ` · best ${Math.max(...past.map((attempt) => attempt.scorePct))}% (${past.length} attempt${past.length === 1 ? '' : 's'})` : ''}
          </p>
        </div>
        <Pill tone="violet">{language === 'am' ? 'ፈተና' : 'Published'}</Pill>
      </div>
      <form className="mt-3 space-y-3" onSubmit={submit}>
        {quiz.questions.map((question, qIndex) => (
          <fieldset key={question.id} className="rounded-lg border border-slate-800/80 px-3 py-2.5">
            <legend className="px-1 text-xs font-medium text-slate-200">
              {qIndex + 1}. {question.prompt}
            </legend>
            <div className="mt-1.5 grid gap-1.5">
              {question.options.map((option, optionIndex) => (
                <label key={optionIndex} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-xs text-slate-300 hover:bg-slate-800/60">
                  <input
                    type="radio"
                    name={`${quiz.id}-${question.id}`}
                    checked={answers[question.id] === optionIndex}
                    onChange={() => setAnswers((current) => ({ ...current, [question.id]: optionIndex }))}
                    className="h-3.5 w-3.5 accent-cyan-500"
                  />
                  <span>{option}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        {error ? <p className="text-xs text-rose-300" role="alert">{error}</p> : null}
        <button type="submit" className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400">
          {result ? (language === 'am' ? 'እንደገና ሞክር' : 'Submit again') : language === 'am' ? 'መልስ አስገባ' : 'Submit answers'}
        </button>
      </form>
      {result ? (
        <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100" role="status">
          <p className="font-semibold">
            {language === 'am' ? 'ውጤት' : 'Score'}: {result.scorePct}%
          </p>
          <ul className="mt-1.5 space-y-1">
            {quiz.questions.map((question, index) => {
              const correct = result.answers[index] === question.answerIndex;
              return (
                <li key={question.id} className={correct ? 'text-emerald-200' : 'text-rose-200'}>
                  {correct ? '✓' : '✗'} {question.prompt}
                  {question.explanation ? <span className="block text-slate-300">{question.explanation}</span> : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function StudentHome({ language }: { language: Language }) {
  const classes = useCampusStore((state) => state.classes);
  const enrolledClassIds = useCampusStore((state) => state.enrolledClassIds);
  const materials = useCampusStore((state) => state.materials);
  const quizzes = useCampusStore((state) => state.quizzes);
  const attempts = useCampusStore((state) => state.attempts);
  const quizAttempts = useCampusStore((state) => state.quizAttempts);
  const lessonReads = useCampusStore((state) => state.lessonReads);
  const taskAssignments = useCampusStore((state) => state.taskAssignments);
  const currentUserId = useCampusStore((state) => state.currentUserId);
  const joinClass = useCampusStore((state) => state.joinClass);
  const markLessonRead = useCampusStore((state) => state.markLessonRead);

  const [joinCode, setJoinCode] = useState('');
  const [joinMessage, setJoinMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [openMaterialId, setOpenMaterialId] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [taskClasses, setTaskClasses] = useState<Record<string, string>>({});

  const myClasses = classes.filter((item) => enrolledClassIds.includes(item.id));
  const materialsForStudent = useMemo(() => materials.filter((material) => enrolledClassIds.includes(material.classId)), [materials, enrolledClassIds]);
  const publishedQuizzes = useMemo(() => visibleQuizzes({ role: 'student', quizzes, enrolledClassIds }), [quizzes, enrolledClassIds]);
  const myAttempts = attempts.filter((attempt) => attempt.studentId === currentUserId && enrolledClassIds.includes(attempt.classId));
  const myQuizAttempts = quizAttempts.filter((attempt) => attempt.studentId === currentUserId);
  const readIds = new Set(lessonReads.filter((read) => read.studentId === currentUserId).map((read) => read.materialId));
  const avgQuiz = myQuizAttempts.length === 0 ? null : Math.round(myQuizAttempts.reduce((sum, attempt) => sum + attempt.scorePct, 0) / myQuizAttempts.length);
  const approvedCount = myAttempts.filter((attempt) => attempt.status === 'approved').length;
  const assignedTaskIdsFor = (classId: string) => taskIdsForClass({ taskAssignments }, classId);
  const availableTasks = TASKS.filter((task) => myClasses.some((item) => assignedTaskIdsFor(item.id).includes(task.id)));

  const handleJoin = (event: FormEvent) => {
    event.preventDefault();
    if (!joinCode.trim()) {
      setJoinMessage({ ok: false, text: language === 'am' ? 'የመግቢያ ኮድ ያስገቡ።' : 'Enter an invite code to join a class.' });
      return;
    }
    const joined = joinClass(joinCode);
    if (!joined) {
      setJoinMessage({
        ok: false,
        text: language === 'am' ? `ኮድ "${joinCode.trim()}" ጋር የተያያዘ ክፍል አልተገኘም።` : `No class matches invite code "${joinCode.trim()}". Check the code with your instructor.`,
      });
      return;
    }
    setJoinMessage({
      ok: true,
      text: language === 'am' ? `ክፍል ተቀላቅለዋል፦ ${joined.name}` : `Joined ${joined.name}. You can now see its materials, quizzes and tasks.`,
    });
    setJoinCode('');
  };

  const openMaterialById = (material: Material) => {
    if (openMaterialId === material.id) {
      setOpenMaterialId(null);
      return;
    }
    setOpenMaterialId(material.id);
    setPageIndex(0);
    markLessonRead(material.id);
  };

  const activeMaterial = materialsForStudent.find((material) => material.id === openMaterialId) ?? null;
  const activePage = activeMaterial ? activeMaterial.pages[Math.min(pageIndex, activeMaterial.pages.length - 1)] : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {language === 'am' ? 'የእኔ የመማሪያ ማዕከል' : 'My Learning Hub'}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            {language === 'am'
              ? 'በተመዘገቡት ክፍሎች ውስጥ ብቻ ያሉ ማቴሪያሎችን ያንብቡ፣ ፈተናዎችን ይሞክሩና በ3ር አውደ ሥራ ተግባራትን ያጠናቅቁ።'
              : 'Read materials, take quizzes and complete 3D practical tasks from your enrolled classes only.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/campus/workshop" className="rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 shadow-lg shadow-amber-500/10 hover:bg-amber-300">
            {language === 'am' ? '3ር አውደ ሥራ ክፈት' : 'Open 3D Workshop'}
          </Link>
          <Link to="/campus/tutor" className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-sm font-semibold text-cyan-200 hover:bg-cyan-500/20">
            {language === 'am' ? 'AI አስተማሪን ጠይቅ' : 'Ask AI Tutor'}
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="!p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">{language === 'am' ? 'የተመዘገቡ ክፍሎች' : 'Enrolled classes'}</p>
          <p className="mt-1 text-2xl font-bold text-white">{myClasses.length}</p>
        </Card>
        <Card className="!p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">{language === 'am' ? 'የተነበቡ ትምህርቶች' : 'Lessons read'}</p>
          <p className="mt-1 text-2xl font-bold text-white">
            {materialsForStudent.filter((material) => readIds.has(material.id)).length}
            <span className="text-base font-medium text-slate-500">/{materialsForStudent.length}</span>
          </p>
        </Card>
        <Card className="!p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">{language === 'am' ? 'የፈተና አማካይ' : 'Quiz average'}</p>
          <p className="mt-1 text-2xl font-bold text-white">{avgQuiz === null ? '—' : `${avgQuiz}%`}</p>
        </Card>
        <Card className="!p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">{language === 'am' ? 'የተጠናቀቁ ተግባራት' : 'Tasks approved'}</p>
          <p className="mt-1 text-2xl font-bold text-white">{approvedCount}</p>
        </Card>
      </div>

      <Card>
        <SectionHeading
          title={language === 'am' ? 'በመግቢያ ኮድ ክፍል ይቀላቀሉ' : 'Join a class with an invite code'}
          subtitle={language === 'am' ? 'የአስተማሪዎን የመግቢያ ኮድ ያስገቡ (ለምሳሌ AUTO-202)።' : 'Enter the code shared by your instructor (for example AUTO-202). You only see classes you joined.'}
        />
        <form className="flex flex-col gap-2 sm:flex-row" onSubmit={handleJoin}>
          <input
            value={joinCode}
            onChange={(event) => setJoinCode(event.target.value)}
            placeholder="AUTO-202"
            aria-label="Class invite code"
            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm uppercase tracking-wide text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-500"
          />
          <button type="submit" className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400">
            {language === 'am' ? 'ተቀላቀል' : 'Join class'}
          </button>
        </form>
        {joinMessage ? (
          <p className={`mt-2 text-xs ${joinMessage.ok ? 'text-emerald-300' : 'text-rose-300'}`} role="status">
            {joinMessage.text}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2">
          {myClasses.length === 0 ? (
            <p className="text-sm text-slate-400">{language === 'am' ? 'ገና ክፍል አልተቀላቀሉም። ከላይ የመግቢያ ኮድ ያስገቡ።' : 'You are not enrolled in a class yet. Enter an invite code above to unlock materials.'}</p>
          ) : null}
          {myClasses.map((item) => (
            <div key={item.id} className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2">
              <span className="text-sm font-medium text-slate-200">{item.name}</span>
              <Pill tone="cyan">{item.code}</Pill>
              <span className="text-xs text-slate-500">{item.unit}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <SectionHeading
            title={language === 'am' ? 'የክፍል ማቴሪያሎች' : 'Class materials & lessons'}
            subtitle={language === 'am' ? 'እያንዳንዱ ገጽ ከእርስዎ ክፍል PDF ጋር የተያዘ ነው፤ ሲከፍቱ እንደተነበበ ይመዘገባል።' : 'Pages are indexed from your class uploads; opening a material records it as read and caches it for offline study.'}
          />
          {materialsForStudent.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-center text-sm text-slate-500">
              {language === 'am' ? 'በክፍልዎ ውስጥ እስካሁን ማቴሪያል የለም።' : 'No materials in your enrolled classes yet. Your instructor can upload PDFs or class notes.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {materialsForStudent.map((material) => {
                const isOpen = openMaterialId === material.id;
                const read = readIds.has(material.id);
                const page = material.pages[Math.min(pageIndex, material.pages.length - 1)];
                return (
                  <div key={material.id} className={`rounded-xl border ${isOpen ? 'border-cyan-500/50 bg-cyan-500/5' : 'border-slate-800 bg-slate-950/40'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-medium text-slate-100">{material.title}</h3>
                          {read ? <Pill tone="emerald">Read ✓</Pill> : <Pill>Unread</Pill>}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {myClasses.find((item) => item.id === material.classId)?.name ?? material.classId} · {material.unit} · {material.pages.length} pages · {material.language === 'am' ? 'አማርኛ' : 'English'}
                        </p>
                      </div>
                      <button type="button" onClick={() => openMaterialById(material)} className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200">
                        {isOpen ? (language === 'am' ? 'ዝጋ' : 'Close') : language === 'am' ? 'አንብብ' : 'Read pages'}
                      </button>
                    </div>
                    {isOpen && activeMaterial && activePage ? (
                      <div className="border-t border-slate-800 px-3.5 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-cyan-300">
                            [{activeMaterial.title}, p.{activePage.page}]
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button type="button" disabled={pageIndex <= 0} onClick={() => setPageIndex((value) => Math.max(0, value - 1))} className="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 disabled:opacity-40">
                              ←
                            </button>
                            <span className="text-xs text-slate-400">
                              {pageIndex + 1}/{material.pages.length}
                            </span>
                            <button type="button" disabled={pageIndex >= material.pages.length - 1} onClick={() => setPageIndex((value) => Math.min(material.pages.length - 1, value + 1))} className="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 disabled:opacity-40">
                              →
                            </button>
                          </div>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-300">{activePage.text}</p>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <SectionHeading
            title={language === 'am' ? 'የእኔ ፈተናዎች' : 'My quizzes'}
            subtitle={language === 'am' ? 'የታተሙ ፈተናዎች ብቻ ከተመዘገቡት ክፍሎች ይታያሉ።' : 'Only published quizzes from your enrolled classes appear here.'}
          />
          {publishedQuizzes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-center text-sm text-slate-500">
              {language === 'am' ? 'ለክፍልዎ የታተመ ፈተና የለም።' : 'No published quizzes for your classes yet.'}
            </p>
          ) : (
            <div className="space-y-3">
              {publishedQuizzes.map((quiz) => (
                <StudentQuizCard key={quiz.id} quiz={quiz} language={language} />
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card>
        <SectionHeading
          title={language === 'am' ? 'ተግባራዊ ተግባራት (3ር አውደ ሥራ)' : 'Practical workshop tasks'}
          subtitle={language === 'am' ? 'የሚፈለገውን ክፍል ይምረጡና በ3ር መኪናው ላይ ደረጃዎቹን ይጨርሱ፤ ከዚያ ለአስተማሪ ያስገቡ።' : 'Pick one of your classes, complete each guided step on the 3D car and submit the attempt for instructor grading.'}
        />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {availableTasks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-center text-sm text-slate-500 md:col-span-2 xl:col-span-3">
              {language === 'am' ? 'ለክፍልዎ እስካሁን ተግባር አልተመደበም። አስተማሪዎን ያናግሩ።' : 'No practical tasks are assigned to your classes yet. Check with your instructor.'}
            </p>
          ) : null}
          {availableTasks.map((task) => {
            const classOptions = myClasses.filter((item) => assignedTaskIdsFor(item.id).includes(task.id));
            const selectedClass =
              taskClasses[task.id] && classOptions.some((item) => item.id === taskClasses[task.id])
                ? taskClasses[task.id]
                : classOptions[0]?.id ?? '';
            const linkedMaterials = materialsForStudent.filter((material) => material.taskIds.includes(task.id));
            const lastAttempt = myAttempts.find((attempt) => attempt.taskId === task.id && attempt.classId === selectedClass);
            const score = lastAttempt ? scoreAttempt(lastAttempt, getTask(task.id) ?? task) : null;
            return (
              <div key={task.id} className="flex flex-col rounded-xl border border-slate-800 bg-slate-950/40 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">{task.title.en}</h3>
                    <p className="text-xs text-slate-400">{task.title.am}</p>
                  </div>
                  <Pill tone="cyan">{task.unit}</Pill>
                </div>
                <p className="mt-2 text-xs text-slate-400">
                  {task.steps.length} steps · {task.steps.reduce((sum, step) => sum + step.points, 0)} pts · ~{task.timeMinutes} min
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {linkedMaterials.length > 0
                    ? `Linked reading: ${linkedMaterials.map((material) => material.title).join(', ')}`
                    : 'No PDF linked yet — check with your instructor.'}
                </p>
                <div className="mt-auto pt-3">
                  {lastAttempt && score ? (
                    <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <Pill tone={lastAttempt.status === 'approved' ? 'emerald' : lastAttempt.status === 'returned' ? 'rose' : 'amber'}>{lastAttempt.status}</Pill>
                      <Pill tone="cyan">{score.percentage}% · {score.letter}</Pill>
                      {lastAttempt.instructorComment ? <span className="text-slate-400">“{lastAttempt.instructorComment}”</span> : null}
                    </div>
                  ) : null}
                  {myClasses.length === 0 ? (
                    <p className="text-xs text-slate-500">Join a class above to start a task.</p>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      {classOptions.length > 1 ? (
                        <select
                          value={selectedClass}
                          onChange={(event) => setTaskClasses((current) => ({ ...current, [task.id]: event.target.value }))}
                          aria-label={`Class for ${task.title.en}`}
                          className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs text-slate-200 outline-none focus:border-cyan-500"
                        >
                          {classOptions.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.code}
                            </option>
                          ))}
                        </select>
                      ) : null}
                      <Link
                        to={`/campus/workshop/${task.id}?classId=${encodeURIComponent(selectedClass)}`}
                        className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300"
                      >
                        {lastAttempt?.status === 'returned' ? 'Retry task' : lastAttempt?.status === 'approved' ? 'Review task' : 'Start task'}
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <SectionHeading
          title={language === 'am' ? 'የእኔ ሙከራዎችና የአስተማሪ አስተያየት' : 'My attempts & instructor feedback'}
          subtitle={language === 'am' ? 'የእያንዳንዱ ሙከራ ሁኔታ፣ ነጥብና የአስተማሪ አስተያየት።' : 'Status, score and feedback for every workshop attempt you submitted.'}
        />
        {myAttempts.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-800 px-4 py-6 text-center text-sm text-slate-500">
            {language === 'am' ? 'እስካሁን ምንም ሙከራ የለም።' : 'No practical attempts yet. Launch a task above to begin.'}
          </p>
        ) : (
          <div className="space-y-2">
            {myAttempts.map((attempt) => {
              const task = getTask(attempt.taskId);
              const score = task ? scoreAttempt(attempt, task) : null;
              const tone = attempt.status === 'approved' ? 'emerald' : attempt.status === 'returned' ? 'rose' : attempt.status === 'submitted' ? 'amber' : 'slate';
              return (
                <div key={attempt.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/40 px-3.5 py-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-slate-100">{task?.title.en ?? attempt.taskId}</span>
                      <Pill tone={tone}>{attempt.status}</Pill>
                      {score ? <Pill tone="cyan">{score.earned}/{score.totalPoints} pts · {score.percentage}%</Pill> : null}
                      <span className="text-xs text-slate-500">{formatWhen(attempt.startedAt, language)}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {attempt.mistakes} mistakes · {attempt.safetyViolations} safety violations
                      {attempt.instructorComment ? ` · Instructor: “${attempt.instructorComment}”` : ''}
                    </p>
                  </div>
                  {attempt.status !== 'approved' ? (
                    <Link to={`/campus/workshop/${attempt.taskId}?classId=${encodeURIComponent(attempt.classId)}`} className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200">
                      Continue / retry
                    </Link>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function CampusDashboard() {
  const role = useCampusStore((state) => state.role);
  const language = useCampusStore((state) => state.language);
  return (
    <CampusShell active="dashboard">
      {role === 'student' ? <StudentHome language={language} /> : <InstructorHome role={role} language={language} />}
    </CampusShell>
  );
}
