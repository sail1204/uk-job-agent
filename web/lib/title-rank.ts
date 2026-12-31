// How close a job title is to the roles being looked for. Higher is shown first.
const NOT_PRODUCT_MANAGEMENT =
  /\b(control|design|designer|marketing|counsel|legal|analyst|analytics|engineer|engineering|security|operations|sales|scientist|tax)\b/i;

const TIERS = [
  // VP and chief product officer
  /\b(s?vp|vice president)\b[\s,]*(of )?product\b|\bchief product\b|\bcpo\b/i,
  // head and director of product
  /\bhead of (\w+ ){0,2}product\b|\bproduct (management )?director\b|\bdirector,? (of )?(\w+ )?product\b/i,
  // lead, principal and group product roles
  /\b(lead|principal|group)\b.*\bproduct (manager|management|owner|lead)\b|\bproduct lead\b/i,
  // other product management
  /\bproduct (manager|management|owner)\b/i,
];

export function titleRank(title: string) {
  if (NOT_PRODUCT_MANAGEMENT.test(title)) return 0;
  const tier = TIERS.findIndex((pattern) => pattern.test(title));
  return tier < 0 ? 0 : TIERS.length - tier;
}
