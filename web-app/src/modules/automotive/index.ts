import { PARTS, getPart, partsBySystem } from './parts';
import { TOOLS, CAMPUS_TOOLS, getTool } from './tools';
import { TASKS, getTask } from './tasks';

export const AUTOMOTIVE_MODULE = {
  id: 'automotive',
  title: { en: 'Automotive Technology', am: 'የአውቶሞቲቭ ቴክኖሎጂ' },
  parts: PARTS,
  tools: TOOLS,
  tasks: TASKS,
  getPart,
  getTool,
  getTask,
  partsBySystem,
  campusTools: CAMPUS_TOOLS,
} as const;

/** Registry so future trades can be added by dropping a folder in src/modules. */
export const TRADE_MODULES = {
  automotive: AUTOMOTIVE_MODULE,
} as const;

export { PARTS, TOOLS, TASKS, CAMPUS_TOOLS, getPart, getTool, getTask, partsBySystem };
