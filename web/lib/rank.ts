// BM25, the standard keyword ranking: a job scores higher when it uses the searched words more often,
// rare words count for more, and long adverts are not favoured just for being long.
type Doc = { title: string; company: string; description: string | null };

const K1 = 1.2; // how quickly repeats of a word stop adding to the score
const B = 0.75; // how strongly length is allowed for
const TITLE_WEIGHT = 3; // a word in the title says more than one in the advert
const FILLER = new Set(["a", "an", "and", "at", "for", "in", "of", "on", "or", "the", "to", "with"]);

// Words are matched from their start, so "manager" also counts "managers".
const startsWord = (word: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "giu");

// Best first: jobs with every word in the title or company, then the rest, each ordered by BM25.
// Jobs with equal scores keep the order they arrived in.
// "total" is the number of jobs searched and "containing" the number that have each word.
export function bm25<T extends Doc>(docs: T[], words: string[], total: number, containing: number[]): T[] {
  const patterns = words.map((word) => (FILLER.has(word.toLowerCase()) ? null : startsWord(word)));
  const lengths = docs.map((d) => `${d.title} ${d.company} ${d.description ?? ""}`.split(/\s+/).length);
  const average = lengths.reduce((sum, n) => sum + n, 0) / (docs.length || 1);
  const scores = docs.map((doc, i) =>
    patterns.reduce((score, pattern, w) => {
      if (!pattern) return score;
      const count = (text: string) => text.match(pattern)?.length ?? 0;
      const tf = TITLE_WEIGHT * count(doc.title) + count(doc.company) + count(doc.description ?? "");
      const idf = Math.log(1 + (total - containing[w] + 0.5) / (containing[w] + 0.5));
      return score + (idf * tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * lengths[i]) / average));
    }, 0),
  );
  const headline = docs.map((doc) => {
    const text = `${doc.title} ${doc.company}`;
    return patterns.every((pattern) => !pattern || text.search(pattern) >= 0) ? 1 : 0;
  });
  return docs
    .map((doc, i) => ({ doc, i }))
    .sort((a, b) => headline[b.i] - headline[a.i] || scores[b.i] - scores[a.i])
    .map(({ doc }) => doc);
}
