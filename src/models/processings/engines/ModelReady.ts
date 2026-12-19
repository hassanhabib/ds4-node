import type { EngineDescription } from "../../foundations/engines/EngineDescription.js";

// An opened model: what ds4 reports about it and the context size it was opened for, which is
// the most a session may ask for.
export interface ModelReady {
  readonly description: EngineDescription;
  readonly contextSize: number;
}
