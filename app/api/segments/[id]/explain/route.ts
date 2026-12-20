import type { NextRequest } from "next/server";
import type { ExplainResponse } from "@/lib/contracts";
import { badRequest, instantParam, json, notFound, r1 } from "@/lib/http";
import { getModel } from "@/lib/model";
import { explainSegment } from "@/lib/snow";
import { instantIso } from "@/lib/time";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { station, result } = getModel();
  const seg = result.segments.get(id);
  if (!seg) return notFound("Segment not found");
  const at = instantParam(request, "at", station.hours);
  if (!at.ok) return badRequest("Invalid or out-of-period 'at' parameter");
  const e = explainSegment(seg.def, seg.run, at.n);
  const t = e.totals;
  const body: ExplainResponse = {
    segmentId: id,
    at: instantIso(station.start, at.n),
    n: at.n,
    altitudeMid: r1(e.geo.altitudeMid),
    dz: r1(e.geo.dz),
    tempOffsetC: r1(e.geo.tempOffsetC),
    orographicFactor: r1(e.geo.orographicFactor),
    sunExposure: r1(e.geo.sunExposure),
    initialDepthCm: r1(e.initialDepthCm),
    depthCm: r1(e.depthCm),
    totals: {
      refSnowfallCm: r1(t.refSnowfallCm),
      rainLossCm: r1(t.rainLossCm),
      orographicCm: r1(t.orographicCm),
      windCm: r1(t.windCm),
      snowfallCm: r1(t.snowfallCm),
      meltCm: r1(t.meltCm),
      sunMeltCm: r1(t.sunMeltCm),
      compactionCm: r1(t.compactionCm),
      clippedCm: r1(t.clippedCm),
    },
    hoursRain: e.hoursRain,
    hoursLee: e.hoursLee,
    hoursWindward: e.hoursWindward,
    hoursMelting: e.hoursMelting,
  };
  return json(body);
}
