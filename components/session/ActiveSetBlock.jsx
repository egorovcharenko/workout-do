"use client";
import { parseRepTargetRange } from "@/lib/legacy/shared";
import { GripSelector, BandsGrid } from "./Stepper";
import { StageSelector } from "./StageSelector";
import { RepStrip } from "./RepStrip";
import { BarbellVisualizer } from "./BarbellVisualizer";
import { CableWeightPicker } from "./CableWeightPicker";
import { EquipmentWeightSelector } from "./WeightSelection";
import { BeltPlateVisualizer } from "./BeltPlateVisualizer";
import { LoadProgression } from "./LoadProgression";
import { RirSelector } from "./RirSelector";

// ─── file: workout-session-activeset.js ───

// BarbellVisualizer component has been extracted to its own file: /workout-session-barbell-visualizer.js

export function EquipmentControls({ exercise, set, totalWork, onPickWeight, onPickBodyweight, onPickGrip, onToggleBand, onClearBands }) {
  const isBW = exercise.mode === "bodyweight";
  const isCable = exercise.equipment === "cable";
  const bands = set.bands || [];
  const lastBands = set.lastBands || [];
  const baseW = isBW ? (set.bodyweight || 0) : set.weight;
  const lastBaseW = isBW ? (set.lastBodyweight || 0) : (set.lastWeight || 0);

  const stages = exercise.stages || null;
  const weightVisualKind = isBW
    ? "bodyweight"
    : exercise.equipment === "dumbbell"
      ? "dumbbell"
      : null;

  return <>
      {exercise.name !== "Pull-Ups" && exercise.grips && (
        <GripSelector
          grips={exercise.grips}
          selected={set.grip}
          last={set.lastGrip}
          attempts={exercise.stageAttempts || exercise.sets.filter((candidate) => candidate.kind === "work").map((candidate) => ({ stageId: candidate.lastGrip, reps: candidate.lastReps }))}
          requiredSets={totalWork}
          onPick={onPickGrip}
        />
      )}

      {stages && (
        <StageSelector
          stages={stages}
          selected={set.grip}
          last={set.lastGrip}
          onPick={onPickGrip}
        />
      )}

      {!exercise.isBandsOnly && !stages && !exercise.repsOnly && !isCable && !exercise.isBarbell && (
        <EquipmentWeightSelector
          value={baseW}
          last={lastBaseW || null}
          onPick={isBW ? onPickBodyweight : onPickWeight}
          kind={weightVisualKind}
          compact
        />
      )}

      {exercise.beltLoad && (
        <BeltPlateVisualizer
          weight={set.weight || 0}
          last={set.lastWeight ?? null}
          onWeightChange={onPickWeight}
          compact
        />
      )}

      {!exercise.isBandsOnly && !stages && !exercise.repsOnly && isCable && (
        <CableWeightPicker
          exerciseName={exercise.name}
          value={baseW || 0}
          last={lastBaseW || null}
          onPick={onPickWeight}
          compact
        />
      )}

      {!isBW && exercise.isBarbell && (
        <BarbellVisualizer
          sets={exercise.sets}
          setIndex={exercise.sets.indexOf(set)}
          weight={baseW || 45}
          onWeightChange={onPickWeight}
          compact
        />
      )}

      {(exercise.isBandsOnly || exercise.bandAddon || (exercise.assist && exercise.equipment === "band")) && (
        <BandsGrid
          bands={bands}
          lastBands={lastBands}
          onToggle={onToggleBand}
          onClear={onClearBands}
          isAssist={exercise.assist}
        />
      )}

  </>;
}

function ActiveSetBlock(props) {
  const { exercise, set, onApplyLoadProgression, onLogReps, onPickRir } = props;
  const guidance = set.repGuidance;
  const previous = guidance?.previous;
  const range = guidance ? guidance.range : set.targetRepRange || parseRepTargetRange(exercise.repRange, set.kind === "work" ? set.setNumber - 1 : null);
  const lastReps = guidance ? previous?.reps : set.lastReps;
  return (
    <div className={`active-set-block${exercise.isBarbell ? " active-set-barbell" : ""}`} style={{
      borderRadius: 12,
      background: "linear-gradient(180deg, rgba(59,130,246,0.08), rgba(17,24,39,0.55))",
      boxShadow: "0 0 0 1px rgba(96,165,250,0.35), 0 8px 24px -8px rgba(59,130,246,0.4)",
      padding: "12px 12px 14px",
      marginTop: 12, marginBottom: 6,
    }}>
      <EquipmentControls {...props} />
      <div className="rep-entry-dock">
        <LoadProgression offer={guidance?.loadProgression} onApply={onApplyLoadProgression} />
        {guidance && <div className="rep-guidance">
          <span title={previous ? `${previous.date} · ${previous.workout} · ${previous.label}` : 'No previous logged set'}>
            <i className="rep-last-dot" />Last <strong>{previous ? previous.comparable ? previous.reps : previous.label : '—'}</strong>
          </span>
          {guidance.rangeLabel && <span>Target <strong>{guidance.rangeLabel}</strong></span>}
          {guidance.rirLabel && <span className="rep-suggested-label" title={`Finish with ${guidance.rirLabel} clean reps still available.`}>Target <strong>{guidance.rirLabel} RIR</strong></span>}
          {guidance.suggested != null && <span className="rep-suggested-label">Suggested <strong>{guidance.suggested}</strong></span>}
        </div>}
        <RepStrip
          min={1} max={Math.max(20, lastReps || 0, guidance?.suggested || 0)}
          range={range}
          last={lastReps}
          suggested={guidance?.suggested}
          logged={set.reps}
          onLog={onLogReps}
        />
        {/* RIR only makes sense once the reps are in — before that this block
            and the previous-set selector in ExerciseCard both showed at once. */}
        {set.reps != null && <RirSelector value={set.rir} onPick={onPickRir} />}
      </div>


    </div>
  );
}

export { ActiveSetBlock };
