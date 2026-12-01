import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icons";
import { Logo } from "./Logo";
import { COORDONNEES_SITE } from "../config/site";

type Props =
  | {
      variant: "compact";
      version: string;
      generatedAt: string;
    }
  | {
      variant: "full";
      onAccueil: () => void;
      onTerritoires: () => void;
      onProvince: (code: string) => void;
      onCompetences: (secteur?: string) => void;
      onFormation: () => void;
      onOffres: () => void;
      onInscription: (role: "candidat" | "recruteur") => void;
      onAssistant: () => void;
    };

type LienProps = {
  label: string;
  onClick?: () => void;
  href?: string;
};

const TERRITOIRES = [
  { nom: "Tanger-Assilah", code: "TNG" },
  { nom: "Tétouan", code: "TET" },
  { nom: "Al Hoceïma", code: "HOC" },
  { nom: "M'diq-Fnideq", code: "MDF" },
  { nom: "Fahs-Anjra", code: "FAH" },
  { nom: "Larache", code: "LAR" },
  { nom: "Chefchaouen", code: "CHE" },
  { nom: "Ouezzane", code: "OUZ" },
];

const SECTEURS = [
  { nom: "Industrie & Automobile", code: "AUT" },
  { nom: "Agriculture & Pêche", code: "AGRO" },
  { nom: "Tourisme & Hôtellerie", code: "TOUR" },
  { nom: "Commerce & Services" },
  { nom: "Transport & Logistique", code: "LOG" },
  { nom: "Digital & Technologie", code: "NUM" },
  { nom: "BTP & Construction" },
];

const RESEAUX: { cle: keyof typeof COORDONNEES_SITE.reseauxSociaux; label: string }[] = [
  { cle: "linkedin", label: "LinkedIn" },
  { cle: "instagram", label: "Instagram" },
  { cle: "facebook", label: "Facebook" },
  { cle: "github", label: "GitHub" },
];

function Lien({ label, onClick, href }: LienProps) {
  const contenu = (
    <>
      <span>{label}</span>
      <Icon name="arrow" size={14} className="site-footer-link-arrow" />
    </>
  );

  if (href) {
    return <a className="site-footer-link" href={href}>{contenu}</a>;
  }
  if (!onClick) {
    return <span className="site-footer-link site-footer-link--static">{label}</span>;
  }
  return (
    <button type="button" className="site-footer-link" onClick={onClick}>
      {contenu}
    </button>
  );
}

function Colonne({
  titre,
  icone,
  children,
}: {
  titre: string;
  icone: IconName;
  children: ReactNode;
}) {
  return (
    <section className="site-footer-column">
      <h2 className="site-footer-heading">
        <Icon name={icone} size={17} />
        <span>{titre}</span>
      </h2>
      <div className="site-footer-links">{children}</div>
    </section>
  );
}

function IconeSociale({ reseau }: { reseau: keyof typeof COORDONNEES_SITE.reseauxSociaux }) {
  const formes: Record<typeof reseau, ReactNode> = {
    linkedin: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <path d="M8 10v7M8 7.5h.01M12 17v-4a2 2 0 1 1 4 0v4M12 10v7" />
      </>
    ),
    instagram: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r=".5" />
      </>
    ),
    facebook: <path d="M14.5 21v-8h3l.5-4h-3.5V7c0-1.2.4-2 2-2H18V2.3c-.8-.1-1.7-.2-2.7-.2-2.8 0-4.8 1.7-4.8 5V9H8v4h2.5v8z" />,
    github: (
      <>
        <path d="M9 19c-4.4 1.4-4.4-2.5-6.2-3m12.4 6v-3.4a3 3 0 0 0-.8-2.3c2.7-.3 5.6-1.3 5.6-6a4.7 4.7 0 0 0-1.2-3.2 4.3 4.3 0 0 0-.1-3.2s-1-.3-3.3 1.2a11.5 11.5 0 0 0-6 0C7.1 3.6 6 3.9 6 3.9a4.3 4.3 0 0 0-.1 3.2 4.7 4.7 0 0 0-1.2 3.3c0 4.6 2.9 5.6 5.6 5.9a3 3 0 0 0-.8 2.3V22" />
      </>
    ),
  };

  return (
    <svg
      className="site-footer-social-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {formes[reseau]}
    </svg>
  );
}

export default function Footer(props: Props) {
  if (props.variant === "compact") {
    return (
      <footer className="footer">
        <span>ATNM · {props.version} · {props.generatedAt}</span>
      </footer>
    );
  }

  const {
    onAccueil,
    onTerritoires,
    onProvince,
    onCompetences,
    onFormation,
    onOffres,
    onInscription,
    onAssistant,
  } = props;

  return (
    <footer className="site-footer" aria-label="Pied de page">
      <div className="site-footer-inner">
        <div className="site-footer-grid">
          <section className="site-footer-brand">
            <button type="button" className="site-footer-logo" onClick={onAccueil} aria-label="ATNM — Accueil">
              <Logo clair sousTitre={false} />
            </button>
            <p className="site-footer-description">
              Une plateforme régionale qui connecte les talents, les entreprises et les opportunités
              professionnelles de Tanger–Tétouan–Al Hoceïma.
            </p>
          </section>

          <Colonne titre="Navigation" icone="home">
            <Lien label="Accueil" onClick={onAccueil} />
            <Lien label="À propos d'ATNM" href="#publics" />
            <Lien label="Territoires & Analyses" onClick={onTerritoires} />
            <Lien label="Talents & Compétences" onClick={() => onCompetences()} />
            <Lien label="Offres d'emploi" onClick={onOffres} />
          </Colonne>

          <Colonne titre="Nos services" icone="briefcase">
            <Lien label="Espace candidat" onClick={() => onInscription("candidat")} />
            <Lien label="Espace entreprise" onClick={() => onInscription("recruteur")} />
            <Lien label="Recherche d'emploi" onClick={onOffres} />
            <Lien label="Orientation professionnelle" onClick={onAssistant} />
            <Lien label="Assistant intelligent" onClick={onAssistant} />
          </Colonne>

          <Colonne titre="Nos territoires" icone="map">
            {TERRITOIRES.map(({ nom, code }) => (
              <Lien key={code} label={nom} onClick={() => onProvince(code)} />
            ))}
          </Colonne>

          <Colonne titre="Secteurs d'activité" icone="building">
            {SECTEURS.map(({ nom, code }) => (
              <Lien
                key={nom}
                label={nom}
                onClick={code ? () => onCompetences(code) : undefined}
              />
            ))}
          </Colonne>

          <div className="site-footer-column">
            <Colonne titre="Ressources" icone="chart">
              <Lien label="Statistiques régionales" onClick={onTerritoires} />
              <Lien label="Indicateurs socio-économiques" onClick={onTerritoires} />
              <Lien label="Formation professionnelle" onClick={onFormation} />
              <Lien label="Guide des métiers" onClick={() => onCompetences()} />
              <Lien label="Aide et assistance" onClick={onAssistant} />
            </Colonne>
            <section className="site-footer-contact">
              <h2 className="site-footer-heading">
                <Icon name="pin" size={17} />
                <span>Contactez-nous</span>
              </h2>
              <div className="site-footer-links">
                {COORDONNEES_SITE.email && (
                  <a className="site-footer-contact-line" href={`mailto:${COORDONNEES_SITE.email}`}>
                    <Icon name="mail" size={16} />
                    <span>{COORDONNEES_SITE.email}</span>
                  </a>
                )}
                {COORDONNEES_SITE.telephone && (
                  <a className="site-footer-contact-line" href={`tel:${COORDONNEES_SITE.telephone}`}>
                    <Icon name="phone" size={16} />
                    <span>{COORDONNEES_SITE.telephone}</span>
                  </a>
                )}
                {COORDONNEES_SITE.localisation && (
                  <p className="site-footer-contact-line">
                    <Icon name="pin" size={16} />
                    <span>{COORDONNEES_SITE.localisation}</span>
                  </p>
                )}
                <div className="site-footer-socials">
                  {RESEAUX.map(({ cle, label }) => {
                    const href = COORDONNEES_SITE.reseauxSociaux[cle];
                    return href ? (
                      <a
                        key={cle}
                        className="site-footer-social"
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={label}
                        title={label}
                      >
                        <IconeSociale reseau={cle} />
                      </a>
                    ) : null;
                  })}
                </div>
              </div>
            </section>
          </div>
        </div>

        <div className="site-footer-bottom">
          <p>© 2026 ATNM — Tous droits réservés.</p>
          <div className="site-footer-legal" aria-label="Informations légales">
            <span>Politique de confidentialité</span>
            <span>Conditions d'utilisation</span>
            <span>Mentions légales</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
