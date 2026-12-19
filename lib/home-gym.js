import { baseExerciseName } from "./exercise-aliases.js";
import { currentExerciseName } from "./legacy/exercise-renames.js";
import { findExerciseConfig } from "./legacy/shared.js";

// Stations indicate where to go. Load controls still follow the exercise
// config so a rack pull-up or dip never gets a barbell plate picker.
const stations = new Map([
  ["Bench-Supported Cable Wrist Curls", "cable"],
  ["Lat Pulldown", "barbell"], ["V Bar Lat Pulldown", "barbell"],
  ["Neutral-Grip Lat Pulldown", "barbell"], ["Low Row", "barbell"],
  ["Pull-Ups", "barbell"], ["Dips", "barbell"],
  ["Dragon Flags", "bench"], ["Decline Abs Crunches", "decline"],
]);

const setups = new Map([
  ["Barbell Bench Press", "REP bench"],
  ["Incline Barbell Press", "REP bench · incline"],
  ["Cable Romanian Deadlift", "Floor · long bar"],
  ["Cable Shrugs", "Floor · dual handles"],
  ["Lat Pulldown", "High pulley · long bar"],
  ["V Bar Lat Pulldown", "High pulley · V-bar"],
  ["Neutral-Grip Lat Pulldown", "High pulley · neutral grip"],
  ["Low Row", "Low pulley"],
  ["Chest-Supported Cable Row", "Floor · handles · underhand · incline bench"],
  ["Standing Cable Leg Curl", "Floor · ankle strap · reps per leg"],
  ["Dual-Handle Bulgarian Split Squat", "Floor · handles · bench · reps per leg"],
  ["Bayesian Cable Curl", "Low · handle"],
  ["Cable Hammer Curls", "Low · rope"],
  ["Incline Cable Curls", "Low · handles · incline"],
  ["Behind-the-Back Cable Wrist Curls", "Standing · low · straight bar"],
  ["Bench-Supported Cable Wrist Curls", "Low · bar · REP bench"],
  ["Overhead Tricep Extension", "Low · rope"],
  ["Cable Tricep Pushdowns", "High · rope"],
  ["Cable Chest Fly", "Chest height · handles"],
  ["Single-Arm Cable Lateral Raise", "Low · handle"],
  ["Single-Arm Cable Rear Delt Fly", "High · handle"],
  ["Calf Raises", "Low · handle"],
  ["Cable External Rotations", "Elbow height · handle"],
  ["Cable Face Pulls", "Face height · rope"],
]);

function base(exercise) {
  return currentExerciseName(baseExerciseName(exercise.name));
}

export function equipmentKind(exercise) {
  if (!exercise) return null;
  const name = base(exercise);
  if (stations.has(name)) return stations.get(name);
  const equipment = exercise.equipment || findExerciseConfig(name)?.equipment;
  if (equipment === "cable") return "cable";
  return exercise.isBarbell || equipment === "barbell" ? "barbell" : null;
}

export function setupFor(exercise) {
  return setups.get(base(exercise));
}
