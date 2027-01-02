import React from 'react';
import {
  PanelHeading,
  SimulationBanner,
  type CorollaModePanelProps,
} from './corollaPageShared';
import {
  SharedElectricalWorkbench,
  type ElectricalSceneSelection,
} from '../electrical/SharedElectricalWorkbench';

/**
 * Corolla-side wrapper around the shared electrical workbench. The workbench
 * reuses the same solver, measurements, faults, explanations and repair
 * verification as the Vitz and standalone platform route; only the vehicle
 * configuration and 3D mapping callback are Corolla-specific.
 */
export const CorollaElectricalTwinPanel: React.FC<CorollaModePanelProps> = ({
  lang,
  selectedId,
  onSelectComponent,
  onSelectSceneEntity,
}) => {
  const handleSceneSelection = (selection: ElectricalSceneSelection): void => {
    const targetId = selection.sceneObjectIds[0] ?? selection.harnessRouteIds[0];
    if (!targetId) return;
    if (onSelectSceneEntity) onSelectSceneEntity(targetId);
    else onSelectComponent(targetId);
  };

  return (
    <div className="space-y-3">
      <PanelHeading
        title="Electrical Circuit Twin — Starting & Charging"
        description="Interactive shared schematic with simulated key states, multimeter tests, fault injection, repair verification, deterministic explanations and session assessment. All values are educational approximations."
      />
      <SimulationBanner lang={lang} />
      <SharedElectricalWorkbench
        vehicleId="corolla-zze130"
        language={lang}
        selectedSceneId={selectedId}
        onSelectSceneObject={handleSceneSelection}
      />
    </div>
  );
};

export default CorollaElectricalTwinPanel;
