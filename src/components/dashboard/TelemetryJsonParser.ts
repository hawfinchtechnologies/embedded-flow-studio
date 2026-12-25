export interface TelemetryPoint {
  timestamp: number;
  key: string;
  value: number;
}

export class TelemetryJsonParser {
  private buffer = "";

  public parseChunk(chunk: string): TelemetryPoint[] {
    this.buffer += chunk;
    const lines = this.buffer.split(/\r?\n/);
    this.buffer = lines.pop() || "";

    const points: TelemetryPoint[] = [];
    const now = Date.now();

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const startIdx = trimmed.indexOf("{");
      const endIdx = trimmed.lastIndexOf("}");
      if (startIdx !== -1 && endIdx > startIdx) {
        const jsonCandidate = trimmed.slice(startIdx, endIdx + 1);
        try {
          const parsed = JSON.parse(jsonCandidate);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            for (const [key, val] of Object.entries(parsed)) {
              if (typeof val === "number" && !Number.isNaN(val)) {
                points.push({ timestamp: now, key, value: val });
              }
            }
          }
        } catch {
          // Ignore non-json substrings
        }
      }
    }

    return points;
  }

  public reset(): void {
    this.buffer = "";
  }
}
