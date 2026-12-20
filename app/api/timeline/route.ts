import type { TimelineResponse } from "@/lib/contracts";
import { json, r1 } from "@/lib/http";
import { getModel } from "@/lib/model";

export async function GET() {
  const { station, result } = getModel();
  const body: TimelineResponse = {
    start: station.start,
    hours: 168,
    pistes: [...result.pistes].map(([id, states]) => ({
      id,
      depthMinCm: states.map((s) => r1(s.depthMinCm)),
      depthAvgCm: states.map((s) => r1(s.depthAvgCm)),
      fresh24hCm: states.map((s) => r1(s.fresh24hCm)),
      status: states.map((s) => s.status),
    })),
    segments: [...result.segments.values()].map(({ def, run }) => ({
      id: def.id,
      pisteId: def.pisteId,
      depthCm: run.depthCm.map(r1),
      fresh24hCm: run.fresh24hCm.map(r1),
    })),
    confidence: result.confidence.map((c) => ({ spreadCm: r1(c.spreadCm), confidence: c.confidence })),
    weather: result.fused.map((f) => ({
      t: f.t,
      temperatureC: r1(f.temperatureC),
      snowfallCm: r1(f.snowfallCm),
      windSpeedKmh: r1(f.windSpeedKmh),
      windDirDeg: r1(f.windDirDeg),
      sunshine: r1(f.sunshine),
    })),
  };
  return json(body);
}
