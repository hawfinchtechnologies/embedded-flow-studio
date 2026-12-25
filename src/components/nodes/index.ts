import { GpioInNode } from "./GpioInNode";
import { GpioOutNode } from "./GpioOutNode";
import { DebounceNode } from "./DebounceNode";
import { MqttPubNode } from "./MqttPubNode";
import { MqttSubNode } from "./MqttSubNode";
import { CustomCodeNode } from "./CustomCodeNode";
import { PwmOutNode } from "./PwmOutNode";
import { WifiNode } from "./WifiNode";
import { ProcStatsNode } from "./ProcStatsNode";
import { DeepSleepNode } from "./DeepSleepNode";
import { EspNowNode } from "./EspNowNode";
import { WebServerNode } from "./WebServerNode";
import { JsonExtractNode } from "./JsonExtractNode";
import { MathMapNode } from "./MathMapNode";
import { ThresholdNode } from "./ThresholdNode";
import { AdcInNode } from "./AdcInNode";
import { IntervalTimerNode } from "./IntervalTimerNode";
import { SignalFilterNode } from "./SignalFilterNode";
import { StringFormatNode } from "./StringFormatNode";
import { RateLimiterNode } from "./RateLimiterNode";
import { I2cSensorNode } from "./I2cSensorNode";
import { OledDisplayNode } from "./OledDisplayNode";
import { UartNode } from "./UartNode";
import { BleNotifyNode } from "./BleNotifyNode";
import { LogicGateNode } from "./LogicGateNode";
import { LatchNode } from "./LatchNode";
import { CounterNode } from "./CounterNode";
import { ModbusRtuNode } from "./ModbusRtuNode";
import { LoraP2pNode } from "./LoraP2pNode";
import { OtaUpdateNode } from "./OtaUpdateNode";
import { MqttTlsNode } from "./MqttTlsNode";
import { SubflowNode } from "./SubflowNode";
import { SpiDeviceNode } from "./SpiDeviceNode";
import { RtosTaskNode } from "./RtosTaskNode";
import { ModbusTcpNode } from "./ModbusTcpNode";

export const nodeTypes = {
  gpio_in: GpioInNode,
  gpio_out: GpioOutNode,
  debounce: DebounceNode,
  mqtt_pub: MqttPubNode,
  mqtt_sub: MqttSubNode,
  custom_code: CustomCodeNode,
  pwm_out: PwmOutNode,
  wifi: WifiNode,
  proc_stats: ProcStatsNode,
  deep_sleep: DeepSleepNode,
  esp_now: EspNowNode,
  web_server: WebServerNode,
  json_extract: JsonExtractNode,
  math_map: MathMapNode,
  threshold: ThresholdNode,
  adc_in: AdcInNode,
  interval_timer: IntervalTimerNode,
  signal_filter: SignalFilterNode,
  string_format: StringFormatNode,
  rate_limiter: RateLimiterNode,
  i2c_sensor: I2cSensorNode,
  oled_display: OledDisplayNode,
  uart_node: UartNode,
  ble_notify: BleNotifyNode,
  logic_gate: LogicGateNode,
  latch: LatchNode,
  counter: CounterNode,
  modbus_rtu: ModbusRtuNode,
  lora_p2p: LoraP2pNode,
  ota_update: OtaUpdateNode,
  mqtt_tls: MqttTlsNode,
  subflow: SubflowNode,
  spi_device: SpiDeviceNode,
  rtos_task: RtosTaskNode,
  modbus_tcp: ModbusTcpNode,
};

