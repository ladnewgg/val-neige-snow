import type { NextRequest } from "next/server";
import type { SegmentSeriesResponse } from "@/lib/contracts";
import { json, notFound, r1 } from "@/lib/http";
import { getModel } from "@/lib/model";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { result } = getModel();
  const seg = result.segments.get(id);
  if (!seg) return notFound("Segment not found");
  const sourceIds = result.input.sources.map((s) => s.id);
  const body: SegmentSeriesResponse = {
    segmentId: id,
    hours: result.fused.map((f, i) => ({
      t: f.t,
      depthCm: r1(seg.run.depthCm[i + 1]),
      snowfallCm: r1(seg.run.steps[i].snowCm),
      meltCm: r1(seg.run.steps[i].meltCm),
      bySource: Object.fromEntries(sourceIds.map((sid) => [sid, r1(seg.bySource[sid].depthCm[i + 1])])),
    })),
  };
  return json(body);
}
