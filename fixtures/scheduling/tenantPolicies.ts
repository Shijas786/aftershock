export type TenantPolicy = {
  tenant: string;
  conversion: "none" | "inclusive-end-plus-one-ms" | "minute-round" | "legacy-comparator";
  deadlineAdjustmentMs: number;
  route: string;
};

export const tenantPolicies: TenantPolicy[] = [
  { tenant: "aster", conversion: "none", deadlineAdjustmentMs: 0, route: "direct" },
  { tenant: "birch", conversion: "inclusive-end-plus-one-ms", deadlineAdjustmentMs: 0, route: "converted" },
  { tenant: "cedar", conversion: "minute-round", deadlineAdjustmentMs: 0, route: "rounding" },
  { tenant: "dogwood", conversion: "none", deadlineAdjustmentMs: 1, route: "policy-shifted" },
  { tenant: "elm", conversion: "legacy-comparator", deadlineAdjustmentMs: 0, route: "legacy" },
  { tenant: "fir", conversion: "none", deadlineAdjustmentMs: 0, route: "direct" }
];

export function policyFor(tenant: string): TenantPolicy {
  const policy = tenantPolicies.find((candidate) => candidate.tenant === tenant);
  if (!policy) throw new TypeError("unknown_tenant");
  return policy;
}
