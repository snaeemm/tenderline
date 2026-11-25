/** Wraps content in a slowly rotating gold/teal gradient edge. */
export default function GlowFrame({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`glow-frame ${className}`}>{children}</div>;
}
