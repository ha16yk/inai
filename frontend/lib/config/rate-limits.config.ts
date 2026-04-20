// Tiered API rate-limit definitions.
// Admin can override these per-user in the token dashboard.

export type Tier = "free" | "standard" | "premium" | "admin";

export interface TierLimits {
  requestsPerMin:   number | null;   // null = unlimited
  tokensPerDay:     number | null;
  tokensPerMonth:   number | null;
}

export const TIER_LIMITS: Record<Tier, TierLimits> = {
  free: {
    requestsPerMin: 5,
    tokensPerDay:   10_000,
    tokensPerMonth: 100_000,
  },
  standard: {
    requestsPerMin: 20,
    tokensPerDay:   100_000,
    tokensPerMonth: 2_000_000,
  },
  premium: {
    requestsPerMin: 60,
    tokensPerDay:   500_000,
    tokensPerMonth: 10_000_000,
  },
  admin: {
    requestsPerMin: null,
    tokensPerDay:   null,
    tokensPerMonth: null,
  },
};

// Warning thresholds (fraction of limit)
export const WARN_AT  = 0.8;  // 80% → amber warning
export const BLOCK_AT = 1.0;  // 100% → block request
