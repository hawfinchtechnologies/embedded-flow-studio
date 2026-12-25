import React from "react";
import { Position, type NodeProps } from "@xyflow/react";
import { Cpu } from "lucide-react";
import { BaseNode } from "./BaseNode";
import { TypedHandle } from "../canvas/TypedHandle";
import { useFlowStore } from "../../store/useFlowStore";
import { getTargetProfile } from "../../services/codegen/target_profile";
import type { FlowNodeData } from "../../types/graph";

const SENSOR_TYPES = [
  { value: "bmp280", label: "BMP280 (Temp & Pressure)", addr: 0x76 },
  { value: "bmp388", label: "BMP388 (High Prec. Pressure)", addr: 0x77 },
  { value: "sht31", label: "SHT31 (Temp & Humidity)", addr: 0x44 },
  { value: "dht22", label: "DHT22 / AM2302 (Temp/Hum)", addr: 0x5C },
  { value: "mpu6050", label: "MPU6050 (6-DOF IMU)", addr: 0x68 },
  { value: "ina219", label: "INA219 (Voltage/Current)", addr: 0x40 },
  { value: "vl53l0x", label: "VL53L0X (ToF Distance)", addr: 0x29 },
] as const;

export const I2cSensorNode: React.FC<NodeProps> = ({ id, data }) => {
  const nodeData = data as FlowNodeData;
  const updateNodeData = useFlowStore((s) => s.updateNodeData);
  const selectedTargetId = useFlowStore((s) => s.selectedTargetId);
  const targets = useFlowStore((s) => s.targets);
  const validationReport = useFlowStore((s) => s.validationReport);

  const currentTarget = targets.find((t) => t.id === selectedTargetId);
  const profile = getTargetProfile(selectedTargetId);
  const sdaPin = nodeData.i2cSda ?? profile.defaultPins.i2cSda;
  const sclPin = nodeData.i2cScl ?? profile.defaultPins.i2cScl;
  const sensorType = nodeData.sensorType || "bmp280";
  const i2cAddr = nodeData.i2cAddr ?? (SENSOR_TYPES.find((s) => s.value === sensorType)?.addr ?? 0x76);

  const diag = validationReport?.diagnostics.find((d) => d.nodeId === id);

  return (
    <BaseNode
      id={id}
      title={nodeData.label || "I²C Sensor"}
      subtitle={`${sensorType.toUpperCase()} @ 0x${i2cAddr.toString(16).toUpperCase()}`}
      category="io"
      icon={<Cpu size={14} className="text-apple-blue" />}
      warning={diag?.severity === "WARNING" ? diag.message : undefined}
      error={diag?.severity === "ERROR" ? diag.message : undefined}
    >
      <TypedHandle
        type="target"
        position={Position.Left}
        id="trigger"
        dataType="trigger"
        label="trigger (poll pulse)"
        style={{ top: "50%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="value"
        dataType="analog"
        label="value (primary float)"
        style={{ top: "35%" }}
      />
      <TypedHandle
        type="source"
        position={Position.Right}
        id="json"
        dataType="string"
        label="json (telemetry packet)"
        style={{ top: "65%" }}
      />

      <div className="space-y-2 text-xs">
        <div>
          <label className="text-[10px] font-medium text-apple-muted block mb-1">Sensor Model</label>
          <select
            value={sensorType}
            onChange={(e) => {
              const nextType = e.target.value;
              const defaultAddr = SENSOR_TYPES.find((s) => s.value === nextType)?.addr ?? 0x76;
              updateNodeData(id, { sensorType: nextType, i2cAddr: defaultAddr });
            }}
            className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none focus:border-apple-blue"
          >
            {SENSOR_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">SDA Pin</label>
            <select
              value={sdaPin}
              onChange={(e) => updateNodeData(id, { i2cSda: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
            >
              {currentTarget?.pins.map((p) => (
                <option key={`sda-${p.number}`} value={p.number}>
                  {p.name} ({p.number})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">SCL Pin</label>
            <select
              value={sclPin}
              onChange={(e) => updateNodeData(id, { i2cScl: Number(e.target.value) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text focus:outline-none"
            >
              {currentTarget?.pins.map((p) => (
                <option key={`scl-${p.number}`} value={p.number}>
                  {p.name} ({p.number})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Address (Hex)</label>
            <input
              type="text"
              value={`0x${i2cAddr.toString(16).toUpperCase()}`}
              onChange={(e) => {
                const parsed = parseInt(e.target.value, 16);
                if (!isNaN(parsed)) updateNodeData(id, { i2cAddr: parsed });
              }}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text font-mono"
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-apple-muted block mb-1">Poll Rate (ms)</label>
            <input
              type="number"
              min={10}
              step={50}
              value={nodeData.pollIntervalMs ?? 1000}
              onChange={(e) => updateNodeData(id, { pollIntervalMs: Math.max(10, Number(e.target.value)) })}
              className="w-full bg-apple-surface border border-apple-border rounded-lg px-2 py-1 text-xs text-apple-text"
            />
          </div>
        </div>
      </div>
    </BaseNode>
  );
};
