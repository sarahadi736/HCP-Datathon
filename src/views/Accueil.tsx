import { useState } from "react";
import type { Dataset } from "../data";
import { fmt, pct } from "../data";
import { Icon, type IconName } from "../components/Icons";
import { Localiser, traduire } from "../i18n";

const ICONES_SECTEURS: Record<string, IconName> = {
  LOG: "map",
  AUT: "building",
  AERO: "trend",
  TEX: "briefcase",
  AGRO: "sparkles",
  TOUR: "users",
  NUM: "chart",
  ENR: "trend",
};

const IMAGES_SECTEURS: Record<string, { src: string; alt: string }> = {
  LOG: {
    src: "/images/secteur-log.png",
    alt: "Préparation et déplacement de marchandises dans un entrepôt",
  },
  AUT: {
    src: "/images/secteur-aut.png",
    alt: "Chaîne de montage automobile avec plusieurs véhicules en fabrication",
  },
  AERO: {
    src: "/images/secteur-aero.png",
    alt: "Équipe de contrôle aéronautique face aux avions sur un tarmac",
  },
  TEX: {
    src: "/images/secteur-tex.png",
    alt: "Ouvriers travaillant à la confection de vêtements en atelier",
  },
  AGRO: {
    src: "/images/secteur-agro.png",
    alt: "Producteur agricole présentant des produits frais",
  },
  TOUR: {
    src: "/images/secteur-tour.png",
    alt: "Accueil de voyageurs à proximité d'un véhicule de transport touristique",
  },
  NUM: {
    src: "/images/secteur-num.png",
    alt: "Illustration des technologies numériques et de l'analyse de données",
  },
  ENR: {
    src: "/images/secteur-enr.png",
    alt: "Techniciens devant des éoliennes et des panneaux solaires",
  },
};

export default function Accueil({
  data,
  onEspace,
  onOffres,
  onExplorer,
  onVoirMetiers,
}: {
  data: Dataset;
  onEspace: (role: "candidat" | "recruteur") => void;
  onOffres: () => void;
  onExplorer: () => void;
  onVoirMetiers: (secteur: string) => void;
}) {
  const [consentement, setConsentement] = useState(false);
  const chomage = data.region.dernier.taux_chomage;

  return (
    <Localiser>
    <div className="accueil">
      <section className="hero-landing">
        <div className="hero-photo" aria-hidden="true">
          <img src="/images/tanger-hero.png" alt="" />
          <span className="hero-photo-blend" />
        </div>
        <span className="hero-aurora-orb hero-aurora-orb--ocean" aria-hidden="true" />
        <span className="hero-aurora-orb hero-aurora-orb--sand" aria-hidden="true" />
        <span className="hero-aurora-orb hero-aurora-orb--teal" aria-hidden="true" />
        <div className="hero-landing-inner">
          <div className="hero-copy hero-glass-panel">
            <span className="hero-region-badge">
              <Icon name="pin" size={15} />
              Tanger-Tétouan-Al Hoceïma
            </span>
            <h1 className="hero-title">
              <span className="hero-title-main">
                L'intelligence territoriale
              </span>
              <span className="hero-title-secondary">
                au service des talents, des entreprises et de l'entrepreneuriat.
              </span>
            </h1>
            <div className="hero-title-line" />
            <p>
              Des données aux opportunités, des compétences à la réussite : construisons le Nord de demain.
            </p>
            <div className="hero-actions">
              <button className="hero-button hero-button--primary" type="button" onClick={onExplorer}>
                Explorer l'Atlas <Icon name="arrow" size={16} />
              </button>
              <a className="hero-button hero-button--secondary" href="#publics">
                Découvrir la plateforme <Icon name="arrow" size={16} />
              </a>
            </div>
          </div>
          <div className="hero-photo-reserve" aria-hidden="true" />
        </div>
        <svg
          className="hero-transition-waves"
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            className="hero-wave hero-wave--sky"
            d="M0 75C180 25 300 110 490 82S800 35 990 74s305 30 450-18v104H0Z"
          />
          <path
            className="hero-wave hero-wave--emerald"
            d="M0 104c170 36 310-45 510-29s315 52 500 24 300-54 430-14v61H0Z"
          />
          <path
            className="hero-wave hero-wave--white"
            d="M0 128c220-25 350 22 560 8s330-36 515-17 245 18 365 3v24H0Z"
          />
        </svg>
      </section>

      <section className="audience-section" id="publics">
        <div className="audience-section-inner">
          <header className="audience-head">
            <h2>ATNM s'adresse à ceux qui font le Nord</h2>
            <p>
              Chercheurs d'emploi, entreprises et institutions disposent chacun d'un espace dédié,
              avec ses outils et son langage.
            </p>
          </header>
          <div className="audience-grid">
            <button
              type="button"
              className="audience-card audience-card--candidate"
              onClick={() => onEspace("candidat")}
              aria-label="Espace candidat"
            >
              <span className="audience-photo-wrap" aria-hidden="true">
                <img
                  className="audience-photo"
                  src="/images/espace-candidat-portrait.jpg"
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
              </span>
              <span className="audience-card-content">
                <span className="audience-card-icon audience-card-icon--candidate" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m2 9 10-5 10 5-10 5L2 9Z" />
                    <path d="M6 11v5c3.6 2.4 8.4 2.4 12 0v-5" />
                    <path d="M22 9v6" />
                  </svg>
                </span>
                <span className="audience-card-title">Espace candidat</span>
              </span>
              <span className="audience-card-arrow audience-card-arrow--candidate" aria-hidden="true">
                <Icon name="arrow" size={20} />
              </span>
            </button>

            <button
              type="button"
              className="audience-card audience-card--company"
              onClick={() => onEspace("recruteur")}
              aria-label="Espace recruteur"
            >
              <span className="audience-photo-wrap" aria-hidden="true">
                <img
                  className="audience-photo"
                  src="/images/espace-recruteur-portrait.jpg"
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
              </span>
              <span className="audience-card-content">
                <span className="audience-card-icon audience-card-icon--company" aria-hidden="true">
                  <Icon name="briefcase" size={25} />
                </span>
                <span className="audience-card-title">Espace recruteur</span>
              </span>
              <span className="audience-card-arrow audience-card-arrow--company" aria-hidden="true">
                <Icon name="arrow" size={20} />
              </span>
            </button>
          </div>

        </div>
      </section>

      <section className="moteurs-section">
        <header className="moteurs-head">
          <h2>Les moteurs du Nord</h2>
          <p>
            Du port de Tanger Med à l'agroalimentaire du Rif, les filières qui structurent l'emploi
            régional et les métiers associés dans le référentiel ATNM.
          </p>
        </header>
        <div className="moteurs-grid">
          {data.secteurs.map((secteur) => {
            const image = IMAGES_SECTEURS[secteur.code];
            return (
              <article className="moteur-card" key={secteur.code}>
                <div
                  className={`moteur-visual${image ? " moteur-visual--photo" : ""}`}
                  style={{ background: `linear-gradient(135deg, ${secteur.couleur}, #0b2440)` }}
                >
                  {image ? (
                    <img
                      className="moteur-photo"
                      src={image.src}
                      alt={image.alt}
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <>
                      <span className="moteur-code" aria-hidden="true">{secteur.code}</span>
                      <span className="moteur-visual-icon" aria-hidden="true">
                        <Icon name={ICONES_SECTEURS[secteur.code] ?? "building"} size={86} strokeWidth={1.2} />
                      </span>
                    </>
                  )}
                  <span className="moteur-badge">{secteur.code}</span>
                </div>
                <div className="moteur-content">
                  <h3>{secteur.nom}</h3>
                  <p>{secteur.description}</p>
                  <div className="moteur-footer">
                    <span>
                      {secteur.metiers.length} {traduire(secteur.metiers.length === 1 ? "métier référencé" : "métiers référencés")}
                    </span>
                    <button
                      type="button"
                      className="moteur-link"
                      onClick={() => onVoirMetiers(secteur.code)}
                      aria-label={`${traduire("Voir les métiers du secteur")} ${traduire(secteur.nom)}`}
                    >
                      Voir les métiers <Icon name="arrow" size={16} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="verification-section">
        <header className="verification-head">
          <div>
            <h2>Le Nord en données vérifiables</h2>
            <p>
              Chaque indicateur provient d'une publication officielle, avec sa source, son année et
              sa définition.
            </p>
          </div>
          <span className="verification-source">HCP · RGPH 2024</span>
        </header>
        <div className="verification-grid">
          <article className="verification-card">
            <div className="verification-card-top">
              <span className="verification-icon verification-icon--blue"><Icon name="users" size={22} /></span>
              <span>HCP · RGPH 2024</span>
            </div>
            <strong className="verification-value">{fmt(data.meta.population_region)}</strong>
            <h3>habitants dans la région</h3>
            <p>Population légale au 1er septembre 2024. Il s'agit d'une photographie censitaire, non d'une série annuelle.</p>
          </article>
          <article className="verification-card">
            <div className="verification-card-top">
              <span className="verification-icon verification-icon--teal"><Icon name="map" size={22} /></span>
              <span>Découpage administratif</span>
            </div>
            <strong className="verification-value">{fmt(data.provinces.length)}</strong>
            <h3>provinces et préfectures couvertes</h3>
            <p>Les huit territoires du périmètre régional définis par le découpage administratif.</p>
          </article>
          <article className="verification-card">
            <div className="verification-card-top">
              <span className="verification-icon verification-icon--sky"><Icon name="trend" size={22} /></span>
              <span>HCP · {data.region.dernier.annee}</span>
            </div>
            <strong className="verification-value">{pct(data.region.dernier.taux_activite)}</strong>
            <h3>taux d'activité régional</h3>
            <p>Part des actifs dans la population de 15 ans et plus, calculée comme moyenne pondérée par la population des provinces.</p>
          </article>
          <article className="verification-card">
            <div className="verification-card-top">
              <span className="verification-icon verification-icon--amber"><Icon name="chart" size={22} /></span>
              <span>HCP · {data.region.dernier.annee}</span>
            </div>
            <strong className="verification-value">{pct(chomage)}</strong>
            <h3>taux de chômage régional</h3>
            <p>Part des chômeurs dans la population active, estimée par l'enquête du HCP.</p>
          </article>
        </div>
      </section>

      <section className="accueil-rejoindre">
        <div className="rejoindre-visuel" role="presentation" />
        <div className="rejoindre-carte">
          <span className="rejoindre-icone">
            <Icon name="shield" size={24} />
          </span>
          <h2>Rejoindre ATNM ?</h2>
          <p>
            Souhaitez-vous partager vos informations pour recevoir des opportunités
            professionnelles dans votre région ?
          </p>
          <label className="consent-line">
            <input
              type="checkbox"
              checked={consentement}
              onChange={(e) => setConsentement(e.target.checked)}
            />
            <span>
              J'accepte volontairement la création d'un profil et le traitement de mes données.
              <span className="small muted" style={{ display: "block" }}>
                Vous gardez le contrôle : le partage est désactivé par défaut et révocable.
              </span>
            </span>
          </label>
          <div className="rejoindre-actions">
            <button className="btn" onClick={onOffres}>
              Non, merci
            </button>
            <button
              className="btn primary"
              disabled={!consentement}
              onClick={() => onEspace("candidat")}
            >
              Oui, je m'inscris
            </button>
          </div>
        </div>
      </section>

    </div>
    </Localiser>
  );
}
