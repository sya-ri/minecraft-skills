import { availableParallelism } from "node:os";

// Limit simultaneous catalog imports and full data scans on many-core Windows hosts.
export default {
  test: process.platform === "win32" && availableParallelism() > 4 ? { maxWorkers: 4 } : {},
};
