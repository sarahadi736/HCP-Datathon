import { useEffect, useMemo, useState } from "react";
import { loadData, loadOffresMarche, type Dataset, type OffresMarche } from "./data";
import { FournisseurSession, useSession } from "./session";
import Overview from "./views/Overview";
import Territoires from "./views/Territoires";
import Prospectives from "./views/Prospectives";
import Offres from "./views/Offres";
import ConnexionCandidat from "./views/ConnexionCandidat";
import ConnexionRecruteur from "./views/ConnexionRecruteur";
import ConnexionAdmin from "./views/ConnexionAdmin";
import Accueil from "./views/Accueil";
import EspaceCandidat from "./views/EspaceCandidat";
import EspaceRecruteur from "./views/EspaceRecruteur";
import EspaceAdmin from "./views/EspaceAdmin";
import { EspaceLayout, type SectionEspace } from "./components/EspaceLayout";
import Background3D from "./components/Background3D";
import { Icon } from "./components/Icons";
import { Logo } from "./components/Logo";
import type { Role } from "./api";

type ViewKey =
  | "accueil"
  | "overview"
  | "territoires"
  | "prospectives"
  | "offres"
  | "connexion-candidat"
  | "connexion-recruteur"
  | "connexion-admin"
  | "espace";

const OBSERVATOIRE: { key: ViewKey; label: string }[] = [
  { key: "overview", label: "Vue d'ensemble" },
  { key: "prospectives", label: "Prospectives" },
];

const SECTIONS: Record<Role, SectionEspace[]> = {
  candidat: [
    { cle: "tableau", label: "Tableau de bord", icone: "dashboard" },
    { cle: "profil", label: "Mon profil", icone: "user" },
    { cle: "candidatures", label: "Mes candidatures", icone: "file" },
    { cle: "recommandations", label: "Mes recommandations", icone: "star" },
    { cle: "parametres", label: "Paramètres", icone: "settings" },
  ],
  recruteur: [
    { cle: "tableau", label: "Tableau de bord", icone: "dashboard" },
    { cle: "publier", label: "Publier une offre", icone: "plus" },
    { cle: "offres", label: "Mes offres", icone: "briefcase" },
    { cle: "candidatures", label: "Candidatures", icone: "users" },
    { cle: "cvtheque", label: "Recherche de profils", icone: "search" },
    { cle: "entreprise", label: "Fiche entreprise", icone: "building" },
  ],
  admin: [{ cle: "pilotage", label: "Recruteurs & vérification", icone: "shield" }],
};

const TITRE_ROLE: Record<Role, string> = {
  candidat: "Espace candidat",
  recruteur: "Espace recruteur",
  admin: "Espace administration",
};

function Coque() {
  const { session, deconnexion } = useSession();
  const [data, setData] = useState<Dataset | null>(null);
  const [geo, setGeo] = useState<GeoJSON.FeatureCollection | null>(null);
  const [offresMarche, setOffresMarche] = useState<OffresMarche | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<ViewKey>("accueil");
  const [section, setSection] = useState("tableau");
  const [modeDemande, setModeDemande] = useState<"connexion" | "inscription">("connexion");
  const [secteurInitial, setSecteurInitial] = useState<string | undefined>();

  const role: Role | null = session?.utilisateur?.role ?? null;
  const observatoire = view === "overview" || view === "prospectives";

  useEffect(() => {
    loadData()
      .then(({ data: d, geo: g }) => {
        setData(d);
        setGeo(g);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    loadOffresMarche()
      .then(setOffresMarche)
      .catch(() => setOffresMarche(null));
  }, []);

  useEffect(() => {
    if (role && view.startsWith("connexion")) {
      setView("espace");
      setSection("tableau");
    }
  }, [role, view]);

  const nomEspace = useMemo(() => {
    if (role === "candidat" && session?.profil) {
      return `${session.profil.prenom} ${session.profil.nom}`.trim() || session.utilisateur?.email || "Candidat";
    }
    if (role === "recruteur" && session?.entreprise) {
      return session.entreprise.nom || "Mon entreprise";
    }
    if (role === "admin") return "Administration";
    return session?.utilisateur?.email ?? "Mon compte";
  }, [role, session]);

  const sousTitreEspace = useMemo(() => {
    if (role === "recruteur" && session?.entreprise) {
      return session.entreprise.statut === "verifiee"
        ? "Entreprise vérifiée"
        : session.entreprise.statut === "refusee"
          ? "Vérification refusée"
          : "Vérification en attente";
    }
    if (role === "candidat") return session?.profil?.partage.profil ? "Profil partagé" : "Profil privé";
    if (role === "admin") return "Administrateur";
    return "";
  }, [role, session]);

  function vueConnexion(r: Role) {
    return r === "recruteur"
      ? "connexion-recruteur"
      : r === "admin"
        ? "connexion-admin"
        : "connexion-candidat";
  }

  function ouvrirInscription(r: Role) {
    setModeDemande("inscription");
    setView(vueConnexion(r));
  }

  function ouvrirConnexion(r: Role = "candidat") {
    setModeDemande("connexion");
    setView(vueConnexion(r));
  }

  function ouvrirMetiers(secteur: string) {
    setSecteurInitial(secteur);
    setView("territoires");
  }

  function connecte() {
    setSection("tableau");
    setView("espace");
  }

  async function quitter() {
    await deconnexion();
    setView("accueil");
  }

  const contenuEspace = role ? (
    <>
      {role === "candidat" && (
        <EspaceCandidat
          data={data!}
          section={section}
          onSection={setSection}
          onAllerOffres={() => setView("offres")}
          onAllerTerritoires={() => setView("territoires")}
        />
      )}
      {role === "recruteur" && (
        <EspaceRecruteur data={data!} section={section} onSection={setSection} />
      )}
      {role === "admin" && <EspaceAdmin />}
    </>
  ) : null;

  if (view === "espace" && role && data) {
    return (
      <EspaceLayout
        sections={SECTIONS[role]}
        section={section}
        onSection={setSection}
        role={TITRE_ROLE[role]}
        nom={nomEspace}
        sousTitre={sousTitreEspace}
        tone={role}
        image={role === "recruteur" ? "/images/entreprise.jpg" : undefined}
        onRetour={() => setView("accueil")}
        onDeconnexion={() => void quitter()}
      >
        {contenuEspace}
      </EspaceLayout>
    );
  }

  return (
    <div className={`app ${view === "accueil" ? "app--hero" : ""}`}>
      <header className="topbar">
        <div className="topbar-inner">
          <button
            className="logo-bouton"
            onClick={() => {
              setSecteurInitial(undefined);
              setView("accueil");
            }}
            aria-label="Retour à l'accueil"
            style={{ background: "none", border: 0, padding: 0 }}
          >
            <Logo clair={view === "accueil"} />
          </button>

          <nav className="mainnav" aria-label="Navigation principale">
            <button
              className={view === "accueil" ? "active" : ""}
              onClick={() => {
                setSecteurInitial(undefined);
                setView("accueil");
              }}
            >
              Accueil
            </button>
            <button
              className={view === "territoires" ? "active" : ""}
              onClick={() => {
                setSecteurInitial(undefined);
                setView("territoires");
              }}
            >
              Territoires
            </button>
            <button
              className={observatoire ? "active" : ""}
              onClick={() => {
                setSecteurInitial(undefined);
                setView("overview");
              }}
            >
              Données & Analyses
            </button>
            <button className={view === "offres" ? "active" : ""} onClick={() => {
              setSecteurInitial(undefined);
              setView("offres");
            }}>
              Offres d'emploi
            </button>
          </nav>

          <div className="topbar-actions">
            <button
              className="topbar-round"
              onClick={() => {
                setSecteurInitial(undefined);
                setView("offres");
              }}
              aria-label="Rechercher une offre"
            >
              <Icon name="search" size={18} />
            </button>
            {role ? (
              <button
                className="user-chip"
                onClick={() => {
                  setSection("tableau");
                  setView("espace");
                }}
              >
                <span className="dot" />
                Mon espace
              </button>
            ) : (
              <button className="btn-cta" onClick={() => ouvrirConnexion()}>
                Se connecter
              </button>
            )}
          </div>
        </div>
      </header>

      {observatoire && (
        <nav className="sousnav" aria-label="Observatoire territorial">
          <div className="sousnav-inner">
            {OBSERVATOIRE.map((n) => (
              <button
                key={n.key}
                className={`nav-tab ${view === n.key ? "active" : ""}`}
                onClick={() => {
                  setSecteurInitial(undefined);
                  setView(n.key);
                }}
                aria-current={view === n.key ? "page" : undefined}
              >
                {n.label}
              </button>
            ))}
          </div>
        </nav>
      )}

      {error && (
        <main className="container">
          <div className="card">
            <div className="card-body">
              <p className="strong">Impossible de charger les données.</p>
              <p className="small muted">{error}</p>
              <p className="small muted">
                Régénérez le jeu de données avec <code>python3 pipeline/fetch_sources.py</code> puis{" "}
                <code>python3 pipeline/build_dataset.py</code>.
              </p>
            </div>
          </div>
        </main>
      )}

      {!error && (!data || !geo) && (
        <div className="loader">
          <div className="spinner" />
          Chargement des données territoriales…
        </div>
      )}

      {!error && data && geo && view === "accueil" && (
        <main>
          <Accueil
            data={data}
            onEspace={ouvrirInscription}
            onOffres={() => {
              setSecteurInitial(undefined);
              setView("offres");
            }}
            onExplorer={() => {
              setSecteurInitial(undefined);
              setView("territoires");
            }}
            onVoirMetiers={ouvrirMetiers}
          />
        </main>
      )}

      {!error && data && geo && view !== "accueil" && (
        <main className="container">
          {view === "overview" && <Overview data={data} geo={geo} />}
          {view === "territoires" && (
            <Territoires data={data} geo={geo} initialSecteur={secteurInitial} />
          )}
          {view === "prospectives" && <Prospectives data={data} />}
          {view === "offres" && (
            <Offres data={data} offresMarche={offresMarche} onConnexion={ouvrirConnexion} />
          )}
          {view === "connexion-candidat" && (
            <ConnexionCandidat
              modeInitial={modeDemande}
              onConnecte={connecte}
              onVersRecruteur={() => ouvrirConnexion("recruteur")}
              onVersAdmin={() => ouvrirConnexion("admin")}
            />
          )}
          {view === "connexion-recruteur" && (
            <ConnexionRecruteur
              modeInitial={modeDemande}
              onConnecte={connecte}
              onVersCandidat={() => ouvrirConnexion("candidat")}
              onVersAdmin={() => ouvrirConnexion("admin")}
            />
          )}
          {view === "connexion-admin" && (
            <ConnexionAdmin
              onConnecte={connecte}
              onVersCandidat={() => ouvrirConnexion("candidat")}
              onVersRecruteur={() => ouvrirConnexion("recruteur")}
            />
          )}

          <footer className="footer">
            <span>
              ATNM · {data.meta.version} · {data.meta.genere_le}
            </span>
            <span>
              Sources : HCP (RGPH 2024, enquête emploi) · geoBoundaries (ODbL) · offres ReKrute et
              Emploi.ma (collecte publique)
            </span>
          </footer>
        </main>
      )}
    </div>
  );
}

export default function App() {
  return (
    <FournisseurSession>
      <>
        <Background3D />
        <Coque />
      </>
    </FournisseurSession>
  );
}
