import { useMemo } from "react";
import type { Dataset } from "../../data";
import { Badge, Card, BarRow } from "../../components/ui";
import { Localiser, traduire } from "../../i18n";

export default function ReseauFormation({ data }: { data: Dataset }) {
  const nomProvince = (code: string) => data.provinces.find((p) => p.code === code)?.nom ?? code;

  const parProvince = useMemo(
    () =>
      data.provinces
        .map((p) => ({
          code: p.code,
          nom: p.nom,
          nb: data.formations.filter((f) => f.province === p.code).length,
        }))
        .sort((a, b) => b.nb - a.nb),
    [data.provinces, data.formations],
  );
  const maxProvince = Math.max(...parProvince.map((p) => p.nb), 1);

  const types = useMemo(() => {
    const compte = new Map<string, number>();
    for (const f of data.formations) compte.set(f.type, (compte.get(f.type) ?? 0) + 1);
    return [...compte.entries()].sort((a, b) => b[1] - a[1]);
  }, [data.formations]);

  const secteurs = useMemo(
    () => [...data.secteurs].sort((a, b) => b.nb_metiers - a.nb_metiers),
    [data.secteurs],
  );

  return (
    <Localiser>
    <div className="stack">
      <p className="lede" style={{ margin: 0 }}>
        Le réseau régional de formation recensé dans le référentiel et les filières sectorielles du
        pilote. Les établissements sont présentés à titre de référentiel ; leurs capacités par
        filière et par province ne sont pas incluses.
      </p>

      <div className="grid grid-main">
        <Card
          title="Organismes recensés"
          sub={`${data.formations.length} ${traduire("établissements")} · ${types.map(([t, n]) => `${traduire(t)} : ${n}`).join(" · ")}`}
          flush
        >
          <div className="table-wrap" style={{ maxHeight: 420, overflowY: "auto" }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Organisme</th>
                  <th>Type</th>
                  <th>Province</th>
                </tr>
              </thead>
              <tbody>
                {data.formations.map((f) => (
                  <tr key={f.code}>
                    <td className="strong">{f.organisme}</td>
                    <td><Badge tone="low">{f.type}</Badge></td>
                    <td className="small muted">{nomProvince(f.province)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="stack">
          <Card title="Couverture par province" sub="Nombre d'organismes recensés">
            <div className="stack">
              {parProvince.map((p) => (
                <BarRow
                  key={p.code}
                  label={p.nom}
                  value={p.nb}
                  max={maxProvince}
                  display={String(p.nb)}
                  color="var(--teal)"
                />
              ))}
            </div>
          </Card>
        </div>
      </div>

      <Card title="Réseau sectoriel" sub="Secteurs du pilote et métiers rattachés" flush>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Secteur</th>
                <th>Description</th>
                <th className="num">Métiers</th>
              </tr>
            </thead>
            <tbody>
              {secteurs.map((s) => (
                <tr key={s.code}>
                  <td>
                    <div className="strong">
                      <span
                        style={{
                          display: "inline-block",
                          width: 8,
                          height: 8,
                          borderRadius: 99,
                          background: s.couleur,
                          marginRight: 6,
                        }}
                      />
                      {s.nom}
                    </div>
                    <div className="small muted">{s.code}</div>
                  </td>
                  <td className="small muted">{s.description}</td>
                  <td className="num">{s.nb_metiers}</td>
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
