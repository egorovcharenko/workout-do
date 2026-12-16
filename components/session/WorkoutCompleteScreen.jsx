"use client";
import { workoutDisplayName } from "@/lib/legacy/shared";

import { useRef, useState } from "react";
import { buildWorkoutRecap, recapDate, recapDuration } from "@/lib/legacy/workout-recap";
import { buildRecap1rmTrends, limitTrendsToRecentMonths, recapTrendSession, renderRecap1rm, renderRecapMonthlyChanges, recapTimeDomain, renderRecapTrendMetrics, renderRecapTimeHeader } from "@/lib/legacy/recap-1rm";
import { buildVolumeTrends, liveVolumeSession } from "@/lib/exercise-volume";
import { renderVolumeMetric, renderVolumeSparkline } from "@/lib/volume-sparkline";
import { StrengthLevelUpload } from "./StrengthLevelUpload";

function WorkoutCompleteScreen({ workoutName, elapsedSec, exercises, sessionDate, history = [], sessionId = null, startedAt = null, bodyweightLb = null, testMode = false, onReview, onFinish }) {
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState(false);
  const finishPending = useRef(false);
  const recap = buildWorkoutRecap(exercises);
  const trends = limitTrendsToRecentMonths(buildRecap1rmTrends(history, recapTrendSession(exercises, sessionDate, sessionId, startedAt), { bodyweightLb }));
  const volumes = limitTrendsToRecentMonths(buildVolumeTrends(history, liveVolumeSession(exercises, sessionDate, sessionId, startedAt),
    { bodyweightLb, exerciseConfigs: Object.fromEntries(exercises.map(exercise => [exercise.name, exercise])) }));
  const timeDomain = recapTimeDomain({ ...trends, ...Object.fromEntries(Object.entries(volumes).map(([name, points]) => [`volume:${name}`, points])) });
  const handleFinish = () => {
    if (finishPending.current) return;
    finishPending.current = true;
    setFinishing(true);
    setFinishError(false);
    void Promise.resolve().then(onFinish).catch(error => {
      console.error("[V2-SAVE] finish action failed:", error);
      finishPending.current = false;
      setFinishing(false);
      setFinishError(true);
    });
  };

  return (
    <main className="workout-recap-screen">
      <div className="workout-recap-container">
        <article className="session-report completed-report" style={{ "--rows": Math.max(1, recap.exercises.length) }} aria-label="Workout recap">
          <header>
            <div className="report-label">{testMode ? "Test workout · not saved" : "Workout complete"}
              <time dateTime={sessionDate}>{recapDate(sessionDate)}</time>
            </div>
            <h2>{workoutDisplayName(workoutName)}</h2>
            <dl>
              <div><dt>Time</dt><dd>{recapDuration(elapsedSec)}</dd></div>
              <div><dt>Working sets</dt><dd>{recap.workingSets}</dd></div>
              <div><dt>Reps</dt><dd>{recap.reps}</dd></div>
              <div><dt>Warm-ups</dt><dd>{recap.warmupSets}</dd></div>
            </dl>
          </header>
          {timeDomain && <div className="result-key">
            <div><span>Exercise &amp; sets</span><span>Est. 1RM</span><span>Max weight</span><span>Volume</span></div>
            <div dangerouslySetInnerHTML={{ __html: renderRecapTimeHeader(timeDomain) }}/>
          </div>}
          <ol>
            {recap.exercises.map(({ name, groups, warmupSets }, index) => (
              <li key={index} className="result-row">
                <div className="workout-recap-details">
                  <h3>{name}</h3>
                  <div className="logged-groups">{groups.length ? groups.map((group, i) => (
                    <div key={i} className="result-set"><b>{group.load}</b> <span>×</span> <strong>{group.reps.join("·")}</strong></div>
                  )) : <small>{warmupSets} warm-up {warmupSets === 1 ? "set" : "sets"} only</small>}</div>
                </div>
                <div className="result-values" dangerouslySetInnerHTML={{ __html: renderRecapTrendMetrics(trends[name]) + renderVolumeMetric(volumes[name]) }}/>
                <div className="workout-recap-trend" dangerouslySetInnerHTML={{ __html: renderRecap1rm(trends[name], timeDomain) + renderRecapMonthlyChanges(trends[name], timeDomain) + renderVolumeSparkline(volumes[name], timeDomain) }}/>
              </li>
            ))}
          </ol>
          {recap.exercises.length === 0 && <p className="workout-recap-empty">No sets logged.</p>}
        </article>

        <div className="workout-recap-actions">
          <button type="button" onClick={onReview} disabled={finishing}>Review sets</button>
          {typeof window !== "undefined" && window.StrengthLevelUpload && !window.SESSION_DELOAD && (
            <StrengthLevelUpload exercises={exercises} workoutName={workoutName} sessionDate={sessionDate} />
          )}
          <button type="button" className="workout-recap-finish" onClick={handleFinish} disabled={finishing} aria-busy={finishing}>
            {finishing ? "Saving & exiting…" : "Finish & exit"}
          </button>
        </div>
        {finishError && <p role="alert" className="workout-recap-error">Couldn’t finish. Try again.</p>}
      </div>
    </main>
  );
}

export { WorkoutCompleteScreen };
