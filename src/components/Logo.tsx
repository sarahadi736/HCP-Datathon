import { Localiser } from "../i18n";

export function Logo({
  clair = false,
  sousTitre = true,
}: {
  clair?: boolean;
  sousTitre?: boolean;
}) {
  const trait = clair ? "#ffffff" : "#0e2a4d";
  const accent = clair ? "#7dd3c8" : "#0e9f8a";
  return (
    <Localiser>
    <span className={`logo ${clair ? "logo--clair" : ""}`}>
      <svg className="logo-mark" viewBox="0 0 64 56" aria-hidden="true">
        <path
          d="M4 40 20 14l9 15 5.5-8L56 46"
          fill="none"
          stroke={trait}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M9 45c7 4.4 14 4.4 21 0s14-4.4 21 0"
          fill="none"
          stroke={accent}
          strokeWidth="4"
          strokeLinecap="round"
        />
      </svg>
      <span className="logo-text">
        <span className="logo-name">ATNM</span>
        {sousTitre && <span className="logo-sub">Atlas des Talents du Nord du Maroc</span>}
      </span>
    </span>
    </Localiser>
  );
}
