export type Page =
  | "home"
  | "assistant"
  | "customers"
  | "khata"
  | "transactions"
  | "reconciliation"
  | "reports"
  | "settings";

/** Opens a screen. `customer` selects whose khata to show. */
export type Go = (page: Page, customer?: string) => void;
