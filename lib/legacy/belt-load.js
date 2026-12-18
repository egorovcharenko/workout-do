import { baseExerciseName } from "../exercise-aliases.js";
const BELT_LOAD_EXERCISES = new Set(["Pull-Ups", "Dips"]);
const LAST_BELT_LOAD_SET_NUMBER = "last-belt-load";

function isBeltLoadExercise(exerciseName) {
  return BELT_LOAD_EXERCISES.has(baseExerciseName(exerciseName));
}

// Held plates use the same added-load controls and history as a belt,
// but do not contribute the athlete's full bodyweight to crunch volume.
export function isPlateLoadExercise(name) {
  return baseExerciseName(name) === "Decline Abs Crunches";
}

export function supportsAddedLoad(name) {
  return isBeltLoadExercise(name) || isPlateLoadExercise(name);
}

function isStoredBeltLoad(set) {
  return set?.load_type === "belt" || set?.load_type === "plate";
}

function storedBeltLoad(set) {
  return isStoredBeltLoad(set) ? Math.max(0, Number(set?.weight_lb) || 0) : 0;
}

function currentBeltLoad(set) {
  return Math.max(0, Number(set?.weight) || 0);
}

function lastBeltLoadHistoryKey(exerciseName) {
  return `${exerciseName}|working|${LAST_BELT_LOAD_SET_NUMBER}`;
}

function lastBeltLoadFromHistory(exerciseName, history) {
  const row = history?.[lastBeltLoadHistoryKey(exerciseName)];
  return row ? storedBeltLoad(row) : null;
}

export {
  currentBeltLoad,
  isBeltLoadExercise,
  isStoredBeltLoad,
  lastBeltLoadFromHistory,
  lastBeltLoadHistoryKey,
  storedBeltLoad,
};
