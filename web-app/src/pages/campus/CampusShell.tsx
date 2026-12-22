import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useCampusStore } from '../../core/campusStore';
import { CAMPUS_TEXT, pick } from '../../core/i18n';
import type { Role } from '../../core/types';
import { useOnlineStatus } from './useOnlineStatus';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 shadow-xl shadow-black/20 ${className}`}>
      {children}
    </section>
  );
}

export function SectionHeading({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold text-slate-100">{title}</h2>
        {subtitle ? <p className="mt-1 text-sm text-slate-400">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Pill({
  children,
  tone = 'slate',
}: {
  children: ReactNode;
  tone?: 'slate' | 'cyan' | 'amber' | 'emerald' | 'rose' | 'violet';
}) {
  const tones: Record<string, string> = {
    slate: 'border-slate-700 bg-slate-800/70 text-slate-300',
    cyan: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300',
    amber: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
    emerald: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
    rose: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
    violet: 'border-violet-500/40 bg-violet-500/10 text-violet-300',
  };
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

const ROLES: Array<{ id: Role; label: keyof typeof CAMPUS_TEXT }> = [
  { id: 'student', label: 'roleStudent' },
  { id: 'instructor', label: 'roleInstructor' },
  { id: 'admin', label: 'roleAdmin' },
];

export interface CampusShellProps {
  children: ReactNode;
  active?: 'dashboard' | 'workshop' | 'tutor';
}

export function CampusShell({ children, active = 'dashboard' }: CampusShellProps) {
  const role = useCampusStore((state) => state.role);
  const language = useCampusStore((state) => state.language);
  const setRole = useCampusStore((state) => state.setRole);
  const setLanguage = useCampusStore((state) => state.setLanguage);
  const userName = useCampusStore((state) => state.currentUserName);
  const enrolled = useCampusStore((state) => state.enrolledClassIds);
  const online = useOnlineStatus();

  const navItems: Array<{ id: 'dashboard' | 'workshop' | 'tutor'; to: string; label: string }> = [
    { id: 'dashboard', to: '/campus', label: pick(CAMPUS_TEXT.dashboard, language) },
    { id: 'workshop', to: '/campus/workshop', label: pick(CAMPUS_TEXT.workshop, language) },
    { id: 'tutor', to: '/campus/tutor', label: pick(CAMPUS_TEXT.tutor, language) },
  ];

  return (
    <div className="min-h-screen bg-[#070c14] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#080e18]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-3 px-4 py-3">
          <Link to="/campus" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-700 text-sm font-black text-white shadow-lg shadow-cyan-500/20">
              AF
            </span>
            <span>
              <span className="block text-sm font-bold tracking-wide text-white">{pick(CAMPUS_TEXT.campus, language)}</span>
              <span className="block text-[11px] uppercase tracking-[0.2em] text-cyan-400/80">{language === 'am' ? 'LEARNING HUB' : 'LEARNING HUB'}</span>
            </span>
          </Link>

          <nav className="ml-2 flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/70 p-1" aria-label="Campus sections">
            {navItems.map((item) => (
              <NavLink
                key={item.id}
                to={item.to}
                end={item.id !== 'workshop'}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  active === item.id ? 'bg-cyan-500/15 text-cyan-200' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/70 p-1" role="group" aria-label={pick(CAMPUS_TEXT.roleSwitcher, language)}>
              {ROLES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={role === item.id}
                  onClick={() => setRole(item.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    role === item.id ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  {pick(CAMPUS_TEXT[item.label], language)}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/70 p-1" role="group" aria-label={pick(CAMPUS_TEXT.language, language)}>
              <button
                type="button"
                aria-pressed={language === 'en'}
                onClick={() => setLanguage('en')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${language === 'en' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:bg-slate-800'}`}
              >
                EN
              </button>
              <button
                type="button"
                aria-pressed={language === 'am'}
                onClick={() => setLanguage('am')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${language === 'am' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:bg-slate-800'}`}
              >
                አማ
              </button>
            </div>
            <Link
              to="/workshop"
              className="hidden rounded-xl border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200 lg:inline-flex"
            >
              Vitz Simulator
            </Link>
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs text-slate-300">
              <span className={`h-2 w-2 rounded-full ${online ? 'bg-emerald-400' : 'bg-amber-400'}`} aria-hidden="true" />
              {userName}
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">{role === 'student' ? `${enrolled.length} class${enrolled.length === 1 ? '' : 'es'}` : 'Staff'}</span>
            </div>
          </div>
        </div>
        {!online ? (
          <div className="border-t border-amber-500/20 bg-amber-500/10 px-4 py-2 text-center text-xs text-amber-200" role="status">
            {pick(CAMPUS_TEXT.offlineNotice, language)}
          </div>
        ) : null}
      </header>
      <main className="mx-auto max-w-[1500px] px-4 py-6">{children}</main>
      <footer className="mx-auto max-w-[1500px] px-4 pb-8 pt-2 text-center text-xs text-slate-500">
        AutoFix Campus · Training simulations and AI answers are for education; never use them as a substitute for service-manual safety procedures.
      </footer>
    </div>
  );
}
