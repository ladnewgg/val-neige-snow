import type { NextRequest } from "next/server";
import type { PistesResponse } from "@/lib/contracts";
import { badRequest, instantParam, json, r1 } from "@/lib/http";
import { getModel } from "@/lib/model";

export async function GET(request: NextRequest) {
  const { station, result, pistesById } = getModel();
  const at = instantParam(request, "at", station.hours);
  if (!at.ok) return badRequest("Invalid or out-of-period 'at' parameter");
  const body: PistesResponse = [];
  for (const [id, states] of result.pistes) {
    const p = pistesById.get(id)!;
    const s = states[at.n];
    body.push({
      id: p.id,
      name: p.name,
      difficulty: p.difficulty,
      depthMinCm: r1(s.depthMinCm),
      depthAvgCm: r1(s.depthAvgCm),
      fresh24hCm: r1(s.fresh24hCm),
      status: s.status,
    });
  }
  return json(body);
}
