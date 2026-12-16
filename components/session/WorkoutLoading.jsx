import "./gym.css";
import AppNavigation from "../AppNavigation";

export default function WorkoutLoading() {
  return <div className="gym-session">
    <div className="session-header gym-wait"><AppNavigation compact/><span role="status">Loading workout…</span></div>
    <div className="gym-grid gym-loading" aria-hidden="true">
      <div>{[1,2,3,4].map(n => <i key={n}/>)}</div>
      <div><i/><i/><i/></div>
      <div><i/><i/></div>
    </div>
  </div>;
}
