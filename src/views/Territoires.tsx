import { useState } from "react";
import type { Dataset } from "../data";
import CarteStatistiques from "./territoires/CarteStatistiques";
import Competences from "./territoires/Competences";
import ReseauFormation from "./territoires/ReseauFormation";
import Prospectives from "./Prospectives";
import { Localiser } from "../i18n";

export type OngletTerritoire = "carte" | "competences" | "reseau" | "prospectives";

const ONGLETS: { cle: OngletTerritoire; label: string }[] = [
  { cle: "carte", label: "Carte & statistiques" },
  { cle: "competences", label: "Compétences" },
  { cle: "reseau", label: "Réseau & formation régionale" },
  { cle: "prospectives", label: "Prospectives" },
];

export default function Territoires({
  data,
  geo,
  initialSecteur,
  initialOnglet,
  initialProvince,
}: {
  data: Dataset;
  geo: GeoJSON.FeatureCollection;
  initialSecteur?: string;
  initialOnglet?: OngletTerritoire;
  initialProvince?: string;
}) {
  const [onglet, setOnglet] = useState<OngletTerritoire>(
    initialOnglet ?? (initialSecteur ? "competences" : "carte"),
  );

  return (
    <Localiser>
    <div className="view">
      <header className="view-head">
        <p className="eyebrow">Territoires & analyses</p>
        <h1 className="h1">Territoires & Analyses</h1>
        <p className="lede">
          Explorez les indicateurs du marché du travail, les compétences, le réseau de formation et
          les projections des huit provinces. Les données publiées par le HCP sont conservées ; les
          cellules non publiées restent vides.
        </p>
      </header>

      <div className="tabs territoires-tabs" role="tablist" aria-label="Sections territoriales">
        {ONGLETS.map((o) => (
          <button
            key={o.cle}
            role="tab"
            aria-selected={onglet === o.cle}
            aria-controls={`territoires-panel-${o.cle}`}
            id={`territoires-tab-${o.cle}`}
            className={onglet === o.cle ? "active" : ""}
            onClick={() => setOnglet(o.cle)}
          >
            {o.label}
          </button>
        ))}
      </div>

      <div
        key={onglet}
        id={`territoires-panel-${onglet}`}
        className="territoire-panel"
        role="tabpanel"
        aria-labelledby={`territoires-tab-${onglet}`}
      >
        {onglet === "carte" && (
          <CarteStatistiques data={data} geo={geo} initialProvince={initialProvince} />
        )}
        {onglet === "competences" && <Competences data={data} initialSecteur={initialSecteur} />}
        {onglet === "reseau" && <ReseauFormation data={data} />}
        {onglet === "prospectives" && <Prospectives data={data} />}
      </div>
    </div>
    </Localiser>
  );
}
