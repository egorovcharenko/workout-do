import { buildVolumeTrends } from "../../lib/exercise-volume.js";
import { TRAINING_BLOCK_ROTATION } from "../../lib/training-block.js";
import { MAIN_WORKOUTS, workoutDisplayName } from "../../lib/legacy/shared.js";
import { buildRecap1rmTrends, limitTrendsToRecentMonths } from "../../lib/legacy/recap-1rm.js";
import { buildStoredWorkoutRecap, latestCompletedWorkout, recapDate, recapDuration } from '../../lib/legacy/workout-recap.js';
import { localDate } from '../../lib/legacy/shared.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

const fmt = value => value.toLocaleString('en-US', { maximumFractionDigits: 2 });
const shortDate = timestamp => new Date(timestamp).toLocaleDateString('en-US', {
  month: 'short', day: 'numeric', timeZone: 'UTC',
});

const DAY_MS = 86400000;

// Use the actual sequence of program workouts, including days when this
// particular lift wasn't trained. An imported workout cannot fill a rest gap.
function rotationLinks(history) {
  const rotation = TRAINING_BLOCK_ROTATION.filter(Boolean);
  const slots = new Map(MAIN_WORKOUTS.map(w => [w.name, rotation.indexOf(w.id)]));
  const days = new Map();
  for (const s of history) {
    if (!slots.has(s.workout_name) || !s.sets?.some(set => set.set_type === 'working'
      && !set.userSkipped && set.completed !== false && Number(set.reps) > 0)) continue;
    const day = Date.parse(s.date) / DAY_MS;
    if (!Number.isFinite(day)) continue;
    if (!days.has(day)) days.set(day, new Set());
    days.get(day).add(slots.get(s.workout_name));
  }

  return (from, to) => {
    const start = Date.parse(from) / DAY_MS, end = Date.parse(to) / DAY_MS;
    const gap = end - start;
    if (gap <= 1) return true;
    if (gap > TRAINING_BLOCK_ROTATION.length) return false;
    // Keep the short-gap rule where the log cannot establish a sequence.
    if (!days.has(start) || !days.has(end)) return gap <= 3;
    for (const first of days.get(start)) {
      let slot = first, last = start, steps = 0;
      for (let day = start + 1; day <= end; day++) {
        if (!days.has(day)) continue;
        const next = (slot + 1) % rotation.length;
        if (!days.get(day).has(next)) break;
        if (day - last > 2) return false;
        slot = next;
        last = day;
        steps++;
      }
      if (last === end) {
        const a = TRAINING_BLOCK_ROTATION.indexOf(rotation[first]);
        const b = TRAINING_BLOCK_ROTATION.indexOf(rotation[slot]);
        const scheduled = b > a ? b - a : TRAINING_BLOCK_ROTATION.length + b - a;
        if (steps <= rotation.length && gap <= scheduled) return true;
      } else if (!steps && gap <= 3 && days.get(end).has(first)) return true;
    }
    return false;
  };
}

// Share calendar positions across lifts, with a separate vertical scale per metric.
function sparkline(points, field, label, unit, tone, domain) {
  const data = points?.filter(p => Number.isFinite(p[field]) && p[field] > 0 && Number.isFinite(Date.parse(p.date)));
  if (!data?.length || !domain) return '';
  const values = data.map(p => p[field]);
  const first = values[0], last = values.at(-1);
  const min = Math.min(...values), max = Math.max(...values);
  const range = Math.max(max - min, max * .1);
  const coords = data.map((point, i) => ({
    x: domain.end === domain.start ? 50 : 100 * (Date.parse(point.date) - domain.start) / (domain.end - domain.start),
    y: 16 - (values[i] - (min + max) / 2) * 24 / range,
  }));
  const path = coords.map(({x, y}, i) => {
    const connect = i > 0 && domain.connect(data[i - 1].date, data[i].date);
    return (connect ? 'L' : 'M') + x.toFixed(3) + ',' + y.toFixed(2);
  }).join(' ');
  const change = Math.round((last / first - 1) * 1000) / 10;
  const direction = change > 0 ? 'gain' : change < 0 ? 'loss' : 'flat';
  const comparison = data.length === 1 ? 'First log' : (change > 0 ? '+' : '') + fmt(change) + '%';
  const basis = data.at(-1).bodyweightLb;
  const description = label + ' across ' + data.length + (data.length === 1 ? ' workout' : ' workouts')
    + ', latest ' + fmt(last) + ' ' + unit + (basis ? ', includes current bodyweight ' + fmt(basis) + ' lb' : '');
  return `<div class="latest-series ${tone}" role="img" aria-label="${escapeHtml(description)}">
    <span class="spark-label">${label} <small>${unit}</small></span>
    <span class="spark-start">${data.length > 1 ? fmt(first) : ''}</span>
    <svg aria-hidden="true" width="100%" height="32">
      ${data.length > 1 ? `<svg width="100%" height="100%" viewBox="0 0 100 32" preserveAspectRatio="none">
        <path d="${path}" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      </svg>` : ''}
      ${coords.map(({x,y}) => `<circle cx="${x.toFixed(3)}%" cy="${y.toFixed(2)}" r="1.8" fill="currentColor"/>`).join('')}
    </svg>
    <strong>${fmt(last)}</strong><span class="spark-delta ${direction}">${comparison}</span>
  </div>`;
}

export function renderLatestWorkoutRecap(history, activeSessions = [], today = localDate(), options = {}) {
  const session = latestCompletedWorkout(history, activeSessions, today);
  if (!session) return '';
  const recap = buildStoredWorkoutRecap(session);
  const saved = history.filter(item => !activeSessions.some(active => active.id === item.id));
  const trends = limitTrendsToRecentMonths(buildRecap1rmTrends(saved, session, options));
  const volumes = limitTrendsToRecentMonths(buildVolumeTrends(saved, session, {
    ...options, exerciseNames: recap.exercises.map(exercise => exercise.name),
  }));
  const dates = [...Object.values(trends), ...Object.values(volumes)].flat().map(p => p.date).sort();
  const domain = dates.length ? { connect: rotationLinks(saved), start: Date.parse(dates[0]), end: Date.parse(dates.at(-1)) } : null;
  const rows = recap.exercises.map(({ name, groups, warmupSets }) => {
    const strength = trends[name];
    const volume = volumes[name];
    const sets = groups.map(group => `<div class="result-set">
      <b>${escapeHtml(group.load)}</b> <span>×</span> <strong>${group.reps.join('·')}</strong>
    </div>`).join('');
    return `<li class="latest-lift">
      <div class="workout-recap-details">
        <h3>${escapeHtml(name)}</h3>
        <div class="logged-groups">${sets || `<small>${warmupSets} warm-up ${warmupSets === 1 ? 'set' : 'sets'} only</small>`}</div>
      </div>
      ${sparkline(strength, 'value', 'Estimated 1RM', 'lb', 'estimate', domain)}
      ${sparkline(strength, 'maxWeight', 'Max weight', 'lb', 'weight', domain)}
      ${sparkline(volume, 'value', 'Volume', volume?.at(-1)?.unit === 'reps' ? 'reps' : 'lb·reps', 'volume', domain)}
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
    ${domain ? `<div class="latest-axis">
      <span>${shortDate(domain.start)}${domain.start !== domain.end ? ' – ' + shortDate(domain.end) : ''}</span>
      <span>Change from first log shown</span>
    </div>` : ''}
    <ol>${rows}</ol>
  </article>`;
}
