import { useState } from "react";
import type { Dataset } from "../data";
import CarteStatistiques from "./territoires/CarteStatistiques";
import Competences from "./territoires/Competences";
import ReseauFormation from "./territoires/ReseauFormation";

type Onglet = "carte" | "competences" | "reseau";

const ONGLETS: { cle: Onglet; label: string }[] = [
  { cle: "carte", label: "Carte & statistiques" },
  { cle: "competences", label: "Compétences" },
  { cle: "reseau", label: "Réseau & formation régionale" },
];

export default function Territoires({
  data,
  geo,
  initialSecteur,
}: {
  data: Dataset;
  geo: GeoJSON.FeatureCollection;
  initialSecteur?: string;
}) {
  const [onglet, setOnglet] = useState<Onglet>(initialSecteur ? "competences" : "carte");

  return (
    <div className="view">
      <header className="view-head">
        <p className="eyebrow">Territoire & statistiques</p>
        <h1 className="h1">Territoires</h1>
        <p className="lede">
          Les huit provinces de la région : carte des indicateurs, référentiel de compétences et
          réseau de formation. Les valeurs proviennent des fichiers du HCP ; les cellules non
          publiées restent vides.
        </p>
      </header>

      <div className="tabs" role="tablist" aria-label="Sections du territoire">
        {ONGLETS.map((o) => (
          <button
            key={o.cle}
            role="tab"
            aria-selected={onglet === o.cle}
            className={onglet === o.cle ? "active" : ""}
            onClick={() => setOnglet(o.cle)}
          >
            {o.label}
          </button>
        ))}
      </div>

      <div style={{ marginTop: 18 }}>
        {onglet === "carte" && <CarteStatistiques data={data} geo={geo} />}
        {onglet === "competences" && <Competences data={data} initialSecteur={initialSecteur} />}
        {onglet === "reseau" && <ReseauFormation data={data} />}
      </div>
    </div>
  );
}
