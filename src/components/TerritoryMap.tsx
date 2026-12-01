import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import { Localiser, traduire, useLangue } from "../i18n";

const RAMP = ["#dceaf0", "#b8d6e0", "#8dbccb", "#5d9fb2", "#2f7f96", "#0e7c86", "#0a5f6b"];

type Props = {
  geo: GeoJSON.FeatureCollection;
  values: Record<string, number | null>;
  names: Record<string, string>;
  selected: string | null;
  onSelect: (code: string) => void;
  title: string;
  subtitle: string;
  format: (value: number | null) => string;
};

export default function TerritoryMap({ geo, values, names, selected, onSelect, title, subtitle, format }: Props) {
  const { langue } = useLangue();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.GeoJSON | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const { min, max } = useMemo(() => {
    const nums = Object.values(values).filter((v): v is number => v !== null && Number.isFinite(v));
    return nums.length
      ? { min: Math.min(...nums), max: Math.max(...nums) }
      : { min: 0, max: 1 };
  }, [values]);

  const colorFor = (value: number | null) => {
    if (value === null || !Number.isFinite(value)) return "#e3e9ef";
    const span = max - min || 1;
    const norm = Math.min(1, Math.max(0, (value - min) / span));
    return RAMP[Math.round(norm * (RAMP.length - 1))];
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: false,
      zoomSnap: 0.25,
    });
    map.attributionControl.setPrefix(false);
    map.fitBounds([[35.0, -6.2], [36.1, -3.6]], { padding: [10, 10] });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geo.features.length) return;
    if (layerRef.current) layerRef.current.remove();

    const layer = L.geoJSON(geo, {
      style: (feature) => {
        const code = (feature?.properties as { code: string } | null)?.code ?? "";
        return {
          color: code === selected ? "#0d1b2a" : "#ffffff",
          weight: code === selected ? 2.2 : 1.2,
          fillColor: colorFor(values[code] ?? null),
          fillOpacity: 0.94,
        };
      },
      onEachFeature: (feature, lyr) => {
        const code = (feature.properties as { code: string }).code;
        const name = traduire(names[code] ?? code);
        lyr.bindTooltip(`${name} : ${format(values[code] ?? null)}`, {
          className: "province-tip",
          sticky: true,
          direction: "top",
        });
        lyr.on("click", () => onSelectRef.current(code));
        lyr.on("mouseover", () => (lyr as L.Path).setStyle({ weight: 2, color: "#0d1b2a" }));
        lyr.on("mouseout", () =>
          (lyr as L.Path).setStyle({
            weight: code === selected ? 2.2 : 1.2,
            color: code === selected ? "#0d1b2a" : "#ffffff",
          }),
        );
        if (!L.Browser.mobile) {
          lyr.bindTooltip(name, { permanent: true, direction: "center", className: "province-label" });
        }
      },
    }).addTo(map);
    layerRef.current = layer;
  }, [geo, values, names, selected, min, max, format, langue]);

  return (
    <Localiser>
    <div className="map-wrap">
      <div className="card-head">
        <div>
          <h2 className="card-title">{title}</h2>
          <p className="card-sub">{subtitle}</p>
        </div>
        <div className="legend">
          <span>{format(min)}</span>
          <span className="legend-swatches">
            {RAMP.map((c) => (
              <span key={c} className="legend-swatch" style={{ background: c }} />
            ))}
          </span>
          <span>{format(max)}</span>
        </div>
      </div>
      <div ref={containerRef} className="map" role="img" aria-label={`Carte : ${title}`} />
    </div>
    </Localiser>
  );
}
