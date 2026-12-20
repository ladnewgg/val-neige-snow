import type { NextRequest } from "next/server";
import type { PisteDetailResponse } from "@/lib/contracts";
import { badRequest, instantParam, json, notFound, r1 } from "@/lib/http";
import { getModel } from "@/lib/model";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { station, result, pistesById } = getModel();
  const piste = pistesById.get(id);
  const states = piste ? result.pistes.get(piste.id) : undefined;
  if (!piste || !states) return notFound("Piste not found");
  const at = instantParam(request, "at", station.hours);
  if (!at.ok) return badRequest("Invalid or out-of-period 'at' parameter");
  const s = states[at.n];
  const body: PisteDetailResponse = {
    id: piste.id,
    name: piste.name,
    difficulty: piste.difficulty,
    depthMinCm: r1(s.depthMinCm),
    depthAvgCm: r1(s.depthAvgCm),
    fresh24hCm: r1(s.fresh24hCm),
    status: s.status,
    segments: piste.segmentIds.map((sid) => {
      const m = result.segments.get(sid)!;
      return {
        id: sid,
        name: m.def.name,
        altitudeMid: r1(m.geo.altitudeMid),
        aspectDeg: r1(m.def.aspectDeg),
        depthCm: r1(m.run.depthCm[at.n]),
        fresh24hCm: r1(m.run.fresh24hCm[at.n]),
      };
    }),
  };
  return json(body);
}
