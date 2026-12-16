import { buildStoredWorkoutRecap, latestCompletedWorkout, recapDate, recapDuration } from "../../lib/legacy/workout-recap.js";
import { workoutDisplayName } from "../../lib/legacy/shared.js";

export function renderSessionList(history, active, today, escape) {
  const sessions = history.filter(s => s.date && !active.some(a => a.id === s.id) && latestCompletedWorkout([s], active, today))
    .sort((a,b) => b.date.localeCompare(a.date) || String(b.started_at).localeCompare(String(a.started_at)));
  return sessions.map(session => {
    const recap = buildStoredWorkoutRecap(session);
    const duration = session.duration_sec > 0 ? recapDuration(session.duration_sec) : "";
    return `<details class="journal-entry">
      <summary><time>${escape(recapDate(session.date))}</time><strong>${escape(workoutDisplayName(session.workout_name))}</strong><span>${duration}</span></summary>
      ${recap.exercises.map(ex => `<div><span>${escape(ex.name)}</span><b>${ex.groups.map(g => `${escape(g.load)} × ${g.reps.join("·")}`).join("<br>") || "Warm-up only"}</b></div>`).join("")}
    </details>`;
  }).join("") || '<p class="home-note">No completed workouts yet.</p>';
}
