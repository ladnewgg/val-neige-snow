import { Icon } from "../state/icons";

/** Calm placeholder while data loads: no spinner, a slow ink gradient. */
export default function MapSkeleton() {
  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-faint"
      style={{
        background:
          "radial-gradient(ellipse at 50% 60%, #14213a 0%, #0c1422 45%, #070c16 100%)",
      }}
    >
      <Icon name="mountain" size={40} />
      <p className="text-sm text-muted">Chargement de la carte…</p>
    </div>
  );
}
