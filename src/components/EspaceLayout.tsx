import { useEffect, useState, type ReactNode } from "react";
import { api, type Notification } from "../api";
import { Avatar, Icon, type IconName } from "./Icons";
import { Logo } from "./Logo";
import { Localiser, SelecteurLangue, localeCourante, traduire } from "../i18n";

export interface SectionEspace {
  cle: string;
  label: string;
  icone: IconName;
}

function traduireMessageNotification(notification: Notification): string {
  const { type, message } = notification;
  if (type === "offre_plateforme") {
    return message.replace(/ · publiée sur ATNM$/, ` · ${traduire("publiée sur ATNM")}`);
  }
  if (type === "expiration_offre") {
    return message.replace(/ · échéance le /, ` · ${traduire("échéance le")} `);
  }
  if (type === "nouvelle_candidature") {
    const candidature = /^Une candidature a été déposée pour « (.*) »\.$/.exec(message);
    if (candidature) return `${traduire("Une candidature a été déposée pour")} « ${candidature[1]} ».`;
  }
  if (type === "contact_entreprise") {
    const entreprise = /^(.+) souhaite entrer en contact avec vous\.$/.exec(message);
    if (entreprise) return `${entreprise[1]} ${traduire("souhaite entrer en contact avec vous")}.`;
  }
  if (type === "statut_candidature") {
    const candidature = /^Votre candidature pour « (.*) » est maintenant (.+)\.$/.exec(message);
    if (candidature) {
      return `${traduire("Votre candidature pour")} « ${candidature[1]} » ${traduire("est maintenant")} ${traduire(candidature[2])}.`;
    }
  }
  return traduire(message);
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
  onAllerOffres,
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
  onAllerOffres: () => void;
  children: ReactNode;
}) {
  const notificationsActives = tone === "candidat" || tone === "recruteur";
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [nbNonLues, setNbNonLues] = useState(0);
  const [notificationsOuvertes, setNotificationsOuvertes] = useState(false);
  const [erreurNotifications, setErreurNotifications] = useState<string | null>(null);

  useEffect(() => {
    setNotifications([]);
    setNbNonLues(0);
    setNotificationsOuvertes(false);
    setErreurNotifications(null);
    if (!notificationsActives) return;
    let actif = true;
    const charger = async () => {
      try {
        const resultat = await api.notifications();
        if (actif) {
          setNotifications(resultat.notifications);
          setNbNonLues(resultat.nonLues);
          setErreurNotifications(null);
        }
      } catch (e) {
        if (actif) setErreurNotifications(e instanceof Error ? e.message : "Chargement des notifications impossible.");
      }
    };
    void charger();
    const minuterie = window.setInterval(() => void charger(), 60_000);
    return () => {
      actif = false;
      window.clearInterval(minuterie);
    };
  }, [notificationsActives, tone]);

  async function marquerToutesLues() {
    try {
      await api.marquerNotificationsLues();
      const maintenant = new Date().toISOString();
      setNotifications((liste) => liste.map((notification) => (
        notification.lueLe ? notification : { ...notification, lueLe: maintenant }
      )));
      setNbNonLues(0);
      setErreurNotifications(null);
    } catch (e) {
      setErreurNotifications(e instanceof Error ? e.message : "Mise à jour des notifications impossible.");
    }
  }

  async function ouvrirNotification(notification: Notification) {
    let urlSure = "";
    if (notification.url) {
      try {
        const url = new URL(notification.url);
        if (url.protocol === "https:" || url.protocol === "http:") {
          urlSure = url.href;
          window.open(urlSure, "_blank", "noopener,noreferrer");
        }
      } catch {
        setErreurNotifications("Le lien de cette notification est invalide.");
      }
    }
    if (!notification.lueLe) {
      try {
        await api.marquerNotificationLue(notification.id);
        setNotifications((liste) => liste.map((item) => (
          item.id === notification.id ? { ...item, lueLe: new Date().toISOString() } : item
        )));
        setNbNonLues((nombre) => Math.max(0, nombre - 1));
      } catch (e) {
        setErreurNotifications(e instanceof Error ? e.message : "Mise à jour de la notification impossible.");
      }
    }
    setNotificationsOuvertes(false);

    if (urlSure) return;
    if (notification.section === "offres") onAllerOffres();
    else if (notification.section) onSection(notification.section);
  }

  return (
    <Localiser>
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
            <div className="sidebar-role">{traduire(role)}</div>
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
          <SelecteurLangue />
          {notificationsActives ? (
            <div className="notification-zone">
              <button
                type="button"
                className="topbar-round notification-bell"
                aria-label={nbNonLues
                  ? `${traduire("Notifications")}, ${nbNonLues} ${traduire(nbNonLues === 1 ? "non lue" : "non lues")}`
                  : traduire("Notifications")}
                aria-expanded={notificationsOuvertes}
                onClick={() => setNotificationsOuvertes((ouverte) => !ouverte)}
              >
                <Icon name="bell" size={18} />
                {nbNonLues > 0 && <span className="notification-badge">{nbNonLues > 9 ? "9+" : nbNonLues}</span>}
              </button>
              {notificationsOuvertes && (
                <section className="notifications-panel" aria-label="Vos notifications">
                  <header className="notifications-head">
                    <strong>Notifications</strong>
                    <button
                      type="button"
                      className="notifications-read-all"
                      onClick={() => void marquerToutesLues()}
                      disabled={nbNonLues === 0}
                    >
                      Tout marquer comme lu
                    </button>
                  </header>
                  <p className="notifications-note">Elles sont visibles dans l’application. Aucun email n’est envoyé.</p>
                  {erreurNotifications && <p className="notifications-error" role="alert">{erreurNotifications}</p>}
                  {notifications.length === 0 ? (
                    <p className="notifications-empty">Aucune notification pour le moment.</p>
                  ) : (
                    <div className="notifications-list">
                      {notifications.map((notification) => (
                        <button
                          type="button"
                          className={`notification-item ${notification.lueLe ? "" : "notification-item--unread"}`}
                          key={notification.id}
                          onClick={() => void ouvrirNotification(notification)}
                        >
                          <span className="notification-item-title">{traduire(notification.titre)}</span>
                          <span className="notification-item-message">{traduireMessageNotification(notification)}</span>
                          <time dateTime={notification.creeLe}>
                            {new Date(notification.creeLe).toLocaleString(localeCourante(), {
                              dateStyle: "short",
                              timeStyle: "short",
                            })}
                          </time>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          ) : (
            <span className="topbar-round" aria-hidden="true">
              <Icon name="bell" size={18} />
            </span>
          )}
          <Avatar nom={nom} size={36} image={photo} />
        </header>
        <main className="espace-content">{children}</main>
      </div>
    </div>
    </Localiser>
  );
}
