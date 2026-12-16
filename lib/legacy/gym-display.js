import { platesForExerciseSet } from "./bar-stack.js";

export function barPreview(exercise, index, last) {
  if (!exercise.isBarbell || index < 0) return null;
  const target = platesForExerciseSet(exercise.sets, index);
  if (!last?.exercise.isBarbell) return { target, shared: target.length, label: target.length ? "Per side · " + target.join(" + ") + " lb" : "Empty bar" };
  const from = last.set.barPlates ?? platesForExerciseSet(last.exercise.sets, last.sIdx);
  let shared = 0;
  while (shared < from.length && from[shared] === target[shared]) shared++;
  const remove = from.slice(shared).reverse();
  const add = target.slice(shared);
  const changes = [remove.length && "Remove " + remove.join(" + ") + " lb",
    add.length && "Add " + add.join(" + ") + " lb"].filter(Boolean);
  return { target, shared, label: changes.length ? changes.join(" → ") + " per side" : "Keep the same plates" };
}

export function platePlan(exercise, index, last) {
  return barPreview(exercise, index, last)?.label ?? null;
}

export function defaultReps(set) {
  const guide = set.repGuidance;
  const center = set.reps ?? guide?.suggested ?? guide?.previous?.reps ?? set.lastReps ?? guide?.range?.[0] ?? 8;
  return Math.min(999, Math.max(1, Number(center) || 8));
}

export function repOptions(set, selected = defaultReps(set)) {
  const start = Math.min(995, Math.max(1, selected - 2));
  return Array.from({ length: 5 }, (_, i) => start + i);
}
