import type { ToolDef } from '../../core/types';

export const TOOLS: ToolDef[] = [
  { id: 'socket_set', name: { en: 'Socket Set', am: 'የሶኬት ስብስብ (Socket Set)' }, implemented: true },
  { id: 'torque_wrench', name: { en: 'Torque Wrench', am: 'ቶርክ ሬንጅ (Torque Wrench)' }, implemented: true },
  { id: 'screwdrivers', name: { en: 'Screwdrivers', am: 'መጠውረጃዎች (Screwdrivers)' }, implemented: true },
  { id: 'multimeter', name: { en: 'Digital Multimeter', am: 'ዲጂታል መለኪያ (Multimeter)' }, implemented: true },
  { id: 'obd_scanner', name: { en: 'OBD-II Scanner', am: 'የOBD-II ስካነር (Scanner)' }, implemented: true },
  { id: 'jack_stands', name: { en: 'Jack & Stands', am: 'ጃክና ስታንዶች (Jack & Stands)' }, implemented: true },
  { id: 'drain_pan', name: { en: 'Drain Pan', am: 'የዘይት መቀበያ (Drain Pan)' }, implemented: true },
  { id: 'oil_filter_wrench', name: { en: 'Oil Filter Wrench', am: 'የዘይት ማጣሪያ ቁልፍ (Oil Filter Wrench)' }, implemented: true },
  { id: 'inspect_hand', name: { en: 'Hand Inspect', am: 'በእጅ ምርመራ (Hand Inspect)' }, implemented: false, hintEn: 'Available in the full virtual workshop at /workshop?mode=full.' },
  { id: 'oscilloscope', name: { en: 'Dual-Channel Oscilloscope', am: 'ኦስሲሎስኮፕ (Oscilloscope)' }, implemented: false, hintEn: 'Open /diagnostics or the Dzire simulator for live scope traces.' },
  { id: 'fuel_pressure_gauge', name: { en: 'Fuel Pressure Gauge', am: 'የነዳጅ ግፊት መለኪያ (Fuel Pressure Gauge)' }, implemented: false, hintEn: 'Available in the full virtual workshop at /workshop?mode=full.' },
  { id: 'compression_gauge', name: { en: 'Compression Gauge', am: 'የኮምፕረሽን መለኪያ (Compression Gauge)' }, implemented: false, hintEn: 'Available in the full virtual workshop at /workshop?mode=full.' },
  { id: 'thickness_gauge', name: { en: 'Thickness Gauge', am: 'የውፍረት መለኪያ (Thickness Gauge)' }, implemented: false, hintEn: 'Available in the full virtual workshop at /workshop?mode=full.' },
  { id: 'engine_hoist', name: { en: 'Engine Hoist', am: 'የሞተር ማንሻ (Engine Hoist)' }, implemented: false, hintEn: 'Available in the full virtual workshop at /workshop?mode=full.' },
];

export const CAMPUS_TOOLS = TOOLS.filter((tool) => tool.implemented);

export function getTool(id: string): ToolDef {
  return TOOLS.find((tool) => tool.id === id) ?? TOOLS[0];
}
