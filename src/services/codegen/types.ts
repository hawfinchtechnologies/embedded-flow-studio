export type CodegenLayout = "modular" | "single";

export type GeneratedFileRole =
  | "entry"
  | "pins"
  | "secrets"
  | "network"
  | "sensors"
  | "protocols"
  | "tasks"
  | "config";

export interface CodegenOptions {
  obfuscateSecrets?: boolean;
  layout?: CodegenLayout;
}

export interface GeneratedFile {
  path: string;
  content: string;
  role: GeneratedFileRole;
  lineCount: number;
}

export interface GeneratedCode {
  filename: string;
  sourceCode: string;
  files: GeneratedFile[];
  layout: CodegenLayout;
  instructions: string;
  isObfuscated: boolean;
}
