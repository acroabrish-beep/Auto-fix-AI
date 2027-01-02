export * from './types';
export * from './faultCatalog';
export * from './faults';
export * from './solver';
export * from './measurementEngine';
export * from './explanationEngine';
export * from './trainingEngine';
export * from './sceneMapping';
export { VITZ_ELECTRICAL_CONFIG } from './vehicles/vitz';
export { COROLLA_ELECTRICAL_CONFIG } from './vehicles/corolla';

import type { VehicleElectricalConfiguration, VehicleId } from './types';
import { VITZ_ELECTRICAL_CONFIG } from './vehicles/vitz';
import { COROLLA_ELECTRICAL_CONFIG } from './vehicles/corolla';

export const ELECTRICAL_VEHICLE_CONFIGS: Record<VehicleId, VehicleElectricalConfiguration> = {
  'vitz-xp130': VITZ_ELECTRICAL_CONFIG,
  'corolla-zze130': COROLLA_ELECTRICAL_CONFIG,
};

export function getVehicleElectricalConfig(vehicleId: VehicleId): VehicleElectricalConfiguration {
  return ELECTRICAL_VEHICLE_CONFIGS[vehicleId];
}

export function listVehicleElectricalConfigs(): VehicleElectricalConfiguration[] {
  return [VITZ_ELECTRICAL_CONFIG, COROLLA_ELECTRICAL_CONFIG];
}
