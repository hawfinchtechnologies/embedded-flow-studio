export interface LogEntry {
  id: string;
  timestamp: string;
  level: "TRACE" | "DEBUG" | "INFO" | "WARN" | "ERROR";
  target: string;
  message: string;
}

export type LogFilterLevel = "ALL" | "ERROR" | "WARN" | "INFO" | "DEBUG";
