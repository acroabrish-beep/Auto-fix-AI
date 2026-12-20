import React, { useMemo, useState } from 'react';
import { CheckCircle2, Lightbulb, RotateCcw, Search, XCircle } from 'lucide-react';
import {
  LIGHTING_DIAGNOSIS_OPTIONS,
  LIGHTING_NODE_LABELS,
  LIGHTING_NODES,
  checkLightingDiagnosis,
  getLightingScenario,
  pickRandomLightingFault,
  readLightingContinuity,
  readLightingResistance,
  readLightingVoltage,
  type LightingNodeId,
  type LightingScenarioKey,
} from '../lab/engine/lighting';

type MeterMode = 'voltage' | 'resistance' | 'continuity';

interface LightingBenchPanelProps {
  language: string;
}

function T(language: string, english: string, amharic: string): string {
  return language === 'am' ? amharic : english;
}

function formatResistance(value: number): string {
  if (value >= 1e6) return 'OL (open)';
  return `${value.toFixed(2)} Ω`;
}

const SCHEMATIC_ELEMENTS: Array<{ label: string; labelAm: string; node: LightingNodeId }> = [
  { label: 'Battery', labelAm: 'ባትሪ', node: 'BAT_POS' },
  { label: 'Fuse', labelAm: 'ፊውዝ', node: 'FUSE_OUT' },
  { label: 'Relay', labelAm: 'ሪሌይ', node: 'RELAY_OUT' },
  { label: 'Switch', labelAm: 'ስዊች', node: 'SWITCH_OUT' },
  { label: 'Bulb', labelAm: 'ቡልብ', node: 'BULB_NEG' },
  { label: 'Ground', labelAm: 'መሬት', node: 'CHASSIS_GND' },
];

export function LightingBenchPanel({ language }: LightingBenchPanelProps): React.ReactElement {
  const [faultKey, setFaultKey] = useState<LightingScenarioKey>(() => pickRandomLightingFault());
  const [switchOn, setSwitchOn] = useState(true);
  const [redNode, setRedNode] = useState<LightingNodeId>('BAT_POS');
  const [blackNode, setBlackNode] = useState<LightingNodeId>('BULB_NEG');
  const [mode, setMode] = useState<MeterMode>('voltage');
  const [guess, setGuess] = useState<LightingScenarioKey | ''>('');
  const [result, setResult] = useState<{
    correct: boolean;
    explanation: string;
    explanationAm: string;
  } | null>(null);

  const scenario = useMemo(() => getLightingScenario(faultKey), [faultKey]);

  const meter = useMemo(() => {
    if (mode === 'voltage') {
      return {
        display: `${readLightingVoltage(scenario, switchOn, redNode, blackNode).toFixed(2)} V`,
        error: null as string | null,
      };
    }
    if (switchOn) {
      return {
        display: '----',
        error: T(language, 'Turn the lamp switch OFF before resistance or continuity tests.', 'የመብራት ስዊችን አጥፍተው ከዚያ ተቃውሞ ወይም ቀጣይነት ይለኩ።'),
      };
    }
    if (mode === 'resistance') {
      return { display: formatResistance(readLightingResistance(scenario, redNode, blackNode)), error: null };
    }
    return {
      display: readLightingContinuity(scenario, redNode, blackNode) ? 'BEEP (closed)' : 'OPEN',
      error: null,
    };
  }, [language, mode, redNode, blackNode, scenario, switchOn]);

  const newFault = (): void => {
    let next = pickRandomLightingFault();
    for (let i = 0; i < 5 && next === faultKey; i += 1) next = pickRandomLightingFault();
    setFaultKey(next);
    setGuess('');
    setResult(null);
    setSwitchOn(true);
  };

  const checkDiagnosis = (): void => {
    if (!guess) return;
    setResult(checkLightingDiagnosis(faultKey, guess));
  };

  const selectClasses =
    'w-full rounded-lg border border-white/10 bg-[#070d14] px-2 py-1.5 text-[10px] text-slate-200 outline-none focus:border-cyan-400/50';

  return (
    <div className="mt-3 space-y-2" data-testid="lighting-bench">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold text-slate-200">
          {T(language, 'Headlamp circuit bench', 'የመብራት ዑደት ማዕድ')}
        </p>
        <button
          type="button"
          onClick={newFault}
          className="inline-flex items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 text-[9px] font-bold text-cyan-200 hover:bg-cyan-400/20"
        >
          <RotateCcw className="h-3 w-3" /> {T(language, 'New fault', 'አዲስ ችግር')}
        </button>
      </div>

      <p className="text-[9px] leading-relaxed text-slate-400">
        {T(
          language,
          'A random fault is hidden in the circuit. Measure with the DMM, then diagnose it. Values come from the documented lighting model.',
          'በዑደቱ ውስጥ በዘፈቀደ የተመረጠ ችግር ተደብቋል። በDMM ይለኩ፣ ከዚያ ምርመራ ያድርጉ። እሴቶቹ ከተመዘገበው የመብራት ሞዴል ናቸው።',
        )}
      </p>

      {/* Simple series schematic */}
      <div className="flex items-center gap-0.5 overflow-x-auto rounded-lg border border-white/10 bg-black/25 p-2">
        {SCHEMATIC_ELEMENTS.map((element, index) => (
          <React.Fragment key={element.label}>
            <div className="shrink-0 rounded border border-white/10 bg-white/5 px-1.5 py-1 text-center">
              <div className="flex items-center justify-center gap-0.5 text-[8px] font-bold text-slate-200">
                {element.label === 'Bulb' && <Lightbulb className="h-2.5 w-2.5 text-amber-300" />}
                {T(language, element.label, element.labelAm)}
              </div>
              <div className="font-mono text-[8px] text-cyan-300">
                {scenario && `${readLightingVoltage(scenario, switchOn, element.node, 'BAT_NEG').toFixed(1)}V`}
              </div>
            </div>
            {index < SCHEMATIC_ELEMENTS.length - 1 && <span className="shrink-0 text-[9px] text-slate-500">→</span>}
          </React.Fragment>
        ))}
        <span className="ml-1 shrink-0 text-[9px] text-slate-500">→ {T(language, 'Battery -', 'ባትሪ -')}</span>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <label className="text-[9px] font-bold text-slate-400">
          {T(language, 'RED probe (+)', 'ቀይ ፕሮብ (+)')}
          <select value={redNode} onChange={(event) => setRedNode(event.target.value as LightingNodeId)} className={`mt-0.5 ${selectClasses}`}>
            {LIGHTING_NODES.map((node) => (
              <option key={node} value={node}>
                {T(language, LIGHTING_NODE_LABELS[node].label, LIGHTING_NODE_LABELS[node].labelAm)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[9px] font-bold text-slate-400">
          {T(language, 'BLACK probe (-)', 'ጥቁር ፕሮብ (-)')}
          <select value={blackNode} onChange={(event) => setBlackNode(event.target.value as LightingNodeId)} className={`mt-0.5 ${selectClasses}`}>
            {LIGHTING_NODES.map((node) => (
              <option key={node} value={node}>
                {T(language, LIGHTING_NODE_LABELS[node].label, LIGHTING_NODE_LABELS[node].labelAm)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {([
          { id: 'voltage', label: T(language, 'DC volts', 'ዲሲ ቮልት') },
          { id: 'resistance', label: T(language, 'Resistance', 'ተቃውሞ') },
          { id: 'continuity', label: T(language, 'Continuity', 'ቀጣይነት') },
        ] as Array<{ id: MeterMode; label: string }>).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setMode(item.id)}
            className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${
              mode === item.id ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200' : 'border-white/10 bg-white/5 text-slate-400'
            }`}
          >
            {item.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setSwitchOn((value) => !value)}
          className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${
            switchOn ? 'border-amber-400/40 bg-amber-400/10 text-amber-200' : 'border-white/10 bg-white/5 text-slate-400'
          }`}
        >
          {switchOn ? T(language, 'Lamp switch ON', 'ስዊች ON') : T(language, 'Lamp switch OFF', 'ስዊች OFF')}
        </button>
      </div>

      <div className="rounded-xl border border-emerald-400/20 bg-black p-2 text-center">
        <div className="font-mono text-2xl font-bold text-emerald-300">{meter.display}</div>
        <div className="mt-0.5 text-[8px] uppercase tracking-widest text-slate-500">
          {redNode} → {blackNode}
        </div>
      </div>
      {meter.error && <p className="text-[9px] text-amber-300">{meter.error}</p>}

      <div className="rounded-lg border border-white/10 bg-black/20 p-2">
        <p className="flex items-center gap-1 text-[9px] font-bold text-slate-300">
          <Search className="h-3 w-3 text-cyan-300" /> {T(language, 'Your diagnosis', 'የእርስዎ ምርመራ')}
        </p>
        <div className="mt-1 flex gap-1">
          <select
            value={guess}
            onChange={(event) => {
              setGuess(event.target.value as LightingScenarioKey | '');
              setResult(null);
            }}
            className={selectClasses}
            aria-label={T(language, 'Suspected fault', 'የተጠረጠረ ችግር')}
          >
            <option value="">{T(language, 'Select suspected fault…', 'የተጠረጠረውን ችግር ይምረጡ…')}</option>
            {LIGHTING_DIAGNOSIS_OPTIONS.map((option) => (
              <option key={option.key} value={option.key}>
                {T(language, option.label, option.labelAm)}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={checkDiagnosis}
            disabled={!guess}
            className="shrink-0 rounded-lg bg-cyan-400 px-2 py-1 text-[9px] font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-40"
          >
            {T(language, 'Check', 'አረጋግጥ')}
          </button>
        </div>
        {result && (
          <div
            className={`mt-1.5 flex items-start gap-1 rounded border p-1.5 text-[9px] leading-relaxed ${
              result.correct
                ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                : 'border-red-400/30 bg-red-400/10 text-red-200'
            }`}
            role="status"
          >
            {result.correct ? <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" /> : <XCircle className="mt-0.5 h-3 w-3 shrink-0" />}
            <span>{T(language, result.explanation, result.explanationAm)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default LightingBenchPanel;
