import type { GeometryResponse } from "@/lib/contracts";
import { json, r1 } from "@/lib/http";
import { getModel } from "@/lib/model";

export async function GET() {
  const { result, pistesById, geometryById } = getModel();
  const body: GeometryResponse = {
    type: "FeatureCollection",
    features: [...result.segments.values()].map(({ def, geo }) => {
      const piste = pistesById.get(def.pisteId)!;
      return {
        type: "Feature",
        id: def.id,
        geometry: geometryById.get(def.id)!,
        properties: {
          segmentId: def.id,
          pisteId: piste.id,
          pisteName: piste.name,
          name: def.name,
          difficulty: piste.difficulty,
          altitudeTop: r1(def.altitudeTop),
          altitudeBottom: r1(def.altitudeBottom),
          altitudeMid: r1(geo.altitudeMid),
          slopeDeg: r1(def.slopeDeg),
          aspectDeg: r1(def.aspectDeg),
        },
      };
    }),
  };
  return json(body);
}
