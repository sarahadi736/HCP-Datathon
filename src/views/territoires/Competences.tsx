import { useMemo, useState } from "react";
import type { Dataset, Niveau } from "../../data";
import { Badge, Card, Empty } from "../../components/ui";
import { Localiser, traduire } from "../../i18n";

const NIVEAUX: Niveau[] = ["CAP", "Technicien", "Bac+3", "Bac+5"];

export default function Competences({
  data,
  initialSecteur = "ALL",
}: {
  data: Dataset;
  initialSecteur?: string;
}) {
  const [query, setQuery] = useState("");
  const [secteur, setSecteur] = useState(initialSecteur);
  const [niveau, setNiveau] = useState<"ALL" | Niveau>("ALL");
  const [selected, setSelected] = useState<string>(
    () => data.metiers.find((metier) => metier.secteur === initialSecteur)?.code ?? data.metiers[0].code,
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.metiers
      .filter((m) => secteur === "ALL" || m.secteur === secteur)
      .filter((m) => niveau === "ALL" || m.niveau === niveau)
      .filter(
        (m) =>
          !q ||
          m.nom.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          m.competences.some((c) => c.nom.toLowerCase().includes(q)),
      );
  }, [data.metiers, query, secteur, niveau]);

  const metier = data.metiers.find((m) => m.code === selected) ?? data.metiers[0];
  const secteurInfo = data.secteurs.find((s) => s.code === metier.secteur);

  return (
    <Localiser>
    <div className="stack">
      <p className="lede" style={{ margin: 0 }}>
        Référentiel de travail de {data.metiers.length} métiers et {data.competences.length}{" "}
        compétences rattachées aux {data.secteurs.length} secteurs du pilote. Il sert à harmoniser
        les intitulés ; il n'est pas quantifié, faute de données publiques sur les effectifs par métier.
      </p>

      <div className="toolbar">
        <div className="field" style={{ flex: 1, minWidth: 220 }}>
          <label className="field-label" htmlFor="q">Recherche libre</label>
          <input
            id="q"
            className="input"
            placeholder="Ex. maintenance, HACCP, SQL, robotique…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="secteur">Secteur</label>
          <select id="secteur" className="select" value={secteur} onChange={(e) => setSecteur(e.target.value)}>
            <option value="ALL">Tous les secteurs</option>
            {data.secteurs.map((s) => (
              <option key={s.code} value={s.code}>{s.nom}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="niveau">Niveau</label>
          <select
            id="niveau"
            className="select"
            value={niveau}
            onChange={(e) => setNiveau(e.target.value as "ALL" | Niveau)}
          >
            <option value="ALL">Tous niveaux</option>
            {NIVEAUX.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
        <Badge tone="neutral">{filtered.length} métier{filtered.length > 1 ? "s" : ""}</Badge>
      </div>

      <div className="grid grid-side">
        <Card title="Référentiel" sub="Cliquez sur un métier pour ouvrir sa fiche" flush>
          {filtered.length === 0 ? (
            <Empty>Aucun métier ne correspond à ces critères.</Empty>
          ) : (
            <div className="table-wrap" style={{ maxHeight: 620, overflowY: "auto" }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Métier</th>
                    <th>Niveau</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((m) => {
                    const s = data.secteurs.find((x) => x.code === m.secteur);
                    return (
                      <tr
                        key={m.code}
                        className={`clickable ${m.code === metier.code ? "selected" : ""}`}
                        onClick={() => setSelected(m.code)}
                      >
                        <td>
                          <div className="strong">{m.nom}</div>
                          <div className="small muted">
                            <span
                              style={{
                                display: "inline-block",
                                width: 7,
                                height: 7,
                                borderRadius: 99,
                                background: s?.couleur,
                                marginRight: 6,
                              }}
                            />
                            {s?.nom} · {m.famille}
                          </div>
                        </td>
                        <td className="small muted nowrap">{m.niveau}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="stack">
          <Card
            title={metier.nom}
            sub={`${traduire(secteurInfo?.nom ?? "")} · ${traduire(metier.famille)} · ${traduire(metier.niveau)}`}
            action={<Badge tone="neutral">{metier.code}</Badge>}
          >
            <div className="stack">
              <p className="small muted" style={{ margin: 0 }}>{metier.description}</p>
              <div>
                <div className="kpi-label" style={{ marginBottom: 6 }}>
                  Compétences associées ({metier.competences.length})
                </div>
                <div className="chips">
                  {metier.competences.map((c) => (
                    <span key={c.code} className="chip" style={{ cursor: "default" }}>{c.nom}</span>
                  ))}
                </div>
              </div>
              <div className="divider" />
              <div>
                <div className="kpi-label" style={{ marginBottom: 4 }}>Secteur</div>
                <p className="small" style={{ margin: 0 }}>{secteurInfo?.description}</p>
              </div>
            </div>
          </Card>

          <Card title="Compétences les plus transversales" sub="Nombre de métiers qui les mobilisent">
            <div className="stack" style={{ maxHeight: 260, overflowY: "auto" }}>
              {[...data.competences]
                .sort((a, b) => b.metiers.length - a.metiers.length)
                .slice(0, 12)
                .map((c) => (
                  <div key={c.code} className="row" style={{ justifyContent: "space-between", gap: 8 }}>
                    <span className="small">{c.nom}</span>
                    <Badge tone="low">{c.metiers.length} métiers</Badge>
                  </div>
                ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
    </Localiser>
  );
}
