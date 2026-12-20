import type { FusedWeatherHour } from "@/lib/contracts";
import { dayTicks, formatShortDay } from "../state/format";
import { ACCENT, SNOW, STATUS_COLOR } from "../state/palette";
import { HOURS } from "../state/types";

interface Props {
  weather: FusedWeatherHour[];
  start: string;
  n: number;
  height: number;
  showLabels: boolean;
}

const W = 1000; // viewBox width: instant n ↔ x = n / 168 × W

/** Hourly snowfall bars + temperature line (0 °C marked), aligned to the slider scale. */
export default function WeatherStrip({ weather, start, n, height, showLabels }: Props) {
  const labelH = 0;
  const plotH = height;
  const maxSnow = Math.max(0.5, ...weather.map((w) => w.snowfallCm));
  const temps = weather.map((w) => w.temperatureC);
  const tMin = Math.min(...temps, 0);
  const tMax = Math.max(...temps, 0);
  const pad = 3;
  const ty = (t: number) =>
    labelH + pad + ((tMax - t) / Math.max(1e-6, tMax - tMin)) * (plotH - pad * 2);
  const bw = W / HOURS;
  const x = (i: number) => (i / HOURS) * W;
  const zeroY = ty(0);
  const cursorX = x(n);
  const ticks = dayTicks(start, HOURS);

  // Temperature path, sampled at the centre of each hour.
  const pts = weather.map((w, i) => `${x(i + 0.5).toFixed(1)},${ty(w.temperatureC).toFixed(1)}`);
  const path = `M${pts.join("L")}`;

  return (
    <div className="relative">
      {showLabels && (
        <div aria-hidden="true" className="relative h-3.5 text-[10px] leading-none text-muted">
          {ticks
            // A day that starts less than 12 h before the end has no room for its label.
            .filter((t) => HOURS - t >= 12)
            .map((t) => (
              <span key={t} className="tabular absolute top-0 whitespace-nowrap px-1" style={{ left: `${(t / HOURS) * 100}%` }}>
                {formatShortDay(start, t)}
              </span>
            ))}
        </div>
      )}
    <svg
      aria-hidden="true"
      focusable="false"
      className="block w-full"
      style={{ height }}
      viewBox={`0 0 ${W} ${height}`}
      preserveAspectRatio="none"
    >
      <defs>
        <clipPath id="vn-past">
          <rect x={0} y={0} width={cursorX} height={height} />
        </clipPath>
        <clipPath id="vn-future">
          <rect x={cursorX} y={0} width={W - cursorX} height={height} />
        </clipPath>
        <clipPath id="vn-warm">
          <rect x={0} y={0} width={W} height={zeroY} />
        </clipPath>
      </defs>

      {ticks.map((t) => (
        <line
          key={t}
          x1={x(t)}
          x2={x(t)}
          y1={labelH}
          y2={height}
          stroke="#9aabc2"
          strokeOpacity={0.22}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      ))}

      {[
        ["vn-future", 0.28],
        ["vn-past", 1],
      ].map(([clip, op]) => (
        <g key={clip as string} clipPath={`url(#${clip})`} opacity={op as number}>
          {weather.map((w, i) => {
            const h = (w.snowfallCm / maxSnow) * (plotH - pad);
            return h > 0.2 ? (
              <rect
                key={i}
                x={x(i) + bw * 0.1}
                width={bw * 0.8}
                y={height - h}
                height={h}
                fill={SNOW}
                fillOpacity={0.7}
              />
            ) : null;
          })}
          <line
            x1={0}
            x2={W}
            y1={zeroY}
            y2={zeroY}
            stroke="#9aabc2"
            strokeOpacity={0.5}
            strokeDasharray="3 3"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={path}
            fill="none"
            stroke={ACCENT}
            strokeWidth={1.25}
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
        </g>
      ))}
      {/* above 0 °C: rose tint (melt risk), drawn over the line */}
      <g clipPath="url(#vn-warm)">
        <path
          d={path}
          fill="none"
          stroke={STATUS_COLOR.critical}
          strokeWidth={1.75}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      </g>

      <line
        x1={cursorX}
        x2={cursorX}
        y1={0}
        y2={height}
        stroke={ACCENT}
        strokeOpacity={0.6}
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />

    </svg>
    </div>
  );
}
