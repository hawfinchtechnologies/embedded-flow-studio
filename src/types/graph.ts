export interface FlowNodeData extends Record<string, unknown> {
  label?: string;
  pin?: number;
  pull?: "up" | "down" | "none";
  debounceMs?: number;
  topic?: string;
  qos?: number;
  broker?: string;
  port?: number;
  mqttUsername?: string;
  mqttPassword?: string;
  clientId?: string;
  keepAlive?: number;
  ssid?: string;
  password?: string;
  intervalMs?: number;
  includeTemp?: boolean;
  includeHeap?: boolean;
  includeUptime?: boolean;
  sleepSeconds?: number;
  wakePin?: number;
  wakeLevel?: "HIGH" | "LOW";
  sleepMode?: "deep" | "light";
  peerMac?: string;
  espNowRole?: "sender" | "receiver" | "both";
  channel?: number;
  webPort?: number;
  webTitle?: string;
  enableRestApi?: boolean;
  codeSnippet?: string;
  returnType?: "float" | "int" | "bool" | "string";
  frequency?: number;
  resolution?: number;
  initialDuty?: number;
  pwmChannel?: number;
  jsonKey?: string;
  inMin?: number;
  inMax?: number;
  outMin?: number;
  outMax?: number;
  clamp?: boolean;
  operator?: ">" | "<" | ">=" | "<=" | "==" | "!=";
  threshold?: number;
  // Milestone v0.2.0: Sensor & Timing Expansion
  adcPin?: number;
  attenuation?: "0db" | "2.5db" | "6db" | "11db" | "12db";
  voltageRef?: number;
  samplesAvg?: number;
  oneShot?: boolean;
  startOnBoot?: boolean;
  filterType?: "ema" | "sma" | "median";
  windowSize?: number;
  alpha?: number;
  template?: string;
  inputCount?: number;
  precision?: number;
  mode?: "rate" | "hysteresis";
  minIntervalMs?: number;
  upperThreshold?: number;
  lowerThreshold?: number;
  // Milestone v0.3.0: Protocol, Display & Logic Expansion
  sensorType?: "bmp280" | "bmp388" | "sht31" | "dht22" | "mpu6050" | "ina219" | "vl53l0x" | string;
  i2cSda?: number;
  i2cScl?: number;
  i2cAddr?: number;
  outputKey?: string;
  pollIntervalMs?: number;
  displayTitle?: string;
  displayLines?: number;
  flipDisplay?: boolean;
  showProgressBar?: boolean;
  uartPort?: number;
  baudRate?: number;
  rxPin?: number;
  txPin?: number;
  uartMode?: "rx" | "tx" | "rxtx" | string;
  delimiter?: string;
  deviceName?: string;
  serviceUuid?: string;
  charUuid?: string;
  notifyOnChange?: boolean;
  notifyIntervalMs?: number;
  gateType?: "AND" | "OR" | "NAND" | "NOR" | "XOR" | string;
  initialState?: boolean;
  autoResetMs?: number;
  invertOutput?: boolean;
  maxCount?: number;
  stepValue?: number;
  resetOnOverflow?: boolean;
  outputOnEvery?: number;
  // Milestone v0.4.0: Industrial, Long-Range & Multi-Target
  // Modbus RTU
  slaveId?: number;
  registerAddr?: number;
  registerCount?: number;
  functionCode?: number;
  dePin?: number;
  // LoRa P2P (SX1276/SX1278)
  frequencyMhz?: number;
  spreadingFactor?: number;
  bandwidthKhz?: number;
  codingRate?: number;
  txPowerDbm?: number;
  spiCsPin?: number;
  resetPin?: number;
  irqPin?: number;
  // Over-The-Air Update (OTA)
  otaPassword?: string;
  otaPort?: number;
  otaMode?: "arduino_ota" | "http_ota";
  httpEndpoint?: string;
  // Enterprise TLS MQTT
  caCert?: string;
  clientCert?: string;
  clientKey?: string;
  tlsPort?: number;
  cleanSession?: boolean;
  customProps?: Record<string, unknown>;
  // Milestone v0.5.0: Node Grouping & Subflows
  subflowName?: string;
  subflowDescription?: string;
  subflowNodes?: FlowNode[];
  subflowEdges?: FlowEdge[];
  subflowInputs?: SubflowSocket[];
  subflowOutputs?: SubflowSocket[];
  // Milestone v0.6.0: Enterprise, Simulation & Topology
  // SPI Device (SD Card)
  spiClkPin?: number;
  spiMosiPin?: number;
  spiMisoPin?: number;
  sdFileName?: string;
  maxFileSizeKb?: number;
  prependTimestamp?: boolean;
  mountPoint?: string;
  // FreeRTOS Task Pinning
  coreId?: number;
  stackSize?: number;
  priority?: number;
  taskName?: string;
  taskDelayMs?: number;
  // Modbus TCP Client / Server
  modbusTcpMode?: "client" | "server" | string;
  serverIp?: string;
  tcpPort?: number;
  unitId?: number;
  modbusFunction?: number;
  startAddress?: number;
  regCount?: number;
}

export type PortDataType = "digital" | "analog" | "string" | "trigger";

export interface SubflowSocket {
  id: string;
  label: string;
  type: PortDataType;
  nodeId?: string;
  handleId?: string;
}

export interface NodePosition {
  x: number;
  y: number;
}

export interface FlowNode {
  id: string;
  type: string;
  position?: NodePosition;
  data: FlowNodeData;
}

export interface FlowEdge {
  id: string;
  source: string;
  sourceHandle?: string;
  target: string;
  targetHandle?: string;
  animated?: boolean;
}

export interface FlowGraph {
  targetId: string;
  nodes: FlowNode[];
  edges: FlowEdge[];
  // Flow Lock Security Envelope
  isLocked?: boolean;
  lockSalt?: string;
  lockHash?: string;
  editableFields?: string[];
}

export interface ValidationDiagnostic {
  severity: "ERROR" | "WARNING" | "INFO";
  nodeId?: string;
  pin?: number;
  message: string;
  suggestion?: string;
}

export interface ValidationReport {
  isValid: boolean;
  errorCount: number;
  warningCount: number;
  diagnostics: ValidationDiagnostic[];
}

export interface FlashProgress {
  percentage: number;
  step: string;
  detail: string;
  isComplete: boolean;
  error?: string;
}

export interface SnapshotSummary {
  id: string;
  timestamp: number;
  label: string;
  nodeCount: number;
  edgeCount: number;
  targetId: string;
}

export interface HardwareAdvice {
  pin?: number;
  topic: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  explanation: string;
  recommendation: string;
  safeAlternatives: number[];
}

