export interface CodegenOptions {
  obfuscateSecrets?: boolean;
}

export interface GeneratedCode {
  filename: string;
  sourceCode: string;
  instructions: string;
  isObfuscated: boolean;
}
