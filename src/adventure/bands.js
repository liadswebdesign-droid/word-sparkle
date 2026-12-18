// The adventure's reading bands: every text she reads in a chapter exists once per band, each readable at that stage
// (the build checks it). Both girls meet the same scenes and obstacles; only the words differ, and no band is ever shown.
export const BANDS = Object.freeze([2, 5, 8]);

/** The band for her stage: the highest one at or below it; null while she is below the first. */
export const bandOf = (stage) => BANDS.filter((b) => b <= stage).pop() ?? null;
