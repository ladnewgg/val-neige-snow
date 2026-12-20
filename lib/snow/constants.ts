/** Snow model constants (PLAN §Snow model — normative, do not tune). */
export const Z_REF = 2000; // m
export const LAPSE = 0.0065; // °C/m
export const OROG = 0.0008; // /m
export const RAIN_T = 1.0; // °C
export const WIND_MIN = 20; // km/h
export const WIND_K = 0.01;
export const LEE_MAX = 1.5;
export const WINDWARD_MIN = 0.5;
export const SECTOR = 60; // °
export const DDF = 0.06; // cm/°C/h
export const SUN_K = 0.8;
export const COMPACT = 0.0015; // /h

/** Piste status thresholds on the unrounded minimum depth (cm). */
export const STATUS_OK_MIN = 40;
export const STATUS_WATCH_MIN = 20;
/** Source confidence thresholds on the unrounded spread (cm). */
export const CONFIDENCE_HIGH_MAX = 5;
export const CONFIDENCE_MEDIUM_MAX = 15;
/** Fresh-snow window (hours). */
export const FRESH_WINDOW_H = 24;
