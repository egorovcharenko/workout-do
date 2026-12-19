/**
 * Every cable lift runs on the Gym Monster, and the app speaks the machine's
 * own two weight modes (the Speediance library marks each movement isBarbell
 * or not, and its history reports weights the same way):
 *
 *   BARBELL      one attachment on both cables — a bar, rope or belt. The
 *                number is the total load.
 *   SINGLE SIDE  a handle per cable. The number is what ONE cable carries,
 *                whether one arm works at a time or both arms hold a handle.
 *
 * So a two-handle lift such as the chest fly is entered as 31, the same 31 the
 * machine shows, and counts as 62 lb of load for volume and 1RM.
 *
 * The machine tops out at 130 lb per cable, 260 lb in barbell mode. The 8 lb
 * floor is the same either way.
 *
 * Storage generations, all still read below so history keeps its numbers:
 *   before Nov 18, 2026   per-stack pin values (two-stack lifts doubled)
 *   "sides"               the total load across both arms
 *   "handle"              the machine's number, as described above
 */

const CABLE_WEIGHT_MIN = 8;
const CABLE_SIDE_MAX = 130;
const CABLE_TOTAL_MAX = CABLE_SIDE_MAX * 2;
// The machine takes whole pounds.
const CABLE_WEIGHT_STEP = 1;
const CABLE_SIDES_START_DATE = "2026-11-18";

function roundCableWeight(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

/**
 * Lifts worked one arm or one leg at a time. The names that say so are matched
 * by pattern; the rest are listed because only the setup gives it away.
 */
const ONE_SIDE_PATTERNS = [
  /\bsingle[-\s]?arm\b/i,
  /\bsingle[-\s]?leg\b/i,
  /\bone[-\s]?arm\b/i,
  /\bone[-\s]?leg\b/i,
];
const ONE_SIDE_NAMES = new Set([
  "Standing Cable Leg Curl",
  "Bayesian Cable Curl", // single-arm, facing away from the machine
  "Cable External Rotations", // elbow pinned to the ribs, one arm at a time
  "Calf Raises", // single-leg since Nov 13, 2026
]);

/** 1 when the lift runs one side at a time, 2 when both arms pull. */
function cableSides(exerciseName) {
  const name = String(exerciseName || "").replace(/[-_]+/g, " ");
  if (ONE_SIDE_NAMES.has(String(exerciseName || ""))) return 1;
  return ONE_SIDE_PATTERNS.some((pattern) => pattern.test(name)) ? 1 : 2;
}

function usesBothSides(exerciseName) {
  return cableSides(exerciseName) === 2;
}

/**
 * Both-arm lifts done with a handle on each cable. Everything else that uses
 * both arms holds one bar, rope or belt and runs in barbell mode.
 */
const TWO_HANDLE_NAMES = new Set([
  "Chest-Supported Cable Row",
  "Dual-Handle Bulgarian Split Squat",
  "Cable Chest Fly",
  "Neutral-Grip Lat Pulldown",
  "Low Row",
]);
/**
 * Both-arm lifts whose number has always been one cable's load: the app never
 * doubled them, so they are labelled single side and counted as entered.
 */
const PER_CABLE_NAMES = new Set([
  "Cable Chest Press",
  "Incline Cable Curls",
  "Cable Hammer Curls",
]);

/** How many cables carry the entered weight at once: 2 only for two-handle lifts. */
function cableHandles(exerciseName) {
  return TWO_HANDLE_NAMES.has(String(exerciseName || "")) ? 2 : 1;
}

/** "barbell" when the number is the total, "side" when it is one cable's load. */
function cableMode(exerciseName) {
  const name = String(exerciseName || "");
  return cableHandles(name) === 2 || cableSides(name) === 1 || PER_CABLE_NAMES.has(name) ? "side" : "barbell";
}

/** What the selector may offer for this lift, in the units it stores. */
function cableWeightBounds(exerciseName) {
  return {
    min: CABLE_WEIGHT_MIN,
    max: cableMode(exerciseName) === "barbell" ? CABLE_TOTAL_MAX : CABLE_SIDE_MAX,
  };
}

/** What one cable carries: half a barbell-mode total, or the number itself. */
function cableWeightPerSide(weight, exerciseName) {
  const value = Number(weight) || 0;
  return roundCableWeight(cableMode(exerciseName) === "barbell" ? value / 2 : value);
}

function clampCableWeight(weight, exerciseName) {
  const { min, max } = cableWeightBounds(exerciseName);
  const requested = Math.round(Number(weight) || 0);
  return Math.min(max, Math.max(min, requested));
}

/**
 * Smallest weight the machine can make that is at least `minimum`. Progression
 * offers must land on one of these, or the selector snaps them back down.
 */
function nextCableWeightAtLeast(minimum, exerciseName) {
  const { min, max } = cableWeightBounds(exerciseName);
  const target = Math.ceil((Number(minimum) || 0) - 0.001);
  return Math.min(max, Math.max(min, target));
}

// Cable lifts whose names say neither "cable" nor anything else obvious.
const CABLE_NAME_PATTERNS = [
  /\bcalf\s+raises?\b/i,
  /\blat\s+pulldowns?\b/i,
  /\blow(?:\s+cable)?\s+rows?\b/i,
];

function isCableExercise(exerciseName, equipment) {
  const name = String(exerciseName || "");
  if (String(equipment || "").toLowerCase() === "cable") return true;
  if (TWO_HANDLE_NAMES.has(name) || /\bcable\b/i.test(name)) return true;
  return CABLE_NAME_PATTERNS.some((pattern) => pattern.test(name));
}

// ─── history written under the old per-stack model ───
// Nothing below describes how the app works today. It exists so sets logged
// before Nov 18, 2026 keep the load they were performed at.

const LEGACY_DUAL_STACK_PATTERNS = [
  /\blat\s+pulldowns?\b/i,
  /\blow(?:\s+cable)?\s+rows?\b/i,
  /\bcable\s+low\s+rows?\b/i,
];
const LEGACY_DUAL_STACK_NAMES = new Set(["Cable Chest Fly"]);
/** Lifts that left the two-stack setup before the model itself changed. */
const LEGACY_SINGLE_STACK_SINCE = {
  "Calf Raises": "2026-11-13",
  "Cable Chest Press": "2026-11-15",
};
// The cable selector began storing a per-stack pin value after the July 10
// deployment. Older rows stored the already-combined exercise load.
const CABLE_PER_STACK_STORAGE_START_DATE = "2026-07-11";

function legacyStackMultiplier(exerciseName) {
  if (LEGACY_DUAL_STACK_NAMES.has(exerciseName)) return 2;
  const name = String(exerciseName || "").replace(/[-_]+/g, " ");
  return LEGACY_DUAL_STACK_PATTERNS.some((pattern) => pattern.test(name)) ? 2 : 1;
}

function usesPerStackCableWeight(session) {
  if (session?.cable_weight_mode === "per_stack") return true;
  if (session?.cable_weight_mode === "total") return false;
  return String(session?.date || "") >= CABLE_PER_STACK_STORAGE_START_DATE;
}

/** True once a session's weights are real loads rather than per-stack pins. */
function usesSideCableWeight(session) {
  if (session?.cable_weight_mode === "sides" || session?.cable_weight_mode === "handle") return true;
  return String(session?.date || "") >= CABLE_SIDES_START_DATE;
}

/** How many stacks a set ran on, by the setup in place the day it was logged. */
function legacyStoredStackMultiplier(exerciseName, session) {
  const movedOn = LEGACY_SINGLE_STACK_SINCE[exerciseName];
  if (movedOn && String(session?.date || "") < movedOn) return 2;
  return legacyStackMultiplier(exerciseName);
}

/** The factor between a stored weight and the value the selector shows for it. */
function storedCableMultiplier(exerciseName, session) {
  return usesSideCableWeight(session) ? 1 : legacyStoredStackMultiplier(exerciseName, session);
}

// ─── loads ───

/** True for sessions that store the machine's own number (see the header). */
function usesHandleCableWeight(session) {
  return session?.cable_weight_mode === "handle";
}

/** The load behind a weight entered today: both cables count on a two-handle lift. */
function effectiveExerciseWeight(exerciseName, recordedWeight) {
  return roundCableWeight((Number(recordedWeight) || 0) * cableHandles(exerciseName));
}

/**
 * Convert a persisted set to the load used for history, volume and 1RM math,
 * under the storage model its own session was written with.
 */
function effectiveStoredExerciseWeight(exerciseName, recordedWeight, session) {
  if (usesHandleCableWeight(session)) return effectiveExerciseWeight(exerciseName, recordedWeight);
  const multiplier = usesSideCableWeight(session) || !usesPerStackCableWeight(session)
    ? 1
    : legacyStoredStackMultiplier(exerciseName, session);
  return roundCableWeight((Number(recordedWeight) || 0) * multiplier);
}

/**
 * Convert any storage generation to the number the selector shows today: the
 * machine's number. A 62 lb total chest fly comes back as 31 per handle, an
 * old per-stack lat pulldown of 65 as the 130 lb bar it was.
 */
function storedExerciseInputWeight(exerciseName, recordedWeight, session) {
  return roundCableWeight(effectiveStoredExerciseWeight(exerciseName, recordedWeight, session) / cableHandles(exerciseName));
}

export {
  CABLE_WEIGHT_MIN,
  CABLE_SIDE_MAX,
  CABLE_TOTAL_MAX,
  CABLE_WEIGHT_STEP,
  CABLE_SIDES_START_DATE,
  CABLE_PER_STACK_STORAGE_START_DATE,
  cableSides,
  usesBothSides,
  cableHandles,
  cableMode,
  cableWeightBounds,
  cableWeightPerSide,
  clampCableWeight,
  nextCableWeightAtLeast,
  isCableExercise,
  effectiveExerciseWeight,
  effectiveStoredExerciseWeight,
  storedExerciseInputWeight,
  storedCableMultiplier,
  usesPerStackCableWeight,
  usesSideCableWeight,
  usesHandleCableWeight,
};
