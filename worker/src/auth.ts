/** Authentification : PBKDF2-SHA256, sessions opaques stockées hachées. */

import { ErreurApi, cookieSession, estLocal, json, maintenant, type Env } from "./http";

const ITERATIONS = 210_000;
const DUREE_SESSION_S = 60 * 60 * 24 * 7;

export type Role = "candidat" | "recruteur" | "admin";

export interface Utilisateur {
  id: string;
  email: string;
  role: Role;
  cree_le: string;
  actif: number;
  email_verifie_le?: string | null;
  mfa_secret?: string | null;
  mfa_active?: number;
  mfa_dernier_compteur?: number;
}

export type TypeJetonAuth =
  | "verification_email"
  | "reinitialisation"
  | "mfa_connexion"
  | "mfa_activation";

export interface JetonAuth {
  utilisateur_id: string;
  empreinte: string;
  expire_le: string;
}

const MOTS_DE_PASSE_FAIBLES = new Set([
  "123456789012", "password123", "password1234", "qwerty123456", "azerty123456",
  "letmein12345", "admin123456", "welcome12345", "motdepasse", "motdepasse123",
]);

const versBase64 = (octets: Uint8Array): string =>
  btoa(String.fromCharCode(...octets));

const depuisBase64 = (valeur: string): Uint8Array =>
  Uint8Array.from(atob(valeur), (c) => c.charCodeAt(0));

function sel(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(16));
}

async function deriver(motDePasse: string, selOctets: Uint8Array): Promise<Uint8Array> {
  const cle = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(motDePasse.normalize("NFKC")),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: selOctets, iterations: ITERATIONS },
    cle,
    256,
  );
  return new Uint8Array(bits);
}

export async function hacherMotDePasse(motDePasse: string): Promise<string> {
  const selOctets = sel();
  const hash = await deriver(motDePasse, selOctets);
  return `pbkdf2$${ITERATIONS}$${versBase64(selOctets)}$${versBase64(hash)}`;
}

export async function verifierMotDePasse(motDePasse: string, stocke: string): Promise<boolean> {
  const [schema, iterations, selB64, hashB64] = stocke.split("$");
  if (schema !== "pbkdf2" || !selB64 || !hashB64) return false;
  if (Number(iterations) !== ITERATIONS) return false;
  const attendu = depuisBase64(hashB64);
  const obtenu = await deriver(motDePasse, depuisBase64(selB64));
  if (attendu.length !== obtenu.length) return false;
  let difference = 0;
  for (let i = 0; i < attendu.length; i += 1) difference |= attendu[i] ^ obtenu[i];
  return difference === 0;
}

export async function empreinteJeton(jeton: string): Promise<string> {
  const bits = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(jeton));
  return [...new Uint8Array(bits)].map((o) => o.toString(16).padStart(2, "0")).join("");
}

function jetonAleatoire(): string {
  return versBase64(crypto.getRandomValues(new Uint8Array(32)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function verifierPolitiqueMotDePasse(motDePasse: string): Promise<void> {
  const normalise = motDePasse.normalize("NFKC");
  if ([...normalise].length < 12 || [...normalise].length > 128) {
    throw new ErreurApi(400, "Choisissez un mot de passe de 12 à 128 caractères.");
  }
  if (MOTS_DE_PASSE_FAIBLES.has(normalise.toLowerCase())) {
    throw new ErreurApi(400, "Ce mot de passe est trop courant. Choisissez une phrase de passe unique.");
  }

  const sha1 = new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(normalise)));
  const hexadecimal = [...sha1].map((o) => o.toString(16).padStart(2, "0")).join("").toUpperCase();
  const prefixe = hexadecimal.slice(0, 5);
  let reponse: Response;
  try {
    reponse = await fetch(`https://api.pwnedpasswords.com/range/${prefixe}`, {
      headers: { "Add-Padding": "true", "User-Agent": "ATNM-account-security" },
    });
  } catch {
    throw new ErreurApi(503, "La vérification de sécurité est indisponible. Réessayez plus tard.");
  }
  if (!reponse.ok) {
    throw new ErreurApi(503, "La vérification de sécurité est indisponible. Réessayez plus tard.");
  }
  const suffixe = hexadecimal.slice(5);
  const lignes = (await reponse.text()).split(/\r?\n/);
  if (lignes.some((ligne) => ligne.split(":")[0]?.trim().toUpperCase() === suffixe)) {
    throw new ErreurApi(400, "Ce mot de passe apparaît dans des fuites de données. Choisissez-en un autre.");
  }
}

export async function creerJetonAuth(
  env: Env,
  utilisateurId: string,
  type: TypeJetonAuth,
  dureeSecondes: number,
): Promise<string> {
  const jeton = jetonAleatoire();
  const cree = maintenant();
  const expire = new Date(Date.now() + dureeSecondes * 1000).toISOString();
  await env.DB.prepare("DELETE FROM jetons_auth WHERE expire_le < ? OR utilise_le < ?")
    .bind(cree, new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
    .run();
  await env.DB.prepare("DELETE FROM jetons_auth WHERE utilisateur_id = ? AND type = ? AND utilise_le IS NULL")
    .bind(utilisateurId, type)
    .run();
  await env.DB.prepare(
    "INSERT INTO jetons_auth (empreinte, utilisateur_id, type, cree_le, expire_le) VALUES (?, ?, ?, ?, ?)",
  )
    .bind(await empreinteJeton(jeton), utilisateurId, type, cree, expire)
    .run();
  return jeton;
}

export async function lireJetonAuth(
  env: Env,
  jeton: string,
  type: TypeJetonAuth,
): Promise<JetonAuth | null> {
  return env.DB.prepare(
    "SELECT utilisateur_id, empreinte, expire_le FROM jetons_auth WHERE empreinte = ? AND type = ? AND expire_le > ? AND utilise_le IS NULL",
  )
    .bind(await empreinteJeton(jeton), type, maintenant())
    .first<JetonAuth>();
}

export async function consommerJetonAuth(env: Env, empreinte: string): Promise<boolean> {
  const resultat = await env.DB.prepare(
    "UPDATE jetons_auth SET utilise_le = ? WHERE empreinte = ? AND expire_le > ? AND utilise_le IS NULL",
  )
    .bind(maintenant(), empreinte, maintenant())
    .run();
  return (resultat.meta.changes ?? 0) === 1;
}

export async function envoyerEmail(env: Env, destinataire: string, sujet: string, texte: string): Promise<void> {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    console.error("Service d’e-mail transactionnel non configuré.");
    throw new ErreurApi(503, "L’envoi d’e-mails n’est pas encore configuré.");
  }
  let reponse: Response;
  try {
    reponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.RESEND_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ from: env.EMAIL_FROM, to: [destinataire], subject: sujet, text: texte }),
    });
  } catch {
    throw new ErreurApi(502, "Impossible d’envoyer l’e-mail. Réessayez plus tard.");
  }
  if (!reponse.ok) {
    console.error("Échec du service d’e-mail transactionnel", reponse.status);
    throw new ErreurApi(502, "Impossible d’envoyer l’e-mail. Vérifiez la configuration puis réessayez.");
  }
}

function encoderBase32(octets: Uint8Array): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let valeur = 0;
  let resultat = "";
  for (const octet of octets) {
    valeur = (valeur << 8) | octet;
    bits += 8;
    while (bits >= 5) {
      resultat += alphabet[(valeur >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) resultat += alphabet[(valeur << (5 - bits)) & 31];
  return resultat;
}

function decoderBase32(texteBase32: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let valeur = 0;
  const octets: number[] = [];
  for (const caractere of texteBase32.replace(/=+$/, "")) {
    const index = alphabet.indexOf(caractere);
    if (index < 0) throw new Error("Secret TOTP invalide.");
    valeur = (valeur << 5) | index;
    bits += 5;
    if (bits >= 8) {
      octets.push((valeur >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(octets);
}

export function nouveauSecretMfa(): string {
  return encoderBase32(crypto.getRandomValues(new Uint8Array(20)));
}

function bytesBase64(valeur: string): Uint8Array {
  return Uint8Array.from(atob(valeur), (caractere) => caractere.charCodeAt(0));
}

async function cleChiffrementMfa(env: Env): Promise<CryptoKey> {
  if (!env.MFA_ENCRYPTION_KEY) {
    throw new ErreurApi(503, "La clé de chiffrement MFA n’est pas configurée.");
  }
  let octets: Uint8Array;
  try {
    octets = bytesBase64(env.MFA_ENCRYPTION_KEY);
  } catch {
    throw new ErreurApi(500, "La clé de chiffrement MFA est invalide.");
  }
  if (octets.length !== 32) throw new ErreurApi(500, "La clé de chiffrement MFA doit contenir 32 octets.");
  return crypto.subtle.importKey("raw", octets, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function chiffrerSecretMfa(env: Env, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cle = await cleChiffrementMfa(env);
  const chiffre = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    cle,
    new TextEncoder().encode(secret),
  );
  return `aesgcm$${versBase64(iv)}$${versBase64(new Uint8Array(chiffre))}`;
}

export async function dechiffrerSecretMfa(env: Env, stocke: string): Promise<string> {
  const [schema, ivBase64, chiffreBase64] = stocke.split("$");
  if (schema !== "aesgcm" || !ivBase64 || !chiffreBase64) {
    throw new ErreurApi(500, "Le secret MFA enregistré est invalide.");
  }
  try {
    const cle = await cleChiffrementMfa(env);
    const clair = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytesBase64(ivBase64) },
      cle,
      bytesBase64(chiffreBase64),
    );
    return new TextDecoder().decode(clair);
  } catch (e) {
    if (e instanceof ErreurApi) throw e;
    throw new ErreurApi(500, "Impossible de déchiffrer le secret MFA. Vérifiez la clé de chiffrement.");
  }
}

export async function verifierCodeMfa(secret: string, code: string, apresCompteur = -1): Promise<number | null> {
  if (!/^\d{6}$/.test(code)) return null;
  const cle = await crypto.subtle.importKey(
    "raw",
    decoderBase32(secret),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const maintenantCompteur = Math.floor(Date.now() / 30_000);
  for (const compteur of [maintenantCompteur - 1, maintenantCompteur, maintenantCompteur + 1]) {
    if (compteur <= apresCompteur) continue;
    const message = new Uint8Array(8);
    const vue = new DataView(message.buffer);
    vue.setUint32(4, compteur);
    const signature = new Uint8Array(await crypto.subtle.sign("HMAC", cle, message));
    const decalage = signature[signature.length - 1] & 15;
    const nombre = (
      ((signature[decalage] & 127) << 24) |
      ((signature[decalage + 1] & 255) << 16) |
      ((signature[decalage + 2] & 255) << 8) |
      (signature[decalage + 3] & 255)
    ) % 1_000_000;
    if (String(nombre).padStart(6, "0") === code) return compteur;
  }
  return null;
}

export function creerCodesRecuperation(): string[] {
  return Array.from({ length: 10 }, () =>
    [...crypto.getRandomValues(new Uint8Array(8))]
      .map((o) => o.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase(),
  );
}

export function uriMfa(email: string, secret: string): string {
  const label = encodeURIComponent(`ATNM:${email}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=ATNM&algorithm=SHA1&digits=6&period=30`;
}

export async function creerSession(env: Env, req: Request, utilisateurId: string): Promise<Response> {
  const jeton = jetonAleatoire();
  const id = crypto.randomUUID();
  const expire = new Date(Date.now() + DUREE_SESSION_S * 1000).toISOString();
  await env.DB.prepare(
    "INSERT INTO sessions (id, jeton, utilisateur_id, cree_le, expire_le, agent) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(
      id,
      await empreinteJeton(jeton),
      utilisateurId,
      maintenant(),
      expire,
      (req.headers.get("user-agent") ?? "").slice(0, 180),
    )
    .run();
  // Nettoyage opportuniste des sessions périmées.
  await env.DB.prepare("DELETE FROM sessions WHERE expire_le < ?").bind(maintenant()).run();
  return json({ ok: true }, {
    headers: {
      "set-cookie": cookieSession(jeton, DUREE_SESSION_S, !estLocal(req)),
      "x-session-id": id,
    },
  });
}

export async function detruireSession(env: Env, req: Request): Promise<void> {
  const brut = req.headers.get("cookie") ?? "";
  const trouve = /atnm_session=([^;]+)/.exec(brut);
  if (!trouve) return;
  await env.DB.prepare("DELETE FROM sessions WHERE jeton = ?").bind(await empreinteJeton(trouve[1])).run();
}

export async function utilisateurCourant(env: Env, req: Request): Promise<Utilisateur | null> {
  const brut = req.headers.get("cookie") ?? "";
  const trouve = /atnm_session=([^;]+)/.exec(brut);
  if (!trouve) return null;
  const ligne = await env.DB.prepare(
    `SELECT u.id, u.email, u.role, u.cree_le, u.actif, u.email_verifie_le, u.mfa_active
       FROM sessions s JOIN utilisateurs u ON u.id = s.utilisateur_id
      WHERE s.jeton = ? AND s.expire_le > ? AND u.email_verifie_le IS NOT NULL
        AND (u.role != 'admin' OR u.mfa_active = 1)`,
  )
    .bind(await empreinteJeton(trouve[1]), maintenant())
    .first<Utilisateur>();
  if (!ligne || !ligne.actif) return null;
  return ligne;
}
