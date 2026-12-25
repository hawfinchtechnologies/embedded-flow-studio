import React from "react";
import { Play, Pause, SkipForward, RotateCcw, Zap, X, Activity } from "lucide-react";
import { useSimulationStore } from "../../store/useSimulationStore";
import type { SimSpeed } from "../../types/simulation";

export const SimulationController: React.FC = () => {
  const {
    isSimulating,
    isPaused,
    simSpeed,
    tickCount,
    startSimulation,
    stopSimulation,
    togglePause,
    setSimSpeed,
    stepTick,
    resetSimulation,
  } = useSimulationStore();

  if (!isSimulating) {
    return (
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20">
        <button
          type="button"
          onClick={startSimulation}
          className="inline-flex items-center gap-2 h-8 px-3.5 bg-apple-surface/95 hover:bg-apple-cardHover border border-apple-borderStrong hover:border-apple-green/50 text-apple-text rounded-xl shadow-apple text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Zap size={14} className="text-apple-green shrink-0" />
          <span>Simulate Flow</span>
        </button>
      </div>
    );
  }

  const speeds: SimSpeed[] = [0.5, 1, 2, 5];

  return (
    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20">
      <div className="flex items-center gap-2.5 px-3.5 py-2 bg-apple-surface/95 border border-apple-green/45 rounded-xl shadow-apple text-apple-text">
        <div className="flex items-center gap-2 border-r border-apple-border pr-3">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-apple-green opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-apple-green" />
          </span>
          <span className="text-[11px] font-semibold text-apple-green tracking-wide whitespace-nowrap">
            SIMULATING
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={togglePause}
            title={isPaused ? "Resume simulation" : "Pause simulation"}
            aria-label={isPaused ? "Resume simulation" : "Pause simulation"}
            className="studio-icon-btn"
          >
            {isPaused ? (
              <Play size={13} className="text-apple-green" />
            ) : (
              <Pause size={13} className="text-apple-amber" />
            )}
          </button>

          <button
            type="button"
            onClick={stepTick}
            title="Step 1 tick"
            aria-label="Step 1 tick"
            className="studio-icon-btn"
          >
            <SkipForward size={13} />
          </button>

          <button
            type="button"
            onClick={resetSimulation}
            title="Reset simulation state"
            aria-label="Reset simulation state"
            className="studio-icon-btn"
          >
            <RotateCcw size={13} />
          </button>
        </div>

        <div className="flex items-center gap-0.5 bg-apple-bg p-0.5 rounded-lg border border-apple-border">
          {speeds.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSimSpeed(s)}
              className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-medium transition-colors whitespace-nowrap shrink-0 ${
                simSpeed === s
                  ? "bg-apple-green text-white font-semibold"
                  : "text-apple-muted hover:text-apple-text"
              }`}
            >
              {s}x
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 text-xs font-mono text-apple-text px-2 border-l border-apple-border whitespace-nowrap">
          <Activity size={13} className="text-apple-muted" />
          <span>Tick #{tickCount}</span>
        </div>

        <button
          type="button"
          onClick={stopSimulation}
          title="Exit simulation"
          aria-label="Exit simulation"
          className="studio-icon-btn"
        >
          <X size={13} />
        </button>
      </div>
    </div>
  );
};
