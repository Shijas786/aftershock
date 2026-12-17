import type { CorpusFile } from "./assemble";

function terms(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const term of text.toLowerCase().match(/[a-z0-9_/-]{3,}/g) || []) {
    counts.set(term, (counts.get(term) || 0) + 1);
  }
  return counts;
}

export function rankFiles(files: CorpusFile[], query: string): Array<{ fileId: string; score: number; bytes: number }> {
  const queryTerms = [...terms(query).keys()];
  const documentFrequency = new Map<string, number>();
  const fileTerms = files.map((file) => terms(file.content));
  for (const map of fileTerms) for (const term of map.keys()) documentFrequency.set(term, (documentFrequency.get(term) || 0) + 1);
  return files.map((file, index) => {
    const tf = fileTerms[index];
    let score = 0;
    for (const term of queryTerms) {
      const frequency = tf.get(term) || 0;
      if (!frequency) continue;
      const idf = Math.log(1 + (files.length - (documentFrequency.get(term) || 0) + 0.5) / ((documentFrequency.get(term) || 0) + 0.5));
      score += idf * (frequency * 2.2) / (frequency + 1.2);
    }
    return { fileId: file.fileId, score, bytes: file.bytes };
  }).sort((a, b) => b.score - a.score || a.fileId.localeCompare(b.fileId));
}

export function boundedRetrieval(files: CorpusFile[], query: string, byteCap: number) {
  const ranked = rankFiles(files, query);
  const selected: string[] = [];
  let bytes = 0;
  for (const item of ranked) {
    if (item.score <= 0) continue;
    if (bytes + item.bytes > byteCap && selected.length > 0) continue;
    selected.push(item.fileId);
    bytes += item.bytes;
  }
  return { selected, bytes, byteCap, ranked };
}
