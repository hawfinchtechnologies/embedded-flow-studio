export type AuditActionType =
  | "flash"
  | "save"
  | "health_check"
  | "lock_change"
  | "cli_invoke";

export interface AuditEvent {
  id: string;
  timestamp: string;
  action: AuditActionType;
  actor: string;
  details: Record<string, unknown>;
  signature?: string;
}

export interface AuditVerificationReport {
  isValid: boolean;
  totalEvents: number;
  tamperedCount: number;
  verifiedAt: string;
  diagnostics: string[];
}
