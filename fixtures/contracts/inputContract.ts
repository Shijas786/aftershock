export type InputEntry = { key: string; value: string };
export type InputValues = Record<string, string>;

export const canonicalOutputContract = {
  format: "Either a stable value string such as credit_days:1 or eligible:true, or error:ErrorName.",
  comparison: "Compare complete canonical strings exactly. Do not infer equality from prose.",
  inputEncoding: "Inputs are key/value strings. Datetimes are bounded UTC ISO-8601 values; enums must match documented values.",
  executionRule: "A valid input is one accepted by the consumer-specific validator without malformed-type or out-of-bound errors."
} as const;
