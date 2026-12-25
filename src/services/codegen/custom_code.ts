import type { FlowNode } from "../../types/graph";
import { DEFAULT_CUSTOM_CODE_SNIPPET } from "../../store/flowDefaults";

export function getCustomTransformFuncName(nodeId: string): string {
  return `custom_transform_${nodeId.replace(/[^a-zA-Z0-9_]/g, "_")}`;
}

export interface CodeValidationResult {
  isValid: boolean;
  error?: string;
}

/**
 * Validates C++ snippet syntax with comment & string aware bracket/brace checking
 * and guards against dangerous directives/calls.
 */
export function validateCodeSnippet(code: string): CodeValidationResult {
  if (!code || code.trim().length === 0) {
    return { isValid: false, error: "Snippet cannot be empty" };
  }

  // Forbidden directives and dangerous calls
  if (/#\s*include\b/i.test(code)) {
    return { isValid: false, error: "Directives like '#include' are forbidden" };
  }
  if (/#\s*define\b/i.test(code)) {
    return { isValid: false, error: "Directives like '#define' are forbidden" };
  }
  if (/#\s*pragma\b/i.test(code)) {
    return { isValid: false, error: "Directives like '#pragma' are forbidden" };
  }
  if (/\bsystem\s*\(/i.test(code)) {
    return { isValid: false, error: "Calls to 'system()' are forbidden" };
  }
  if (/\bfork\s*\(/i.test(code)) {
    return { isValid: false, error: "Calls to 'fork()' are forbidden" };
  }

  if (!/\breturn\b/.test(code)) {
    return { isValid: false, error: "Missing 'return' statement in snippet" };
  }

  let braces = 0;
  let parens = 0;
  let brackets = 0;
  let inString = false;
  let stringChar = "";
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const nextCh = i + 1 < code.length ? code[i + 1] : "";

    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && nextCh === "/") {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inString) {
      if (ch === "\\") {
        i++;
      } else if (ch === stringChar) {
        inString = false;
      }
      continue;
    }

    if (ch === "/" && nextCh === "/") {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === "/" && nextCh === "*") {
      inBlockComment = true;
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inString = true;
      stringChar = ch;
      continue;
    }

    if (ch === "{") braces++;
    else if (ch === "}") {
      braces--;
      if (braces < 0) return { isValid: false, error: "Extra closing brace '}' found" };
    } else if (ch === "(") parens++;
    else if (ch === ")") {
      parens--;
      if (parens < 0) return { isValid: false, error: "Extra closing parenthesis ')' found" };
    } else if (ch === "[") brackets++;
    else if (ch === "]") {
      brackets--;
      if (brackets < 0) return { isValid: false, error: "Extra closing bracket ']' found" };
    }
  }

  if (inBlockComment) return { isValid: false, error: "Unterminated block comment '/*'" };
  if (inString) return { isValid: false, error: "Unterminated string literal" };
  if (braces !== 0) return { isValid: false, error: "Unbalanced braces '{ }'" };
  if (parens !== 0) return { isValid: false, error: "Unbalanced parentheses '( )'" };
  if (brackets !== 0) return { isValid: false, error: "Unbalanced brackets '[ ]'" };

  return { isValid: true };
}

export function generateCustomCodeSection(customNodes: FlowNode[]): {
  functions: string[];
} {
  if (customNodes.length === 0) {
    return { functions: [] };
  }

  const functions: string[] = [
    "// --- User Defined Custom Transformation Snippets ---",
  ];

  for (const node of customNodes) {
    const fnName = getCustomTransformFuncName(node.id);
    const rawType = node.data.returnType ?? "float";
    const cppType = rawType === "string" ? "String" : rawType;
    const rawSnippet = node.data.codeSnippet || DEFAULT_CUSTOM_CODE_SNIPPET;
    const validation = validateCodeSnippet(rawSnippet);

    const safeDefaultReturn =
      rawType === "bool"
        ? "return false;"
        : rawType === "string"
        ? 'return "";'
        : rawType === "int"
        ? "return 0;"
        : "return 0.0f;";

    functions.push(
      `// Transform: ${node.data.label || node.id}`,
      `${cppType} ${fnName}(const char* payload, float in_val) {`,
      `  (void)payload;`,
      `  (void)in_val;`
    );

    if (!validation.isValid) {
      // Neutralize invalid code snippet to prevent syntax breakout from function scope
      const sanitizedSnippet = rawSnippet.replace(/\*\//g, "* /");
      functions.push(
        `  // WARNING: Custom code failed structural validation: ${validation.error}`,
        `  // The snippet has been neutralized below to preserve compilation integrity:`,
        `  /*`,
        ...sanitizedSnippet.split("\n").map((line) => `   * ${line}`),
        `   */`,
        `  ${safeDefaultReturn}`,
        `}`,
        ""
      );
    } else {
      const snippet = rawSnippet
        .split("\n")
        .map((line) => `  ${line}`)
        .join("\n");
      functions.push(snippet, "}", "");
    }
  }

  return { functions };
}
