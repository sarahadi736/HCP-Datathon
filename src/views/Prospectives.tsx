import { useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Dataset } from "../data";
import { fmt1, fmt2, pct } from "../data";
import { Badge, Card, Empty, Kpi } from "../components/ui";
import { Localiser, traduire } from "../i18n";

type Row = { annee: string; hist: number | null; yhat: number | null; band: [number, number] | null };

export default function Prospectives({ data }: { data: Dataset }) {
  const [code, setCode] = useState(data.previsions[0]?.code ?? data.provinces[0].code);
  const [indic, setIndic] = useState<"chomage" | "emploi">("chomage");

  const prev = data.previsions.find((p) => p.code === code && p.indicateur === indic);
  const province = data.provinces.find((p) => p.code === code);
  const fiabiliteTone = prev?.fiabilite === "élevée" ? "ok" : prev?.fiabilite === "moyenne" ? "warn" : "critical";

  const chart = useMemo<Row[]>(() => {
    if (!prev) return [];
    const history: Row[] = prev.historique.map((h) => ({
      annee: String(h.annee),
      hist: h.valeur,
      yhat: null,
      band: null,
    }));
    const future: Row[] = prev.prevision.map((p) => ({
      annee: String(p.annee),
      hist: null,
      yhat: p.yhat,
      band: [p.lo, p.hi] as [number, number],
    }));
    // point de jonction pour que la projection démarre au dernier point observé
    const last = history[history.length - 1];
    if (last && future.length) {
      future.unshift({ ...last, yhat: last.hist, band: null });
    }
    return [...history, ...future];
  }, [prev]);

  const tableau = useMemo(
    () =>
      data.previsions
        .filter((p) => p.indicateur === indic)
        .map((p) => ({
          ...p,
          cible: p.prevision[p.prevision.length - 1],
        }))
        .sort((a, b) => (b.cible?.yhat ?? 0) - (a.cible?.yhat ?? 0)),
    [data.previsions, indic],
  );

  return (
    <Localiser>
    <div className="view">
      <header className="view-head">
        <p className="eyebrow">Module 5 · Observation prospective</p>
        <h1 className="h1">Projections 2026-2028</h1>
        <p className="lede">
          Un ajustement linéaire est calibré sur les neuf années réellement publiées (2017-2025), puis
          évalué par un backtest : les deux dernières années sont retirées de l'apprentissage et prédites.
          Les erreurs affichées sont celles du modèle, pas une performance annoncée.
        </p>
      </header>

      <div className="toolbar">
        <div className="field">
          <label className="field-label" htmlFor="prov">Province</label>
          <select id="prov" className="select" value={code} onChange={(e) => setCode(e.target.value)}>
            {data.provinces.map((p) => (
              <option key={p.code} value={p.code}>{p.nom}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="indic">Indicateur</label>
          <select
            id="indic"
            className="select"
            value={indic}
            onChange={(e) => setIndic(e.target.value as "chomage" | "emploi")}
          >
            <option value="chomage">Taux de chômage</option>
            <option value="emploi">Taux d'emploi</option>
          </select>
        </div>
        <div className="spacer" />
        {prev && <Badge tone={fiabiliteTone}>Fiabilité du backtest : {prev.fiabilite}</Badge>}
      </div>

      {!prev ? (
        <Empty>Série trop courte pour ajuster un modèle sur cette combinaison.</Empty>
      ) : (
        <>
          <div className="grid grid-4">
            <Kpi label="MAE (backtest 2024-2025)" value={fmt2(prev.metriques.mae)} unit="pt" foot="Erreur absolue moyenne" />
            <Kpi label="RMSE" value={fmt2(prev.metriques.rmse)} unit="pt" foot="Pénalise les erreurs fortes" />
            <Kpi label="MAPE" value={fmt1(prev.metriques.mape)} unit="%" foot="Erreur relative moyenne" />
            <Kpi
              label="Gain vs dernière valeur"
              value={fmt1(prev.metriques.gain_vs_naif)}
              unit="%"
              tone={prev.metriques.gain_vs_naif >= 0 ? "up" : "down"}
              foot={`Naïf : ${fmt2(prev.metriques.mae_naif)} de MAE`}
            />
          </div>

          <Card
            title={`${traduire(prev.nom)} — ${traduire(prev.indicateur_label.toLowerCase())}`}
            sub={`${prev.n_observations} années observées, projection 2026-2028 avec intervalle à 95 %`}
            action={<Badge tone="neutral">Tendance {prev.tendance_annuelle > 0 ? "+" : ""}{fmt2(prev.tendance_annuelle)} pt/an</Badge>}
          >
            <div style={{ height: 330 }}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chart} margin={{ left: 0, right: 14, top: 8, bottom: 4 }}>
                  <CartesianGrid vertical={false} stroke="#eef2f6" />
                  <XAxis dataKey="annee" tick={{ fontSize: 11, fill: "#5d6f80" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#5d6f80" }} domain={["dataMin - 1", "dataMax + 1"]} />
                  <Tooltip
                    labelFormatter={(l: string) => `${traduire("Année")} ${l}`}
                    formatter={(v: unknown, name: string) => {
                      if (name === "band") return [null, null];
                      const value = typeof v === "number" ? v : Number(v);
                      return [pct(value), traduire(name === "hist" ? "Observé" : "Projeté")];
                    }}
                    contentStyle={{ borderRadius: 9, border: "1px solid #e2e8ef", fontSize: 12 }}
                  />
                  <ReferenceLine x="2025" stroke="#9db2c4" strokeDasharray="3 3" label={{ value: traduire("dernier point observé"), fontSize: 10, fill: "#8496a6", position: "insideTopRight" }} />
                  <Area dataKey="band" stroke="none" fill="#0e7c86" fillOpacity={0.18} isAnimationActive={false} />
                  <Line dataKey="hist" name={traduire("Observé")} stroke="#0d1b2a" strokeWidth={2.4} dot={{ r: 3 }} isAnimationActive={false} connectNulls={false} />
                  <Line dataKey="yhat" name={traduire("Projeté")} stroke="#0e7c86" strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3 }} isAnimationActive={false} connectNulls={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="row small muted" style={{ gap: 18, marginTop: 8 }}>
              <span><span style={{ display: "inline-block", width: 14, height: 2, background: "#0d1b2a", marginRight: 6 }} />{traduire("Observé")} (HCP)</span>
              <span><span style={{ display: "inline-block", width: 14, height: 2, background: "#0e7c86", marginRight: 6 }} />{traduire("Projeté")}</span>
              <span><span style={{ display: "inline-block", width: 14, height: 8, background: "rgba(14,124,134,.20)", marginRight: 6 }} />{traduire("Intervalle à 95 %")}</span>
            </div>
          </Card>

          <div className="grid grid-2">
            <Card title="Détail de la projection" sub={`${traduire(province?.nom ?? "")} — ${traduire(prev.indicateur_label)}`} flush>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Année</th>
                      <th className="num">Valeur</th>
                      <th className="num">Borne basse</th>
                      <th className="num">Borne haute</th>
                      <th>Nature</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prev.historique.map((h) => (
                      <tr key={`h-${h.annee}`}>
                        <td className="strong">{h.annee}</td>
                        <td className="num">{pct(h.valeur)}</td>
                        <td className="num muted">—</td>
                        <td className="num muted">—</td>
                        <td><Badge tone="neutral">Observé</Badge></td>
                      </tr>
                    ))}
                    {prev.prevision.map((p) => (
                      <tr key={`p-${p.annee}`}>
                        <td className="strong">{p.annee}</td>
                        <td className="num strong">{pct(p.yhat)}</td>
                        <td className="num muted">{pct(p.lo)}</td>
                        <td className="num muted">{pct(p.hi)}</td>
                        <td><Badge tone="low">Projeté</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card title="Projections comparées" sub={`Toutes les provinces — ${indic === "chomage" ? "chômage" : "emploi"} en 2028`} flush>
              <div className="table-wrap" style={{ maxHeight: 380, overflowY: "auto" }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Province</th>
                      <th className="num">2028</th>
                      <th className="num">Intervalle</th>
                      <th>Fiabilité</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tableau.map((p) => (
                      <tr key={p.code} className={p.code === code ? "selected" : ""}>
                        <td className="strong">{p.nom}</td>
                        <td className="num">{p.cible ? pct(p.cible.yhat) : "—"}</td>
                        <td className="num muted">
                          {p.cible ? `${pct(p.cible.lo)} – ${pct(p.cible.hi)}` : "—"}
                        </td>
                        <td>
                          <Badge
                            tone={p.fiabilite === "élevée" ? "ok" : p.fiabilite === "moyenne" ? "warn" : "critical"}
                          >
                            {p.fiabilite}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

        </>
      )}
    </div>
    </Localiser>
  );
}
