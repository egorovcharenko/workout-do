"use client";
import { findExerciseConfig } from "@/lib/legacy/shared";

// Where the exercise happens: the Gym Monster (cable) or the rack (barbell).
// Free weights, bands and bodyweight get no icon.
const KINDS = {
  cable: {
    label: "Gym Monster",
    color: "#60A5FA",
    // Two cable columns on a platform, a handle hanging from each.
    paths: ["M5 3v15M19 3v15M3 20h18", "M5 5h3v6M19 5h-3v6", "M6.5 11h3M14.5 11h3"],
  },
  barbell: {
    label: "Rack",
    color: "#FBBF24",
    // Two uprights with a loaded bar resting across them.
    paths: ["M7 3v18M17 3v18M5 21h4M15 21h4", "M2 9h20", "M4 6.5v5M20 6.5v5"],
  },
};

/** "cable" (Gym Monster), "barbell" (rack) or null. The session's own
 * equipment field is missing on restored and renamed exercises, so the name
 * and the library entry back it up. */
function equipmentKind(exercise) {
  if (!exercise) return null;
  const name = String(exercise.name || "");
  if (/dumbbell|\bDB\b/i.test(name)) return null;
  if (exercise.isBarbell || /barbell/i.test(name)) return "barbell";
  const equipment = exercise.equipment || findExerciseConfig(name)?.equipment;
  return equipment === "cable" || equipment === "barbell" ? equipment : null;
}

function EquipmentIcon({ exercise, size = 16, style }) {
  const kind = KINDS[equipmentKind(exercise)];
  if (!kind) return null;
  return (
    <span role="img" aria-label={kind.label} title={kind.label}
      style={{ display: "inline-flex", flexShrink: 0, color: kind.color, ...style }}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {kind.paths.map(d => <path key={d} d={d} />)}
      </svg>
    </span>
  );
}

export { EquipmentIcon, equipmentKind };
