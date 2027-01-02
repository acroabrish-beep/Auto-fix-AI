import React from 'react';
import type { CorollaModePanelProps } from './corollaPageShared';
import {
  CorollaExplorePanel,
  CorollaGuidedPanel,
  CorollaInspectPanel,
  CorollaTasksPanel,
} from './CorollaLearningPanels';
import {
  CorollaAirIntakePanel,
  CorollaCoolingPanel,
  CorollaElectricalPanel,
  CorollaEnginePanel,
  CorollaLubricationPanel,
  CorollaMultimeterPanel,
} from './CorollaServicePanels';
import {
  CorollaBrakesPanel,
  CorollaDiagnosticsPanel,
  CorollaSuspensionPanel,
  CorollaUndercarriagePanel,
  CorollaWiringPanel,
} from './CorollaChassisPanels';
import { CorollaDashboardPanel, CorollaOscilloscopePanel } from './CorollaDashboardPanel';
import { CorollaElectricalTwinPanel } from './CorollaElectricalTwinPanel';

export const CorollaModePanel: React.FC<CorollaModePanelProps> = (props) => {
  switch (props.mode) {
    case 'explore':
      return <CorollaExplorePanel {...props} />;
    case 'guided':
      return <CorollaGuidedPanel {...props} />;
    case 'tasks':
      return <CorollaTasksPanel {...props} />;
    case 'inspect':
      return <CorollaInspectPanel {...props} />;
    case 'engine':
      return <CorollaEnginePanel {...props} />;
    case 'cooling':
      return <CorollaCoolingPanel {...props} />;
    case 'lubrication':
      return <CorollaLubricationPanel {...props} />;
    case 'air':
      return <CorollaAirIntakePanel {...props} />;
    case 'electrical':
      return <CorollaElectricalPanel {...props} />;
    case 'electricalTwin':
      return <CorollaElectricalTwinPanel {...props} />;
    case 'brakes':
      return <CorollaBrakesPanel {...props} />;
    case 'suspension':
      return <CorollaSuspensionPanel {...props} />;
    case 'undercarriage':
      return <CorollaUndercarriagePanel {...props} />;
    case 'diagnostics':
      return <CorollaDiagnosticsPanel {...props} />;
    case 'multimeter':
      return <CorollaMultimeterPanel {...props} />;
    case 'wiring':
      return <CorollaWiringPanel {...props} />;
    case 'dashboard':
      return <CorollaDashboardPanel {...props} />;
    case 'oscilloscope':
      return <CorollaOscilloscopePanel {...props} />;
    default:
      return <CorollaExplorePanel {...props} />;
  }
};
