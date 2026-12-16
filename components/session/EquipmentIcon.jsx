"use client";
import { equipmentKind, setupFor } from "@/lib/home-gym";

const KINDS = {
  cable: { label: "Gym Monster", tag: "MONSTER", color: "#93C5FD", bg: "rgba(59,130,246,0.14)", border: "rgba(96,165,250,0.35)" },
  barbell: { label: "REP rack", tag: "REP RACK", color: "#FCD34D", bg: "rgba(251,191,36,0.12)", border: "rgba(251,191,36,0.35)" },
};

KINDS.bench = { ...KINDS.barbell, label: "REP bench", tag: "REP BENCH" };
KINDS.decline = { ...KINDS.barbell, label: "Decline bench", tag: "DECLINE" };

function EquipmentIcon({ exercise, size = 16, style }) {
  const kind = KINDS[equipmentKind(exercise)];
  if (!kind) return null;
  const setup = setupFor(exercise);
  return (
    <span title={[kind.label, setup].filter(Boolean).join(" · ")} style={{
      display: "inline-block", flexShrink: 0, padding: "2px 6px", borderRadius: 5,
      fontFamily: "var(--suite-font-mono)", fontSize: size >= 18 ? 10 : 9, fontWeight: 800, letterSpacing: 0.6, lineHeight: 1.3,
      color: kind.color, background: kind.bg, border: `1px solid ${kind.border}`, ...style,
    }}>{kind.tag}{size >= 18 && setup ? " · " + setup : ""}</span>
  );
}

export { EquipmentIcon, equipmentKind };
