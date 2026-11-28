/** Authentification : PBKDF2-SHA256, sessions opaques stockées hachées. */

import { cookieSession, estLocal, json, maintenant, type Env } from "./http";

const ITERATIONS = 210_000;
const DUREE_SESSION_S = 60 * 60 * 24 * 30;

export type Role = "candidat" | "recruteur" | "admin";

export interface Utilisateur {
  id: string;
  email: string;
  role: Role;
  cree_le: string;
  actif: number;
}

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

/** Le jeton remis au navigateur n'est jamais stocké en clair en base. */
async function empreinteJeton(jeton: string): Promise<string> {
  const bits = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(jeton));
  return [...new Uint8Array(bits)].map((o) => o.toString(16).padStart(2, "0")).join("");
}

function jetonAleatoire(): string {
  return versBase64(crypto.getRandomValues(new Uint8Array(32)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function creerSession(env: Env, req: Request, utilisateurId: string): Promise<Response> {
  const jeton = jetonAleatoire();
  const expire = new Date(Date.now() + DUREE_SESSION_S * 1000).toISOString();
  await env.DB.prepare(
    "INSERT INTO sessions (jeton, utilisateur_id, cree_le, expire_le, agent) VALUES (?, ?, ?, ?, ?)",
  )
    .bind(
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
    headers: { "set-cookie": cookieSession(jeton, DUREE_SESSION_S, !estLocal(req)) },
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
    `SELECT u.id, u.email, u.role, u.cree_le, u.actif
       FROM sessions s JOIN utilisateurs u ON u.id = s.utilisateur_id
      WHERE s.jeton = ? AND s.expire_le > ?`,
  )
    .bind(await empreinteJeton(trouve[1]), maintenant())
    .first<Utilisateur>();
  if (!ligne || !ligne.actif) return null;
  return ligne;
}
