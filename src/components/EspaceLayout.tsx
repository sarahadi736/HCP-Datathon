import type { ReactNode } from "react";
import { Avatar, Icon, type IconName } from "./Icons";
import { Logo } from "./Logo";

export interface SectionEspace {
  cle: string;
  label: string;
  icone: IconName;
}

export function EspaceLayout({
  sections,
  section,
  onSection,
  role,
  nom,
  photo,
  sousTitre,
  tone = "candidat",
  image,
  onRetour,
  onDeconnexion,
  children,
}: {
  sections: SectionEspace[];
  section: string;
  onSection: (cle: string) => void;
  role: string;
  nom: string;
  photo?: string;
  sousTitre: string;
  tone?: "candidat" | "recruteur" | "admin";
  image?: string;
  onRetour: () => void;
  onDeconnexion: () => void;
  children: ReactNode;
}) {
  return (
    <div className={`espace espace--${tone}`}>
      <aside className="sidebar">
        <div
          className={`sidebar-head ${image ? "sidebar-head--image" : ""}`}
          style={image ? { backgroundImage: `linear-gradient(180deg, rgba(8,26,48,.55), rgba(8,26,48,.92)), url(${image})` } : undefined}
        >
          <Logo clair />
        </div>

        <div className="sidebar-user">
          <Avatar nom={nom} size={46} image={photo} />
          <div style={{ minWidth: 0 }}>
            <div className="sidebar-role">{role}</div>
            <div className="sidebar-nom">{nom}</div>
            <div className="sidebar-statut">{sousTitre}</div>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Navigation de l'espace">
          {sections.map((s) => (
            <button
              key={s.cle}
              className={`sidebar-link ${section === s.cle ? "active" : ""}`}
              onClick={() => onSection(s.cle)}
              aria-current={section === s.cle ? "page" : undefined}
            >
              <Icon name={s.icone} size={18} />
              <span>{s.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-foot">
          <button className="sidebar-link" onClick={onRetour}>
            <Icon name="home" size={18} />
            <span>Retour au site</span>
          </button>
          <button className="sidebar-link" onClick={onDeconnexion}>
            <Icon name="logout" size={18} />
            <span>Se déconnecter</span>
          </button>
        </div>
      </aside>

      <div className="espace-main">
        <header className="espace-topbar">
          <span className="region-chip region-chip--clair">
            <Icon name={tone === "admin" ? "shield" : "pin"} size={14} />
            {tone === "admin" ? "Console d'administration" : "Tanger-Tétouan-Al Hoceïma"}
          </span>
          <span className="spacer" />
          <span className="topbar-round" aria-hidden="true">
            <Icon name="bell" size={18} />
            <span className="dot" />
          </span>
          <Avatar nom={nom} size={36} image={photo} />
        </header>
        <main className="espace-content">{children}</main>
      </div>
    </div>
  );
}
