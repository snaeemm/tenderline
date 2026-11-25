// Animated metro-style route map used as the hero illustration.
export default function RouteArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 520 260" className={className} aria-hidden fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path className="route-path" d="M10 210 H140 Q170 210 185 185 L245 85 Q260 60 290 60 H510" stroke="var(--brand-red)" strokeWidth="7" />
      <path className="route-path" style={{ animationDelay: ".35s" }} d="M10 130 H200 Q230 130 250 150 L300 200 Q315 215 340 215 H510" stroke="#163f86" strokeWidth="7" />
      <path className="route-path" style={{ animationDelay: ".7s" }} d="M120 20 V100 Q120 130 150 130 H380 Q410 130 410 160 V250" stroke="#f0a020" strokeWidth="7" />
      {[[140, 210], [245, 85], [200, 130], [300, 200], [120, 60], [410, 130], [380, 130], [470, 60]].map(([x, y], i) => (
        <circle key={i} className="route-stop" style={{ animationDelay: `${i * 0.3}s` }} cx={x} cy={y} r="9" fill="var(--surface)" stroke="var(--text)" strokeWidth="4" />
      ))}
      <g className="route-stop" style={{ animationDelay: "1.2s" }}>
        <circle cx="290" cy="60" r="14" fill="var(--brand-red)" />
        <path d="m283 60 5 5 9-10" stroke="#fff" strokeWidth="3.5" />
      </g>
    </svg>
  );
}
