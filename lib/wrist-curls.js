// Cable load is the total across both arms; the machine runs to 260 lb in 1 lb steps.
export const WRIST_CURL = {
  name: "Bench-Supported Cable Wrist Curls",
  equipment: "cable",
  sets: 2,
  reps: "15–25",
  workRepRanges: [[15, 25], [15, 25]],
  defaultWork: [10, 10],
  defaultWorkReps: [15, 15],
  noWarmup: true,
  rest: 60,
  targetRir: [1, 2],
  fixedPrescription: true,
  preserveSetCount: true,

  notes: "Low pulley. Palms up, forearms supported on the bench, hands just beyond the edge. Curl only your wrists and keep your grip. Leave 1–2 reps available",
};

export const STANDING_WRIST_CURL = {
  ...WRIST_CURL,
  name: "Behind-the-Back Cable Wrist Curls",
  reps: "12–20",
  workRepRanges: [[12, 20], [12, 20]],
  defaultWorkReps: [12, 12],
  notes: "Stand facing away from the low pulleys with the straight bar behind your hips. Keep your arms still and curl at the wrists.",
};
