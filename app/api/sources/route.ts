import type { NextRequest } from "next/server";
import type { SourcesResponse } from "@/lib/contracts";
import { badRequest, instantParam, json, r1 } from "@/lib/http";
import { getModel } from "@/lib/model";
import { sourcesWindow } from "@/lib/snow";

export async function GET(request: NextRequest) {
  const { station, result } = getModel();
  const from = instantParam(request, "from", 0);
  const to = instantParam(request, "to", station.hours);
  if (!from.ok || !to.ok) return badRequest("Invalid or out-of-period 'from'/'to' parameter");
  if (from.n > to.n) return badRequest("'from' must not be after 'to'");
  const w = sourcesWindow(result.input.sources, result.input.weather, from.n, to.n);
  const body: SourcesResponse = {
    sources: w.sources.map((s) => ({ id: s.id, snowfallTotalCm: r1(s.snowfallTotalCm) })),
    spreadCm: r1(w.spreadCm),
    confidence: w.confidence,
  };
  return json(body);
}
