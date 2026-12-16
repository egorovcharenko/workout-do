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

export function repOptions(set) {
  const guide = set.repGuidance;
  const center = set.reps ?? guide?.suggested ?? guide?.previous?.reps ?? set.lastReps ?? guide?.range?.[0] ?? 8;
  return Array.from({ length: 5 }, (_, i) => Math.max(1, center - 2) + i);
}

export function sessionHighlights(exercises, trends) {
  const records = Object.entries(trends).filter(([, points]) =>
    points.length > 1 && points.slice(0, -1).every(p => p.value < points.at(-1).value)
  ).map(([name, points]) => name + " · " + points.at(-1).value + " lb");
  const next = [];
  for (const ex of exercises) {
    if (ex.skipped || ex.deload) continue;
    for (const set of ex.sets) {
      const offer = set.repGuidance?.loadProgression;
      if (!offer || offer.setNumbers[0] !== set.setNumber) continue;
      const group = ex.sets.filter(s => s.kind === "work" && offer.setNumbers.includes(s.setNumber));
      if (group.length !== offer.setNumbers.length || !group.every(s => s.completed && !s.userSkipped)) continue;
      const reached = group.every(s => s.reps >= offer.upper && s.rir !== "0");
      const ready = reached && offer.qualifying + 1 >= offer.required;
      next.push(ex.name + " · " + offer.groupLabel + " · " + (ready
        ? "Consider " + offer.weight + " lb × " + offer.reps + " if effort was on target"
        : "Aim for " + offer.upper + " reps at " + offer.fromWeight + " lb"));
    }
  }
  return { records, next };
}
