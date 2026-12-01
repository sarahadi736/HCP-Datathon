import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Dataset, IndicateurKey } from "../../data";
import { INDICATEURS, chomageTone, delta, fmt, fmt1, pct } from "../../data";
import TerritoryMap from "../../components/TerritoryMap";
import { Badge, Card, Kpi } from "../../components/ui";
import { Localiser, traduire } from "../../i18n";

export default function CarteStatistiques({
  data,
  geo,
  initialProvince,
}: {
  data: Dataset;
  geo: GeoJSON.FeatureCollection;
  initialProvince?: string;
}) {
  const [indicateur, setIndicateur] = useState<IndicateurKey>("chomage");
  const [annee, setAnnee] = useState<number>(data.meta.annee_reference);
  const [code, setCode] = useState(
    data.provinces.find((province) => province.code === initialProvince)?.code ??
      [...data.provinces].sort(
        (a, b) => (b.dernier.taux_chomage ?? 0) - (a.dernier.taux_chomage ?? 0),
      )[0].code,
  );

  const meta = INDICATEURS.find((i) => i.key === indicateur)!;
  const province = data.provinces.find((p) => p.code === code) ?? data.provinces[0];

  const names = useMemo(
    () => Object.fromEntries(data.provinces.map((p) => [p.code, p.nom])),
    [data.provinces],
  );
  const values = useMemo(
    () => Object.fromEntries(data.provinces.map((p) => [p.code, p.series[indicateur][String(annee)]])),
    [data.provinces, indicateur, annee],
  );

  const chart = useMemo(
    () =>
      data.annees.map((a) => ({
        annee: String(a),
        ensemble: province.series.chomage[String(a)],
        urbain: province.series.chomage_urbain[String(a)],
        rural: province.series.chomage_rural[String(a)],
      })),
    [data.annees, province],
  );

  const sorted = useMemo(
    () =>
      [...data.provinces].sort(
        (a, b) =>
          (b.series.chomage[String(annee)] ?? -1) - (a.series.chomage[String(annee)] ?? -1),
      ),
    [data.provinces, annee],
  );
  const regionalChart = data.annees.map((year) => ({
    annee: String(year),
    chomage: data.region.series.chomage[String(year)],
    activite: data.region.series.activite[String(year)],
    emploi: data.region.series.emploi[String(year)],
  }));
  const provincesAuDessusDuSeuil = data.provinces.filter(
    (p) => (p.series.chomage[String(annee)] ?? 0) >= 18,
  ).length;

  return (
    <Localiser>
    <div className="stack">
      <div className="grid grid-4">
        <Kpi
          label="Population légale (RGPH 2024)"
          value={fmt(data.meta.population_region)}
          unit="habitants"
          foot={traduire("Région Tanger-Tétouan-Al Hoceïma")}
        />
        <Kpi
          label={`${traduire("Chômage régional")} ${data.region.dernier.annee}`}
          value={fmt1(data.region.dernier.taux_chomage)}
          unit="%"
          tone={data.region.evolution.delta_chomage_pts !== null && data.region.evolution.delta_chomage_pts > 0 ? "down" : "up"}
          foot={`${delta(data.region.evolution.delta_chomage_pts)} ${traduire("depuis 2017")}`}
        />
        <Kpi
          label="Taux d'activité régional"
          value={fmt1(data.region.dernier.taux_activite)}
          unit="%"
          foot="Moyenne pondérée par la population"
        />
        <Kpi
          label="Taux d'emploi régional"
          value={fmt1(data.region.dernier.taux_emploi)}
          unit="%"
          foot="Population de 15 ans et plus en emploi"
        />
      </div>

      <div className="grid grid-main">
        <Card title={meta.label} sub={`${annee} · ${traduire(meta.aide)}`} flush>
          <div style={{ padding: "12px 18px 6px" }} className="row">
            <div className="chips">
              {INDICATEURS.map((i) => (
                <button
                  key={i.key}
                  className={`chip ${indicateur === i.key ? "active" : ""}`}
                  onClick={() => setIndicateur(i.key)}
                >
                  {traduire(i.label.replace("Taux ", ""))}
                </button>
              ))}
            </div>
            <div className="spacer" />
            <select
              className="select"
              value={annee}
              onChange={(e) => setAnnee(Number(e.target.value))}
              aria-label="Année"
            >
              {data.annees.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <TerritoryMap
            geo={geo}
            values={values}
            names={names}
            selected={code}
            onSelect={setCode}
            title={`${traduire("Carte des provinces")} — ${traduire(meta.label).toLowerCase()}`}
            subtitle={`${traduire(data.meta.region)} · ${data.provinces.length} ${traduire("provinces")} · ${annee}`}
            format={(v) => pct(v)}
          />
        </Card>

        <div className="stack">
          <Card
            title={province.nom}
            sub={`${traduire(province.type)} · ${fmt(province.population)} ${traduire("habitants")} · ${pct(province.part_population * 100, 1)} ${traduire("de la région")}`}
            action={<Badge tone={chomageTone(province.dernier.taux_chomage)}>{pct(province.dernier.taux_chomage)}</Badge>}
          >
            <div className="stack">
              <p className="small muted" style={{ margin: 0 }}>{traduire(province.pole)}</p>
              <div className="grid grid-3" style={{ gap: 10 }}>
                <div>
                  <div className="kpi-label">Chômage {province.dernier.annee}</div>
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
              {[
                { label: "Ménages (RGPH 2024)", value: fmt(province.menages) },
                { label: "Rang régional (chômage)", value: `${province.rang_chomage ?? "—"} / ${data.provinces.length}` },
                { label: "Écart urbain / rural", value: delta(province.ecart_urbain_rural.ecart) },
                { label: `${traduire("Δ chômage 2017")} → ${province.dernier.annee}`, value: delta(province.evolution.delta_chomage_pts) },
                { label: `${traduire("Δ activité 2017")} → ${province.dernier.annee}`, value: delta(province.evolution.delta_activite_pts) },
                { label: `${traduire("Δ emploi 2017")} → ${province.dernier.annee}`, value: delta(province.evolution.delta_emploi_pts) },
              ].map((row) => (
                <div key={row.label} className="row" style={{ justifyContent: "space-between" }}>
                  <span className="small muted">{row.label}</span>
                  <span className="small strong">{row.value}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Chômage par milieu" sub={`${traduire(province.nom)} · ${traduire("ensemble")}, ${traduire("urbain")}, ${traduire("rural")} (HCP)`}>
            <div style={{ height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chart} margin={{ left: 0, right: 12, top: 8, bottom: 4 }}>
                  <CartesianGrid vertical={false} stroke="#eef2f6" />
                  <XAxis dataKey="annee" tick={{ fontSize: 11, fill: "#5d6f80" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#5d6f80" }} />
                  <Tooltip
                    formatter={(v: number, name: string) => [pct(v), traduire(name)]}
                    contentStyle={{ borderRadius: 9, border: "1px solid #e2e8ef", fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="ensemble" name={traduire("Ensemble")} stroke="#0d1b2a" strokeWidth={2.4} dot={{ r: 3 }} connectNulls isAnimationActive={false} />
                  <Line type="monotone" dataKey="urbain" name={traduire("Urbain")} stroke="#1E6FD9" strokeWidth={2} dot={{ r: 2.5 }} connectNulls isAnimationActive={false} />
                  <Line type="monotone" dataKey="rural" name={traduire("Rural")} stroke="#2F7D4F" strokeWidth={2} dot={{ r: 2.5 }} connectNulls isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      </div>

      <Card title="Évolution régionale" sub="Taux moyens pondérés par la population · 2017-2025">
        <div style={{ height: 300 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={regionalChart} margin={{ left: 0, right: 12, top: 8, bottom: 4 }}>
              <CartesianGrid vertical={false} stroke="#eef2f6" />
              <XAxis dataKey="annee" tick={{ fontSize: 11, fill: "#5d6f80" }} />
              <YAxis
                tick={{ fontSize: 11, fill: "#5d6f80" }}
                domain={["dataMin - 3", "dataMax + 3"]}
                tickFormatter={(value: number) => `${value}`}
              />
              <Tooltip
                formatter={(value: number, name: string) => [pct(value), traduire(name)]}
                contentStyle={{ borderRadius: 9, border: "1px solid #e2e8ef", fontSize: 12 }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="activite" name={traduire("Activité")} stroke="#1E6FD9" strokeWidth={2} dot={{ r: 2.5 }} />
              <Line type="monotone" dataKey="emploi" name={traduire("Emploi")} stroke="#2F7D4F" strokeWidth={2} dot={{ r: 2.5 }} />
              <Line type="monotone" dataKey="chomage" name={traduire("Chômage")} stroke="#C4622D" strokeWidth={2.4} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="small muted" style={{ margin: "8px 0 0" }}>
          {provincesAuDessusDuSeuil} / {data.provinces.length} {traduire("provinces au-dessus du seuil indicatif de 18 % de chômage en")} {annee}.
        </p>
      </Card>

      <Card
        title="Comparaison des provinces"
        sub={`${traduire("Classement par chômage")} · ${annee} · ${traduire("évolution depuis 2017 jusqu'à")} ${data.region.dernier.annee}`}
        flush
      >
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Province</th>
                <th className="num">Population</th>
                <th className="num">Part région</th>
                <th className="num">Chômage</th>
                <th className="num">Activité</th>
                <th className="num">Emploi</th>
                <th className="num">Δ chômage 2017</th>
                <th className="num">Urbain / rural</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((p) => (
                <tr
                  key={p.code}
                  className={`clickable ${p.code === code ? "selected" : ""}`}
                  onClick={() => setCode(p.code)}
                >
                  <td>
                    <div className="strong">{p.nom}</div>
                    <div className="small muted">{p.type}</div>
                  </td>
                  <td className="num">{fmt(p.population)}</td>
                  <td className="num muted">{pct(p.part_population * 100, 1)}</td>
                  <td className="num">
                    <Badge tone={chomageTone(p.series.chomage[String(annee)])}>
                      {pct(p.series.chomage[String(annee)])}
                    </Badge>
                  </td>
                  <td className="num">{pct(p.series.activite[String(annee)])}</td>
                  <td className="num">{pct(p.series.emploi[String(annee)])}</td>
                  <td
                    className="num"
                    style={{ color: (p.evolution.delta_chomage_pts ?? 0) > 0 ? "var(--terra)" : "var(--green)" }}
                  >
                    {delta(p.evolution.delta_chomage_pts)}
                  </td>
                  <td className="num muted">{delta(p.ecart_urbain_rural.ecart)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

    </div>
    </Localiser>
  );
}
