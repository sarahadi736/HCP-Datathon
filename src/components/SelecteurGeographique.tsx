import { useEffect, useState } from "react";
import {
  communesPourProvince,
  GEOGRAPHIE_TTA,
  resoudreLocalisation,
  trouverProvinceTTA,
} from "../../shared/geographie";
import { traduire } from "../i18n";
import { Icon } from "./Icons";

interface Props {
  idPrefix: string;
  provinceLabel: string;
  villeLabel: string;
  province: string;
  ville: string;
  required?: boolean;
  onChange: (province: string, ville: string) => void;
}

export function SelecteurGeographique({
  idPrefix,
  provinceLabel,
  villeLabel,
  province,
  ville,
  required = true,
  onChange,
}: Props) {
  const [provinceRecherche, setProvinceRecherche] = useState(province);
  const [villeRecherche, setVilleRecherche] = useState(ville);
  const communes = communesPourProvince(province);
  const provinceCanonique = trouverProvinceTTA(province);
  const listeProvinces = `${idPrefix}-provinces`;
  const listeCommunes = `${idPrefix}-communes`;

  useEffect(() => setProvinceRecherche(province), [province]);
  useEffect(() => setVilleRecherche(ville), [ville]);

  return (
    <>
      <label className="field">
        <span className="field-label">
          <Icon name="pin" size={14} />
          {traduire(provinceLabel)}
        </span>
        <input
          className="input"
          type="search"
          list={listeProvinces}
          autoComplete="address-level1"
          placeholder={traduire("Sélectionnez votre province")}
          value={provinceRecherche}
          onChange={(event) => {
            const valeur = event.target.value;
            setProvinceRecherche(valeur);
            const selection = trouverProvinceTTA(valeur);
            if (selection) onChange(selection, "");
            else if (!valeur) onChange("", "");
          }}
          onBlur={() => setProvinceRecherche(province)}
          required={required}
        />
        <datalist id={listeProvinces}>
          {GEOGRAPHIE_TTA.map(({ province }) => (
            <option key={province} value={province} label={traduire(province)} />
          ))}
        </datalist>
      </label>

      <label className="field">
        <span className="field-label">
          <Icon name="pin" size={14} />
          {traduire(villeLabel)}
        </span>
        <input
          className="input"
          type="search"
          list={listeCommunes}
          autoComplete="address-level2"
          placeholder={traduire("Sélectionnez votre ville")}
          value={villeRecherche}
          onChange={(event) => {
            const valeur = event.target.value;
            setVilleRecherche(valeur);
            const selection = resoudreLocalisation(province, valeur);
            if (selection?.ville) onChange(province, selection.ville);
            else if (!valeur) onChange(province, "");
          }}
          onBlur={() => setVilleRecherche(ville)}
          disabled={!provinceCanonique}
          required={required}
        />
        <datalist id={listeCommunes}>
          {communes.map((commune) => (
            <option key={commune.code} value={commune.nom} label={traduire(commune.nom)} />
          ))}
        </datalist>
      </label>
    </>
  );
}
