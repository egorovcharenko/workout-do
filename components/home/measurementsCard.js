import { state } from "./state";
import { renderProgressShareControls } from "./progressShare";
import { renderProgress } from "./progress";
import { MEASUREMENT_METRICS, _formatMeasurementDate, _renderMeasurementForm } from "./measurements";

function renderMeasurementsCard(bodyOnly = false) {
  const measurements = state.measurements || [];
  const formOpen = !!state.showMeasForm;
  const histOpen = !!state.showMeasHistory;

  if (!bodyOnly) return renderProgress(state.history || [], measurements, {
    activeSessions: state._activeSessions || [],
    bodyweightLb: window.USER_SETTINGS?.bodyweight,
    metrics: MEASUREMENT_METRICS,
    insights: true,
    minWorkouts: 4,
    headerControls: `<button class="progress-share-button" onclick="shareProgress()" ${state.progressShareBusy ? 'disabled' : ''}>${state.progressShareBusy ? 'Sharing…' : 'Share'}</button>`,
    controls: renderProgressShareControls(),
  });

  const rows = measurements.map((entry, index) => `<div class="measurement-row">
    <time>${_formatMeasurementDate(entry.taken_at)}</time>
    <span>${MEASUREMENT_METRICS.filter(m => entry[m.id] != null).map(m =>
      `${m.label} ${Number(entry[m.id])} ${m.unit || 'cm'}`).join(' · ')}</span>
    <button class="home-chip" aria-label="Delete measurement" onclick="this.hidden=true;this.style.display='none';this.nextElementSibling.hidden=false">×</button>
    <div hidden>
      <button class="home-chip" onclick="this.parentElement.hidden=true;const trigger=this.parentElement.previousElementSibling;trigger.hidden=false;trigger.style.display='';trigger.focus()">Cancel</button>
      <button class="home-chip" style="color:#ffc4b7" onclick="deleteMeasurement(state.measurements[${index}].id,this)">Delete</button>
      <div role="status"></div>
    </div>
  </div>`).join('');
  return `<header class="home-header"><h1>Measurements</h1>
    <button class="home-chip" onclick="state.showMeasForm=!state.showMeasForm;render()">${formOpen ? 'Close form' : 'Add measurement'}</button>
  </header>
  ${formOpen ? _renderMeasurementForm() : ''}
  ${measurements.length ? renderProgress([], measurements, { metrics: MEASUREMENT_METRICS, bodyOnly: true }) : '<p>No measurements yet.</p>'}
  ${rows ? `<section><button class="home-chip" onclick="state.showMeasHistory=!state.showMeasHistory;render()">${histOpen ? 'Close history' : 'History · ' + measurements.length}</button>${histOpen ? rows : ''}</section>` : ''}`;
}

export { renderMeasurementsCard };
