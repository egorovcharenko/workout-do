"use client";
import "./navigation.css";

const pages = [
  ["home","Home","M3 10 12 3l9 7v11h-6v-7H9v7H3Z"],
  ["history","History","M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l3 2"],
  ["progress","Progress","M3 4v16h18M6 15l5-6 4 3 6-8"],
  ["program","Program","M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-6 2v4"],
  ["measurements","Measurements","M2 16 16 2l6 6L8 22ZM6 12l3 3m1-7 2 2m2-6 3 3"],
  ["tools","Tools","M14 4a6 6 0 0 0-3 7l-8 7a2 2 0 0 0 3 3l7-8a6 6 0 0 0 8-7l-4 4-3-3 3-4Z"]
];

export function homeSection() {
  const key = location.hash.slice(1);
  return pages.find(([id]) => id === key && id !== "program")?.[0] || "home";
}

function icon(path) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg>;
}

export default function AppNavigation({ current = "", compact = false }) {
  function link([id, label, path]) {
    return <a key={id} href={id === "program" ? "/builder" : "/#" + id}
      aria-current={current === id ? "page" : undefined}
      onClick={e => e.currentTarget.closest("[popover]")?.hidePopover()}>
      {icon(path)}{label}
    </a>;
  }
  return <nav className={compact ? "gym-nav compact" : "gym-nav"} aria-label="Main">
    {!compact && <a className="gym-wordmark" href={"/#" + pages[0][0]}>{icon("M2 12h20M4 9v6m4-10v14m8-14v14m4-10v6")}Home gym</a>}
    {!compact && pages.slice(0,4).map(link)}
    <button type="button" popoverTarget="gym-menu" className={pages.slice(4).some(([id]) => id === current) ? "selected" : ""}>
      {icon("M3 6h18M3 12h18M3 18h18")}<span>Menu</span>
    </button>
    <div popover="auto" id="gym-menu">{pages.map(link)}</div>
  </nav>;
}
