import { vi } from "vitest";
// Transform the dependency tree during collection, outside the per-case hook timeout.
import "./index.js";

export function freshTestCatalog() {
  // Evaluate after each case has set up its mocks, with no cached version or API data.
  vi.resetModules();
  return import("./index.js");
}
