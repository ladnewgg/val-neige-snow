import type { StationResponse } from "@/lib/contracts";
import { json, r1 } from "@/lib/http";
import { getModel } from "@/lib/model";
import { readSources } from "@/lib/db";

export async function GET() {
  const { station } = getModel();
  const body: StationResponse = {
    id: station.id,
    name: station.name,
    center: station.center,
    start: station.start,
    end: station.end,
    sources: readSources().map((s) => ({ id: s.id, name: s.name, weight: r1(s.weight) })),
  };
  return json(body);
}
