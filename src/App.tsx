import { useEffect, useMemo, useState } from "react";
import { loadData, loadOffresMarche, type Dataset, type OffresMarche } from "./data";
import { FournisseurSession, useSession } from "./session";
import Territoires from "./views/Territoires";
import Offres from "./views/Offres";
import ConnexionCandidat from "./views/ConnexionCandidat";
import ConnexionRecruteur from "./views/ConnexionRecruteur";
import ConnexionAdmin from "./views/ConnexionAdmin";
import Accueil from "./views/Accueil";
import EspaceCandidat from "./views/EspaceCandidat";
import EspaceRecruteur from "./views/EspaceRecruteur";
import EspaceAdmin from "./views/EspaceAdmin";
import Assistant from "./views/Assistant";
import { EspaceLayout, type SectionEspace } from "./components/EspaceLayout";
import Background3D from "./components/Background3D";
import { Icon } from "./components/Icons";
import { Logo } from "./components/Logo";
import Footer from "./components/Footer";
import ChatbotFlottant from "./components/ChatbotFlottant";
import SecuriteCompte from "./components/SecuriteCompte";
import ActionCompte from "./views/ActionCompte";
import type { Role } from "./api";
import { FournisseurLangue, Localiser, SelecteurLangue, useLangue } from "./i18n";

type ViewKey =
  | "accueil"
  | "territoires"
  | "offres"
  | "assistant"
  | "connexion-candidat"
  | "connexion-recruteur"
  | "connexion-admin"
  | "auth-action"
  | "admin-dashboard"
  | "espace";

type OngletTerritoire = "carte" | "competences" | "reseau" | "prospectives";
type NavigationTerritoire = {
  onglet?: OngletTerritoire;
  secteur?: string;
  province?: string;
};

function vueDepuisUrl(): ViewKey {
  const chemin = window.location.pathname.replace(/\/+$/, "") || "/";
  if (chemin === "/admin/login") return "connexion-admin";
  if (chemin === "/admin/dashboard") return "admin-dashboard";
  if (chemin === "/verify-email" || chemin === "/reset-password") return "auth-action";
  return "accueil";
}

const SECTIONS: Record<Role, SectionEspace[]> = {
  candidat: [
    { cle: "tableau", label: "Tableau de bord", icone: "dashboard" },
    { cle: "profil", label: "Mon profil", icone: "user" },
    { cle: "candidatures", label: "Mes candidatures", icone: "file" },
    { cle: "recommandations", label: "Mes recommandations", icone: "star" },
    { cle: "assistant", label: "ATLAS", icone: "sparkles" },
    { cle: "parametres", label: "Paramètres", icone: "settings" },
  ],
  recruteur: [
    { cle: "tableau", label: "Tableau de bord", icone: "dashboard" },
    { cle: "publier", label: "Publier une offre", icone: "plus" },
    { cle: "offres", label: "Mes offres", icone: "briefcase" },
    { cle: "candidatures", label: "Candidatures", icone: "users" },
    { cle: "cvtheque", label: "Recherche de profils", icone: "search" },
    { cle: "assistant", label: "ATLAS", icone: "sparkles" },
    { cle: "entreprise", label: "Fiche entreprise", icone: "building" },
    { cle: "parametres", label: "Sécurité du compte", icone: "settings" },
  ],
  admin: [
    { cle: "pilotage", label: "Recruteurs & vérification", icone: "shield" },
    { cle: "assistant", label: "ATLAS", icone: "sparkles" },
    { cle: "securite", label: "Sécurité du compte", icone: "settings" },
  ],
};

const TITRE_ROLE: Record<Role, string> = {
  candidat: "Espace candidat",
  recruteur: "Espace recruteur",
  admin: "Espace administration",
};

function Coque() {
  const { session, chargement: chargementSession, deconnexion } = useSession();
  const [data, setData] = useState<Dataset | null>(null);
  const [geo, setGeo] = useState<GeoJSON.FeatureCollection | null>(null);
  const [offresMarche, setOffresMarche] = useState<OffresMarche | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<ViewKey>(vueDepuisUrl);
  const [section, setSection] = useState("tableau");
  const [modeDemande, setModeDemande] = useState<"connexion" | "inscription">("connexion");
  const [territoireInitial, setTerritoireInitial] = useState<NavigationTerritoire>({});

  const role: Role | null = session?.utilisateur?.role ?? null;

  function remonterPage() {
    if (window.location.hash) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
    window.scrollTo(0, 0);
  }

  useEffect(() => {
    const chemin =
      view === "connexion-admin"
        ? "/admin/login"
        : view === "admin-dashboard"
          ? "/admin/dashboard"
          : window.location.pathname.startsWith("/admin/")
            ? "/"
            : null;
    if (chemin && window.location.pathname !== chemin) {
      window.history.pushState(null, "", chemin);
    } else if (
      view !== "auth-action" &&
      ["/verify-email", "/reset-password"].includes(window.location.pathname)
    ) {
      window.history.replaceState(null, "", "/");
    }
  }, [view]);

  useEffect(() => {
    const synchroniserVue = () => setView(vueDepuisUrl());
    window.addEventListener("popstate", synchroniserVue);
    return () => window.removeEventListener("popstate", synchroniserVue);
  }, []);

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
    if (role && view.startsWith("connexion") && view !== "connexion-admin") {
      setView(role === "admin" ? "admin-dashboard" : "espace");
      setSection("tableau");
    }
  }, [role, view]);

  useEffect(() => {
    if (view === "connexion-admin" && role === "admin") {
      setView("admin-dashboard");
      setSection("tableau");
    } else if (view === "admin-dashboard" && !chargementSession && role !== "admin") {
      setView("connexion-admin");
    }
  }, [chargementSession, role, view]);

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
    setTerritoireInitial({});
    setModeDemande("inscription");
    setView(vueConnexion(r));
    remonterPage();
  }

  function ouvrirConnexion(r: Role = "candidat") {
    setTerritoireInitial({});
    setModeDemande("connexion");
    setView(vueConnexion(r));
    remonterPage();
  }

  function ouvrirTerritoires(initial: NavigationTerritoire = {}) {
    setTerritoireInitial(initial);
    setView("territoires");
    remonterPage();
  }

  function ouvrirMetiers(secteur: string) {
    ouvrirTerritoires({ onglet: "competences", secteur });
  }

  function ouvrirOffres() {
    setTerritoireInitial({});
    setView("offres");
    remonterPage();
  }

  function ouvrirAccueil() {
    setTerritoireInitial({});
    setView("accueil");
    remonterPage();
  }

  function ouvrirAssistant() {
    setTerritoireInitial({});
    setView("assistant");
    remonterPage();
  }

  function connecte(roleConnecte: Role) {
    setSection("tableau");
    setView(roleConnecte === "admin" ? "admin-dashboard" : "espace");
  }

  async function quitter() {
    await deconnexion();
    ouvrirAccueil();
  }

  const contenuEspace = role ? (
    <>
      {section === "assistant" && <Assistant onConnexion={() => ouvrirConnexion("candidat")} />}
      {section !== "assistant" && role === "candidat" && (
        <EspaceCandidat
          data={data!}
          offresMarche={offresMarche}
          section={section}
          onSection={setSection}
          onAllerOffres={ouvrirOffres}
          onAllerTerritoires={() => ouvrirTerritoires()}
        />
      )}
      {section === "parametres" && role === "recruteur" && <SecuriteCompte />}
      {section !== "assistant" && section !== "parametres" && role === "recruteur" && (
        <EspaceRecruteur data={data!} section={section} onSection={setSection} />
      )}
      {section === "securite" && role === "admin" && <SecuriteCompte />}
      {section !== "assistant" && section !== "securite" && role === "admin" && <EspaceAdmin />}
    </>
  ) : null;

  if (view === "auth-action") {
    return <ActionCompte onConnexion={() => ouvrirConnexion("candidat")} />;
  }

  if (
    (view === "espace" && role) ||
    (view === "admin-dashboard" && role === "admin")
  ) {
    if (!data) {
      return error ? (
        <main className="container">
          <div className="card">
            <div className="card-body">
              <p className="strong">Impossible de charger les données.</p>
              <p className="small muted">{error}</p>
            </div>
          </div>
        </main>
      ) : (
        <div className="loader">
          <div className="spinner" />
          Chargement des données territoriales…
        </div>
      );
    }
    return (
      <EspaceLayout
        sections={SECTIONS[role]}
        section={section}
        onSection={setSection}
        role={TITRE_ROLE[role]}
        nom={nomEspace}
        photo={
          role === "candidat"
            ? session?.profil?.photo ? "/api/candidat/photo" : undefined
            : session?.utilisateur?.photo ? "/api/espace/photo" : undefined
        }
        sousTitre={sousTitreEspace}
        tone={role}
        image={role === "recruteur" ? "/images/entreprise.jpg" : undefined}
        onRetour={ouvrirAccueil}
        onDeconnexion={() => void quitter()}
        onAllerOffres={ouvrirOffres}
      >
        {contenuEspace}
      </EspaceLayout>
    );
  }

  return (
    <Localiser>
    <div className={`app ${view === "accueil" ? "app--hero" : ""}`}>
      {view !== "connexion-admin" && view !== "admin-dashboard" && <header className="topbar">
        <div className="topbar-inner">
          <button
            className="logo-bouton"
            onClick={() => {
              ouvrirAccueil();
            }}
            aria-label="Retour à l'accueil"
            style={{ background: "none", border: 0, padding: 0 }}
          >
            <Logo clair={view === "accueil"} />
          </button>

          <nav className="mainnav" aria-label="Navigation principale">
            <button
              className={view === "accueil" ? "active" : ""}
              onClick={ouvrirAccueil}
            >
              Accueil
            </button>
            <button
              className={view === "territoires" ? "active" : ""}
              onClick={() => ouvrirTerritoires()}
            >
              Territoires & Analyses
            </button>
            <button className={view === "offres" ? "active" : ""} onClick={ouvrirOffres}>
              Offres d'emploi
            </button>
            <button className={view === "assistant" ? "active" : ""} onClick={ouvrirAssistant}>
              Votre assistant ATLAS
            </button>
          </nav>

          <div className="topbar-actions">
            <SelecteurLangue />
            <button
              className="topbar-round"
              onClick={ouvrirOffres}
              aria-label="Rechercher une offre"
            >
              <Icon name="search" size={18} />
            </button>
            {role ? (
              <button
                className="user-chip"
                onClick={() => {
                  setSection("tableau");
                  setView(role === "admin" ? "admin-dashboard" : "espace");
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
      </header>}

      {view === "connexion-admin" && (
        <main className="admin-login-main">
          <ConnexionAdmin onConnecte={connecte} />
        </main>
      )}

      {view !== "connexion-admin" && error && (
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

      {view !== "connexion-admin" && !error && (!data || !geo) && (
        <div className="loader">
          <div className="spinner" />
          Chargement des données territoriales…
        </div>
      )}

      {view !== "connexion-admin" && !error && data && geo && view === "accueil" && (
        <main>
          <Accueil
            data={data}
            onEspace={ouvrirInscription}
            onOffres={ouvrirOffres}
            onExplorer={() => ouvrirTerritoires()}
            onVoirMetiers={ouvrirMetiers}
          />
        </main>
      )}

      {view === "accueil" && !error && data && geo && (
        <Footer
          variant="full"
          onAccueil={ouvrirAccueil}
          onTerritoires={() => ouvrirTerritoires()}
          onProvince={(province) => ouvrirTerritoires({ onglet: "carte", province })}
          onCompetences={(secteur) => ouvrirTerritoires({ onglet: "competences", secteur })}
          onFormation={() => ouvrirTerritoires({ onglet: "reseau" })}
          onOffres={ouvrirOffres}
          onInscription={ouvrirInscription}
          onAssistant={ouvrirAssistant}
        />
      )}

      {view !== "connexion-admin" && !error && data && geo && view !== "accueil" && (
        <main className="container">
          {view === "territoires" && (
            <Territoires
              data={data}
              geo={geo}
              initialSecteur={territoireInitial.secteur}
              initialOnglet={territoireInitial.onglet}
              initialProvince={territoireInitial.province}
            />
          )}
          {view === "offres" && (
            <Offres data={data} offresMarche={offresMarche} onConnexion={ouvrirConnexion} />
          )}
          {view === "assistant" && <Assistant onConnexion={() => ouvrirConnexion("candidat")} />}
          {view === "connexion-candidat" && (
            <ConnexionCandidat
              modeInitial={modeDemande}
              onConnecte={connecte}
              onVersRecruteur={() => ouvrirConnexion("recruteur")}
            />
          )}
          {view === "connexion-recruteur" && (
            <ConnexionRecruteur
              modeInitial={modeDemande}
              onConnecte={connecte}
              onVersCandidat={() => ouvrirConnexion("candidat")}
            />
          )}

          {view !== "admin-dashboard" && (
            <Footer variant="compact" version={data.meta.version} generatedAt={data.meta.genere_le} />
          )}
        </main>
      )}
    </div>
    </Localiser>
  );
}

function AppInteractive() {
  const { langue } = useLangue();
  return (
    <div className="app-locale" data-langue={langue}>
      <Background3D />
      <Coque />
      <ChatbotFlottant />
    </div>
  );
}

export default function App() {
  return (
    <FournisseurSession>
      <FournisseurLangue>
        <AppInteractive />
      </FournisseurLangue>
    </FournisseurSession>
  );
}
