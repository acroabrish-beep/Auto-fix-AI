import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Bot,
  CheckCircle2,
  CircleDot,
  Gauge,
  Lightbulb,
  Loader2,
  Mic,
  MicOff,
  Send,
  Square,
  Volume2,
  VolumeX,
  Wrench,
  XCircle,
} from 'lucide-react';
import SpeechRecognition, { useSpeechRecognition } from 'react-speech-recognition';
import type { KeyState, Scenario } from '../lab/engine/circuit';
import { generateChatReply } from '../services/ai/chat';
import {
  ANATOMY_GROUPS,
  pickAnatomyText,
  type AnatomyGroupId,
} from './anatomy';
import {
  CHECKPOINTS,
  evaluateCheckpoint,
  type CheckpointResult,
} from './checkpoints';
import { buildWorkshopTutorPrompt } from './tutorContext';
import {
  SYSTEMS,
  getWorkshopPart,
  type CameraView,
  type WorkshopPartId,
} from './workshopData';
import type { MeterReading } from './workshopEngine';
import {
  normalizeTranscript,
  pickVoice,
  speakWorkshopText,
  voiceLangFor,
} from './workshopVoice';
import { LightingBenchPanel } from './LightingBenchPanel';

type GuidedTab = 'tour' | 'checkpoints' | 'tutor' | 'lighting';

interface GuidedWorkshopPanelProps {
  scenario: Scenario;
  keyState: KeyState;
  redProbe: WorkshopPartId | null;
  blackProbe: WorkshopPartId | null;
  battery: number;
  selectedPart: WorkshopPartId | null;
  meter: MeterReading;
  language: string;
  onSelectPart: (partId: WorkshopPartId) => void;
  onSetCameraView: (view: CameraView) => void;
  onSetupCheckpoint: (keyState: KeyState, redPart: WorkshopPartId, blackPart: WorkshopPartId) => void;
}

function L(language: string, english: string, amharic: string): string {
  return language === 'am' ? amharic : english;
}

function StatusPill({ result }: { result: CheckpointResult }) {
  if (result.status === 'pass') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/10 px-2 py-0.5 text-[9px] font-bold text-emerald-300">
        <CheckCircle2 className="h-3 w-3" /> PASS
      </span>
    );
  }
  if (result.status === 'fail') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-400/10 px-2 py-0.5 text-[9px] font-bold text-red-300">
        <XCircle className="h-3 w-3" /> FAIL
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-400/10 px-2 py-0.5 text-[9px] font-bold text-slate-400">
      <CircleDot className="h-3 w-3" /> SET UP
    </span>
  );
}

export function GuidedWorkshopPanel({
  scenario,
  keyState,
  redProbe,
  blackProbe,
  battery,
  selectedPart,
  meter,
  language,
  onSelectPart,
  onSetCameraView,
  onSetupCheckpoint,
}: GuidedWorkshopPanelProps): React.ReactElement {
  const [tab, setTab] = useState<GuidedTab>('tour');
  const [activeGroup, setActiveGroup] = useState<AnatomyGroupId>('electrical_equipment');
  const [question, setQuestion] = useState('');
  const [courseMaterial, setCourseMaterial] = useState('');
  const [tutorAnswer, setTutorAnswer] = useState<string | null>(null);
  const [tutorError, setTutorError] = useState<string | null>(null);
  const [tutorBusy, setTutorBusy] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speaking, setSpeaking] = useState(false);

  const { transcript, listening, resetTranscript, browserSupportsSpeechRecognition } =
    useSpeechRecognition();
  const speechSynthesisSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    const dictated = normalizeTranscript(transcript);
    if (dictated) setQuestion(dictated);
  }, [transcript]);

  const speakText = (text: string): void => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    speakWorkshopText(text, language, {
      supported: true,
      cancel: () => synth.cancel(),
      speak: ({ text: speechText, lang, rate }) => {
        const utterance = new SpeechSynthesisUtterance(speechText);
        utterance.lang = lang;
        utterance.rate = rate;
        const voice = pickVoice(synth.getVoices(), language);
        if (voice) utterance.voice = voice as SpeechSynthesisVoice;
        utterance.onend = () => setSpeaking(false);
        utterance.onerror = () => setSpeaking(false);
        setSpeaking(true);
        synth.speak(utterance);
      },
    });
  };

  const toggleListening = (): void => {
    if (listening) {
      SpeechRecognition.stopListening();
      return;
    }
    resetTranscript();
    SpeechRecognition.startListening({
      language: voiceLangFor(language),
      continuous: false,
    });
  };

  const group = ANATOMY_GROUPS.find((item) => item.id === activeGroup) ?? ANATOMY_GROUPS[0];
  const selectedPartInfo = getWorkshopPart(selectedPart);
  const selectedSystem = selectedPartInfo
    ? SYSTEMS.find((system) => system.id === selectedPartInfo.system)
    : undefined;

  const checkpointResults = useMemo(
    () =>
      CHECKPOINTS.map((checkpoint) =>
        evaluateCheckpoint(checkpoint, { scenario, keyState, redPart: redProbe, blackPart: blackProbe }),
      ),
    [scenario, keyState, redProbe, blackProbe],
  );

  const askTutor = async (promptText?: string): Promise<void> => {
    const message = (promptText ?? question).trim();
    if (!message || tutorBusy) return;
    setTutorBusy(true);
    setTutorError(null);
    setTutorAnswer(null);
    try {
      const systemPrompt = buildWorkshopTutorPrompt({
        language: language === 'am' ? 'am' : 'en',
        system: selectedSystem,
        part: selectedPartInfo,
        scenario,
        keyState,
        batteryVoltage: battery,
        meter,
        courseMaterial,
      });
      // The workshop prompt is passed as bounded, untrusted lesson context.
      // The trusted workshop instructions live on the chat-ai server.
      const reply = await generateChatReply(message, { mode: 'workshop', context: systemPrompt });
      setTutorAnswer(reply);
      if (autoSpeak) speakText(reply);
    } catch (error) {
      setTutorError(error instanceof Error ? error.message : 'The tutor is unavailable right now.');
    } finally {
      setTutorBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0b1520] p-4" data-testid="guided-workshop-panel">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
          {L(language, 'Guided training', 'መመሪያ ስልጠና')}
        </h2>
        <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 text-[9px] font-bold text-cyan-200">
          {L(language, 'SIMULATED', 'ምስል')}
        </span>
      </div>

      <div className="mt-2 grid grid-cols-4 gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
        {([
          { id: 'tour', label: L(language, 'Tour', 'ጉብኝት'), icon: <BookOpen className="h-3.5 w-3.5" /> },
          { id: 'checkpoints', label: L(language, 'Checks', 'ማረጋገጫ'), icon: <Gauge className="h-3.5 w-3.5" /> },
          { id: 'tutor', label: L(language, 'AI tutor', 'AI አሰልጣኝ'), icon: <Bot className="h-3.5 w-3.5" /> },
          { id: 'lighting', label: L(language, 'Lighting', 'መብራት'), icon: <Lightbulb className="h-3.5 w-3.5" /> },
        ] as Array<{ id: GuidedTab; label: string; icon: React.ReactNode }>).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-bold ${
              tab === item.id ? 'bg-cyan-400 text-slate-950' : 'text-slate-400 hover:bg-white/5'
            }`}
          >
            {item.icon} {item.label}
          </button>
        ))}
      </div>

      {tab === 'tour' && (
        <div className="mt-3">
          <div className="grid grid-cols-2 gap-1">
            {ANATOMY_GROUPS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveGroup(item.id)}
                className={`rounded-lg border px-2 py-1.5 text-left text-[10px] font-bold ${
                  activeGroup === item.id
                    ? 'border-cyan-400/50 bg-cyan-400/10 text-cyan-200'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {pickAnatomyText(language, item.label, item.labelAm)}
              </button>
            ))}
          </div>

          <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
            {pickAnatomyText(language, group.summary, group.summaryAm)}
          </p>

          <ul className="mt-2 max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {group.entries.map((entry) => (
              <li
                key={entry.id}
                className="rounded-lg border border-white/10 bg-black/20 p-2 text-[10px]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold text-slate-100">
                    {pickAnatomyText(language, entry.label, entry.labelAm)}
                  </span>
                  {entry.partId ? (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPart(entry.partId!);
                        onSetCameraView(entry.cameraView);
                      }}
                      className="shrink-0 rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200 hover:bg-cyan-400/20"
                    >
                      {L(language, 'Inspect', 'ተመልከት')}
                    </button>
                  ) : (
                    <span className="shrink-0 rounded bg-slate-500/10 px-1.5 py-0.5 text-[8px] font-bold text-slate-400">
                      {L(language, '3D model not yet available', '3D ሞዴል ገና የለም')}
                    </span>
                  )}
                </div>
                <p className="mt-1 leading-relaxed text-slate-400">
                  {pickAnatomyText(language, entry.function, entry.functionAm)}
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[9px] leading-relaxed text-slate-500">
            {L(
              language,
              'Missing 3D models are reported explicitly. Catalogue entries without a 3D part are not selectable in the scene.',
              'የሌሉ 3D ሞዴሎች በግልጽ ተጠቅሰዋል። 3D ክፍል የሌላቸው የካታሎግ ግቤቶች በምስሉ ላይ ሊመረጡ አይችሉም።',
            )}
          </p>
        </div>
      )}

      {tab === 'checkpoints' && (
        <div className="mt-3 space-y-1.5">
          <p className="text-[10px] leading-relaxed text-slate-400">
            {L(
              language,
              'Select a checkpoint, set the key state and probes, then read the live circuit value.',
              'የማረጋገጫ ነጥብ ይምረጡ፣ የቁልፍ ሁኔታና ፕሮቦችን ያዘጋጁ፣ ከዚያ የቀጥታ ዑደት እሴቱን ያንብቡ።',
            )}
          </p>
          {CHECKPOINTS.map((checkpoint, index) => {
            const result = checkpointResults[index];
            return (
              <div key={checkpoint.id} className="rounded-lg border border-white/10 bg-black/20 p-2 text-[10px]">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold text-slate-100">
                    {L(language, checkpoint.title, checkpoint.titleAm)}
                  </span>
                  <StatusPill result={result} />
                </div>
                <p className="mt-0.5 text-[9px] text-slate-500">
                  {checkpoint.keyState.toUpperCase()} · {checkpoint.redPart} → {checkpoint.blackPart}
                </p>
                <p className={`mt-1 leading-relaxed ${result.status === 'fail' ? 'text-red-300' : result.status === 'pass' ? 'text-emerald-300' : 'text-slate-400'}`}>
                  {L(language, result.message, result.messageAm)}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSetupCheckpoint(checkpoint.keyState, checkpoint.redPart, checkpoint.blackPart)}
                    className="rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200 hover:bg-cyan-400/20"
                  >
                    {L(language, 'Set up probes & key', 'ፕሮቦችንና ቁልፉን አዘጋጅ')}
                  </button>
                  <span className="text-[9px] text-slate-500">
                    {L(language, checkpoint.hint, checkpoint.hintAm)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'tutor' && (
        <div className="mt-3 space-y-2">
          <div className="rounded-lg border border-white/10 bg-black/20 p-2 text-[9px] leading-relaxed text-slate-400">
            <div className="font-bold text-slate-300">{L(language, 'Grounded in', 'የተመሰረተው በ')}:</div>
            <div>
              {selectedPartInfo?.label ?? L(language, 'No part selected', 'ክፍል አልተመረጠም')} ·{' '}
              {scenario.key} · {keyState} · {battery.toFixed(2)} V · {meter.display}
              {scenario.dtcs.length > 0 ? ` · ${scenario.dtcs.join(', ')}` : ''}
            </div>
          </div>
          <textarea
            value={courseMaterial}
            onChange={(event) => setCourseMaterial(event.target.value)}
            rows={2}
            placeholder={L(
              language,
              'Optional: paste authorized instructor course material…',
              'አማራጭ፦ የተፈቀደ የአስተማሪ ኮርስ ማቴሪያል ይለጥፉ…',
            )}
            className="w-full rounded-lg border border-white/10 bg-[#070d14] px-2 py-1.5 text-[10px] text-slate-200 outline-none focus:border-cyan-400/50"
          />
          <textarea
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            rows={2}
            placeholder={L(
              language,
              'Ask about the selected part, a reading or a DTC…',
              'ስለ ተመረጠው ክፍል፣ ስለ ንባብ ወይም ስለ DTC ይጠይቁ…',
            )}
            className="w-full rounded-lg border border-white/10 bg-[#070d14] px-2 py-1.5 text-[10px] text-slate-200 outline-none focus:border-cyan-400/50"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={toggleListening}
              disabled={!browserSupportsSpeechRecognition}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold ${
                listening
                  ? 'border-red-400/50 bg-red-400/15 text-red-200'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              } disabled:opacity-40`}
            >
              {listening ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
              {listening
                ? L(language, 'Stop recording', 'ቀረጻ አቁም')
                : L(language, 'Voice input', 'በድምጽ ይናገሩ')}
            </button>
            <button
              type="button"
              onClick={() => setAutoSpeak((value) => !value)}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold ${
                autoSpeak
                  ? 'border-cyan-400/40 bg-cyan-400/10 text-cyan-200'
                  : 'border-white/10 bg-white/5 text-slate-400'
              }`}
            >
              {autoSpeak ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
              {L(language, 'Auto-speak', 'በራስ-ሰር አንብብ')}
            </button>
            {speaking && (
              <button
                type="button"
                onClick={() => window.speechSynthesis.cancel()}
                className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-[9px] font-bold text-amber-200"
              >
                <Square className="h-3 w-3" /> {L(language, 'Stop voice', 'ድምጽ አቁም')}
              </button>
            )}
          </div>
          {!browserSupportsSpeechRecognition && (
            <p className="text-[9px] text-amber-300/80">
              {L(
                language,
                'Voice recording is not supported in this browser. You can still type your question.',
                'ድምጽ ቀረጻ በዚህ አሳሽ አይደገፍም። ጥያቄዎን በጽሑፍ ማስገባት ይችላሉ።',
              )}
            </p>
          )}
          {!speechSynthesisSupported && (
            <p className="text-[9px] text-amber-300/80">
              {L(
                language,
                'Text-to-speech is not supported in this browser.',
                'የጽሑፍ-ወደ-ድምጽ ንባብ በዚህ አሳሽ አይደገፍም።',
              )}
            </p>
          )}
          <div className="flex flex-wrap gap-1">
            {[
              { en: 'Explain this part', am: 'ይህን ክፍል አብራራ' },
              { en: 'Is this reading OK?', am: 'ይህ ንባብ ጤናማ ነው?' },
              { en: 'How do I repair it?', am: 'እንዴት ልጠግነው?' },
            ].map((quick) => (
              <button
                key={quick.en}
                type="button"
                onClick={() => {
                  setQuestion(L(language, quick.en, quick.am));
                  void askTutor(L(language, quick.en, quick.am));
                }}
                className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] text-slate-300 hover:bg-white/10"
              >
                {L(language, quick.en, quick.am)}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void askTutor()}
            disabled={tutorBusy || question.trim().length === 0}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-2 text-[11px] font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-40"
          >
            {tutorBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            {tutorBusy ? L(language, 'Thinking…', 'በማሰብ ላይ…') : L(language, 'Ask the AI tutor', 'AI አሰልጣኙን ጠይቅ')}
          </button>
          {tutorError && (
            <div
              className="rounded-lg border border-red-400/30 bg-red-400/10 p-2 text-[10px] text-red-200"
              role="alert"
            >
              <p>{tutorError}</p>
              <p className="mt-1 text-[9px] text-red-300/80">
                {L(
                  language,
                  'The AI tutor only answers through the real Gemini API. Ask your administrator to check GEMINI_API_KEY and GEMINI_MODEL.',
                  'የAI አሰልጣኙ መልስ የሚሰጠው በእውነተኛው Gemini API ብቻ ነው። አስተዳዳሪዎ GEMINI_API_KEY እና GEMINI_MODEL እንዲያረጋግጡ ይጠይቁ።',
                )}
              </p>
            </div>
          )}
          {tutorAnswer ? (
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => speakText(tutorAnswer)}
                  disabled={!speechSynthesisSupported}
                  className="inline-flex items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 text-[9px] font-bold text-cyan-200 disabled:opacity-40"
                >
                  <Volume2 className="h-3 w-3" />
                  {L(language, 'Speak answer', 'መልሱን አንብብ')}
                </button>
                {speaking && (
                  <button
                    type="button"
                    onClick={() => window.speechSynthesis.cancel()}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-[9px] font-bold text-amber-200"
                  >
                    <Square className="h-3 w-3" /> {L(language, 'Stop', 'አቁም')}
                  </button>
                )}
              </div>
              <div className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg border border-cyan-400/20 bg-cyan-400/5 p-2 text-[10px] leading-relaxed text-slate-200">
                {tutorAnswer}
              </div>
            </div>
          ) : (
            <p className="flex items-center gap-1 text-[9px] text-slate-500">
              <Wrench className="h-3 w-3" />
              {L(
                language,
                'The tutor only receives the selected part, scenario, readings, DTCs and material shown above.',
                'አሰልጣኙ የሚያገኘው ከላይ የሚታዩትን የተመረጠ ክፍል፣ ሁኔታ፣ ንባቦች፣ DTCዎችና ማቴሪያል ብቻ ነው።',
              )}
            </p>
          )}
        </div>
      )}

      {tab === 'lighting' && <LightingBenchPanel language={language} />}
    </div>
  );
}

export default GuidedWorkshopPanel;
