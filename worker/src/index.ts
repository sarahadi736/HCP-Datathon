/**
 * API ATNM — Worker Cloudflare.
 * Trois espaces : candidat, recruteur, administration.
 * Le Worker sert aussi les assets statiques (build Vite) via env.ASSETS.
 */

import {
  booleen, cookieSupprime, emailValide, entier, ErreurApi, erreur, identifiant, json,
  listeTexte, lireCorps, lireListeJson, maintenant, origineAutorisee, texte, type Env,
} from "./http";
import {
  chiffrerSecretMfa, consommerJetonAuth, creerCodesRecuperation, creerJetonAuth, creerSession,
  dechiffrerSecretMfa, detruireSession, envoyerEmail, empreinteJeton, hacherMotDePasse,
  lireJetonAuth, nouveauSecretMfa,
  uriMfa, utilisateurCourant, verifierCodeMfa, verifierMotDePasse, verifierPolitiqueMotDePasse,
  type Role, type Utilisateur,
} from "./auth";
import { genererAudioAssistant, repondreAssistant } from "./assistant";
import { resoudreLocalisation, trouverProvinceTTA } from "../../shared/geographie";

type Ligne = Record<string, any>;

const ROLES_PUBLICS: Role[] = ["candidat", "recruteur"];
const STATUTS_CANDIDATURE = ["recue", "etudiee", "entretien", "acceptee", "refusee"] as const;
const TAILLE_MAX_CV = 5 * 1024 * 1024;
const TAILLE_MAX_PHOTO = 3 * 1024 * 1024;

/* ------------------------------------------------------------------ outils */

function exiger(utilisateur: Utilisateur | null, ...roles: Role[]): Utilisateur {
  if (!utilisateur) throw new ErreurApi(401, "Connexion requise.");
  if (roles.length && !roles.includes(utilisateur.role)) {
    throw new ErreurApi(403, "Cet espace n'est pas accessible avec ce compte.");
  }
  return utilisateur;
}

async function ouvrirSession(
  env: Env,
  req: Request,
  rolesAutorises: readonly Role[],
): Promise<Response> {
  const corps = await lireCorps<Record<string, unknown>>(req);
  const email = texte(corps.email, 190).toLowerCase();
  const motDePasse = typeof corps.motDePasse === "string" ? corps.motDePasse : "";
  await limiterAuthentification(env, req, email);
  const ligne = await env.DB.prepare("SELECT * FROM utilisateurs WHERE email = ?").bind(email).first<Ligne>();
  const valide = ligne && [...motDePasse.normalize("NFKC")].length <= 128
    ? await verifierMotDePasse(motDePasse, ligne.mot_de_passe)
    : false;
  if (!ligne || !valide || !ligne.actif || !ligne.email_verifie_le) {
    throw new ErreurApi(401, "Email ou mot de passe incorrect.");
  }
  if (!rolesAutorises.includes(ligne.role)) {
    throw new ErreurApi(403, "Cet espace n'est pas accessible avec ce compte.");
  }
  if (ligne.mfa_active) {
    const challenge = await creerJetonAuth(env, ligne.id, "mfa_connexion", 5 * 60);
    return json({ mfaRequired: true, challengeToken: challenge });
  }
  if (ligne.role === "admin") {
    const secret = nouveauSecretMfa();
    await env.DB.prepare("UPDATE utilisateurs SET mfa_secret_attente = ? WHERE id = ?")
      .bind(await chiffrerSecretMfa(env, secret), ligne.id)
      .run();
    const setup = await creerJetonAuth(env, ligne.id, "mfa_activation", 5 * 60);
    return json({
      mfaSetupRequired: true,
      setupToken: setup,
      secret,
      otpauthUri: uriMfa(ligne.email, secret),
    });
  }
  await env.DB.prepare("UPDATE utilisateurs SET derniere_connexion = ? WHERE id = ?")
    .bind(maintenant(), ligne.id)
    .run();
  return reponseConnexion(env, req, ligne.id, ligne.email, ligne.role);
}

async function reponseConnexion(
  env: Env,
  req: Request,
  utilisateurId: string,
  email: string,
  role: Role,
  codesRecuperation?: string[],
): Promise<Response> {
  await env.DB.prepare("UPDATE utilisateurs SET derniere_connexion = ? WHERE id = ?")
    .bind(maintenant(), utilisateurId)
    .run();
  const reponse = await creerSession(env, req, utilisateurId);
  const donnees = await reponse.json<Record<string, unknown>>();
  return json(
    {
      ...donnees,
      utilisateur: { id: utilisateurId, email, role },
      ...(codesRecuperation ? { codesRecuperation } : {}),
    },
    { headers: reponse.headers },
  );
}

async function limiterAuthentification(env: Env, req: Request, email?: string): Promise<void> {
  const ip = req.headers.get("cf-connecting-ip") ?? "unknown";
  const limites = [env.AUTH_RATE_LIMITER.limit({ key: `ip:${ip}` })];
  if (email) {
    const empreinteEmail = await empreinteJeton(email.toLowerCase());
    limites.push(env.AUTH_RATE_LIMITER.limit({ key: `email:${empreinteEmail}` }));
  }
  const resultats = await Promise.all(limites);
  if (resultats.some((resultat) => !resultat.success)) {
    throw new ErreurApi(429, "Trop de tentatives. Réessayez dans quelques minutes.");
  }
}

async function envoyerEmailSansEnumeration(
  env: Env,
  destinataire: string,
  sujet: string,
  contenu: string,
): Promise<void> {
  try {
    await envoyerEmail(env, destinataire, sujet, contenu);
  } catch (e) {
    if (!(e instanceof ErreurApi)) throw e;
    console.error("E-mail de sécurité non envoyé", e.statut);
  }
}

function lienApplication(req: Request, env: Env, chemin: string, jeton: string): string {
  const origine = env.APP_ORIGIN?.replace(/\/$/, "") || new URL(req.url).origin;
  const lien = new URL(chemin, origine);
  lien.searchParams.set("token", jeton);
  return lien.toString();
}

async function verifierEtActiverMfa(
  env: Env,
  req: Request,
  jeton: string,
  code: string,
): Promise<Response> {
  const autorisation = await lireJetonAuth(env, jeton, "mfa_activation");
  if (!autorisation) throw new ErreurApi(401, "Cette demande de configuration a expiré. Reconnectez-vous.");
  const compte = await env.DB.prepare(
    "SELECT email, role, mfa_secret_attente FROM utilisateurs WHERE id = ? AND actif = 1",
  ).bind(autorisation.utilisateur_id).first<Ligne>();
  if (!compte?.mfa_secret_attente) throw new ErreurApi(400, "La configuration MFA a expiré. Recommencez.");
  await limiterAuthentification(env, req, compte.email);
  const secret = await dechiffrerSecretMfa(env, compte.mfa_secret_attente);
  const compteur = await verifierCodeMfa(secret, code);
  if (compteur === null) throw new ErreurApi(400, "Code de vérification incorrect.");
  if (!(await consommerJetonAuth(env, autorisation.empreinte))) {
    throw new ErreurApi(401, "Cette demande de configuration a déjà été utilisée.");
  }
  const miseAJour = await env.DB.prepare(
    `UPDATE utilisateurs SET mfa_secret = mfa_secret_attente, mfa_secret_attente = NULL,
       mfa_active = 1, mfa_dernier_compteur = ? WHERE id = ? AND mfa_active = 0`,
  ).bind(compteur, autorisation.utilisateur_id).run();
  if ((miseAJour.meta.changes ?? 0) !== 1) throw new ErreurApi(409, "La MFA est déjà activée.");

  const codes = creerCodesRecuperation();
  const statements = [];
  for (const codeRecuperation of codes) {
    statements.push(env.DB.prepare(
      "INSERT INTO codes_recuperation_mfa (utilisateur_id, empreinte) VALUES (?, ?)",
    ).bind(autorisation.utilisateur_id, await empreinteJeton(codeRecuperation)));
  }
  await env.DB.batch(statements);
  await env.DB.prepare("DELETE FROM sessions WHERE utilisateur_id = ?")
    .bind(autorisation.utilisateur_id)
    .run();
  return reponseConnexion(env, req, autorisation.utilisateur_id, compte.email, compte.role, codes);
}

async function verifierConnexionMfa(
  env: Env,
  req: Request,
  jeton: string,
  code: string,
): Promise<Response> {
  const autorisation = await lireJetonAuth(env, jeton, "mfa_connexion");
  if (!autorisation) throw new ErreurApi(401, "Cette vérification a expiré. Reconnectez-vous.");
  const compte = await env.DB.prepare(
    "SELECT email, role, mfa_secret, mfa_dernier_compteur FROM utilisateurs WHERE id = ? AND actif = 1 AND mfa_active = 1",
  ).bind(autorisation.utilisateur_id).first<Ligne>();
  if (!compte?.mfa_secret) throw new ErreurApi(401, "La vérification MFA n’est plus disponible.");
  await limiterAuthentification(env, req, compte.email);

  const secret = await dechiffrerSecretMfa(env, compte.mfa_secret);
  const compteur = await verifierCodeMfa(secret, code, compte.mfa_dernier_compteur ?? 0);
  let empreinteCodeRecuperation: string | null = null;
  if (compteur === null && /^[a-fA-F0-9]{16}$/.test(code.replace(/-/g, ""))) {
    empreinteCodeRecuperation = await empreinteJeton(code.replace(/-/g, "").toUpperCase());
    const recovery = await env.DB.prepare(
      "SELECT empreinte FROM codes_recuperation_mfa WHERE utilisateur_id = ? AND empreinte = ? AND utilise_le IS NULL",
    ).bind(autorisation.utilisateur_id, empreinteCodeRecuperation).first();
    if (!recovery) empreinteCodeRecuperation = null;
  }
  if (compteur === null && !empreinteCodeRecuperation) {
    throw new ErreurApi(401, "Code de vérification incorrect.");
  }
  if (!(await consommerJetonAuth(env, autorisation.empreinte))) {
    throw new ErreurApi(401, "Cette vérification a déjà été utilisée.");
  }

  if (compteur !== null) {
    const resultat = await env.DB.prepare(
      "UPDATE utilisateurs SET mfa_dernier_compteur = ? WHERE id = ? AND mfa_dernier_compteur < ?",
    ).bind(compteur, autorisation.utilisateur_id, compteur).run();
    if ((resultat.meta.changes ?? 0) !== 1) throw new ErreurApi(401, "Ce code a déjà été utilisé.");
  } else {
    const resultat = await env.DB.prepare(
      "UPDATE codes_recuperation_mfa SET utilise_le = ? WHERE utilisateur_id = ? AND empreinte = ? AND utilise_le IS NULL",
    ).bind(maintenant(), autorisation.utilisateur_id, empreinteCodeRecuperation).run();
    if ((resultat.meta.changes ?? 0) !== 1) throw new ErreurApi(401, "Ce code de récupération a déjà été utilisé.");
  }
  return reponseConnexion(env, req, autorisation.utilisateur_id, compte.email, compte.role);
}

async function entrepriseDe(env: Env, id: string): Promise<Ligne | null> {
  return env.DB.prepare("SELECT * FROM entreprises WHERE id = ?").bind(id).first<Ligne>();
}

function entrepriseVerifiee(ligne: Ligne | null): Ligne {
  if (!ligne) throw new ErreurApi(404, "Entreprise introuvable.");
  if (ligne.statut !== "verifiee") {
    throw new ErreurApi(
      403,
      "Votre entreprise doit être vérifiée avant d'accéder à cette fonctionnalité.",
      { statut: ligne.statut, motif: ligne.motif || null },
    );
  }
  return ligne;
}

async function journaliser(
  env: Env,
  acteur: Utilisateur | null,
  action: string,
  cible = "",
  meta: Record<string, unknown> = {},
): Promise<void> {
  await env.DB.prepare(
    "INSERT INTO journal (id, acteur_id, role, action, cible, meta, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(
      identifiant(),
      acteur?.id ?? "anonyme",
      acteur?.role ?? "anonyme",
      action,
      cible,
      JSON.stringify(meta).slice(0, 2000),
      maintenant(),
    )
    .run();
}

async function creerNotification(
  env: Env,
  notification: {
    utilisateurId: string;
    type: string;
    titre: string;
    message: string;
    section: string;
    cleUnique: string;
    url?: string;
  },
): Promise<void> {
  await env.DB.prepare(
    `INSERT OR IGNORE INTO notifications
       (id, utilisateur_id, type, titre, message, section, url, cle_unique, cree_le)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      identifiant(),
      notification.utilisateurId,
      notification.type,
      notification.titre,
      notification.message,
      notification.section,
      notification.url ?? "",
      notification.cleUnique,
      maintenant(),
    )
    .run();
}

function normaliserRecherche(valeur: string): string {
  return valeur.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function motsProfil(profil: Ligne): Set<string> {
  const exclus = new Set([
    "avec", "dans", "pour", "sur", "les", "des", "une", "aux", "est", "etre", "par",
    "plus", "moins", "poste", "offre", "emploi", "recherche", "profil", "niveau", "travail",
  ]);
  const experiences = lireListeJson<{ poste?: string }>(profil.experiences);
  const termes = [
    profil.specialite,
    profil.categorie,
    profil.diplome,
    profil.preferences_professionnelles,
    ...lireListeJson<string>(profil.competences),
    ...lireListeJson<string>(profil.secteurs),
    ...experiences.map((experience) => experience.poste ?? ""),
  ];
  return new Set(
    termes
      .flatMap((terme) => normaliserRecherche(String(terme ?? "")).replace(/[^a-z0-9]+/g, " ").split(" "))
      .filter((mot) => mot.length >= 3 && !exclus.has(mot)),
  );
}

function correspondAuProfil(mots: Set<string>, texteOffre: string): boolean {
  if (mots.size === 0) return false;
  const motsOffre = new Set(
    normaliserRecherche(texteOffre).replace(/[^a-z0-9]+/g, " ").split(" ").filter(Boolean),
  );
  return [...mots].some((mot) => motsOffre.has(mot));
}

async function notifierNouvellesOffres(env: Env, req: Request, utilisateurId: string): Promise<void> {
  const profil = await env.DB.prepare(
    "SELECT * FROM candidats WHERE id = ?",
  ).bind(utilisateurId).first<Ligne>();
  if (!profil) return;

  const mots = motsProfil(profil);
  if (mots.size === 0) return;
  const activation = await env.DB.prepare(
    "SELECT valeur FROM notification_config WHERE cle = 'activees_le'",
  ).first<{ valeur: string }>();
  const depuis = (activation?.valeur ?? maintenant()).slice(0, 10);
  const premiereVueMin = profil.cree_le.slice(0, 10) > depuis ? profil.cree_le.slice(0, 10) : depuis;

  const response = await env.ASSETS.fetch(new Request(new URL("/data/offres_marche.json", req.url)));
  if (!response.ok) throw new ErreurApi(503, "Les offres du marché sont temporairement indisponibles.");
  const donnees = await response.json() as { offres?: unknown };
  if (!Array.isArray(donnees.offres)) {
    throw new ErreurApi(503, "Le fichier des offres du marché est invalide.");
  }

  for (const valeur of donnees.offres) {
    if (!valeur || typeof valeur !== "object") continue;
    const offre = valeur as Record<string, unknown>;
    const id = texte(offre.id, 100);
    const titre = texte(offre.titre, 180);
    const url = texte(offre.url, 500);
    const premiereVue = texte(offre.premiere_vue, 10);
    if (
      !id || !titre || offre.origine !== "collecte" || premiereVue < premiereVueMin ||
      !correspondAuProfil(mots, `${titre} ${texte(offre.entreprise, 140)}`)
    ) continue;

    let urlSure = "";
    try {
      const candidate = new URL(url);
      if (candidate.protocol === "https:" || candidate.protocol === "http:") urlSure = candidate.href;
    } catch {
      urlSure = "";
    }

    await creerNotification(env, {
      utilisateurId,
      type: "offre_marche",
      titre: "Nouvelle offre correspondant à votre profil",
      message: `${titre} · ${texte(offre.source, 80)}`,
      section: "candidatures",
      url: urlSure,
      cleUnique: `offre-marche:${id}`,
    });
  }

  const offresPlateforme = await env.DB.prepare(
    `SELECT id, titre, description, competences, secteur, metier_code
       FROM offres
      WHERE statut = 'publiee' AND cree_le >= ?
        AND (expire_le IS NULL OR expire_le > ?)`,
  )
    .bind(`${premiereVueMin}T00:00:00.000Z`, maintenant())
    .all<Ligne>();
  for (const offre of offresPlateforme.results ?? []) {
    const details = [
      offre.titre,
      offre.description,
      offre.secteur,
      offre.metier_code,
      ...lireListeJson<string>(offre.competences),
    ].join(" ");
    if (!correspondAuProfil(mots, details)) continue;
    await creerNotification(env, {
      utilisateurId,
      type: "offre_plateforme",
      titre: "Nouvelle offre correspondant à votre profil",
      message: `${offre.titre} · publiée sur ATNM`,
      section: "offres",
      cleUnique: `offre-plateforme:${offre.id}`,
    });
  }
}

async function notifierExpirationOffres(env: Env, utilisateurId: string): Promise<void> {
  const maintenantIso = maintenant();
  const limite = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
  const offres = await env.DB.prepare(
    `SELECT id, titre, expire_le FROM offres
      WHERE entreprise_id = ? AND statut = 'publiee'
        AND expire_le > ? AND expire_le <= ?`,
  )
    .bind(utilisateurId, maintenantIso, limite)
    .all<Ligne>();
  for (const offre of offres.results ?? []) {
    await creerNotification(env, {
      utilisateurId,
      type: "expiration_offre",
      titre: "Une offre arrive bientôt à expiration",
      message: `${offre.titre} · échéance le ${offre.expire_le}`,
      section: "offres",
      cleUnique: `expiration-offre:${offre.id}:${offre.expire_le}`,
    });
  }
}

/* ------------------------------------------------------------- sérialisation */

function versProfilCandidat(ligne: Ligne, proprietaire: boolean): Record<string, unknown> {
  const base: Record<string, unknown> = {
    id: ligne.id,
    prenom: ligne.prenom,
    nom: ligne.nom,
    ville: ligne.ville,
    province: ligne.province,
    situationProfessionnelle: ligne.situation_professionnelle ?? "",
    categorie: ligne.categorie,
    niveauEtudes: ligne.niveau_etudes,
    diplome: ligne.diplome,
    specialite: ligne.specialite,
    anneesExperience: ligne.annees_experience,
    experiences: lireListeJson(ligne.experiences),
    competences: lireListeJson(ligne.competences),
    langues: lireListeJson(ligne.langues),
    typesEmploi: lireListeJson(ligne.types_emploi),
    secteurs: lireListeJson(ligne.secteurs),
    preferencesProfessionnelles: ligne.preferences_professionnelles ?? "",
    disponibilite: ligne.disponibilite,
    cv: ligne.cv_cle ? { nom: ligne.cv_nom, type: ligne.cv_type, taille: ligne.cv_taille } : null,
    photo: ligne.photo_cle && (proprietaire || ligne.partage_photo)
      ? { nom: ligne.photo_nom, type: ligne.photo_type, taille: ligne.photo_taille }
      : null,
    partage: {
      profil: !!ligne.partage_profil,
      email: !!ligne.partage_email,
      telephone: !!ligne.partage_telephone,
      photo: !!ligne.partage_photo,
    },
    consentementLe: ligne.consentement_le,
    majLe: ligne.maj_le,
  };
  if (proprietaire) {
    base.telephone = ligne.telephone;
    base.email = ligne.email ?? null;
    return base;
  }
  if (ligne.partage_telephone) base.telephone = ligne.telephone;
  if (ligne.partage_email) base.email = ligne.email;
  return base;
}

function versOffre(ligne: Ligne): Record<string, unknown> {
  return {
    id: ligne.id,
    titre: ligne.titre,
    description: ligne.description,
    typeContrat: ligne.type_contrat,
    secteur: ligne.secteur,
    metierCode: ligne.metier_code,
    ville: ligne.ville,
    province: ligne.province,
    niveauRequis: ligne.niveau_requis,
    experienceMin: ligne.experience_min,
    competences: lireListeJson(ligne.competences),
    salaire: ligne.salaire,
    places: ligne.places,
    statut: ligne.statut,
    creeLe: ligne.cree_le,
    expireLe: ligne.expire_le,
    entreprise: ligne.entreprise_nom
      ? { id: ligne.entreprise_id, nom: ligne.entreprise_nom, ville: ligne.entreprise_ville, secteur: ligne.entreprise_secteur }
      : undefined,
  };
}

/* ------------------------------------------------------------------ routes */

async function route(req: Request, env: Env, url: URL): Promise<Response> {
  const methode = req.method.toUpperCase();
  const chemin = url.pathname.replace(/\/+$/, "") || "/api";
  const utilisateur = await utilisateurCourant(env, req);

  if (chemin === "/api/admin" || chemin.startsWith("/api/admin/")) {
    exiger(utilisateur, "admin");
  }

  if (methode !== "GET" && methode !== "HEAD" && !origineAutorisee(req, env)) {
    return erreur(403, "Origine non autorisée.");
  }

  /* ---- santé ---------------------------------------------------------- */
  if (methode === "GET" && chemin === "/api/sante") {
    return json({ ok: true, service: "atnm", version: "1.0.0", maintenant: maintenant() });
  }

  if (methode === "GET" && chemin === "/api/notifications") {
    const u = exiger(utilisateur, "candidat", "recruteur");
    if (u.role === "candidat") await notifierNouvellesOffres(env, req, u.id);
    if (u.role === "recruteur") await notifierExpirationOffres(env, u.id);

    const [resultat, compteur] = await Promise.all([
      env.DB.prepare(
        `SELECT id, type, titre, message, section, url, cree_le, lue_le
           FROM notifications WHERE utilisateur_id = ?
          ORDER BY cree_le DESC LIMIT 30`,
      ).bind(u.id).all<Ligne>(),
      env.DB.prepare(
        "SELECT COUNT(*) AS n FROM notifications WHERE utilisateur_id = ? AND lue_le IS NULL",
      ).bind(u.id).first<{ n: number }>(),
    ]);
    return json({
      notifications: (resultat.results ?? []).map((ligne) => ({
        id: ligne.id,
        type: ligne.type,
        titre: ligne.titre,
        message: ligne.message,
        section: ligne.section,
        url: ligne.url,
        creeLe: ligne.cree_le,
        lueLe: ligne.lue_le,
      })),
      nonLues: compteur?.n ?? 0,
    });
  }

  if (methode === "PATCH" && chemin === "/api/notifications/lues") {
    const u = exiger(utilisateur, "candidat", "recruteur");
    await env.DB.prepare(
      "UPDATE notifications SET lue_le = ? WHERE utilisateur_id = ? AND lue_le IS NULL",
    ).bind(maintenant(), u.id).run();
    return json({ ok: true });
  }

  const notificationId = /^\/api\/notifications\/([0-9a-f-]{36})$/.exec(chemin);
  if (methode === "PATCH" && notificationId) {
    const u = exiger(utilisateur, "candidat", "recruteur");
    const resultat = await env.DB.prepare(
      "UPDATE notifications SET lue_le = COALESCE(lue_le, ?) WHERE id = ? AND utilisateur_id = ?",
    ).bind(maintenant(), notificationId[1], u.id).run();
    if (!resultat.meta.changes) throw new ErreurApi(404, "Notification introuvable.");
    return json({ ok: true });
  }

  /* ---- assistant IA ---------------------------------------------------- */
  if (methode === "POST" && chemin === "/api/assistant/speech") {
    const tailleAnnoncee = Number(req.headers.get("content-length") ?? 0);
    if (Number.isFinite(tailleAnnoncee) && tailleAnnoncee > 12000) {
      throw new ErreurApi(413, "Le texte à lire est trop volumineux.");
    }
    const corps = await lireCorps<Record<string, unknown>>(req);
    const contenu = typeof corps.text === "string" ? corps.text.trim() : "";
    if (!contenu) throw new ErreurApi(400, "Aucun texte à lire.");
    if (contenu.length > 8000) throw new ErreurApi(413, "Le texte à lire est trop volumineux.");
    if (corps.consentGemini !== true) {
      throw new ErreurApi(400, "Confirmez votre accord avant d'envoyer le texte à Gemini pour la synthèse vocale.");
    }
    const langue = corps.language;
    if (langue !== "ar" && langue !== "darija") {
      throw new ErreurApi(400, "Langue de synthèse vocale non prise en charge.");
    }
    const limite = await env.ASSISTANT_RATE_LIMITER.limit({
      key: req.headers.get("cf-connecting-ip") ?? "local",
    });
    if (!limite.success) throw new ErreurApi(429, "Trop de requêtes vocales. Réessayez dans une minute.");
    return genererAudioAssistant(env, contenu, langue);
  }

  if (methode === "POST" && chemin === "/api/assistant/message") {
    if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
      throw new ErreurApi(415, "Corps JSON attendu.");
    }
    const tailleAnnoncee = Number(req.headers.get("content-length") ?? 0);
    if (Number.isFinite(tailleAnnoncee) && tailleAnnoncee > 40000) {
      throw new ErreurApi(413, "La conversation est trop volumineuse.");
    }
    const texteCorps = await req.text();
    if (texteCorps.length > 40000) throw new ErreurApi(413, "La conversation est trop volumineuse.");
    let corps: unknown;
    try {
      corps = JSON.parse(texteCorps);
    } catch {
      throw new ErreurApi(400, "JSON invalide.");
    }
    const limite = await env.ASSISTANT_RATE_LIMITER.limit({
      key: req.headers.get("cf-connecting-ip") ?? "local",
    });
    if (!limite.success) throw new ErreurApi(429, "Trop de messages. Réessayez dans une minute.");
    return json(await repondreAssistant(
      env,
      url,
      corps,
      utilisateur ? { id: utilisateur.id, role: utilisateur.role } : undefined,
    ));
  }

  /* ---- inscription / connexion ---------------------------------------- */
  if (methode === "POST" && chemin === "/api/auth/inscription") {
    const corps = await lireCorps<Record<string, unknown>>(req);
    const email = texte(corps.email, 190).toLowerCase();
    const motDePasse = typeof corps.motDePasse === "string" ? corps.motDePasse : "";
    const roleDemande = texte(corps.role, 20) as Role;

    await limiterAuthentification(env, req, email);
    if (!emailValide(email)) throw new ErreurApi(400, "Adresse email invalide.");
    await verifierPolitiqueMotDePasse(motDePasse);
    if (!ROLES_PUBLICS.includes(roleDemande)) throw new ErreurApi(400, "Type de compte inconnu.");
    const localisation = resoudreLocalisation(
      texte(corps.province, 80),
      texte(corps.ville, 80),
    );
    if (!localisation?.province || !localisation.ville) {
      throw new ErreurApi(400, "Sélectionnez une province et une commune valides.");
    }

    // Aucun rôle privilégié n'est attribué à l'inscription : l'administration est créée par
    // provisionnement serveur (scripts/creer-admin.mjs).
    const role: Role = roleDemande;

    const existe = await env.DB.prepare("SELECT id FROM utilisateurs WHERE email = ?").bind(email).first();
    if (existe) throw new ErreurApi(409, "Un compte existe déjà avec cette adresse email.");

    const id = identifiant();
    const date = maintenant();
    const hash = await hacherMotDePasse(motDePasse);
    const requetes = [
      env.DB.prepare(
        "INSERT INTO utilisateurs (id, email, role, mot_de_passe, cree_le, actif) VALUES (?, ?, ?, ?, ?, 1)",
      ).bind(id, email, role, hash, date),
    ];

    if (role === "candidat") {
      requetes.push(
        env.DB.prepare(
          `INSERT INTO candidats (id, prenom, nom, ville, province, partage_profil, consentement_le, cree_le, maj_le)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)`,
        ).bind(
          id,
          texte(corps.prenom, 60),
          texte(corps.nom, 60),
          localisation.ville,
          localisation.province,
          date,
          date,
          date,
        ),
      );
    } else if (role === "recruteur") {
      requetes.push(
        env.DB.prepare(
          `INSERT INTO entreprises (id, nom, secteur, ville, province, adresse, identifiant_legal, representant,
             telephone, email_pro, statut, cree_le, maj_le)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'en_attente', ?, ?)`,
        ).bind(
          id,
          texte(corps.nomEntreprise, 140) || "Entreprise à compléter",
          texte(corps.secteur, 80),
          localisation.ville,
          localisation.province,
          texte(corps.adresse, 200),
          texte(corps.identifiantLegal, 40),
          texte(corps.representant, 120),
          texte(corps.telephone, 30),
          email,
          date,
          date,
        ),
      );
    }

    await env.DB.batch(requetes);
    await journaliser(env, { id, email, role, cree_le: date, actif: 1 }, "compte.creation", id, { role });
    const jeton = await creerJetonAuth(env, id, "verification_email", 24 * 60 * 60);
    const lien = lienApplication(req, env, "/verify-email", jeton);
    await envoyerEmail(
      env,
      email,
      "Confirmez votre adresse e-mail ATNM",
      `Bonjour,\n\nPour confirmer votre adresse e-mail et activer votre compte, ouvrez ce lien (valable 24 heures) :\n${lien}\n\nSi vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.`,
    );
    return json({ verificationRequired: true });
  }

  if (methode === "POST" && chemin === "/api/auth/connexion") {
    return ouvrirSession(env, req, ROLES_PUBLICS);
  }

  if (methode === "POST" && chemin === "/api/auth/connexion-admin") {
    return ouvrirSession(env, req, ["admin"]);
  }

  if (methode === "POST" && chemin === "/api/auth/verifier-email") {
    const corps = await lireCorps<Record<string, unknown>>(req);
    const jeton = texte(corps.token, 200);
    const autorisation = await lireJetonAuth(env, jeton, "verification_email");
    if (!autorisation) throw new ErreurApi(400, "Ce lien de confirmation est invalide ou a expiré.");
    if (!(await consommerJetonAuth(env, autorisation.empreinte))) {
      throw new ErreurApi(400, "Ce lien de confirmation a déjà été utilisé.");
    }
    await env.DB.prepare("UPDATE utilisateurs SET email_verifie_le = ? WHERE id = ? AND actif = 1")
      .bind(maintenant(), autorisation.utilisateur_id)
      .run();
    return json({ ok: true });
  }

  if (methode === "POST" && chemin === "/api/auth/renvoyer-verification") {
    const corps = await lireCorps<Record<string, unknown>>(req);
    const email = texte(corps.email, 190).toLowerCase();
    await limiterAuthentification(env, req, email);
    if (emailValide(email)) {
      const compte = await env.DB.prepare(
        "SELECT id FROM utilisateurs WHERE email = ? AND actif = 1 AND email_verifie_le IS NULL",
      ).bind(email).first<{ id: string }>();
      if (compte) {
        const jeton = await creerJetonAuth(env, compte.id, "verification_email", 24 * 60 * 60);
        await envoyerEmailSansEnumeration(
          env,
          email,
          "Confirmez votre adresse e-mail ATNM",
          `Pour confirmer votre adresse e-mail ATNM (lien valable 24 heures), ouvrez :\n${lienApplication(req, env, "/verify-email", jeton)}\n\nSi vous n’avez pas demandé ce lien, ignorez cet e-mail.`,
        );
      }
    }
    return json({ ok: true, message: "Si le compte doit être vérifié, un lien sera envoyé à cette adresse." });
  }

  if (methode === "POST" && chemin === "/api/auth/mot-de-passe-oublie") {
    const corps = await lireCorps<Record<string, unknown>>(req);
    const email = texte(corps.email, 190).toLowerCase();
    await limiterAuthentification(env, req, email);
    if (emailValide(email)) {
      const compte = await env.DB.prepare(
        "SELECT id FROM utilisateurs WHERE email = ? AND actif = 1",
      ).bind(email).first<{ id: string }>();
      if (compte) {
        const jeton = await creerJetonAuth(env, compte.id, "reinitialisation", 30 * 60);
        await envoyerEmailSansEnumeration(
          env,
          email,
          "Réinitialisation du mot de passe ATNM",
          `Pour définir un nouveau mot de passe (lien valable 30 minutes), ouvrez :\n${lienApplication(req, env, "/reset-password", jeton)}\n\nSi vous n’avez pas demandé cette réinitialisation, ignorez cet e-mail.`,
        );
      }
    }
    return json({ ok: true, message: "Si un compte correspond à cette adresse, un lien de réinitialisation sera envoyé." });
  }

  if (methode === "POST" && chemin === "/api/auth/reinitialiser-mot-de-passe") {
    const corps = await lireCorps<Record<string, unknown>>(req);
    await limiterAuthentification(env, req);
    const jeton = texte(corps.token, 200);
    const nouveau = typeof corps.nouveauMotDePasse === "string" ? corps.nouveauMotDePasse : "";
    await verifierPolitiqueMotDePasse(nouveau);
    const autorisation = await lireJetonAuth(env, jeton, "reinitialisation");
    if (!autorisation) throw new ErreurApi(400, "Ce lien est invalide ou a expiré.");
    const hash = await hacherMotDePasse(nouveau);
    if (!(await consommerJetonAuth(env, autorisation.empreinte))) {
      throw new ErreurApi(400, "Ce lien a déjà été utilisé.");
    }
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE utilisateurs SET mot_de_passe = ?, email_verifie_le = COALESCE(email_verifie_le, ?) WHERE id = ?",
      ).bind(hash, maintenant(), autorisation.utilisateur_id),
      env.DB.prepare("DELETE FROM sessions WHERE utilisateur_id = ?").bind(autorisation.utilisateur_id),
      env.DB.prepare("DELETE FROM jetons_auth WHERE utilisateur_id = ?").bind(autorisation.utilisateur_id),
    ]);
    return json(
      { ok: true },
      { headers: { "set-cookie": cookieSupprime() } },
    );
  }

  if (methode === "POST" && chemin === "/api/auth/mfa/activer") {
    const compte = exiger(utilisateur);
    await limiterAuthentification(env, req, compte.email);
    const corps = await lireCorps<Record<string, unknown>>(req);
    const motDePasse = typeof corps.motDePasse === "string" ? corps.motDePasse : "";
    const ligne = await env.DB.prepare(
      "SELECT email, mot_de_passe, mfa_active FROM utilisateurs WHERE id = ?",
    ).bind(compte.id).first<Ligne>();
    if (!ligne || !(await verifierMotDePasse(motDePasse, ligne.mot_de_passe))) {
      throw new ErreurApi(401, "Mot de passe incorrect.");
    }
    if (ligne.mfa_active) throw new ErreurApi(409, "La MFA est déjà activée.");
    const secret = nouveauSecretMfa();
    await env.DB.prepare("UPDATE utilisateurs SET mfa_secret_attente = ? WHERE id = ?")
      .bind(await chiffrerSecretMfa(env, secret), compte.id)
      .run();
    const setup = await creerJetonAuth(env, compte.id, "mfa_activation", 10 * 60);
    return json({ setupToken: setup, secret, otpauthUri: uriMfa(ligne.email, secret) });
  }

  if (methode === "POST" && chemin === "/api/auth/mfa/confirmer-activation") {
    const corps = await lireCorps<Record<string, unknown>>(req);
    return verifierEtActiverMfa(env, req, texte(corps.setupToken, 200), texte(corps.code, 40));
  }

  if (methode === "POST" && chemin === "/api/auth/mfa/verifier-connexion") {
    const corps = await lireCorps<Record<string, unknown>>(req);
    await limiterAuthentification(env, req);
    return verifierConnexionMfa(
      env,
      req,
      texte(corps.challengeToken, 200),
      texte(corps.code, 40),
    );
  }

  if (methode === "GET" && chemin === "/api/auth/sessions") {
    const compte = exiger(utilisateur);
    const cookie = req.headers.get("cookie") ?? "";
    const sessionBrute = /atnm_session=([^;]+)/.exec(cookie)?.[1] ?? "";
    const sessionCourante = sessionBrute ? await empreinteJeton(sessionBrute) : "";
    const resultat = await env.DB.prepare(
      "SELECT id, cree_le, expire_le, agent, jeton FROM sessions WHERE utilisateur_id = ? AND expire_le > ? ORDER BY cree_le DESC",
    ).bind(compte.id, maintenant()).all<Ligne>();
    return json({
      sessions: (resultat.results ?? []).map((s) => ({
        id: s.id,
        creeLe: s.cree_le,
        expireLe: s.expire_le,
        agent: s.agent,
        actuelle: s.jeton === sessionCourante,
      })),
    });
  }

  if (methode === "DELETE" && chemin.startsWith("/api/auth/sessions/")) {
    const compte = exiger(utilisateur);
    const id = decodeURIComponent(chemin.slice("/api/auth/sessions/".length));
    const cible = await env.DB.prepare(
      "SELECT jeton FROM sessions WHERE id = ? AND utilisateur_id = ?",
    ).bind(id, compte.id).first<{ jeton: string }>();
    if (!cible) throw new ErreurApi(404, "Session introuvable.");
    const cookie = req.headers.get("cookie") ?? "";
    const sessionBrute = /atnm_session=([^;]+)/.exec(cookie)?.[1] ?? "";
    const actuelle = Boolean(sessionBrute) && (await empreinteJeton(sessionBrute)) === cible.jeton;
    const resultat = await env.DB.prepare(
      "DELETE FROM sessions WHERE id = ? AND utilisateur_id = ?",
    ).bind(id, compte.id).run();
    if ((resultat.meta.changes ?? 0) !== 1) throw new ErreurApi(404, "Session introuvable.");
    return json(
      { ok: true },
      actuelle ? { headers: { "set-cookie": cookieSupprime() } } : {},
    );
  }

  if (methode === "POST" && chemin === "/api/auth/changer-mot-de-passe") {
    const compte = exiger(utilisateur);
    await limiterAuthentification(env, req, compte.email);
    const corps = await lireCorps<Record<string, unknown>>(req);
    const actuel = typeof corps.motDePasseActuel === "string" ? corps.motDePasseActuel : "";
    const nouveau = typeof corps.nouveauMotDePasse === "string" ? corps.nouveauMotDePasse : "";
    const ligne = await env.DB.prepare("SELECT mot_de_passe FROM utilisateurs WHERE id = ?")
      .bind(compte.id).first<{ mot_de_passe: string }>();
    if (!ligne || !(await verifierMotDePasse(actuel, ligne.mot_de_passe))) {
      throw new ErreurApi(401, "Mot de passe actuel incorrect.");
    }
    await verifierPolitiqueMotDePasse(nouveau);
    const hash = await hacherMotDePasse(nouveau);
    await env.DB.batch([
      env.DB.prepare("UPDATE utilisateurs SET mot_de_passe = ? WHERE id = ?").bind(hash, compte.id),
      env.DB.prepare("DELETE FROM sessions WHERE utilisateur_id = ?").bind(compte.id),
      env.DB.prepare("DELETE FROM jetons_auth WHERE utilisateur_id = ?").bind(compte.id),
    ]);
    return json({ ok: true }, { headers: { "set-cookie": cookieSupprime() } });
  }

  if (methode === "GET" && chemin === "/api/auth/securite") {
    const compte = exiger(utilisateur);
    const ligne = await env.DB.prepare(
      "SELECT email_verifie_le, mfa_active FROM utilisateurs WHERE id = ?",
    ).bind(compte.id).first<Ligne>();
    return json({
      emailVerifieLe: ligne?.email_verifie_le ?? null,
      mfaActive: Boolean(ligne?.mfa_active),
    });
  }

  if (methode === "POST" && chemin === "/api/auth/deconnexion") {
    await detruireSession(env, req);
    return json({ ok: true }, { headers: { "set-cookie": cookieSupprime() } });
  }

  if (methode === "GET" && chemin === "/api/auth/moi") {
    if (!utilisateur) return json({ utilisateur: null });
    const compte = await env.DB.prepare(
      "SELECT photo_cle, photo_nom, photo_type, photo_taille FROM utilisateurs WHERE id = ?",
    ).bind(utilisateur.id).first<Ligne>();
    const charge: Record<string, unknown> = {
      utilisateur: {
        ...utilisateur,
        photo: !!compte?.photo_cle,
      },
    };
    if (utilisateur.role === "candidat") {
      const profil = await env.DB.prepare(
        "SELECT c.*, u.email FROM candidats c JOIN utilisateurs u ON u.id = c.id WHERE c.id = ?",
      )
        .bind(utilisateur.id)
        .first<Ligne>();
      charge.profil = profil ? versProfilCandidat(profil, true) : null;
    } else if (utilisateur.role === "recruteur" || utilisateur.role === "admin") {
      const entreprise = await entrepriseDe(env, utilisateur.id);
      charge.entreprise = entreprise
        ? {
            id: entreprise.id,
            nom: entreprise.nom,
            secteur: entreprise.secteur,
            ville: entreprise.ville,
            province: entreprise.province ?? "",
            adresse: entreprise.adresse,
            identifiantLegal: entreprise.identifiant_legal,
            representant: entreprise.representant,
            telephone: entreprise.telephone,
            emailPro: entreprise.email_pro,
            siteWeb: entreprise.site_web,
            taille: entreprise.taille,
            statut: entreprise.statut,
            motif: entreprise.motif,
            verifieLe: entreprise.verifie_le,
          }
        : null;
    }
    return json(charge);
  }

  /* ---- offres publiques ------------------------------------------------ */
  if (methode === "GET" && chemin === "/api/offres") {
    const q = texte(url.searchParams.get("q"), 120);
    let ville = texte(url.searchParams.get("ville"), 80);
    const provinceDemandee = texte(url.searchParams.get("province"), 80);
    const province = provinceDemandee ? trouverProvinceTTA(provinceDemandee) : "";
    if (provinceDemandee && !province) throw new ErreurApi(400, "Province de recherche invalide.");
    if (province && ville) {
      const localisation = resoudreLocalisation(province, ville);
      if (!localisation?.ville) throw new ErreurApi(400, "La commune ne correspond pas à la province sélectionnée.");
      ville = localisation.ville;
    }
    const secteur = texte(url.searchParams.get("secteur"), 80);
    const typeContrat = texte(url.searchParams.get("type"), 40);
    const limite = entier(url.searchParams.get("limite"), 1, 100, 50);

    const filtres = [
      "o.statut = 'publiee'",
      "e.statut = 'verifiee'",
      "(o.expire_le IS NULL OR o.expire_le > ?)",
    ];
    const valeurs: unknown[] = [maintenant()];
    if (q) {
      filtres.push("(o.titre LIKE ? OR o.description LIKE ? OR o.competences LIKE ?)");
      valeurs.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (ville) {
      filtres.push("o.ville = ?");
      valeurs.push(ville);
    }
    if (province) {
      filtres.push("o.province = ?");
      valeurs.push(province);
    }
    if (secteur) {
      filtres.push("o.secteur = ?");
      valeurs.push(secteur);
    }
    if (typeContrat) {
      filtres.push("o.type_contrat = ?");
      valeurs.push(typeContrat);
    }
    valeurs.push(limite);

    const resultat = await env.DB.prepare(
      `SELECT o.*, e.nom AS entreprise_nom, e.ville AS entreprise_ville, e.secteur AS entreprise_secteur
         FROM offres o JOIN entreprises e ON e.id = o.entreprise_id
        WHERE ${filtres.join(" AND ")}
        ORDER BY o.cree_le DESC LIMIT ?`,
    )
      .bind(...valeurs)
      .all<Ligne>();

    return json({ offres: (resultat.results ?? []).map(versOffre), total: resultat.results?.length ?? 0 });
  }

  const offreDetail = /^\/api\/offres\/([0-9a-f-]{36})$/.exec(chemin);
  if (methode === "GET" && offreDetail) {
    const ligne = await env.DB.prepare(
      `SELECT o.*, e.nom AS entreprise_nom, e.ville AS entreprise_ville, e.secteur AS entreprise_secteur
         FROM offres o JOIN entreprises e ON e.id = o.entreprise_id
        WHERE o.id = ? AND o.statut = 'publiee' AND e.statut = 'verifiee'`,
    )
      .bind(offreDetail[1])
      .first<Ligne>();
    if (!ligne) throw new ErreurApi(404, "Offre introuvable ou non publiée.");
    const charge: Record<string, unknown> = { offre: versOffre(ligne) };
    if (utilisateur?.role === "candidat") {
      const candidature = await env.DB.prepare(
        "SELECT id, statut, cree_le FROM candidatures WHERE offre_id = ? AND candidat_id = ?",
      )
        .bind(offreDetail[1], utilisateur.id)
        .first();
      charge.candidature = candidature ?? null;
    }
    return json(charge);
  }

  /* ---- espace candidat ------------------------------------------------- */
  if (methode === "GET" && chemin === "/api/candidat/profil") {
    const u = exiger(utilisateur, "candidat");
    const ligne = await env.DB.prepare(
      "SELECT c.*, u.email FROM candidats c JOIN utilisateurs u ON u.id = c.id WHERE c.id = ?",
    )
      .bind(u.id)
      .first<Ligne>();
    if (!ligne) throw new ErreurApi(404, "Profil introuvable.");
    return json({ profil: versProfilCandidat(ligne, true) });
  }

  if (methode === "PUT" && chemin === "/api/candidat/profil") {
    const u = exiger(utilisateur, "candidat");
    const corps = await lireCorps<Record<string, unknown>>(req);
    const date = maintenant();

    const prenom = texte(corps.prenom, 60);
    const nom = texte(corps.nom, 60);
    if (!prenom || !nom) throw new ErreurApi(400, "Le prénom et le nom sont obligatoires.");
    const provinceDemandee = texte(corps.province, 80);
    const villeDemandee = texte(corps.ville, 80);
    const localisation = resoudreLocalisation(provinceDemandee, villeDemandee);
    const localisationExistante = localisation
      ? null
      : await env.DB.prepare("SELECT province, ville FROM candidats WHERE id = ?")
          .bind(u.id)
          .first<Ligne>();
    if (
      !localisation &&
      (localisationExistante?.province !== provinceDemandee || localisationExistante?.ville !== villeDemandee)
    ) {
      throw new ErreurApi(400, "La commune doit appartenir à la province sélectionnée.");
    }
    const provinceEnregistree = localisation?.province ?? provinceDemandee;
    const villeEnregistree = localisation?.ville ?? villeDemandee;

    const partage = (corps.partage ?? {}) as Record<string, unknown>;
    // Opt-in : sans case cochée explicitement, le profil reste hors de la CVthèque.
    const partageProfil = booleen(partage.profil ?? corps.partageProfil, false);
    const partageEmail = booleen(partage.email ?? corps.partageEmail, false);
    const partageTelephone = booleen(partage.telephone ?? corps.partageTelephone, false);
    const partagePhoto = booleen(partage.photo ?? corps.partagePhoto, false);

    const experiences = Array.isArray(corps.experiences)
      ? corps.experiences.slice(0, 12).map((x) => {
          const e = (x ?? {}) as Record<string, unknown>;
          return {
            poste: texte(e.poste, 120),
            organisation: texte(e.organisation, 120),
            debut: texte(e.debut, 10),
            fin: texte(e.fin, 10),
            description: texte(e.description, 600),
          };
        })
      : [];
    const langues = Array.isArray(corps.langues)
      ? corps.langues.slice(0, 10).map((x) => {
          const l = (x ?? {}) as Record<string, unknown>;
          return { langue: texte(l.langue, 60), niveau: texte(l.niveau, 40) };
        })
      : [];

    await env.DB.prepare(
      `UPDATE candidats SET
         prenom = ?, nom = ?, telephone = ?, ville = ?, province = ?, situation_professionnelle = ?, categorie = ?,
         niveau_etudes = ?, diplome = ?, specialite = ?, annees_experience = ?,
         experiences = ?, competences = ?, langues = ?, types_emploi = ?, secteurs = ?,
         preferences_professionnelles = ?, disponibilite = ?, partage_profil = ?, partage_email = ?, partage_telephone = ?, partage_photo = ?,
         consentement_le = COALESCE(consentement_le, ?), maj_le = ?
       WHERE id = ?`,
    )
      .bind(
        prenom,
        nom,
        texte(corps.telephone, 30),
        villeEnregistree,
        provinceEnregistree,
        texte(corps.situationProfessionnelle, 100),
        texte(corps.categorie, 80),
        texte(corps.niveauEtudes, 60),
        texte(corps.diplome, 140),
        texte(corps.specialite, 140),
        entier(corps.anneesExperience, 0, 60, 0),
        JSON.stringify(experiences),
        JSON.stringify(listeTexte(corps.competences, 40, 80)),
        JSON.stringify(langues),
        JSON.stringify(listeTexte(corps.typesEmploi, 6, 40)),
        JSON.stringify(listeTexte(corps.secteurs, 8, 40)),
        texte(corps.preferencesProfessionnelles, 500),
        texte(corps.disponibilite, 60),
        partageProfil ? 1 : 0,
        partageEmail ? 1 : 0,
        partageTelephone ? 1 : 0,
        partagePhoto ? 1 : 0,
        date,
        date,
        u.id,
      )
      .run();

    const ligne = await env.DB.prepare(
      "SELECT c.*, u.email FROM candidats c JOIN utilisateurs u ON u.id = c.id WHERE c.id = ?",
    )
      .bind(u.id)
      .first<Ligne>();
    return json({ profil: ligne ? versProfilCandidat(ligne, true) : null });
  }

  if (methode === "POST" && chemin === "/api/espace/photo") {
    const u = exiger(utilisateur);
    const type = req.headers.get("content-type") ?? "";
    if (!type.includes("multipart/form-data")) throw new ErreurApi(415, "Envoi de fichier attendu.");
    const form = await req.formData();
    const fichier = form.get("photo");
    if (!(fichier instanceof File)) throw new ErreurApi(400, "Aucune photo reçue.");
    if (fichier.size === 0) throw new ErreurApi(400, "Photo vide.");
    if (fichier.size > TAILLE_MAX_PHOTO) throw new ErreurApi(413, "La photo ne doit pas dépasser 3 Mo.");

    const debut = new Uint8Array(await fichier.slice(0, 12).arrayBuffer());
    const estJpeg = debut[0] === 0xff && debut[1] === 0xd8 && debut[2] === 0xff;
    const estPng = debut[0] === 0x89 && debut[1] === 0x50 && debut[2] === 0x4e && debut[3] === 0x47;
    const estWebp = debut[0] === 0x52 && debut[1] === 0x49 && debut[2] === 0x46 && debut[3] === 0x46
      && debut[8] === 0x57 && debut[9] === 0x45 && debut[10] === 0x42 && debut[11] === 0x50;
    if (!estJpeg && !estPng && !estWebp) throw new ErreurApi(415, "Formats acceptés : JPG, PNG ou WebP.");

    const extension = estJpeg ? "jpg" : estPng ? "png" : "webp";
    const cle = `photos-espace/${u.id}/${crypto.randomUUID()}.${extension}`;
    const ancien = await env.DB.prepare("SELECT photo_cle FROM utilisateurs WHERE id = ?").bind(u.id).first<{ photo_cle: string | null }>();
    await env.FILES.put(cle, await fichier.arrayBuffer(), {
      httpMetadata: {
        contentType: estJpeg ? "image/jpeg" : estPng ? "image/png" : "image/webp",
        cacheControl: "private, no-store",
      },
    });
    await env.DB.prepare(
      "UPDATE utilisateurs SET photo_cle = ?, photo_nom = ?, photo_type = ?, photo_taille = ? WHERE id = ?",
    ).bind(cle, texte(fichier.name, 140) || `Photo.${extension}`, extension, fichier.size, u.id).run();
    if (ancien?.photo_cle) await env.FILES.delete(ancien.photo_cle);
    return json({ ok: true });
  }

  if (methode === "GET" && chemin === "/api/espace/photo") {
    const u = exiger(utilisateur);
    const ligne = await env.DB.prepare("SELECT photo_cle, photo_type FROM utilisateurs WHERE id = ?").bind(u.id).first<{ photo_cle: string | null; photo_type: string | null }>();
    if (!ligne?.photo_cle) throw new ErreurApi(404, "Aucune photo déposée.");
    const objet = await env.FILES.get(ligne.photo_cle);
    if (!objet) throw new ErreurApi(404, "Photo introuvable.");
    const contentType = ligne.photo_type === "png" ? "image/png" : ligne.photo_type === "webp" ? "image/webp" : "image/jpeg";
    return new Response(objet.body, {
      headers: { "content-type": contentType, "cache-control": "private, no-store" },
    });
  }

  if (methode === "DELETE" && chemin === "/api/espace/photo") {
    const u = exiger(utilisateur);
    const ligne = await env.DB.prepare("SELECT photo_cle FROM utilisateurs WHERE id = ?").bind(u.id).first<{ photo_cle: string | null }>();
    if (ligne?.photo_cle) await env.FILES.delete(ligne.photo_cle);
    await env.DB.prepare(
      "UPDATE utilisateurs SET photo_cle = NULL, photo_nom = NULL, photo_type = NULL, photo_taille = NULL WHERE id = ?",
    ).bind(u.id).run();
    return json({ ok: true });
  }

  if (methode === "POST" && chemin === "/api/candidat/photo") {
    const u = exiger(utilisateur, "candidat");
    const type = req.headers.get("content-type") ?? "";
    if (!type.includes("multipart/form-data")) throw new ErreurApi(415, "Envoi de fichier attendu.");

    const form = await req.formData();
    const fichier = form.get("photo");
    if (!(fichier instanceof File)) throw new ErreurApi(400, "Aucune photo reçue.");
    if (fichier.size === 0) throw new ErreurApi(400, "Photo vide.");
    if (fichier.size > TAILLE_MAX_PHOTO) throw new ErreurApi(413, "La photo ne doit pas dépasser 3 Mo.");

    const debut = new Uint8Array(await fichier.slice(0, 12).arrayBuffer());
    const estJpeg = debut[0] === 0xff && debut[1] === 0xd8 && debut[2] === 0xff;
    const estPng = debut[0] === 0x89 && debut[1] === 0x50 && debut[2] === 0x4e && debut[3] === 0x47;
    const estWebp = debut[0] === 0x52 && debut[1] === 0x49 && debut[2] === 0x46 && debut[3] === 0x46
      && debut[8] === 0x57 && debut[9] === 0x45 && debut[10] === 0x42 && debut[11] === 0x50;
    if (!estJpeg && !estPng && !estWebp) throw new ErreurApi(415, "Formats acceptés : JPG, PNG ou WebP.");

    const extension = estJpeg ? "jpg" : estPng ? "png" : "webp";
    const cle = `photos/${u.id}/${crypto.randomUUID()}.${extension}`;
    const ancien = await env.DB.prepare("SELECT photo_cle FROM candidats WHERE id = ?").bind(u.id).first<{ photo_cle: string | null }>();

    await env.FILES.put(cle, await fichier.arrayBuffer(), {
      httpMetadata: {
        contentType: estJpeg ? "image/jpeg" : estPng ? "image/png" : "image/webp",
        cacheControl: "private, no-store",
      },
    });
    await env.DB.prepare(
      "UPDATE candidats SET photo_cle = ?, photo_nom = ?, photo_type = ?, photo_taille = ?, maj_le = ? WHERE id = ?",
    )
      .bind(cle, texte(fichier.name, 140) || `Photo.${extension}`, extension, fichier.size, maintenant(), u.id)
      .run();
    if (ancien?.photo_cle) await env.FILES.delete(ancien.photo_cle);

    return json({ ok: true, photo: { nom: fichier.name, type: extension, taille: fichier.size } });
  }

  if (methode === "GET" && chemin === "/api/candidat/photo") {
    const u = exiger(utilisateur);
    if (u.role !== "candidat" && u.role !== "recruteur" && u.role !== "admin") {
      throw new ErreurApi(403, "Accès refusé.");
    }
    const cible = u.role === "candidat" ? u.id : url.searchParams.get("candidat");
    if (!cible) throw new ErreurApi(400, "Candidat non spécifié.");
    if (u.role === "recruteur") {
      await entrepriseVerifiee(await entrepriseDe(env, u.id));
      const autorise = await env.DB.prepare(
        `SELECT 1 FROM candidatures ca JOIN offres o ON o.id = ca.offre_id
         WHERE ca.candidat_id = ? AND o.entreprise_id = ? LIMIT 1`,
      ).bind(cible, u.id).first();
      const partage = await env.DB.prepare(
        "SELECT partage_profil, partage_photo FROM candidats WHERE id = ?",
      ).bind(cible).first<{ partage_profil: number; partage_photo: number }>();
      if (!autorise && (!partage?.partage_profil || !partage.partage_photo)) {
        throw new ErreurApi(403, "Ce candidat n'autorise pas les entreprises à voir sa photo.");
      }
      if (autorise && !partage?.partage_photo) {
        throw new ErreurApi(403, "Ce candidat n'autorise pas les entreprises à voir sa photo.");
      }
    }

    const ligne = await env.DB.prepare("SELECT photo_cle, photo_type FROM candidats WHERE id = ?").bind(cible).first<{ photo_cle: string | null; photo_type: string | null }>();
    if (!ligne?.photo_cle) throw new ErreurApi(404, "Aucune photo déposée.");
    const objet = await env.FILES.get(ligne.photo_cle);
    if (!objet) throw new ErreurApi(404, "Photo introuvable.");
    const contentType = ligne.photo_type === "png" ? "image/png" : ligne.photo_type === "webp" ? "image/webp" : "image/jpeg";
    return new Response(objet.body, {
      headers: {
        "content-type": contentType,
        "cache-control": "private, no-store",
      },
    });
  }

  if (methode === "DELETE" && chemin === "/api/candidat/photo") {
    const u = exiger(utilisateur, "candidat");
    const ligne = await env.DB.prepare("SELECT photo_cle FROM candidats WHERE id = ?").bind(u.id).first<{ photo_cle: string | null }>();
    if (ligne?.photo_cle) await env.FILES.delete(ligne.photo_cle);
    await env.DB.prepare(
      "UPDATE candidats SET photo_cle = NULL, photo_nom = NULL, photo_type = NULL, photo_taille = NULL, maj_le = ? WHERE id = ?",
    )
      .bind(maintenant(), u.id)
      .run();
    return json({ ok: true });
  }

  if (methode === "POST" && chemin === "/api/candidat/cv") {
    const u = exiger(utilisateur, "candidat");
    const type = req.headers.get("content-type") ?? "";
    if (!type.includes("multipart/form-data")) throw new ErreurApi(415, "Envoi de fichier attendu.");

    const form = await req.formData();
    const fichier = form.get("cv");
    if (!(fichier instanceof File)) throw new ErreurApi(400, "Aucun fichier reçu.");
    if (fichier.size === 0) throw new ErreurApi(400, "Fichier vide.");
    if (fichier.size > TAILLE_MAX_CV) throw new ErreurApi(413, "Le CV ne doit pas dépasser 5 Mo.");

    const debut = new Uint8Array(await fichier.slice(0, 4).arrayBuffer());
    const estPdf = debut[0] === 0x25 && debut[1] === 0x50 && debut[2] === 0x44 && debut[3] === 0x46;
    const estDocx = debut[0] === 0x50 && debut[1] === 0x4b && debut[2] === 0x03 && debut[3] === 0x04;
    if (!estPdf && !estDocx) throw new ErreurApi(415, "Formats acceptés : PDF ou DOCX.");

    const extension = estPdf ? "pdf" : "docx";
    const cle = `cv/${u.id}/${crypto.randomUUID()}.${extension}`;
    const ancien = await env.DB.prepare("SELECT cv_cle FROM candidats WHERE id = ?").bind(u.id).first<{ cv_cle: string | null }>();

    await env.FILES.put(cle, await fichier.arrayBuffer(), {
      httpMetadata: {
        contentType: estPdf ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        contentDisposition: `attachment; filename="CV-ATNM.${extension}"`,
      },
    });
    await env.DB.prepare(
      "UPDATE candidats SET cv_cle = ?, cv_nom = ?, cv_type = ?, cv_taille = ?, maj_le = ? WHERE id = ?",
    )
      .bind(cle, texte(fichier.name, 140) || `CV.${extension}`, extension, fichier.size, maintenant(), u.id)
      .run();
    if (ancien?.cv_cle) await env.FILES.delete(ancien.cv_cle);

    return json({ ok: true, cv: { nom: fichier.name, type: extension, taille: fichier.size } });
  }

  if (methode === "GET" && chemin === "/api/candidat/cv") {
    const u = exiger(utilisateur);
    const cible = url.searchParams.get("candidat");
    let cle: string | null = null;
    let typeCv: string | null = null;

    if (u.role === "candidat") {
      const ligne = await env.DB.prepare("SELECT cv_cle, cv_type FROM candidats WHERE id = ?")
        .bind(u.id)
        .first<{ cv_cle: string | null; cv_type: string | null }>();
      cle = ligne?.cv_cle ?? null;
      typeCv = ligne?.cv_type ?? null;
    } else if (u.role === "recruteur" && cible) {
      await entrepriseVerifiee(await entrepriseDe(env, u.id));
      const autorise = await env.DB.prepare(
        `SELECT 1 FROM candidatures ca JOIN offres o ON o.id = ca.offre_id
          WHERE ca.candidat_id = ? AND o.entreprise_id = ? LIMIT 1`,
      )
        .bind(cible, u.id)
        .first();
      if (!autorise) throw new ErreurApi(403, "Le CV n'est accessible qu'après une candidature.");
      const ligne = await env.DB.prepare("SELECT cv_cle, cv_type FROM candidats WHERE id = ?")
        .bind(cible)
        .first<{ cv_cle: string | null; cv_type: string | null }>();
      cle = ligne?.cv_cle ?? null;
      typeCv = ligne?.cv_type ?? null;
      await journaliser(env, u, "cv.consultation", cible);
    } else {
      throw new ErreurApi(403, "Accès refusé.");
    }

    if (!cle) throw new ErreurApi(404, "Aucun CV déposé.");
    const objet = await env.FILES.get(cle);
    if (!objet) throw new ErreurApi(404, "Fichier introuvable.");
    const typeNormalise = typeCv?.toLowerCase();
    const pdf = typeNormalise === "pdf" || typeNormalise === "application/pdf" ||
      objet.httpMetadata?.contentType === "application/pdf";
    const contentType = pdf
      ? "application/pdf"
      : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    return new Response(objet.body, {
      headers: {
        "content-type": contentType,
        "content-disposition": pdf
          ? 'inline; filename="CV-ATNM.pdf"'
          : 'attachment; filename="CV-ATNM.docx"',
        "x-content-type-options": "nosniff",
        "cache-control": "private, no-store",
      },
    });
  }

  if (methode === "DELETE" && chemin === "/api/candidat/cv") {
    const u = exiger(utilisateur, "candidat");
    const ligne = await env.DB.prepare("SELECT cv_cle FROM candidats WHERE id = ?").bind(u.id).first<{ cv_cle: string | null }>();
    if (ligne?.cv_cle) await env.FILES.delete(ligne.cv_cle);
    await env.DB.prepare(
      "UPDATE candidats SET cv_cle = NULL, cv_nom = NULL, cv_type = NULL, cv_taille = NULL, maj_le = ? WHERE id = ?",
    )
      .bind(maintenant(), u.id)
      .run();
    return json({ ok: true });
  }

  if (methode === "POST" && chemin === "/api/candidat/candidatures") {
    const u = exiger(utilisateur, "candidat");
    const corps = await lireCorps<Record<string, unknown>>(req);
    const offreId = texte(corps.offreId, 36);
    const message = texte(corps.message, 1500);

    const offre = await env.DB.prepare(
      `SELECT o.id, o.titre, o.statut, e.id AS entreprise_id, e.statut AS entreprise_statut
         FROM offres o JOIN entreprises e ON e.id = o.entreprise_id WHERE o.id = ?`,
    )
      .bind(offreId)
      .first<Ligne>();
    if (!offre || offre.statut !== "publiee" || offre.entreprise_statut !== "verifiee") {
      throw new ErreurApi(404, "Cette offre n'est plus disponible.");
    }

    const deja = await env.DB.prepare(
      "SELECT id FROM candidatures WHERE offre_id = ? AND candidat_id = ?",
    )
      .bind(offreId, u.id)
      .first();
    if (deja) throw new ErreurApi(409, "Vous avez déjà postulé à cette offre.");

    const date = maintenant();
    const candidatureId = identifiant();
    await env.DB.prepare(
      "INSERT INTO candidatures (id, offre_id, candidat_id, message, statut, cree_le, maj_le) VALUES (?, ?, ?, ?, 'recue', ?, ?)",
    )
      .bind(candidatureId, offreId, u.id, message, date, date)
      .run();
    await creerNotification(env, {
      utilisateurId: offre.entreprise_id,
      type: "nouvelle_candidature",
      titre: "Nouvelle candidature reçue",
      message: `Une candidature a été déposée pour « ${offre.titre} ».`,
      section: "candidatures",
      cleUnique: `candidature:${candidatureId}`,
    });
    await journaliser(env, u, "candidature.depot", offreId);
    return json({ ok: true }, { status: 201 });
  }

  if (methode === "GET" && chemin === "/api/candidat/candidatures") {
    const u = exiger(utilisateur, "candidat");
    const resultat = await env.DB.prepare(
      `SELECT ca.*, o.titre, o.ville, o.type_contrat, e.nom AS entreprise_nom
         FROM candidatures ca JOIN offres o ON o.id = ca.offre_id
         JOIN entreprises e ON e.id = o.entreprise_id
        WHERE ca.candidat_id = ? ORDER BY ca.cree_le DESC`,
    )
      .bind(u.id)
      .all<Ligne>();
    return json({
      candidatures: (resultat.results ?? []).map((l) => ({
        id: l.id,
        offreId: l.offre_id,
        titre: l.titre,
        ville: l.ville,
        typeContrat: l.type_contrat,
        entreprise: l.entreprise_nom,
        statut: l.statut,
        message: l.message,
        creeLe: l.cree_le,
        majLe: l.maj_le,
      })),
    });
  }

  if (methode === "GET" && chemin === "/api/candidat/contacts") {
    const u = exiger(utilisateur, "candidat");
    const resultat = await env.DB.prepare(
      `SELECT ct.*, e.nom AS entreprise_nom FROM contacts ct
         JOIN entreprises e ON e.id = ct.entreprise_id
        WHERE ct.candidat_id = ? ORDER BY ct.cree_le DESC`,
    )
      .bind(u.id)
      .all<Ligne>();
    return json({
      contacts: (resultat.results ?? []).map((l) => ({
        id: l.id,
        entreprise: l.entreprise_nom,
        message: l.message,
        statut: l.statut,
        creeLe: l.cree_le,
      })),
    });
  }

  const reponseContact = /^\/api\/candidat\/contacts\/([0-9a-f-]{36})$/.exec(chemin);
  if (methode === "PATCH" && reponseContact) {
    const u = exiger(utilisateur, "candidat");
    const corps = await lireCorps<Record<string, unknown>>(req);
    const statut = texte(corps.statut, 20);
    if (statut !== "acceptee" && statut !== "refusee") throw new ErreurApi(400, "Statut invalide.");
    const contact = await env.DB.prepare(
      "SELECT entreprise_id, statut FROM contacts WHERE id = ? AND candidat_id = ?",
    ).bind(reponseContact[1], u.id).first<Ligne>();
    if (!contact) throw new ErreurApi(404, "Sollicitation introuvable.");
    if (contact.statut === statut) return json({ ok: true });
    await env.DB.prepare("UPDATE contacts SET statut = ? WHERE id = ? AND candidat_id = ?")
      .bind(statut, reponseContact[1], u.id)
      .run();
    await creerNotification(env, {
      utilisateurId: contact.entreprise_id,
      type: "reponse_candidat",
      titre: "Réponse à votre prise de contact",
      message: `Le candidat a ${statut === "acceptee" ? "accepté" : "refusé"} votre sollicitation.`,
      section: "cvtheque",
      cleUnique: `reponse-contact:${reponseContact[1]}:${statut}`,
    });
    return json({ ok: true });
  }

  // Droit à l'effacement : ouvert à tous les rôles, avec suppression explicite des données
  // liées (les contraintes de clé étrangère ne sont pas garanties activées dans D1).
  if (methode === "DELETE" && (chemin === "/api/candidat/compte" || chemin === "/api/compte")) {
    const u = exiger(utilisateur);
    const ligne = await env.DB.prepare(
      `SELECT c.cv_cle, c.photo_cle AS photo_candidat_cle, u.photo_cle AS photo_espace_cle
       FROM candidats c LEFT JOIN utilisateurs u ON u.id = c.id WHERE c.id = ?`,
    ).bind(u.id).first<{ cv_cle: string | null; photo_candidat_cle: string | null; photo_espace_cle: string | null }>();
    if (ligne?.cv_cle) await env.FILES.delete(ligne.cv_cle);
    if (ligne?.photo_candidat_cle) await env.FILES.delete(ligne.photo_candidat_cle);
    if (ligne?.photo_espace_cle) await env.FILES.delete(ligne.photo_espace_cle);
    await journaliser(env, u, "compte.suppression", u.id, { role: u.role });
    await env.DB.batch([
      env.DB.prepare("DELETE FROM candidatures WHERE candidat_id = ?").bind(u.id),
      env.DB.prepare("DELETE FROM contacts WHERE candidat_id = ?").bind(u.id),
      env.DB.prepare("DELETE FROM contacts WHERE entreprise_id = ?").bind(u.id),
      env.DB.prepare(
        "DELETE FROM candidatures WHERE offre_id IN (SELECT id FROM offres WHERE entreprise_id = ?)",
      ).bind(u.id),
      env.DB.prepare("DELETE FROM offres WHERE entreprise_id = ?").bind(u.id),
      env.DB.prepare("DELETE FROM candidats WHERE id = ?").bind(u.id),
      env.DB.prepare("DELETE FROM entreprises WHERE id = ?").bind(u.id),
      env.DB.prepare("DELETE FROM sessions WHERE utilisateur_id = ?").bind(u.id),
      env.DB.prepare("DELETE FROM utilisateurs WHERE id = ?").bind(u.id),
    ]);
    return json({ ok: true }, { headers: { "set-cookie": cookieSupprime() } });
  }

  /* ---- espace recruteur ------------------------------------------------ */
  if (methode === "GET" && chemin === "/api/recruteur/entreprise") {
    const u = exiger(utilisateur, "recruteur", "admin");
    return json({ entreprise: await entrepriseDe(env, u.id) });
  }

  if (methode === "PUT" && chemin === "/api/recruteur/entreprise") {
    const u = exiger(utilisateur, "recruteur", "admin");
    const corps = await lireCorps<Record<string, unknown>>(req);
    const nom = texte(corps.nom, 140);
    if (!nom) throw new ErreurApi(400, "Le nom de l'entreprise est obligatoire.");
    const provinceDemandee = texte(corps.province, 80);
    const villeDemandee = texte(corps.ville, 80);
    const localisation = resoudreLocalisation(provinceDemandee, villeDemandee);
    const localisationExistante = localisation
      ? null
      : await env.DB.prepare("SELECT province, ville FROM entreprises WHERE id = ?")
          .bind(u.id)
          .first<Ligne>();
    if (
      !localisation &&
      (localisationExistante?.province !== provinceDemandee || localisationExistante?.ville !== villeDemandee)
    ) {
      throw new ErreurApi(400, "La commune doit appartenir à la province sélectionnée.");
    }
    const provinceEnregistree = localisation?.province ?? provinceDemandee;
    const villeEnregistree = localisation?.ville ?? villeDemandee;
    await env.DB.prepare(
      `UPDATE entreprises SET nom = ?, secteur = ?, ville = ?, province = ?, adresse = ?, identifiant_legal = ?,
         representant = ?, telephone = ?, email_pro = ?, site_web = ?, taille = ?, maj_le = ?
       WHERE id = ?`,
    )
      .bind(
        nom,
        texte(corps.secteur, 80),
        villeEnregistree,
        provinceEnregistree,
        texte(corps.adresse, 200),
        texte(corps.identifiantLegal, 40),
        texte(corps.representant, 120),
        texte(corps.telephone, 30),
        texte(corps.emailPro, 190),
        texte(corps.siteWeb, 200),
        texte(corps.taille, 40),
        maintenant(),
        u.id,
      )
      .run();
    return json({ entreprise: await entrepriseDe(env, u.id) });
  }

  if (methode === "GET" && chemin === "/api/recruteur/offres") {
    const u = exiger(utilisateur, "recruteur", "admin");
    const resultat = await env.DB.prepare(
      `SELECT o.*, e.nom AS entreprise_nom,
              (SELECT COUNT(*) FROM candidatures c WHERE c.offre_id = o.id) AS nb_candidatures
         FROM offres o JOIN entreprises e ON e.id = o.entreprise_id
        WHERE o.entreprise_id = ? ORDER BY o.cree_le DESC`,
    )
      .bind(u.id)
      .all<Ligne>();
    return json({
      offres: (resultat.results ?? []).map((l) => ({ ...versOffre(l), nbCandidatures: l.nb_candidatures })),
    });
  }

  if (methode === "POST" && chemin === "/api/recruteur/offres") {
    const u = exiger(utilisateur, "recruteur", "admin");
    await entrepriseVerifiee(await entrepriseDe(env, u.id));
    const corps = await lireCorps<Record<string, unknown>>(req);
    const titre = texte(corps.titre, 140);
    if (!titre) throw new ErreurApi(400, "Le titre de l'offre est obligatoire.");

    const statut = corps.statut === "brouillon" ? "brouillon" : "publiee";
    const id = identifiant();
    await env.DB.prepare(
      `INSERT INTO offres (id, entreprise_id, titre, description, type_contrat, secteur, metier_code,
         ville, province, niveau_requis, experience_min, competences, salaire, places, statut, cree_le, expire_le)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        u.id,
        titre,
        texte(corps.description, 4000),
        texte(corps.typeContrat, 40) || "CDI",
        texte(corps.secteur, 80),
        texte(corps.metierCode, 60),
        texte(corps.ville, 80),
        texte(corps.province, 80),
        texte(corps.niveauRequis, 60),
        entier(corps.experienceMin, 0, 40, 0),
        JSON.stringify(listeTexte(corps.competences, 20, 80)),
        texte(corps.salaire, 60),
        entier(corps.places, 1, 999, 1),
        statut,
        maintenant(),
        texte(corps.expireLe, 10) || null,
      )
      .run();
    await journaliser(env, u, "offre.creation", id);
    return json({ ok: true, id }, { status: 201 });
  }

  const offreRecruteur = /^\/api\/recruteur\/offres\/([0-9a-f-]{36})$/.exec(chemin);
  if (offreRecruteur && methode === "PATCH") {
    const u = exiger(utilisateur, "recruteur", "admin");
    const corps = await lireCorps<Record<string, unknown>>(req);
    const statut = texte(corps.statut, 20);
    if (!["brouillon", "publiee", "cloturee"].includes(statut)) throw new ErreurApi(400, "Statut invalide.");
    const resultat = await env.DB.prepare("UPDATE offres SET statut = ? WHERE id = ? AND entreprise_id = ?")
      .bind(statut, offreRecruteur[1], u.id)
      .run();
    if (!resultat.meta.changes) throw new ErreurApi(404, "Offre introuvable.");
    return json({ ok: true });
  }

  if (methode === "GET" && chemin === "/api/recruteur/candidats") {
    const u = exiger(utilisateur, "recruteur", "admin");
    await entrepriseVerifiee(await entrepriseDe(env, u.id));

    const q = texte(url.searchParams.get("q"), 120);
    let ville = texte(url.searchParams.get("ville"), 80);
    const provinceDemandee = texte(url.searchParams.get("province"), 80);
    const province = provinceDemandee ? trouverProvinceTTA(provinceDemandee) : "";
    if (provinceDemandee && !province) throw new ErreurApi(400, "Province de recherche invalide.");
    if (province && ville) {
      const localisation = resoudreLocalisation(province, ville);
      if (!localisation?.ville) throw new ErreurApi(400, "La commune ne correspond pas à la province sélectionnée.");
      ville = localisation.ville;
    }
    const competence = texte(url.searchParams.get("competence"), 80);
    const niveau = texte(url.searchParams.get("niveau"), 60);
    const categorie = texte(url.searchParams.get("categorie"), 80);
    const secteur = texte(url.searchParams.get("secteur"), 40);

    const filtres = ["c.partage_profil = 1"];
    const valeurs: unknown[] = [];
    if (q) {
      filtres.push("(c.prenom LIKE ? OR c.nom LIKE ? OR c.specialite LIKE ?)");
      valeurs.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (ville) {
      filtres.push("c.ville = ?");
      valeurs.push(ville);
    }
    if (province) {
      filtres.push("c.province = ?");
      valeurs.push(province);
    }
    if (niveau) {
      filtres.push("c.niveau_etudes = ?");
      valeurs.push(niveau);
    }
    if (categorie) {
      filtres.push("c.categorie = ?");
      valeurs.push(categorie);
    }
    if (competence) {
      filtres.push("EXISTS (SELECT 1 FROM json_each(c.competences) WHERE lower(value) LIKE ?)");
      valeurs.push(`%${competence.toLowerCase()}%`);
    }
    if (secteur) {
      filtres.push("EXISTS (SELECT 1 FROM json_each(c.secteurs) WHERE value = ?)");
      valeurs.push(secteur);
    }

    const resultat = await env.DB.prepare(
      `SELECT c.*, u.email FROM candidats c JOIN utilisateurs u ON u.id = c.id
        WHERE ${filtres.join(" AND ")}
        ORDER BY c.maj_le DESC LIMIT 60`,
    )
      .bind(...valeurs)
      .all<Ligne>();

    return json({
      seuilConsentement: true,
      candidats: (resultat.results ?? []).map((l) => versProfilCandidat(l, false)),
    });
  }

  const candidatRecruteur = /^\/api\/recruteur\/candidats\/([0-9a-f-]{36})$/.exec(chemin);
  if (methode === "GET" && candidatRecruteur) {
    const u = exiger(utilisateur, "recruteur", "admin");
    await entrepriseVerifiee(await entrepriseDe(env, u.id));
    const ligne = await env.DB.prepare(
      "SELECT c.*, u.email FROM candidats c JOIN utilisateurs u ON u.id = c.id WHERE c.id = ?",
    )
      .bind(candidatRecruteur[1])
      .first<Ligne>();
    if (!ligne) throw new ErreurApi(404, "Profil introuvable.");

    const aPostule = await env.DB.prepare(
      `SELECT 1 FROM candidatures ca JOIN offres o ON o.id = ca.offre_id
        WHERE ca.candidat_id = ? AND o.entreprise_id = ? LIMIT 1`,
    )
      .bind(candidatRecruteur[1], u.id)
      .first();
    if (!ligne.partage_profil && !aPostule) {
      throw new ErreurApi(403, "Ce candidat n'autorise pas le partage de son profil.");
    }
    if (aPostule) await journaliser(env, u, "profil.consultation", candidatRecruteur[1]);
    return json({ candidat: versProfilCandidat(ligne, false), aPostule: !!aPostule });
  }

  if (methode === "POST" && chemin === "/api/recruteur/contacts") {
    const u = exiger(utilisateur, "recruteur", "admin");
    const entreprise = entrepriseVerifiee(await entrepriseDe(env, u.id));
    const corps = await lireCorps<Record<string, unknown>>(req);
    const candidatId = texte(corps.candidatId, 36);
    const message = texte(corps.message, 1200);
    if (!message) throw new ErreurApi(400, "Le message est obligatoire.");

    const candidat = await env.DB.prepare("SELECT partage_profil FROM candidats WHERE id = ?")
      .bind(candidatId)
      .first<{ partage_profil: number }>();
    if (!candidat) throw new ErreurApi(404, "Candidat introuvable.");
    if (!candidat.partage_profil) throw new ErreurApi(403, "Ce candidat n'autorise pas le partage de son profil.");

    const contactId = identifiant();
    await env.DB.prepare(
      "INSERT INTO contacts (id, entreprise_id, candidat_id, message, statut, cree_le) VALUES (?, ?, ?, ?, 'envoyee', ?)",
    )
      .bind(contactId, u.id, candidatId, message, maintenant())
      .run();
    await creerNotification(env, {
      utilisateurId: candidatId,
      type: "contact_entreprise",
      titre: "Nouvelle sollicitation d’entreprise",
      message: `${entreprise.nom} souhaite entrer en contact avec vous.`,
      section: "candidatures",
      cleUnique: `contact-entreprise:${contactId}`,
    });
    await journaliser(env, u, "contact.envoi", candidatId);
    return json({ ok: true }, { status: 201 });
  }

  if (methode === "GET" && chemin === "/api/recruteur/candidatures") {
    const u = exiger(utilisateur, "recruteur", "admin");
    await entrepriseVerifiee(await entrepriseDe(env, u.id));
    const resultat = await env.DB.prepare(
      `SELECT ca.*, o.titre, o.ville, c.prenom, c.nom, c.niveau_etudes, c.competences, c.cv_cle
         FROM candidatures ca JOIN offres o ON o.id = ca.offre_id
         JOIN candidats c ON c.id = ca.candidat_id
        WHERE o.entreprise_id = ? ORDER BY ca.cree_le DESC`,
    )
      .bind(u.id)
      .all<Ligne>();
    return json({
      candidatures: (resultat.results ?? []).map((l) => ({
        id: l.id,
        offreId: l.offre_id,
        offre: l.titre,
        candidatId: l.candidat_id,
        candidat: `${l.prenom} ${l.nom}`.trim() || "Candidat",
        niveauEtudes: l.niveau_etudes,
        competences: lireListeJson(l.competences),
        cvDisponible: !!l.cv_cle,
        message: l.message,
        statut: l.statut,
        creeLe: l.cree_le,
      })),
    });
  }

  const candidatureRecruteur = /^\/api\/recruteur\/candidatures\/([0-9a-f-]{36})$/.exec(chemin);
  if (methode === "PATCH" && candidatureRecruteur) {
    const u = exiger(utilisateur, "recruteur", "admin");
    const corps = await lireCorps<Record<string, unknown>>(req);
    const statut = texte(corps.statut, 20);
    if (!STATUTS_CANDIDATURE.includes(statut as (typeof STATUTS_CANDIDATURE)[number])) {
      throw new ErreurApi(400, "Statut invalide.");
    }
    const candidature = await env.DB.prepare(
      `SELECT ca.candidat_id, ca.statut AS ancien_statut, o.titre
         FROM candidatures ca JOIN offres o ON o.id = ca.offre_id
        WHERE ca.id = ? AND o.entreprise_id = ?`,
    ).bind(candidatureRecruteur[1], u.id).first<Ligne>();
    if (!candidature) throw new ErreurApi(404, "Candidature introuvable.");
    if (candidature.ancien_statut === statut) return json({ ok: true });
    const resultat = await env.DB.prepare(
      `UPDATE candidatures SET statut = ?, maj_le = ?
        WHERE id = ? AND offre_id IN (SELECT id FROM offres WHERE entreprise_id = ?)`,
    )
      .bind(statut, maintenant(), candidatureRecruteur[1], u.id)
      .run();
    if (!resultat.meta.changes) throw new ErreurApi(404, "Candidature introuvable.");
    const libelles: Record<string, string> = {
      recue: "reçue",
      etudiee: "étudiée",
      entretien: "entretien",
      acceptee: "acceptée",
      refusee: "refusée",
    };
    await creerNotification(env, {
      utilisateurId: candidature.candidat_id,
      type: "statut_candidature",
      titre: "Mise à jour de votre candidature",
      message: `Votre candidature pour « ${candidature.titre} » est maintenant ${libelles[statut]}.`,
      section: "candidatures",
      cleUnique: `statut-candidature:${candidatureRecruteur[1]}:${statut}`,
    });
    return json({ ok: true });
  }

  if (methode === "GET" && chemin === "/api/recruteur/tableau-de-bord") {
    const u = exiger(utilisateur, "recruteur", "admin");
    const offres = await env.DB.prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN statut = 'publiee' THEN 1 ELSE 0 END) AS publiees,
              SUM(CASE WHEN statut = 'cloturee' THEN 1 ELSE 0 END) AS cloturees
         FROM offres WHERE entreprise_id = ?`,
    )
      .bind(u.id)
      .first<Ligne>();
    const candidatures = await env.DB.prepare(
      `SELECT ca.statut, COUNT(*) AS n FROM candidatures ca
         JOIN offres o ON o.id = ca.offre_id WHERE o.entreprise_id = ? GROUP BY ca.statut`,
    )
      .bind(u.id)
      .all<{ statut: string; n: number }>();
    const contacts = await env.DB.prepare(
      "SELECT statut, COUNT(*) AS n FROM contacts WHERE entreprise_id = ? GROUP BY statut",
    )
      .bind(u.id)
      .all<{ statut: string; n: number }>();

    return json({
      offres: {
        total: offres?.total ?? 0,
        publiees: offres?.publiees ?? 0,
        cloturees: offres?.cloturees ?? 0,
      },
      candidatures: Object.fromEntries((candidatures.results ?? []).map((l) => [l.statut, l.n])),
      contacts: Object.fromEntries((contacts.results ?? []).map((l) => [l.statut, l.n])),
    });
  }

  /* ---- administration --------------------------------------------------- */
  if (methode === "GET" && chemin === "/api/admin/entreprises") {
    const statut = texte(url.searchParams.get("statut"), 20);
    const resultat = await env.DB.prepare(
      `SELECT e.*, u.email FROM entreprises e JOIN utilisateurs u ON u.id = e.id
        WHERE (? = '' OR e.statut = ?) ORDER BY e.cree_le DESC LIMIT 100`,
    )
      .bind(statut, statut)
      .all<Ligne>();
    return json({
      entreprises: (resultat.results ?? []).map((l) => ({
        id: l.id,
        nom: l.nom,
        secteur: l.secteur,
        ville: l.ville,
        adresse: l.adresse,
        identifiantLegal: l.identifiant_legal,
        representant: l.representant,
        telephone: l.telephone,
        email: l.email,
        statut: l.statut,
        motif: l.motif,
        creeLe: l.cree_le,
      })),
    });
  }

  const entrepriseAdmin = /^\/api\/admin\/entreprises\/([0-9a-f-]{36})$/.exec(chemin);
  if (methode === "PATCH" && entrepriseAdmin) {
    const u = exiger(utilisateur, "admin");
    const corps = await lireCorps<Record<string, unknown>>(req);
    const statut = texte(corps.statut, 20);
    if (!["en_attente", "verifiee", "refusee"].includes(statut)) throw new ErreurApi(400, "Statut invalide.");
    const resultat = await env.DB.prepare(
      "UPDATE entreprises SET statut = ?, motif = ?, verifie_le = ?, maj_le = ? WHERE id = ?",
    )
      .bind(
        statut,
        texte(corps.motif, 300),
        statut === "verifiee" ? maintenant() : null,
        maintenant(),
        entrepriseAdmin[1],
      )
      .run();
    if (!resultat.meta.changes) throw new ErreurApi(404, "Entreprise introuvable.");
    await journaliser(env, u, "entreprise.verification", entrepriseAdmin[1], { statut });
    return json({ ok: true });
  }

  if (methode === "GET" && chemin === "/api/admin/statistiques") {
    const comptes = await env.DB.prepare(
      "SELECT role, COUNT(*) AS n FROM utilisateurs GROUP BY role",
    ).all<{ role: string; n: number }>();
    const offres = await env.DB.prepare(
      "SELECT statut, COUNT(*) AS n FROM offres GROUP BY statut",
    ).all<{ statut: string; n: number }>();
    const candidatures = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM candidatures",
    ).first<Ligne>();
    const entreprises = await env.DB.prepare(
      "SELECT statut, COUNT(*) AS n FROM entreprises GROUP BY statut",
    ).all<{ statut: string; n: number }>();
    return json({
      comptes: Object.fromEntries((comptes.results ?? []).map((l) => [l.role, l.n])),
      offres: Object.fromEntries((offres.results ?? []).map((l) => [l.statut, l.n])),
      entreprises: Object.fromEntries((entreprises.results ?? []).map((l) => [l.statut, l.n])),
      candidatures: candidatures?.n ?? 0,
    });
  }

  if (methode === "GET" && chemin === "/api/admin/utilisateurs") {
    const q = texte(url.searchParams.get("q"), 120);
    const resultat = await env.DB.prepare(
      `SELECT id, email, role, cree_le, derniere_connexion, actif FROM utilisateurs
        WHERE (? = '' OR email LIKE ?) ORDER BY cree_le DESC LIMIT 100`,
    )
      .bind(q, `%${q}%`)
      .all<Ligne>();
    return json({
      utilisateurs: (resultat.results ?? []).map((l) => ({
        id: l.id,
        email: l.email,
        role: l.role,
        creeLe: l.cree_le,
        derniereConnexion: l.derniere_connexion,
        actif: !!l.actif,
      })),
    });
  }

  const utilisateurAdmin = /^\/api\/admin\/utilisateurs\/([0-9a-f-]{36})$/.exec(chemin);
  if (methode === "PATCH" && utilisateurAdmin) {
    const u = exiger(utilisateur, "admin");
    const cible = utilisateurAdmin[1];

    const corps = await lireCorps<Record<string, unknown>>(req);
    const roleDemande = texte(corps.role, 20);
    if (!["candidat", "recruteur", "admin"].includes(roleDemande)) {
      throw new ErreurApi(400, "Rôle invalide.");
    }

    const existant = await env.DB.prepare("SELECT id, email, role FROM utilisateurs WHERE id = ?")
      .bind(cible)
      .first<Ligne>();
    if (!existant) throw new ErreurApi(404, "Compte introuvable.");

    if (roleDemande === "admin" || existant.role === "admin") {
      throw new ErreurApi(403, "Le rôle administrateur ne peut pas être modifié depuis l'interface.");
    }
    if (cible === u.id) throw new ErreurApi(400, "Vous ne pouvez pas modifier votre propre rôle.");
    const role = roleDemande as Role;

    const requetes = [
      env.DB.prepare("UPDATE utilisateurs SET role = ? WHERE id = ?").bind(role, cible),
    ];

    if (role === "recruteur") {
      const fiche = await env.DB.prepare("SELECT id FROM entreprises WHERE id = ?").bind(cible).first();
      if (!fiche) {
        requetes.push(
          env.DB.prepare(
            `INSERT INTO entreprises (id, nom, email_pro, statut, cree_le, maj_le)
             VALUES (?, ?, ?, 'en_attente', ?, ?)`,
          ).bind(cible, "Entreprise à compléter", existant.email ?? "", maintenant(), maintenant()),
        );
      }
    }

    if (role === "candidat") {
      const profil = await env.DB.prepare("SELECT id FROM candidats WHERE id = ?").bind(cible).first();
      if (!profil) {
        requetes.push(
          env.DB.prepare(
            "INSERT INTO candidats (id, cree_le, maj_le, consentement_le) VALUES (?, ?, ?, ?)",
          ).bind(cible, maintenant(), maintenant(), maintenant()),
        );
      }
    }

    await env.DB.batch(requetes);
    await journaliser(env, u, "compte.changement_role", cible, { role });
    return json({ ok: true, role });
  }

  throw new ErreurApi(404, "Route inconnue.");
}

/* ------------------------------------------------------------------ entrée */

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);

    try {
      if (url.pathname.replace(/\/+$/, "") === "/admin/dashboard") {
        const utilisateur = await utilisateurCourant(env, req);
        if (!utilisateur) {
          return Response.redirect(new URL("/admin/login", url).toString(), 302);
        }
        exiger(utilisateur, "admin");
      }

      if (!url.pathname.startsWith("/api/")) {
        return env.ASSETS.fetch(req);
      }

      return await route(req, env, url);
    } catch (e) {
      if (e instanceof ErreurApi) return erreur(e.statut, e.message, e.details);
      console.error("ATNM API", e);
      return erreur(500, "Erreur interne du serveur.");
    }
  },
};
