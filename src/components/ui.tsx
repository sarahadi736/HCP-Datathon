import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icons";
import { traduire } from "../i18n";

export function Card({
  title,
  sub,
  action,
  children,
  flush,
  className = "",
}: {
  title?: string;
  sub?: string;
  action?: ReactNode;
  children: ReactNode;
  flush?: boolean;
  className?: string;
}) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <header className="card-head">
          <div>
            {title && <h2 className="card-title">{title}</h2>}
            {sub && <p className="card-sub">{sub}</p>}
          </div>
          {action && <div className="row">{action}</div>}
        </header>
      )}
      <div className={`card-body ${flush ? "flush" : ""}`}>{children}</div>
    </section>
  );
}

export function Kpi({
  label,
  value,
  unit,
  foot,
  tone,
}: {
  label: string;
  value: string;
  unit?: string;
  foot?: ReactNode;
  tone?: "up" | "down";
}) {
  return (
    <div className="card kpi">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">
        {value}
        {unit && <span className="kpi-unit">{unit}</span>}
      </div>
      {foot && <div className={`kpi-foot ${tone ? "delta " + tone : ""}`}>{foot}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  unit,
  foot,
  icone,
  ton = "bleu",
  onClick,
}: {
  label: string;
  value: string;
  unit?: string;
  foot?: string;
  icone: IconName;
  ton?: "bleu" | "vert" | "ambre" | "rose" | "violet" | "teal";
  onClick?: () => void;
}) {
  const contenu = (
    <>
      <div className="stat-head">
        <span className="stat-label">{label}</span>
        <span className={`stat-icon stat-icon--${ton}`}>
          <Icon name={icone} size={20} />
        </span>
      </div>
      <div className="stat-value">
        {value}
        {unit && <span className="stat-unit">{unit}</span>}
      </div>
      {foot && <div className="stat-foot">{foot}</div>}
    </>
  );
  if (onClick) {
    return (
      <button className="stat-card" onClick={onClick}>
        {contenu}
      </button>
    );
  }
  return <div className="stat-card">{contenu}</div>;
}

export type Tone = "critical" | "warn" | "ok" | "low" | "neutral";

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

export function BarRow({
  label,
  value,
  max,
  sub,
  color = "var(--teal)",
  display,
}: {
  label: ReactNode;
  value: number;
  max: number;
  sub?: string;
  color?: string;
  display?: string;
}) {
  const width = max > 0 ? Math.max(1.5, (value / max) * 100) : 0;
  return (
    <div className="bar-row">
      <div>
        <div className="bar-label">
          <span className="txt">{label}</span>
        </div>
        <div className="bar-track">
          <div className="bar-fill" style={{ width: `${width}%`, background: color }} />
        </div>
      </div>
      <div>
        <div className="bar-value">{display ?? value}</div>
        {sub && <div className="bar-value bar-sub">{sub}</div>}
      </div>
    </div>
  );
}

export function Meter({ ratio, color }: { ratio: number; color: string }) {
  return (
    <div className="meter">
      <span style={{ width: `${Math.min(100, Math.max(2, ratio * 100))}%`, background: color }} />
    </div>
  );
}

export function SourceTag({ id }: { id: string }) {
  return <span className="source-tag" title={`${traduire("Source :")} ${id}`}>{id}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
