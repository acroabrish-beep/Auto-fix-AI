import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useCampusStore, taskIdsForClass } from '../../core/campusStore';
import { SYSTEMS, TUTOR_MODES, pick, type TutorMode } from '../../core/i18n';
import { askCampusTutor, type TutorReply } from '../../core/ragClient';
import type { Language, TaskDef } from '../../core/types';
import { CAMPUS_TOOLS, TASKS, getPart, getTask, partsBySystem } from '../../modules/automotive';
import { CampusShell } from './CampusShell';

interface Feedback {
  tone: 'ok' | 'err' | 'warn' | 'info';
  en: string;
  am: string;
}

interface WorkshopChatMessage {
  id: string;
  sender: 'user' | 'tutor';
  text: string;
  reply?: TutorReply;
}

function stepProgressLabel(stepIndex: number, total: number, language: Language): string {
  return language === 'am' ? `ደረጃ ${Math.min(stepIndex + 1, total)} ከ${total}` : `Step ${Math.min(stepIndex + 1, total)} of ${total}`;
}

function TaskWorkshop({ task, language }: { task: TaskDef; language: Language }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const role = useCampusStore((state) => state.role);
  const classes = useCampusStore((state) => state.classes);
  const enrolledClassIds = useCampusStore((state) => state.enrolledClassIds);
  const materials = useCampusStore((state) => state.materials);
  const attempts = useCampusStore((state) => state.attempts);
  const taskAssignments = useCampusStore((state) => state.taskAssignments);
  const lastMistake = useCampusStore((state) => state.lastMistake);
  const currentUserId = useCampusStore((state) => state.currentUserId);
  const startAttempt = useCampusStore((state) => state.startAttempt);
  const performStep = useCampusStore((state) => state.performStep);
  const addHint = useCampusStore((state) => state.addHint);
  const submitAttemptToInstructor = useCampusStore((state) => state.submitAttemptToInstructor);
  const markLessonRead = useCampusStore((state) => state.markLessonRead);

  const allowedClasses = useMemo(
    () => (role === 'student' ? classes.filter((item) => enrolledClassIds.includes(item.id)) : classes),
    [classes, enrolledClassIds, role],
  );
  const classParam = searchParams.get('classId');
  const activeClass = allowedClasses.find((item) => item.id === classParam) ?? allowedClasses[0] ?? null;
  const activeClassId = activeClass?.id ?? '';
  const assignedTaskIds = taskIdsForClass({ taskAssignments }, activeClassId);
  const taskOptions = role === 'student' ? TASKS.filter((item) => assignedTaskIds.includes(item.id) || item.id === task.id) : TASKS;
  const isTaskAssigned = role !== 'student' || assignedTaskIds.includes(task.id);

  const taskAttempts = attempts.filter(
    (attempt) => attempt.taskId === task.id && attempt.studentId === currentUserId && attempt.classId === activeClassId,
  );
  const inProgressAttempt = taskAttempts.find((attempt) => attempt.status === 'in_progress') ?? null;
  const latestAttempt = inProgressAttempt ?? [...taskAttempts].sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] ?? null;
  const hasInProgress = Boolean(inProgressAttempt);

  const [selectedToolId, setSelectedToolId] = useState<string | null>(null);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [selectedSystem, setSelectedSystem] = useState<string>('Engine Bay');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [hintVisible, setHintVisible] = useState(false);
  const [toggles, setToggles] = useState({
    hoodOpen: false,
    doorsOpen: false,
    trunkOpen: false,
    jacked: false,
    engineOn: true,
  });
  const [sceneError, setSceneError] = useState<string | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<import('../../workshop/campus/CampusCarScene').CampusCarScene | null>(null);
  const interactionRef = useRef<((partId: string | null) => void) | null>(null);

  // Linked PDF pages for this task in the active class
  const linkedMaterials = useMemo(
    () => materials.filter((material) => material.classId === activeClassId && (material.taskIds.includes(task.id) || material.unit === task.unit)),
    [materials, activeClassId, task.id, task.unit],
  );
  const classMaterials = useMemo(() => materials.filter((material) => material.classId === activeClassId), [materials, activeClassId]);
  const [openMaterialId, setOpenMaterialId] = useState<string | null>(null);
  const [materialPageIndex, setMaterialPageIndex] = useState(0);
  const openMaterial = linkedMaterials.find((material) => material.id === openMaterialId) ?? null;
  const openMaterialPage = openMaterial ? openMaterial.pages[Math.min(materialPageIndex, openMaterial.pages.length - 1)] : null;

  // Inline RAG tutor
  const [chatMode, setChatMode] = useState<TutorMode>('explain');
  const [chatDraft, setChatDraft] = useState('');
  const [chatMessages, setChatMessages] = useState<WorkshopChatMessage[]>([]);

  const allowedClassIds = allowedClasses.map((item) => item.id);

  // Auto-start a fresh attempt when none exists (or retry after an instructor returns it)
  useEffect(() => {
    if (!activeClassId || hasInProgress) return;
    const latest = [...taskAttempts].sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
    if (!latest || latest.status === 'returned') {
      startAttempt(task.id, activeClassId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.id, activeClassId, hasInProgress, attempts.length]);

  // Reset local UI when switching task or class
  useEffect(() => {
    setSelectedPartId(null);
    setSelectedToolId(null);
    setHintVisible(false);
    setFeedback(null);
    setOpenMaterialId(null);
    setChatMessages([]);
  }, [task.id, activeClassId]);

  // Mount the 3D scene once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let sceneInstance: import('../../workshop/campus/CampusCarScene').CampusCarScene | null = null;
    let cancelled = false;
    import('../../workshop/campus/CampusCarScene')
      .then(({ CampusCarScene }) => {
        if (cancelled) return;
        sceneInstance = new CampusCarScene({
          mount,
          initialState: { hoodOpen: false, doorsOpen: false, trunkOpen: false, jacked: false, engineOn: true, highlightPart: null },
          onSelectPart: (partId) => interactionRef.current?.(partId),
          onError: (message) => setSceneError(message),
        });
        sceneRef.current = sceneInstance;
      })
      .catch((error: unknown) => {
        setSceneError(error instanceof Error ? error.message : 'Unable to load the 3D scene module.');
      });
    return () => {
      cancelled = true;
      sceneInstance?.dispose();
      if (sceneRef.current === sceneInstance) sceneRef.current = null;
    };
  }, []);

  // Sync toggles + highlight to the 3D scene
  useEffect(() => {
    sceneRef.current?.setState({ ...toggles, highlightPart: selectedPartId });
  }, [toggles, selectedPartId, sceneError]);

  // Clear selection highlight if the selected part is not in the active class scene? A part may exist anywhere, keep it.
  const selectedPart = selectedPartId ? getPart(selectedPartId) : undefined;
  const attempt = latestAttempt;
  const currentStep = attempt && !attempt.completed ? task.steps[Math.min(attempt.stepIndex, task.steps.length - 1)] : null;
  const completedSteps = attempt ? Math.min(attempt.stepIndex, task.steps.length) : 0;
  const totalPoints = task.steps.reduce((sum, step) => sum + step.points, 0);
  const progressPct = Math.round((completedSteps / task.steps.length) * 100);
  const activeTool = selectedToolId ? CAMPUS_TOOLS.find((tool) => tool.id === selectedToolId) ?? null : null;

  const setToggle = (key: keyof typeof toggles) => {
    setToggles((current) => ({ ...current, [key]: !current[key] }));
  };

  const handlePartClick = (partId: string) => {
    setSelectedPartId(partId);
    const part = getPart(partId);
    if (part) setSelectedSystem(part.system);
    if (!activeClassId) return;
    if (!selectedToolId) {
      setFeedback({
        tone: 'info',
        en: `Inspecting ${part?.name.en ?? partId}. Select a tool from the bottom tray to act on a part.`,
        am: `በመመርመር ላይ፦ ${part?.name.am ?? partId}። በክፍሉ ላይ ለመሥራት ከታች ካለው መሣሪያ ሳጥን መሣሪያ ይምረጡ።`,
      });
      return;
    }
    if (!attempt) {
      setFeedback({
        tone: 'warn',
        en: 'No active attempt is ready yet. Use “Start attempt” in the task panel, then try again.',
        am: 'ንቁ ሙከራ ገና አልተዘጋጀም። በተግባሩ ክፍል “ሙከራ ጀምር” ን ተጠቅመው እንደገና ይሞክሩ።',
      });
      return;
    }
    if (attempt.completed) {
      setFeedback({
        tone: 'info',
        en: 'All steps are complete. Click “Submit to Instructor” to send this attempt for grading.',
        am: 'ሁሉም ደረጃዎች ተጠናቀዋል። ለውጤት እንዲሄድ “ለአስተማሪ አስገባ” ን ይጫኑ።',
      });
      return;
    }
    if (attempt.status !== 'in_progress') {
      setFeedback({
        tone: 'info',
        en: `This attempt is ${attempt.status}. Use “Start new practice attempt” to keep practicing.`,
        am: `ይህ ሙከራ ${attempt.status} ነው። ለመለማመድ “አዲስ የልምምድ ሙከራ ጀምር” ን ይጠቀሙ።`,
      });
      return;
    }
    const result = performStep(attempt.id, task.id, selectedToolId, partId);
    if (!result || !result.log) return;
    const entry = result.log;
    if (result.outcome === 'advanced' || result.outcome === 'completed') {
      setFeedback({
        tone: 'ok',
        en: `${entry.messageEn} (+${entry.pointsDelta} pts)`,
        am: `${entry.messageAm} (+${entry.pointsDelta} ነጥብ)`,
      });
      setHintVisible(false);
    } else if (result.outcome === 'safety_blocked') {
      setFeedback({
        tone: 'err',
        en: `Safety violation recorded — ${entry.messageEn} (${entry.pointsDelta} pts)`,
        am: `የደህንነት ጥሰት ተመዝግቧል — ${entry.messageAm} (${entry.pointsDelta} ነጥብ)`,
      });
    } else {
      setFeedback({
        tone: 'err',
        en: `${entry.messageEn} (${entry.pointsDelta} pts)`,
        am: `${entry.messageAm} (${entry.pointsDelta} ነጥብ)`,
      });
    }
  };

  interactionRef.current = (partId: string | null) => {
    if (partId === null) {
      setSelectedPartId(null);
      return;
    }
    handlePartClick(partId);
  };

  const handleSelectTool = (toolId: string) => {
    setSelectedToolId((current) => (current === toolId ? null : toolId));
  };

  const handleHint = () => {
    if (!attempt || !currentStep) {
      setFeedback({
        tone: 'info',
        en: attempt?.completed ? 'All steps are complete — no hint needed.' : 'No active step to hint right now.',
        am: attempt?.completed ? 'ሁሉም ደረጃዎች ተጠናቀዋል — ፍንጭ አያስፈልግም።' : 'አሁን ፍንጭ የሚሰጥ ንቁ ደረጃ የለም።',
      });
      return;
    }
    if (attempt.status !== 'in_progress') {
      setFeedback({
        tone: 'info',
        en: 'This attempt has been submitted, so hints are locked for grading integrity. Start a new practice attempt to use hints.',
        am: 'ይህ ሙከራ ስለቀረበ ፍንጮች ተቆልፈዋል። ፍንጭ ለመጠቀም አዲስ የልምምድ ሙከራ ይጀምሩ።',
      });
      return;
    }
    addHint(attempt.id, task.id);
    setHintVisible((current) => !current);
  };

  const handleSubmit = () => {
    if (!attempt) {
      setFeedback({ tone: 'warn', en: 'No attempt to submit yet. Start an attempt first.', am: 'የሚቀርብ ሙከራ ገና የለም። መጀመሪያ ሙከራ ይጀምሩ።' });
      return;
    }
    if (attempt.status !== 'in_progress') {
      setFeedback({
        tone: 'info',
        en: `This attempt is already ${attempt.status}.${attempt.instructorComment ? ` Instructor comment: ${attempt.instructorComment}` : ''}`,
        am: `ይህ ሙከራ አስቀድሞ ${attempt.status} ነው።${attempt.instructorComment ? ` የአስተማሪ አስተያየት፦ ${attempt.instructorComment}` : ''}`,
      });
      return;
    }
    if (!attempt.completed) {
      const pending = task.steps[Math.min(attempt.stepIndex, task.steps.length - 1)];
      setFeedback({
        tone: 'warn',
        en: `Complete every step before submitting. Next pending: ${pending ? pending.title.en : 'remaining step'}.`,
        am: `ከማስገባትዎ በፊት ሁሉንም ደረጃዎች ያጠናቅቁ። ቀጣዩ ደረጃ፦ ${pending ? pending.title.am : 'ቀሪ ደረጃ'}።`,
      });
      return;
    }
    submitAttemptToInstructor(attempt.id);
    setFeedback({
      tone: 'ok',
      en: 'Attempt submitted to your instructor with the full timestamped step log. You can start a new practice attempt while waiting.',
      am: 'ሙከራው ከሙሉ የጊዜ ምዝገባ ጋር ለአስተማሪዎ ቀርቧል። በመጠባበቅ ላይ አዲስ የልምምድ ሙከራ መጀመር ይችላሉ።',
    });
  };

  const handleStartNew = () => {
    if (!activeClassId) return;
    if (hasInProgress) {
      setFeedback({ tone: 'info', en: 'You already have an active attempt for this task. Finish it or submit it first.', am: 'ለዚህ ተግባር ንቁ ሙከራ አለዎት። መጀመሪያ ያጠናቅቁት ወይም ያስገቡት።' });
      return;
    }
    startAttempt(task.id, activeClassId);
    setHintVisible(false);
    setSelectedToolId(null);
    setSelectedPartId(null);
    setFeedback({ tone: 'info', en: 'New practice attempt started. Select a tool and click the correct part.', am: 'አዲስ የልምምድ ሙከራ ተጀምሯል። መሣሪያ መርጠው ትክክለኛውን ክፍል ይጫኑ።' });
  };

  const askWorkshopTutor = (rawQuery: string) => {
    const query = rawQuery.trim();
    if (!query || !activeClassId) return;
    const reply = askCampusTutor({
      query,
      mode: chatMode,
      classId: activeClassId,
      enrolledClassIds: allowedClassIds,
      materials,
      language,
      lastMistake,
    });
    const stamp = Date.now();
    setChatMessages((current) => [
      ...current,
      { id: `wu-${stamp}`, sender: 'user', text: query },
      { id: `wt-${stamp + 1}`, sender: 'tutor', text: reply.answer, reply },
    ]);
    setChatDraft('');
  };

  const handleChatSubmit = (event: FormEvent) => {
    event.preventDefault();
    askWorkshopTutor(chatDraft);
  };

  const handleTaskChange = (nextTaskId: string) => {
    navigate(`/campus/workshop/${nextTaskId}${activeClassId ? `?classId=${encodeURIComponent(activeClassId)}` : ''}`);
  };

  if (allowedClasses.length === 0) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
        <h2 className="text-lg font-semibold text-slate-100">{language === 'am' ? 'ክፍል አልተመዘገበም' : 'Join a class to start the 3D workshop'}</h2>
        <p className="mt-2 text-sm text-slate-400">
          {language === 'am'
            ? 'ተግባራቱን ለመክፈት በመግቢያ ኮድ ክፍል ይቀላቀሉ።'
            : 'Practical tasks are tied to your enrolled classes so your attempt is graded in the right class. Enter an invite code on the Campus dashboard.'}
        </p>
        <Link to="/campus" className="mt-4 inline-flex rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400">
          {language === 'am' ? 'ወደ ካምፓስ ዳሽቦርድ' : 'Go to Campus Dashboard'}
        </Link>
      </div>
    );
  }

  const feedbackToneClass: Record<Feedback['tone'], string> = {
    ok: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100',
    err: 'border-rose-500/50 bg-rose-500/10 text-rose-100',
    warn: 'border-amber-500/40 bg-amber-500/10 text-amber-100',
    info: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-100',
  };

  return (
    <div className="space-y-4 pb-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-white">{language === 'am' ? 'የ3ር ካምፓስ አውደ ሥራ' : '3D Campus Workshop'}</h1>
            <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">SIMULATED 3D TRAINING VEHICLE</span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {language === 'am'
              ? 'መሣሪያ ይምረጡ፣ በ3ር መኪናው ወይም ከግራ ዝርዝሩ ክፍሉን ይጫኑ። ትክክለኛ ደረጃ ብቻ ያራምዳል፤ የተሳሳተ መሣሪያ/ክፍል ነጥብ ይቀንሳል።'
              : 'Select a tool, then click the part on the 3D car or in the left list. Only the correct tool on the correct part advances; wrong actions lose points and are logged.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-slate-400">
            {language === 'am' ? 'ክፍል' : 'Class'}
            <select
              value={activeClassId}
              onChange={(event) => setSearchParams({ classId: event.target.value }, { replace: true })}
              className="rounded-lg border border-slate-700 bg-slate-950/70 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-500"
            >
              {allowedClasses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-400">
            {language === 'am' ? 'ተግባር' : 'Task'}
            <select
              value={task.id}
              onChange={(event) => handleTaskChange(event.target.value)}
              className="max-w-[240px] rounded-lg border border-slate-700 bg-slate-950/70 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-500"
            >
              {taskOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title.en}
                </option>
              ))}
            </select>
          </label>
          <Link to={`/campus/tutor`} className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200">
            Full tutor
          </Link>
        </div>
      </div>

      {!isTaskAssigned ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100" role="status">
          {language === 'am'
            ? `ይህ ተግባር ለ${activeClass?.code ?? 'ዚህ ክፍል'} አልተመደበም። ለልምምድ ብቻ ነው፤ አስተማሪዎን ያናግሩ።`
            : `This task is not assigned to ${activeClass?.code ?? 'this class'}. It is available for practice only — ask your instructor before relying on it.`}
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[290px_minmax(0,1fr)_390px]">
        {/* LEFT COLUMN: systems, parts, selected part info */}
        <div className="order-3 space-y-3 xl:order-1">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Open / Inspect</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(
                [
                  ['hoodOpen', language === 'am' ? 'ክዳን ክፈት' : 'Hood'],
                  ['doorsOpen', language === 'am' ? 'በሮች ክፈት' : 'Doors'],
                  ['trunkOpen', language === 'am' ? 'ታንኳ ክፈት' : 'Trunk'],
                  ['jacked', language === 'am' ? 'ጃክና ስታንድ' : 'Jack & Stands'],
                ] as Array<[keyof typeof toggles, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={toggles[key]}
                  onClick={() => setToggle(key)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    toggles[key]
                      ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                      : 'border-slate-700 bg-slate-950/40 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={toggles.engineOn}
                onClick={() => setToggle('engineOn')}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                  toggles.engineOn ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200' : 'border-slate-700 text-slate-300'
                }`}
              >
                {toggles.engineOn ? (language === 'am' ? 'ሞተር በማሽከርከር ላይ (ማሳያ)' : 'Engine running (demo)') : language === 'am' ? 'ሞተር ጠፍቷል' : 'Engine off'}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{language === 'am' ? 'የመኪና ስርዓቶች' : 'Vehicle systems'} ({SYSTEMS.length})</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SYSTEMS.map((system) => (
                <button
                  key={system}
                  type="button"
                  aria-pressed={selectedSystem === system}
                  onClick={() => setSelectedSystem(system)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    selectedSystem === system ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200' : 'border-slate-700 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                  }`}
                >
                  {system}
                </button>
              ))}
            </div>
            <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Parts in {selectedSystem}</p>
            <div className="mt-1.5 max-h-52 space-y-1 overflow-y-auto pr-1">
              {partsBySystem(selectedSystem).map((part) => (
                <button
                  key={part.id}
                  type="button"
                  onClick={() => handlePartClick(part.id)}
                  aria-pressed={selectedPartId === part.id}
                  className={`block w-full rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                    selectedPartId === part.id ? 'border-amber-400/60 bg-amber-400/10 text-amber-100' : 'border-slate-800 bg-slate-950/40 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span className="font-medium">{language === 'am' ? part.name.am : part.name.en}</span>
                  <span className="ml-1.5 text-[10px] text-slate-500">{part.linkedUnit} p.{part.linkedPage}</span>
                </button>
              ))}
              {partsBySystem(selectedSystem).length === 0 ? <p className="text-xs text-slate-500">No catalog parts in this system.</p> : null}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{language === 'am' ? 'የተመረጠ ክፍል' : 'Selected part'}</p>
            {selectedPart ? (
              <div className="mt-2 space-y-1.5 text-xs">
                <p className="text-sm font-semibold text-slate-100">{language === 'am' ? selectedPart.name.am : selectedPart.name.en}</p>
                <p className="text-[11px] text-cyan-300">{selectedPart.system} · linked page unit</p>
                <p className="text-slate-300">{language === 'am' ? selectedPart.fn.am : selectedPart.fn.en}</p>
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-rose-100">
                  <span className="font-semibold">{language === 'am' ? 'የደህንነት ማስታወሻ፦ ' : 'Safety: '}</span>
                  {language === 'am' ? selectedPart.safety.am : selectedPart.safety.en}
                </div>
                <p className="text-[11px] text-slate-500">See linked page [Unit, p.{selectedPart.linkedPage}] in your class material.</p>
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500">
                {language === 'am' ? 'በ3ር መኪናው ወይም ከላይ ዝርዝሩ ላይ ክፍል ይጫኑ።' : 'Click a part on the 3D car or in the list above to see its function, safety note and linked page.'}
              </p>
            )}
          </div>
        </div>

        {/* CENTER COLUMN: 3D scene */}
        <div className="order-1 xl:sticky xl:top-24 xl:order-2 xl:self-start">
          <div className="relative h-[430px] overflow-hidden rounded-2xl border border-slate-800 bg-[#070c14] shadow-2xl shadow-black/40 sm:h-[540px] xl:h-[calc(100vh-330px)] xl:min-h-[440px]">
            <div ref={mountRef} className="absolute inset-0" />
            {sceneError ? (
              <div className="absolute inset-0 grid place-items-center bg-slate-950/90 p-6 text-center">
                <div>
                  <p className="text-sm font-semibold text-amber-200">3D view unavailable</p>
                  <p className="mt-1 max-w-md text-xs text-slate-400">{sceneError}</p>
                  <p className="mt-2 text-xs text-slate-500">No problem — you can still complete the task by selecting parts from the left-hand list with the correct tool.</p>
                </div>
              </div>
            ) : null}
            <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-amber-500/40 bg-slate-950/80 px-2.5 py-1 text-[10px] font-semibold text-amber-300">
                SIMULATED · NOT REAL VEHICLE DATA
              </span>
              {activeTool ? (
                <span className="rounded-full border border-cyan-500/40 bg-slate-950/80 px-2.5 py-1 text-[10px] font-semibold text-cyan-200">
                  {language === 'am' ? 'የተመረጠ መሣሪያ፦ ' : 'Active tool: '}
                  {language === 'am' ? activeTool.name.am : activeTool.name.en}
                </span>
              ) : (
                <span className="rounded-full border border-slate-700 bg-slate-950/80 px-2.5 py-1 text-[10px] font-medium text-slate-300">
                  {language === 'am' ? 'ያለ መሣሪያ መመርመር' : 'Inspect mode (no tool)'}
                </span>
              )}
            </div>
            <div className="absolute right-3 top-3 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => sceneRef.current?.resetView()}
                className="rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-cyan-500/50 hover:text-cyan-200"
              >
                Reset view
              </button>
              {selectedPartId ? (
                <button
                  type="button"
                  onClick={() => {
                    sceneRef.current?.setState({ highlightPart: null });
                    setSelectedPartId(null);
                  }}
                  className="rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-amber-500/50 hover:text-amber-200"
                >
                  Clear selection
                </button>
              ) : null}
            </div>
            <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
              <span className="rounded-full bg-slate-950/70 px-2.5 py-1">Drag to orbit · scroll to zoom · click parts to inspect</span>
              <span className="rounded-full bg-slate-950/70 px-2.5 py-1">Toyota Vitz-style training hatchback (procedural 3D)</span>
            </div>
          </div>
          <p className="mt-2 px-1 text-[11px] text-slate-500">
            {language === 'am'
              ? 'ሁሉም ውጤቶችና ውሂቦች የተመሰሉ የሥልጠና ናቸው፤ ከእውነተኛ መኪና ወይም OBD-II መሣሪያ አይመጡም።'
              : 'Every measurement, code and vehicle response in this workshop is simulated for training — never connect to or rely on this as real vehicle/OBD-II data.'}
          </p>
        </div>

        {/* RIGHT COLUMN: task instructions, feedback, hint, linked PDF, tutor */}
        <div className="order-2 space-y-3 xl:order-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-100">{language === 'am' ? task.title.am : task.title.en}</h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {task.unit} · {task.steps.length} steps · {totalPoints} pts · ~{task.timeMinutes} min
                </p>
              </div>
              {attempt ? (
                <span
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                    attempt.status === 'approved'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : attempt.status === 'submitted'
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                        : attempt.status === 'returned'
                          ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                          : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                  }`}
                >
                  {attempt.status.replace('_', ' ')}
                </span>
              ) : null}
            </div>
            <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-100">
              <span className="font-semibold">{language === 'am' ? 'የደህንነት መስፈርት፦ ' : 'Safety: '}</span>
              {language === 'am' ? task.safety.am : task.safety.en}
            </div>

            {attempt ? (
              <>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                  <span>{stepProgressLabel(attempt.stepIndex, task.steps.length, language)}</span>
                  <span className="font-semibold text-cyan-300">{progressPct}%</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all" style={{ width: `${progressPct}%` }} />
                </div>

                {currentStep ? (
                  <div className="mt-3 rounded-xl border border-slate-700 bg-slate-950/60 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-cyan-500/20 px-2 py-0.5 text-[11px] font-semibold text-cyan-200">
                        {language === 'am' ? `ደረጃ ${attempt.stepIndex + 1}` : `Step ${attempt.stepIndex + 1}`}
                      </span>
                      {currentStep.isSafetyStep ? <span className="rounded-md border border-rose-500/40 px-2 py-0.5 text-[10px] font-semibold text-rose-300">SAFETY STEP</span> : null}
                      <span className="text-[11px] text-amber-300">+{currentStep.points} / -{currentStep.penalty} pts</span>
                    </div>
                    <p className="mt-2 text-sm font-semibold text-slate-100">{language === 'am' ? currentStep.title.am : currentStep.title.en}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">{language === 'am' ? currentStep.instruction.am : currentStep.instruction.en}</p>
                    <p className="mt-2 text-[11px] text-slate-500">
                      {language === 'am'
                        ? 'የተፈለገውን መሣሪያ ከታች ይምረጡና ትክክለኛውን ክፍል ይጫኑ። ቅድመ ሁኔታ፦ ከዚህ በፊት ያሉት ደረጃዎች መጠናቀቅ አለባቸው።'
                        : 'Select the required tool below; then click the correct part to perform the step. Preconditions must already be complete.'}
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-100">
                    {language === 'am'
                      ? 'ሁሉም ደረጃዎች ተጠናቀዋል። አሁን ለአስተማሪ ያስገቡ።'
                      : 'All steps are complete. Review your score and submit the attempt to your instructor.'}
                  </div>
                )}

                {hintVisible && currentStep ? (
                  <div className="mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-100">
                    <span className="font-semibold">{language === 'am' ? 'ፍንጭ፦ ' : 'Hint: '}</span>
                    {language === 'am' ? currentStep.hintAm : currentStep.hintEn}
                  </div>
                ) : null}
              </>
            ) : (
              <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-xs text-slate-400">
                <p>{language === 'am' ? 'ለዚህ ተግባር ንቁ ሙከራ አልተጀመረም።' : 'No active attempt yet for this task in this class.'}</p>
                <button type="button" onClick={handleStartNew} className="mt-2 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400">
                  {language === 'am' ? 'ሙከራ ጀምር' : 'Start attempt'}
                </button>
              </div>
            )}

            {feedback ? (
              <div role="status" className={`mt-3 rounded-xl border px-3 py-2 text-xs ${feedbackToneClass[feedback.tone]}`}>
                {language === 'am' ? feedback.am : feedback.en}
              </div>
            ) : null}

            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={handleHint} className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20">
                {hintVisible ? (language === 'am' ? 'ፍንጭ ደብቅ' : 'Hide hint') : language === 'am' ? 'ፍንጭ' : 'Hint'}
              </button>
              <button type="button" onClick={handleSubmit} className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400">
                {language === 'am' ? 'ለአስተማሪ አስገባ' : 'Submit to Instructor'}
              </button>
              {attempt && !hasInProgress ? (
                <button type="button" onClick={handleStartNew} className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200">
                  {language === 'am' ? 'አዲስ የልምምድ ሙከራ ጀምር' : 'Start new practice attempt'}
                </button>
              ) : null}
            </div>

            <div className="mt-3 max-h-44 space-y-1 overflow-y-auto pr-1">
              {task.steps.map((step, index) => {
                const done = index < completedSteps;
                const current = attempt && !attempt.completed && index === attempt.stepIndex;
                return (
                  <div
                    key={step.id}
                    className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                      done
                        ? 'border-emerald-500/25 bg-emerald-500/5 text-emerald-200'
                        : current
                          ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-100'
                          : 'border-slate-800 bg-slate-950/30 text-slate-500'
                    }`}
                  >
                    <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-slate-800 text-[9px] font-bold">
                      {done ? '✓' : index + 1}
                    </span>
                    <span>
                      {language === 'am' ? step.title.am : step.title.en}
                      {step.isSafetyStep ? <span className="ml-1 text-rose-300">(safety)</span> : null}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Linked PDF pages */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{language === 'am' ? 'የተያያዙ የክፍል ገጾች' : 'Linked class material pages'}</p>
            {linkedMaterials.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                {language === 'am'
                  ? 'ለዚህ ተግባርና ክፍል የተያያዘ ገጽ የለም።'
                  : classMaterials.length > 0
                    ? 'No PDF page is linked to this task/unit for this class yet. Your instructor can link materials from the Tasks panel.'
                    : 'No material has been uploaded for this class yet.'}
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {linkedMaterials.map((material) => {
                  const open = openMaterialId === material.id;
                  return (
                    <div key={material.id} className="rounded-lg border border-slate-800 bg-slate-950/40 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-medium text-slate-200">{material.title}</p>
                          <p className="text-[10px] text-slate-500">{material.pages.length} pages · [{material.title}, p.1–{material.pages.length}]</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (open) {
                              setOpenMaterialId(null);
                            } else {
                              setOpenMaterialId(material.id);
                              setMaterialPageIndex(0);
                              if (role === 'student') markLessonRead(material.id);
                            }
                          }}
                          className="rounded-md border border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200"
                        >
                          {open ? 'Close' : 'Open page'}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {openMaterial && openMaterialPage ? (
                  <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-cyan-200">
                        [{openMaterial.title}, p.{openMaterialPage.page}]
                      </span>
                      <div className="flex items-center gap-1">
                        <button type="button" disabled={materialPageIndex <= 0} onClick={() => setMaterialPageIndex((value) => Math.max(0, value - 1))} className="rounded border border-slate-700 px-1.5 text-xs text-slate-300 disabled:opacity-40">
                          ←
                        </button>
                        <span className="text-[10px] text-slate-400">
                          {materialPageIndex + 1}/{openMaterial.pages.length}
                        </span>
                        <button type="button" disabled={materialPageIndex >= openMaterial.pages.length - 1} onClick={() => setMaterialPageIndex((value) => Math.min(openMaterial.pages.length - 1, value + 1))} className="rounded border border-slate-700 px-1.5 text-xs text-slate-300 disabled:opacity-40">
                          →
                        </button>
                      </div>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-300">{openMaterialPage.text}</p>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {/* Integrated RAG tutor */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{language === 'am' ? 'የክፍል ማቴሪያል AI አስተማሪ' : 'AI Tutor (grounded in your class PDFs)'}</p>
              <span className="text-[10px] text-slate-500">{activeClass?.code}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {TUTOR_MODES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={chatMode === item.id}
                  onClick={() => setChatMode(item.id)}
                  className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                    chatMode === item.id ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200' : 'border-slate-700 text-slate-400 hover:border-slate-500'
                  }`}
                >
                  {pick(item.label, language)}
                </button>
              ))}
            </div>
            <div className="mt-2 max-h-56 space-y-2 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/40 p-2.5" aria-live="polite">
              {chatMessages.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  {language === 'am'
                    ? 'ከዚህ ተግባር ጋር የተያያዘ ጥያቄ ይጠይቁ፤ መልሶች ከክፍልዎ ማቴሪያል ብቻ ይመጣሉ።'
                    : 'Ask about this task. Answers are retrieved only from your class materials and always cite [PDF, p.X]; off-topic or unsafe questions are refused.'}
                </p>
              ) : null}
              {chatMessages.map((message) => (
                <div key={message.id} className={message.sender === 'user' ? 'text-right' : 'text-left'}>
                  <div
                    className={`inline-block max-w-[92%] rounded-xl px-2.5 py-1.5 text-[11px] leading-relaxed ${
                      message.sender === 'user' ? 'bg-cyan-500/20 text-cyan-50' : 'border border-slate-800 bg-slate-900 text-slate-200'
                    }`}
                  >
                    {message.text}
                    {message.reply && message.reply.refused ? (
                      <span className="mt-1 block text-[10px] font-semibold text-amber-300">
                        {message.reply.refusedReason === 'unsafe' ? (language === 'am' ? 'የደህንነት እምቢታ' : 'Safety refusal') : language === 'am' ? 'በማቴሪያል ውስጥ አልተገኘም' : 'Not found in material'}
                      </span>
                    ) : null}
                    {message.reply && message.reply.citations.length > 0 ? (
                      <span className="mt-1 block text-[10px] text-cyan-300">
                        {message.reply.citations.map((citation) => `[${citation.title}, p.${citation.page}]`).join(' ')}
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
            <form className="mt-2 flex gap-2" onSubmit={handleChatSubmit}>
              <input
                value={chatDraft}
                onChange={(event) => setChatDraft(event.target.value)}
                placeholder={language === 'am' ? 'ጥያቄ ይጻፉ…' : 'Ask from class material…'}
                aria-label="Ask the class-grounded AI tutor"
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950/70 px-2.5 py-1.5 text-xs text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-500"
              />
              <button type="submit" disabled={!chatDraft.trim()} className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40">
                {language === 'am' ? 'ጠይቅ' : 'Ask'}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* BOTTOM TOOL TRAY + LIVE PROGRESS */}
      <div className="sticky bottom-2 z-20 rounded-2xl border border-slate-700/80 bg-[#0a1220]/95 p-3 shadow-2xl shadow-black/50 backdrop-blur">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="flex flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible lg:pb-0">
            <span className="mr-1 shrink-0 text-[10px] font-semibold uppercase tracking-wide text-slate-500">{language === 'am' ? 'የመሣሪያ ሳጥን' : 'Tool tray'}</span>
            {CAMPUS_TOOLS.map((tool) => {
              const active = selectedToolId === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectTool(tool.id)}
                  title={language === 'am' ? tool.name.am : tool.name.en}
                  className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    active
                      ? 'border-cyan-300 bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-500/20'
                      : 'border-slate-700 bg-slate-900/80 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200'
                  }`}
                >
                  {language === 'am' ? tool.name.am.split(' (')[0] : tool.name.en}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSelectedToolId(null)}
              className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                selectedToolId === null ? 'border-amber-400/60 bg-amber-400/10 text-amber-200' : 'border-slate-800 text-slate-400 hover:border-slate-600'
              }`}
            >
              {language === 'am' ? 'መሣሪያ አውጣ (መመርመር)' : 'Inspect only'}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="min-w-[140px] flex-1">
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>{language === 'am' ? 'ሂደት' : 'Progress'}</span>
                <span>{completedSteps}/{task.steps.length}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400" style={{ width: `${progressPct}%` }} />
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5">
              <span className="text-[10px] uppercase text-slate-500">{language === 'am' ? 'ነጥብ' : 'Points'} </span>
              <span className="font-semibold text-cyan-200">{attempt?.earned ?? 0}/{totalPoints}</span>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5">
              <span className="text-[10px] uppercase text-slate-500">{language === 'am' ? 'ስህተት' : 'Mistakes'} </span>
              <span className="font-semibold text-amber-300">{attempt?.mistakes ?? 0}</span>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5">
              <span className="text-[10px] uppercase text-slate-500">{language === 'am' ? 'የደህንነት ጥሰት' : 'Safety violations'} </span>
              <span className={`font-semibold ${(attempt?.safetyViolations ?? 0) > 0 ? 'text-rose-300' : 'text-emerald-300'}`}>{attempt?.safetyViolations ?? 0}</span>
            </div>
          </div>
        </div>
      </div>
      <div className="sr-only" aria-live="polite">
        {language === 'am'
          ? `ሂደት ${progressPct} በመቶ፣ ነጥብ ${attempt?.earned ?? 0} ከ${totalPoints}፣ ስህተቶች ${attempt?.mistakes ?? 0}፣ የደህንነት ጥሰቶች ${attempt?.safetyViolations ?? 0}`
          : `Progress ${progressPct} percent, points ${attempt?.earned ?? 0} of ${totalPoints}, mistakes ${attempt?.mistakes ?? 0}, safety violations ${attempt?.safetyViolations ?? 0}`}
      </div>
    </div>
  );
}

export default function CampusWorkshop() {
  const { taskId } = useParams();
  const language = useCampusStore((state) => state.language);
  const task = taskId ? getTask(taskId) : TASKS[0];
  if (!task) {
    return (
      <CampusShell active="workshop">
        <div className="mx-auto max-w-2xl rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
          <h2 className="text-lg font-semibold text-slate-100">Task not found</h2>
          <p className="mt-2 text-sm text-slate-400">“{taskId}” is not one of the guided practical tasks. Pick a valid task below.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {TASKS.map((item) => (
              <Link key={item.id} to={`/campus/workshop/${item.id}`} className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-cyan-200">
                {item.title.en}
              </Link>
            ))}
          </div>
        </div>
      </CampusShell>
    );
  }
  return (
    <CampusShell active="workshop">
      <TaskWorkshop key={task.id} task={task} language={language} />
    </CampusShell>
  );
}
