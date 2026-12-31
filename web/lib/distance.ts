// Finds a typed town or postcode on the map, using the free postcodes.io lookup.
const API = "https://api.postcodes.io";
const RANK: Record<string, number> = { City: 0, Town: 1, "Suburban Area": 2, Village: 3 };

export async function findPlace(text: string): Promise<{ lat: number; lon: number } | null> {
  const name = text.trim().toLowerCase();
  const get = async (path: string) => {
    const res = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(8000) });
    return res.ok ? (await res.json()).result : null;
  };
  try {
    if (/^[a-z]{1,2}\d[a-z\d]?(\s*\d[a-z]{2})?$/.test(name)) {
      const code = name.replace(/\s+/g, "");
      const found = await get(code.length > 4 ? `/postcodes/${code}` : `/outcodes/${code}`);
      return found ? { lat: found.latitude, lon: found.longitude } : null;
    }
    const places: { name_1: string; local_type: string; latitude: number; longitude: number }[] =
      (await get(`/places?q=${encodeURIComponent(name)}&limit=100`)) ?? [];
    const best = places
      .filter((p) => p.name_1.toLowerCase() === name)
      .sort((a, b) => (RANK[a.local_type] ?? 9) - (RANK[b.local_type] ?? 9))[0];
    return best ? { lat: best.latitude, lon: best.longitude } : null;
  } catch {
    return null;
  }
}

/** Straight-line distance in miles. */
export function miles(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
