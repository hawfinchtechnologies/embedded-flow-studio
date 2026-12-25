export interface SerialConfig {
  defaultBaudRate: number;
  readTimeoutMs: number;
  dtrRtsReset: boolean;
  autoConnect: boolean;
}

export interface TargetConfig {
  defaultMcuFamily: string;
  defaultFlashMode: string;
  defaultFlashFreq: string;
}

export interface MqttConfig {
  defaultBroker: string;
  defaultPort: number;
  clientIdPrefix: string;
  keepAliveSeconds: number;
}

export interface SystemConfig {
  logLevel: string;
  logRetentionDays: number;
  enableTelemetryStream: boolean;
  theme: string;
}

export interface AppConfig {
  serial: SerialConfig;
  target: TargetConfig;
  mqtt: MqttConfig;
  system: SystemConfig;
}
