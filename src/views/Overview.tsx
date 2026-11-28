import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Dataset, IndicateurKey } from "../data";
import { INDICATEURS, chomageTone, delta, fmt, fmt1, pct } from "../data";
import TerritoryMap from "../components/TerritoryMap";
import { Badge, BarRow, Card, Kpi } from "../components/ui";

export default function Overview({ data, geo }: { data: Dataset; geo: GeoJSON.FeatureCollection }) {
  const [indicateur, setIndicateur] = useState<IndicateurKey>("chomage");
  const [annee, setAnnee] = useState<number>(data.meta.annee_reference);
  const [provinceCode, setProvinceCode] = useState<string>(
    [...data.provinces].sort((a, b) => (b.dernier.taux_chomage ?? 0) - (a.dernier.taux_chomage ?? 0))[0]?.code ??
      data.provinces[0].code,
  );

  const meta = INDICATEURS.find((i) => i.key === indicateur)!;
  const names = useMemo(
    () => Object.fromEntries(data.provinces.map((p) => [p.code, p.nom])),
    [data.provinces],
  );
  const values = useMemo(
    () => Object.fromEntries(data.provinces.map((p) => [p.code, p.series[indicateur][String(annee)]])),
    [data.provinces, indicateur, annee],
  );
  const formatValue = (v: number | null) => pct(v);

  const regionSerie = data.region.series;
  const chartData = data.annees.map((a) => ({
    annee: String(a),
    chomage: regionSerie.chomage[String(a)],
    activite: regionSerie.activite[String(a)],
    emploi: regionSerie.emploi[String(a)],
  }));

  const ranking = useMemo(
    () =>
      [...data.provinces].sort(
        (a, b) => (b.series.chomage[String(annee)] ?? -1) - (a.series.chomage[String(annee)] ?? -1),
      ),
    [data.provinces, annee],
  );
  const maxChomage = Math.max(...ranking.map((p) => p.series.chomage[String(annee)] ?? 0), 1);

  const province = data.provinces.find((p) => p.code === provinceCode) ?? data.provinces[0];
  const dReg = data.region.evolution.delta_chomage_pts;

  return (
    <div className="view">
      <section className="hero">
        <p className="eyebrow" style={{ color: "#7fd3d9" }}>
          Données officielles · Haut-Commissariat au Plan
        </p>
        <h1 className="hero-title">
          Le marché du travail de Tanger-Tétouan-Al Hoceïma, province par province
        </h1>
        <p className="hero-sub">
          Population légale du RGPH 2024 et taux d'activité, d'emploi et de chômage publiés par le HCP de
          2017 à 2025. Aucune valeur n'est simulée.
        </p>
        <div className="hero-stats">
          <div>
            <div className="hero-stat-value">{fmt(data.meta.population_region)}</div>
            <div className="hero-stat-label">Habitants (RGPH 2024)</div>
          </div>
          <div>
            <div className="hero-stat-value">{pct(data.region.dernier.taux_chomage)}</div>
            <div className="hero-stat-label">Chômage régional {data.region.dernier.annee}</div>
          </div>
          <div>
            <div className="hero-stat-value">{pct(data.region.dernier.taux_emploi)}</div>
            <div className="hero-stat-label">Taux d'emploi</div>
          </div>
          <div>
            <div className="hero-stat-value">
              {data.provinces.length} × {data.annees.length}
            </div>
            <div className="hero-stat-label">Provinces × années observées</div>
          </div>
        </div>
      </section>

      <div className="grid grid-4">
        <Kpi
          label="Taux de chômage régional"
          value={fmt1(data.region.dernier.taux_chomage)}
          unit="%"
          tone={dReg !== null && dReg > 0 ? "down" : "up"}
          foot={`${delta(dReg)} depuis 2017`}
        />
        <Kpi
          label="Taux d'activité"
          value={fmt1(data.region.dernier.taux_activite)}
          unit="%"
          foot="Moyenne pondérée par la population"
        />
        <Kpi
          label="Taux d'emploi"
          value={fmt1(data.region.dernier.taux_emploi)}
          unit="%"
          foot="Part de la population de 15 ans et plus en emploi"
        />
        <Kpi
          label="Provinces au-dessus de 18 %"
          value={fmt(data.provinces.filter((p) => (p.dernier.taux_chomage ?? 0) >= 18).length)}
          unit={`/ ${data.provinces.length}`}
          foot="Seuil de lecture, non officiel"
        />
      </div>

      <div className="grid grid-main">
        <Card title={meta.label} sub={`${annee} · ${meta.aide}`} flush>
          <div style={{ padding: "12px 18px 6px" }} className="row">
            <div className="chips">
              {INDICATEURS.map((i) => (
                <button
                  key={i.key}
                  className={`chip ${indicateur === i.key ? "active" : ""}`}
                  onClick={() => setIndicateur(i.key)}
                >
                  {i.label.replace("Taux ", "")}
                </button>
              ))}
            </div>
            <div className="spacer" />
            <select className="select" value={annee} onChange={(e) => setAnnee(Number(e.target.value))} aria-label="Année">
              {data.annees.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <TerritoryMap
            geo={geo}
            values={values}
            names={names}
            selected={provinceCode}
            onSelect={setProvinceCode}
            title={meta.label}
            subtitle={`${data.meta.region} · ${data.provinces.length} provinces · ${annee}`}
            format={formatValue}
          />
        </Card>

        <Card
          title={province.nom}
          sub={`${province.type} · ${fmt(province.population)} habitants · ${pct(province.part_population * 100, 1)} de la région`}
          action={<Badge tone={chomageTone(province.dernier.taux_chomage)}>{pct(province.dernier.taux_chomage)}</Badge>}
        >
          <div className="stack">
            <p className="small muted" style={{ margin: 0 }}>{province.pole}</p>
            <div className="grid grid-3" style={{ gap: 10 }}>
              <div>
                <div className="kpi-label">Chômage</div>
                <div style={{ fontSize: 19, fontWeight: 620 }}>{pct(province.dernier.taux_chomage)}</div>
              </div>
              <div>
                <div className="kpi-label">Activité</div>
                <div style={{ fontSize: 19, fontWeight: 620 }}>{pct(province.dernier.taux_activite)}</div>
              </div>
              <div>
                <div className="kpi-label">Emploi</div>
                <div style={{ fontSize: 19, fontWeight: 620 }}>{pct(province.dernier.taux_emploi)}</div>
              </div>
            </div>
            <div className="divider" />
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="kpi-label">Évolution du chômage 2017 → {data.region.dernier.annee}</span>
              <span className="small strong">{delta(province.evolution.delta_chomage_pts)}</span>
            </div>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="kpi-label">Écart urbain / rural</span>
              <span className="small strong">
                {province.ecart_urbain_rural.ecart === null
                  ? "non renseigné"
                  : `${delta(province.ecart_urbain_rural.ecart)}`}
              </span>
            </div>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="kpi-label">Rang régional (chômage)</span>
              <span className="small strong">{province.rang_chomage ?? "—"} / {data.provinces.length}</span>
            </div>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="kpi-label">Ménages (RGPH 2024)</span>
              <span className="small strong">{fmt(province.menages)}</span>
            </div>
            <div className="divider" />
            <div className="kpi-label" style={{ marginBottom: 2 }}>Chômage {annee} par province</div>
            {ranking.slice(0, 5).map((p) => (
              <BarRow
                key={p.code}
                label={p.nom}
                value={p.series.chomage[String(annee)] ?? 0}
                max={maxChomage}
                display={pct(p.series.chomage[String(annee)])}
                color={p.code === provinceCode ? "var(--ink)" : "var(--teal)"}
              />
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-main">
        <Card title="Évolution régionale" sub="Taux moyens pondérés par la population, 2017-2025">
          <div style={{ height: 300 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ left: 0, right: 12, top: 8, bottom: 4 }}>
                <CartesianGrid vertical={false} stroke="#eef2f6" />
                <XAxis dataKey="annee" tick={{ fontSize: 11, fill: "#5d6f80" }} />
                <YAxis tick={{ fontSize: 11, fill: "#5d6f80" }} domain={["dataMin - 3", "dataMax + 3"]} tickFormatter={(v: number) => `${v}`} />
                <Tooltip
                  formatter={(v: number, name: string) => [pct(v), name]}
                  contentStyle={{ borderRadius: 9, border: "1px solid #e2e8ef", fontSize: 12 }}
                />
                <Line type="monotone" dataKey="activite" name="Activité" stroke="#1E6FD9" strokeWidth={2} dot={{ r: 2.5 }} />
                <Line type="monotone" dataKey="emploi" name="Emploi" stroke="#2F7D4F" strokeWidth={2} dot={{ r: 2.5 }} />
                <Line type="monotone" dataKey="chomage" name="Chômage" stroke="#C4622D" strokeWidth={2.4} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="row small muted" style={{ gap: 18, marginTop: 6 }}>
            <span><span style={{ display: "inline-block", width: 12, height: 2, background: "#1E6FD9", marginRight: 6 }} />Activité</span>
            <span><span style={{ display: "inline-block", width: 12, height: 2, background: "#2F7D4F", marginRight: 6 }} />Emploi</span>
            <span><span style={{ display: "inline-block", width: 12, height: 2, background: "#C4622D", marginRight: 6 }} />Chômage</span>
          </div>
        </Card>

        <Card title="Disparités territoriales" sub={`Classement par taux de chômage ${annee}`} flush>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Province</th>
                  <th className="num">Chômage</th>
                  <th className="num">Emploi</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((p) => (
                  <tr
                    key={p.code}
                    className={`clickable ${p.code === provinceCode ? "selected" : ""}`}
                    onClick={() => setProvinceCode(p.code)}
                  >
                    <td>
                      <div className="strong">{p.nom}</div>
                      <div className="small muted">{fmt(p.population)} hab.</div>
                    </td>
                    <td className="num">
                      <Badge tone={chomageTone(p.series.chomage[String(annee)])}>
                        {pct(p.series.chomage[String(annee)])}
                      </Badge>
                    </td>
                    <td className="num">{pct(p.series.emploi[String(annee)])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

    </div>
  );
}
