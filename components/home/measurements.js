// ─── file: workout-ui-measurements.js ───
// UI rendering logic for the Measurements tab of Workout Tracker

import { api } from "@/lib/db/api";
import { localDate } from "@/lib/legacy/shared";
import { state } from "./state";

import { render } from "./shell";

import { MEASUREMENT_METRICS } from "../../lib/measurement-metrics.js";

function _formatMeasurementDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 'Unknown date';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function _renderMeasurementForm() {
  const inputs = MEASUREMENT_METRICS.map(m => `
  <label style="display:flex;flex-direction:column;gap:2px">
    <span style="font-size:13px;color:#b8c9d2;font-weight:600">${m.label} (${m.unit || 'cm'})</span>
    <input type="number" step="0.1" id="meas-${m.id}" placeholder="—" style="font-size:13px;padding:6px 8px;border:1px solid #293445;border-radius:6px;font-family:monospace;width:100%">
  </label>`).join('');
  const today = localDate();
  return `
  <div class="measurement-entry" style="padding:14px 16px">
    <h3 style="font-size:13px;font-weight:600;color:#F3F4F6;margin:0 0 8px">Add measurement</h3>
    <label style="display:flex;flex-direction:column;gap:2px;margin-bottom:8px">
      <span style="font-size:13px;color:#b8c9d2;font-weight:600">Date</span>
      <input type="date" id="meas-date" value="${today}" style="font-size:13px;padding:6px 8px;border:1px solid #293445;border-radius:6px;font-family:monospace">
    </label>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">${inputs}</div>
    <div id="measurement-error" role="status" style="color:#ffc4b7"></div>
    <button onclick="submitMeasurement()" style="width:100%;background:#78e6dc;color:#082321;border:none;padding:10px 12px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer">Save measurement</button>
  </div>`;
}

// Refetch measurements and re-render whatever screen is active (home or the
// standalone page) — so add/delete works inline on home without navigating.
async function reloadMeasurements() {
  try {
    state.measurements = await api.measurements();
  } catch (e) {
    console.warn('[MEASUREMENTS] reload failed:', e);
  }
  render();
}

async function submitMeasurement() {
  const error = document.getElementById('measurement-error');
  if (!error) return;
  error.textContent = '';
  const dateEl = document.getElementById('meas-date');
  const date = dateEl?.value || localDate();
  // Anchor the entry to the chosen date at the current local time-of-day,
  // then convert to real UTC (the old code stamped local time with a "Z").
  const localDT = new Date(`${date}T${new Date().toTimeString().slice(0, 8)}`);
  const taken_at = (isNaN(localDT.getTime()) ? new Date() : localDT).toISOString();
  const payload = { taken_at, date };
  let any = false;
  for (const m of MEASUREMENT_METRICS) {
    const el = document.getElementById(`meas-${m.id}`);
    const v = parseFloat(el?.value);
    if (!isNaN(v) && v > 0) {
      payload[m.id] = v;
      any = true;
    }
  }
  if (!any) {
    error.textContent = 'Enter at least one measurement.';
    return;
  }
  try {
    const res = await api.saveMeasurement(payload);
    if (!res || !res.ok) throw new Error('save failed');
    state.showMeasForm = false;
    await reloadMeasurements();
  } catch (e) {
    error.textContent = 'Save failed. ' + e.message;
  }
}

async function deleteMeasurement(id, button) {
  const error = button.parentElement.querySelector('[role=status]');
  button.disabled = true;
  try {
    await api.deleteMeasurement(id);
    await reloadMeasurements();
  } catch (e) {
    error.textContent = 'Delete failed. ' + e.message;
    button.disabled = false;
  }
}

export {
  MEASUREMENT_METRICS,
  _formatMeasurementDate,
  _renderMeasurementForm,
  reloadMeasurements,
  submitMeasurement,
  deleteMeasurement,
};
