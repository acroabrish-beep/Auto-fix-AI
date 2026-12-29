import React from 'react';
import type { ManualSourceReference } from '../../diagnostics/types';

interface ManualReferenceViewProps {
  reference: ManualSourceReference;
}

export const ManualReferenceView: React.FC<ManualReferenceViewProps> = ({ reference }) => {
  const label = `${reference.manualId} · ${reference.pdfFilename} · pp. ${reference.printedPage}`;
  if (!reference.assetPath) {
    return (
      <span className="inline-flex flex-wrap items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-200">
        <span>{label}</span>
        <strong>SOURCE NOT AVAILABLE</strong>
      </span>
    );
  }
  return (
    <a
      href={encodeURI(reference.assetPath)}
      target="_blank"
      rel="noreferrer"
      className="inline-flex flex-wrap items-center gap-1 rounded border border-blue-500/40 bg-blue-500/10 px-2 py-0.5 text-[10px] text-blue-200 hover:bg-blue-500/20"
    >
      {label}
    </a>
  );
};
