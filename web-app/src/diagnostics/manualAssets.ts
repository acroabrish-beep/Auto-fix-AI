import type { ManualSourceReference } from './types';

export const COROLLA_MANUAL_ASSET_ROOTS = {
  wiring: '/manuals/corolla-2003-2008/EWD533U',
  diagnostics: '/manuals/corolla-2003-2008/RM1037U/Diagnostics',
  repair: '/manuals/corolla-2003-2008/RM1037U/Repair',
} as const;

export function rmDiagnosticRef(
  pdfFilename: string,
  printedPage: string,
): ManualSourceReference {
  return {
    manualId: 'RM1037U',
    pdfFilename,
    printedPage,
    assetPath: `${COROLLA_MANUAL_ASSET_ROOTS.diagnostics}/${pdfFilename}`,
  };
}

export function rmRepairRef(pdfFilename: string, printedPage: string): ManualSourceReference {
  return {
    manualId: 'RM1037U',
    pdfFilename,
    printedPage,
    assetPath: `${COROLLA_MANUAL_ASSET_ROOTS.repair}/${pdfFilename}`,
  };
}

export function ewdRef(pdfFilename: string, printedPage: string): ManualSourceReference {
  return {
    manualId: 'EWD533U',
    pdfFilename,
    printedPage,
    assetPath: `${COROLLA_MANUAL_ASSET_ROOTS.wiring}/${pdfFilename}`,
  };
}
