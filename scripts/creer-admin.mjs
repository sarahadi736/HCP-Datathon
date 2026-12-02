#!/usr/bin/env node
/**
 * Crée le premier compte administrateur ATNM directement en base.
 *
 *   npm run admin:create -- admin@exemple.ma            # base locale
 *   npm run admin:create -- admin@exemple.ma --remote   # base de production
 *
 * Le mot de passe est lu dans ATNM_ADMIN_PASSWORD, sinon généré aléatoirement et affiché
 * une seule fois. Seul son hachage PBKDF2 (210 000 itérations, sel de 16 octets) est écrit
 * en base, au format attendu par le Worker.
 */

import { createHash, pbkdf2Sync, randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const arguments_ = process.argv.slice(2);
const email = (arguments_.find((a) => !a.startsWith("--")) ?? "").trim().toLowerCase();
const distant = arguments_.includes("--remote");

if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) {
  console.error("Usage : npm run admin:create -- <email> [--remote]");
  process.exit(1);
}

const motDePasse = process.env.ATNM_ADMIN_PASSWORD ?? randomBytes(18).toString("base64url");
if ([...motDePasse.normalize("NFKC")].length < 12 || [...motDePasse.normalize("NFKC")].length > 128) {
  console.error("Le mot de passe administrateur doit contenir entre 12 et 128 caractères.");
  process.exit(1);
}
const empreinte = createHash("sha1").update(motDePasse.normalize("NFKC")).digest("hex").toUpperCase();
let reponsePwned;
try {
  reponsePwned = await fetch(`https://api.pwnedpasswords.com/range/${empreinte.slice(0, 5)}`, {
    headers: { "Add-Padding": "true", "User-Agent": "ATNM-account-security" },
  });
} catch {
  console.error("La vérification des mots de passe compromis est indisponible.");
  process.exit(1);
}
if (!reponsePwned.ok) {
  console.error("La vérification des mots de passe compromis est indisponible.");
  process.exit(1);
}
const suffixe = empreinte.slice(5);
const compromis = (await reponsePwned.text()).split(/\r?\n/).some((ligne) => {
  const [hash, compte] = ligne.trim().split(":");
  return hash?.toUpperCase() === suffixe && Number(compte) > 0;
});
if (compromis) {
  console.error("Ce mot de passe administrateur apparaît dans une fuite. Choisissez-en un autre.");
  process.exit(1);
}
const sel = randomBytes(16);
const hash = pbkdf2Sync(motDePasse.normalize("NFKC"), sel, 210_000, 32, "sha256");
const stocke = `pbkdf2$210000$${sel.toString("base64")}$${hash.toString("base64")}`;

const id = randomUUID();
const date = new Date().toISOString();
const echapper = (v) => v.replace(/'/g, "''");
const sql = `INSERT INTO utilisateurs (id, email, role, mot_de_passe, cree_le, actif, email_verifie_le)
VALUES ('${id}', '${echapper(email)}', 'admin', '${stocke}', '${date}', 1, '${date}');\n`;

const fichier = join(tmpdir(), `atnm-admin-${id}.sql`);
writeFileSync(fichier, sql, { mode: 0o600 });

try {
  execFileSync(
    "npx",
    [
      "wrangler", "d1", "execute", "atnm",
      "--config", "worker/wrangler.jsonc",
      distant ? "--remote" : "--local",
      "--file", fichier,
      "--yes",
    ],
    // Sous Windows, npx est un script .cmd : il faut passer par le shell.
    { stdio: "inherit", shell: process.platform === "win32" },
  );
} finally {
  unlinkSync(fichier);
}

console.log("\nCompte administrateur créé.");
console.log(`  email      : ${email}`);
if (process.env.ATNM_ADMIN_PASSWORD) {
  console.log("  mot de passe : celui fourni dans ATNM_ADMIN_PASSWORD");
} else {
  console.log(`  mot de passe : ${motDePasse}`);
  console.log("  (affiché une seule fois — notez-le maintenant)");
}
console.log("\nLes autres comptes administrateurs doivent aussi être provisionnés côté serveur.\n");
