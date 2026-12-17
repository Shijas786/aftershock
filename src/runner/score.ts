export type Confusion = {
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  abstainedAffected: number;
  precision: number | null;
  recall: number | null;
  exactWitnessRate: number | null;
};

export function scoreAffected(truthAffected: string[], predictedAffected: string[], roster: string[], abstained: string[] = [], exactWitnesses: string[] = []): Confusion {
  const truth = new Set(truthAffected);
  const predicted = new Set(predictedAffected);
  const abstain = new Set(abstained);
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  let abstainedAffected = 0;
  for (const id of roster) {
    if (abstain.has(id)) {
      if (truth.has(id)) {
        fn += 1;
        abstainedAffected += 1;
      }
      continue;
    }
    if (truth.has(id) && predicted.has(id)) tp += 1;
    else if (!truth.has(id) && predicted.has(id)) fp += 1;
    else if (truth.has(id) && !predicted.has(id)) fn += 1;
    else tn += 1;
  }
  const exact = new Set(exactWitnesses);
  const exactHits = truthAffected.filter((id) => exact.has(id)).length;
  return {
    tp,
    fp,
    fn,
    tn,
    abstainedAffected,
    precision: tp + fp === 0 ? null : tp / (tp + fp),
    recall: tp + fn === 0 ? null : tp / (tp + fn),
    exactWitnessRate: truthAffected.length === 0 ? null : exactHits / truthAffected.length
  };
}
