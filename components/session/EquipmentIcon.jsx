"use client";
import { findExerciseConfig } from "@/lib/legacy/shared";

// A text tag for where the exercise happens: the Gym Monster or the rack.
// Free weights, bands and bodyweight get none.
const KINDS = {
  cable: { label: "Gym Monster", tag: "MONSTER", color: "#93C5FD", bg: "rgba(59,130,246,0.14)", border: "rgba(96,165,250,0.35)" },
  barbell: { label: "Rack", tag: "RACK", color: "#FCD34D", bg: "rgba(251,191,36,0.12)", border: "rgba(251,191,36,0.35)" },
};

/** "cable" (Gym Monster), "barbell" (rack) or null. The session's own
 * equipment field is missing on restored and renamed exercises, so the name
 * and the library entry back it up. */
function equipmentKind(exercise) {
  if (!exercise) return null;
  const name = String(exercise.name || "");
  if (/dumbbell|\bDB\b/i.test(name)) return null;
  // The lat pulldown station is part of the rack, not the Gym Monster.
  if (exercise.isBarbell || /barbell|lat pulldown/i.test(name)) return "barbell";
  const equipment = exercise.equipment || findExerciseConfig(name)?.equipment;
  return equipment === "cable" || equipment === "barbell" ? equipment : null;
}

function EquipmentIcon({ exercise, size = 16, style }) {
  const kind = KINDS[equipmentKind(exercise)];
  if (!kind) return null;
  return (
    <span title={kind.label} style={{
      display: "inline-block", flexShrink: 0, padding: "2px 6px", borderRadius: 5,
      fontFamily: "var(--suite-font-mono)", fontSize: size >= 18 ? 10 : 9, fontWeight: 800, letterSpacing: 0.6, lineHeight: 1.3,
      color: kind.color, background: kind.bg, border: `1px solid ${kind.border}`, ...style,
    }}>{kind.tag}</span>
  );
}

export { EquipmentIcon, equipmentKind };
