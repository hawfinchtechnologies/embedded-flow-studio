import React, { useState, useMemo, useEffect, useRef } from "react";
import { useTelemetryStore } from "../../store/useTelemetryStore";
import { Play, Pause, Trash2, Download, Eye, EyeOff, Activity } from "lucide-react";

export const TelemetryDashboard: React.FC = () => {
  const {
    points,
    channels,
    isPaused,
    windowSeconds,
    sampleCount,
    toggleChannel,
    setWindowSeconds,
    togglePause,
    clearData,
    exportCsv,
  } = useTelemetryStore();

  const [hoverX, setHoverX] = useState<number | null>(null);
  const [size, setSize] = useState({ width: 900, height: 180 });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextW = Math.max(240, Math.floor(entry.contentRect.width));
      const nextH = Math.max(100, Math.floor(entry.contentRect.height));
      setSize((prev) => (prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH }));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const now = Date.now();
  const startTime = now - windowSeconds * 1000;

  const visiblePoints = useMemo(
    () => points.filter((p) => p.timestamp >= startTime),
    [points, startTime]
  );

  const { yMin, yMax } = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const p of visiblePoints) {
      if (channels[p.key]?.visible) {
        if (p.value < min) min = p.value;
        if (p.value > max) max = p.value;
      }
    }
    if (min === Infinity) return { yMin: 0, yMax: 100 };
    if (min === max) return { yMin: min - 1, yMax: max + 1 };
    const pad = (max - min) * 0.1;
    return { yMin: min - pad, yMax: max + pad };
  }, [visiblePoints, channels]);

  const W = size.width;
  const H = size.height;
  const pad = { top: 14, right: 20, bottom: 26, left: 52 };
  const plotW = Math.max(10, W - pad.left - pad.right);
  const plotH = Math.max(10, H - pad.top - pad.bottom);

  const toX = (ts: number) =>
    pad.left + Math.max(0, Math.min(plotW, ((ts - startTime) / (windowSeconds * 1000)) * plotW));
  const toY = (v: number) =>
    pad.top + plotH - ((v - yMin) / (yMax - yMin)) * plotH;

  const channelPaths = useMemo(() => {
    const paths: Record<string, string> = {};
    const grouped: Record<string, { x: number; y: number }[]> = {};

    for (const p of visiblePoints) {
      if (!channels[p.key]?.visible) continue;
      if (!grouped[p.key]) grouped[p.key] = [];
      grouped[p.key].push({ x: toX(p.timestamp), y: toY(p.value) });
    }

    for (const [k, pts] of Object.entries(grouped)) {
      if (pts.length > 0) {
        paths[k] = pts
          .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
          .join(" ");
      }
    }
    return paths;
  }, [visiblePoints, channels, startTime, windowSeconds, yMin, yMax, plotW, plotH]);

  const hoverData = useMemo(() => {
    if (hoverX === null) return null;
    const targetTs = startTime + ((hoverX - pad.left) / plotW) * (windowSeconds * 1000);
    const closest: Record<string, number> = {};

    for (const [k, meta] of Object.entries(channels)) {
      if (!meta.visible) continue;
      let bestDist = Infinity;
      let bestVal: number | null = null;
      for (const p of visiblePoints) {
        if (p.key === k) {
          const dist = Math.abs(p.timestamp - targetTs);
          if (dist < bestDist) {
            bestDist = dist;
            bestVal = p.value;
          }
        }
      }
      if (bestVal !== null) closest[k] = bestVal;
    }
    return { time: new Date(targetTs).toLocaleTimeString(), values: closest };
  }, [hoverX, startTime, windowSeconds, channels, visiblePoints, plotW]);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (x >= pad.left && x <= W - pad.right) {
      setHoverX(x);
    } else {
      setHoverX(null);
    }
  };

  return (
    <div className="flex flex-col h-full bg-apple-surface text-apple-text select-none overflow-hidden">
      {/* Unified h-9 Header Toolbar */}
      <div className="h-9 flex items-center justify-between gap-2 px-3 border-b border-apple-border bg-apple-elevated/60 text-xs shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Activity size={13} className="text-apple-purple shrink-0" />
          <span className="font-semibold text-apple-text text-[11px] whitespace-nowrap">
            Telemetry Dashboard
          </span>
          <div className="flex items-center gap-1.5 text-[11px] text-apple-muted whitespace-nowrap">
            <span
              className={`w-2 h-2 rounded-full ${
                isPaused ? "bg-apple-amber" : "bg-apple-green animate-pulse"
              }`}
            />
            <span>{isPaused ? "Paused" : "Live"}</span>
          </div>
          <span className="text-apple-border">|</span>
          <span className="text-[11px] font-mono text-apple-muted whitespace-nowrap">
            {sampleCount} samples
          </span>
        </div>

        <div className="flex items-center gap-1 bg-apple-bg border border-apple-border rounded-lg p-0.5 shrink-0">
          {([60, 300, 1800] as const).map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setWindowSeconds(sec)}
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                windowSeconds === sec
                  ? "bg-apple-blue text-white"
                  : "text-apple-muted hover:text-apple-text"
              }`}
            >
              {sec === 60 ? "1m" : `${sec / 60}m`}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={togglePause}
            className="studio-btn-secondary h-6 px-2 text-[11px]"
            title={isPaused ? "Resume Stream" : "Pause Stream"}
          >
            {isPaused ? (
              <Play size={11} className="text-apple-green" />
            ) : (
              <Pause size={11} className="text-apple-amber" />
            )}
            <span>{isPaused ? "Resume" : "Pause"}</span>
          </button>
          <button
            type="button"
            onClick={clearData}
            className="studio-btn-secondary h-6 px-2 text-[11px] hover:text-apple-red"
            title="Clear Buffer"
          >
            <Trash2 size={11} />
            <span>Clear</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={points.length === 0}
            className="studio-btn-primary h-6 px-2 text-[11px]"
            title="Export CSV"
          >
            <Download size={11} />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Channel Toggles Bar */}
      {Object.keys(channels).length > 0 && (
        <div className="flex items-center gap-2 px-3 py-1 bg-apple-card border-b border-apple-border overflow-x-auto text-xs shrink-0">
          <span className="text-[10px] text-apple-muted uppercase tracking-wider font-semibold whitespace-nowrap">
            Channels:
          </span>
          {Object.entries(channels).map(([k, meta]) => (
            <button
              key={k}
              type="button"
              onClick={() => toggleChannel(k)}
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] transition-colors whitespace-nowrap shrink-0 ${
                meta.visible
                  ? "bg-apple-surface border-apple-borderStrong text-apple-text"
                  : "bg-apple-bg border-apple-border text-apple-muted line-through opacity-60"
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: meta.color }} />
              <span>{k}</span>
              {meta.visible ? <Eye size={10} className="text-apple-muted" /> : <EyeOff size={10} />}
            </button>
          ))}
        </div>
      )}

      {/* Responsive Chart Container */}
      <div ref={containerRef} className="relative flex-1 min-h-0 w-full bg-apple-bg/50 overflow-hidden">
        {visiblePoints.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-apple-muted text-xs px-4">
            <p className="font-semibold text-apple-text mb-1">Awaiting Serial Telemetry Stream</p>
            <p>
              Emit JSON lines over serial:{" "}
              <code className="px-1.5 py-0.5 rounded bg-apple-card border border-apple-border text-apple-text font-mono text-[11px]">
                {'{"temp": 24.5, "pressure": 1013}'}
              </code>
            </p>
          </div>
        ) : (
          <svg
            ref={svgRef}
            width={W}
            height={H}
            viewBox={`0 0 ${W} ${H}`}
            className="block w-full h-full"
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoverX(null)}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((pct) => {
              const y = pad.top + plotH * pct;
              const val = yMax - pct * (yMax - yMin);
              return (
                <g key={pct}>
                  <line
                    x1={pad.left}
                    y1={y}
                    x2={W - pad.right}
                    y2={y}
                    stroke="var(--apple-border)"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={pad.left - 8}
                    y={y + 3}
                    fill="rgb(var(--apple-muted))"
                    fontSize="10"
                    textAnchor="end"
                    fontFamily="monospace"
                  >
                    {val.toFixed(1)}
                  </text>
                </g>
              );
            })}

            {[0, 0.25, 0.5, 0.75, 1].map((pct) => {
              const x = pad.left + plotW * pct;
              const t = startTime + windowSeconds * 1000 * pct;
              return (
                <text
                  key={pct}
                  x={x}
                  y={H - 8}
                  fill="rgb(var(--apple-muted))"
                  fontSize="10"
                  textAnchor="middle"
                  fontFamily="monospace"
                >
                  {new Date(t).toLocaleTimeString()}
                </text>
              );
            })}

            {Object.entries(channelPaths).map(([k, d]) => (
              <path
                key={k}
                d={d}
                fill="none"
                stroke={channels[k].color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

            {hoverX !== null && (
              <line
                x1={hoverX}
                y1={pad.top}
                x2={hoverX}
                y2={H - pad.bottom}
                stroke="rgb(var(--apple-muted))"
                strokeWidth={1}
                strokeDasharray="4 2"
              />
            )}
          </svg>
        )}

        {hoverData && hoverX !== null && (
          <div
            className="absolute top-3 pointer-events-none bg-apple-surface/95 border border-apple-borderStrong rounded-lg shadow-apple px-2.5 py-1.5 text-[11px] z-20 min-w-[140px]"
            style={{
              left: Math.max(pad.left, Math.min(hoverX + 14, Math.max(pad.left, W - 180))),
            }}
          >
            <div className="font-semibold text-apple-muted mb-1 border-b border-apple-border pb-0.5 font-mono">
              {hoverData.time}
            </div>
            {Object.entries(hoverData.values).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-apple-text">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: channels[k]?.color }} />
                  {k}
                </span>
                <span className="font-mono font-semibold text-apple-text">{v.toFixed(2)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
