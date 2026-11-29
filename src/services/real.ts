// PARIK: wires the real pipeline (Step 5 in the playbook).
import type { PaisaApi } from './api';

const notImplemented = (): never => {
  throw new Error('not implemented');
};

export const realApi: PaisaApi = {
  onDeviceStatus: notImplemented,
  startOnDeviceDownload: notImplemented,
  previewImport: notImplemented,
  importWithMapping: notImplemented,
  categorize: notImplemented,
  correctCategory: notImplemented,
  aggregate: notImplemented,
  insights: notImplemented,
  buildPayload: notImplemented,
  generatePlan: notImplemented,
  personalize: notImplemented,
  savePlan: notImplemented,
  deleteAllLocalData: notImplemented,
};
