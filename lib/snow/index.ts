/**
 * Public API of the pure snow model (PLAN §Snow model). No I/O, no rounding.
 * Signatures are frozen for the package; implementations live in sibling files.
 */
export * from "./constants";
export type * from "./types";
export { angularGap, fuseWeather } from "./fusion";
export { segmentGeo, simulateSegment } from "./simulate";
export { pisteStatus, pisteState } from "./aggregate";
export { confidenceFor, sourcesWindow } from "./sources";
export { explainSegment } from "./explain";
export { runModel } from "./run";
