function renderEffort(rir) {
  if (!rir.rated) return `<p class="insights-note">No reps-in-reserve logged in the last 4 weeks.</p>`;
  const parts = [['0', 'Failure'], ['1-2', '1–2 left'], ['3-4', '3–4 left'], ['5+', '5+ left']];
  return `<div class="insights-effort" aria-label="Effort of rated sets">
    <div class="insights-effort-bar" aria-hidden="true">${parts.map(([key]) => rir.counts[key]
      ? `<span class="insights-rir-${key.replace('+', 'plus')}" style="flex:${rir.counts[key]}"></span>` : '').join('')}</div>
    <div class="insights-legend">${parts.map(([key, label]) => `<span><i class="insights-rir-${key.replace('+', 'plus')}"></i>${label} ${Math.round(rir.counts[key] / rir.rated * 100)}%</span>`).join('')}</div>
    <p class="insights-note">${rir.rated} of ${rir.total} working sets rated</p>
  </div>`;
}

function renderRhythm(rhythm) {
  const max = Math.max(1, ...rhythm.weeks);
  return `<div class="insights-rhythm">
    <div class="insights-weeks" aria-label="Workouts per week, last 8 weeks: ${rhythm.weeks.join(', ')}">${rhythm.weeks.map((count, i) =>
      `<span title="${count} workout${count === 1 ? '' : 's'}${i === 7 ? ' (this week)' : ''}"><i style="height:${Math.max(4, count / max * 100)}%"></i><b>${count}</b></span>`).join('')}</div>
    <p class="insights-note">Last 4 weeks ${rhythm.recent}/week · before ${rhythm.prior}/week</p>
  </div>`;
}

export function renderInsights(insights) {
  if (!insights) return '';
  return `<section class="insights" aria-label="Training insights">
    <div class="insights-pair">
      <div><h2 class="progress-group-title">Effort <span class="insights-sub">last 4 weeks</span></h2>${renderEffort(insights.rir)}</div>
      <div><h2 class="progress-group-title">Rhythm <span class="insights-sub">workouts / week</span></h2>${renderRhythm(insights.rhythm)}</div>
    </div>
  </section>`;
}
