import React from "react";
import { Handle, type HandleProps } from "@xyflow/react";
import type { PortDataType } from "../../types/graph";

export interface TypedHandleProps extends Omit<HandleProps, "type"> {
  type: "source" | "target";
  dataType: PortDataType;
  label?: string;
}

export const PORT_DATA_COLORS: Record<PortDataType, { bg: string; border: string; label: string }> = {
  digital: {
    bg: "bg-apple-blue",
    border: "border-apple-blue",
    label: "Digital (0/1, bool)",
  },
  analog: {
    bg: "bg-apple-amber",
    border: "border-apple-amber",
    label: "Analog / Numeric (float)",
  },
  string: {
    bg: "bg-apple-green",
    border: "border-apple-green",
    label: "String / Payload (text)",
  },
  trigger: {
    bg: "bg-apple-purple",
    border: "border-apple-purple",
    label: "Trigger (event pulse)",
  },
};

export const TypedHandle: React.FC<TypedHandleProps> = ({
  type,
  position,
  id,
  dataType,
  label,
  className = "",
  style,
  ...props
}) => {
  const config = PORT_DATA_COLORS[dataType] || PORT_DATA_COLORS.digital;
  const tooltip = `${label || id} [${config.label}]`;

  return (
    <Handle
      type={type}
      position={position}
      id={id}
      title={tooltip}
      className={`!w-3 !h-3 rounded-full !border-2 !border-apple-surface ${config.bg} transition-transform duration-150 hover:scale-125 hover:ring-2 hover:ring-apple-blue/40 ${className}`}
      style={{ ...style }}
      {...props}
    />
  );
};
