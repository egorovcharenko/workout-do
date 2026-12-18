import { buildVolumeTrends } from "../../lib/exercise-volume.js";
import { renderVolumeMetric, renderVolumeSparkline } from "../../lib/volume-sparkline.js";
import { workoutDisplayName } from "../../lib/legacy/shared.js";
import { buildRecap1rmTrends, limitTrendsToRecentMonths, renderRecap1rm, renderRecapMonthlyChanges, recapTimeDomain, renderRecapTrendMetrics, renderRecapTimeHeader } from "../../lib/legacy/recap-1rm.js";
import { buildStoredWorkoutRecap, latestCompletedWorkout, recapDate, recapDuration } from '../../lib/legacy/workout-recap.js';
import { localDate } from '../../lib/legacy/shared.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

export function renderLatestWorkoutRecap(history, activeSessions = [], today = localDate(), options = {}) {
  const session = latestCompletedWorkout(history, activeSessions, today);
  if (!session) return '';
  const recap = buildStoredWorkoutRecap(session);
  const trends = limitTrendsToRecentMonths(buildRecap1rmTrends(history.filter(item => !activeSessions.some(active => active.id === item.id)), session, options));
  const volumes = limitTrendsToRecentMonths(buildVolumeTrends(history.filter(item => !activeSessions.some(active => active.id === item.id)), session, options));
  const timeDomain = recapTimeDomain({ ...trends, ...Object.fromEntries(Object.entries(volumes).map(([name, points]) => [`volume:${name}`, points])) });
  const rows = recap.exercises.map(({ name, groups, warmupSets }) => {
    const strength = trends[name];
    const volume = volumes[name];
    const sets = groups.map(group => `<div class="result-set">
      <b>${escapeHtml(group.load)}</b> <span>×</span> <strong>${group.reps.join('·')}</strong>
    </div>`).join('');
    const monthly = renderRecapMonthlyChanges(strength, timeDomain);
    return `<li class="latest-lift">
      <div class="workout-recap-details">
        <h3>${escapeHtml(name)}</h3>
        <div class="logged-groups">${sets || `<small>${warmupSets} warm-up ${warmupSets === 1 ? 'set' : 'sets'} only</small>`}</div>
      </div>
      ${strength?.length ? `<div class="latest-series">
        ${renderRecapTrendMetrics(strength)}
        <div class="workout-recap-trend">${renderRecap1rm(strength, timeDomain)}</div>
      </div>` : ''}
      ${monthly ? `<div class="latest-series"><span class="latest-change">1RM change (lb)</span>${monthly}</div>` : ''}
      ${volume?.length ? `<div class="latest-series">
        ${renderVolumeMetric(volume)}
        <div class="workout-recap-trend">${renderVolumeSparkline(volume, timeDomain)}</div>
      </div>` : ''}
    </li>`;
  }).join('');
  return `<article class="session-report latest-report" aria-label="Latest workout recap">
    <header>
      <div class="report-label">Latest workout <time datetime="${escapeHtml(session.date)}">${escapeHtml(recapDate(session.date))}</time></div>
      <h2>${escapeHtml(workoutDisplayName(session.workout_name))}</h2>
      <dl>
        <div><dt>Time</dt><dd>${session.duration_sec > 0 ? escapeHtml(recapDuration(session.duration_sec)) : '—'}</dd></div>
        <div><dt>Working sets</dt><dd>${recap.workingSets}</dd></div>
        <div><dt>Reps</dt><dd>${recap.reps}</dd></div>
        <div><dt>Warm-ups</dt><dd>${recap.warmupSets}</dd></div>
      </dl>
    </header>
    ${timeDomain ? `<div class="latest-series latest-axis">
      <span>Workout trends</span>
      ${renderRecapTimeHeader(timeDomain)}
    </div>` : ''}
    <ol>${rows}</ol>
  </article>`;
}
