export interface DiscoveredDevice {
  portName: string;
  path: string;
  isUsb: boolean;
  vid?: string;
  pid?: string;
  manufacturer?: string;
  productName?: string;
  serialNumber?: string;
  detectedChip: string;
}

export interface PinDefinition {
  number: number;
  name: string;
  capabilities: string[];
  isInputOnly: boolean;
  isStrappingPin: boolean;
  warning?: string;
}

export interface TargetDefinition {
  id: string;
  name: string;
  family: string;
  vendor: string;
  architecture: string;
  defaultBaudRate: number;
  supportedFlashModes: string[];
  supportedFlashFrequencies: string[];
  pins: PinDefinition[];
  supportedCapabilities: string[];
}

export interface CapabilityDefinition {
  id: string;
  name: string;
  category: string;
  description: string;
  requiresHardware: boolean;
  icon: string;
}

export interface HealthReport {
  isHealthy: boolean;
  arduinoCliInstalled: boolean;
  arduinoCliPath?: string | null;
  arduinoCliVersion?: string | null;
  serialPermissionOk: boolean;
  serialGroups: string[];
  warnings: string[];
  compilerPaths: string[];
  installedCores?: string[];
}
