import type { GenerationProgress } from "../../foundations/engines/GenerationProgress.js";

// How one generation is watched: aborting the signal stops the engine at its next token, and
// progress reports how far the engine is through the prompt.
export interface GenerationOptions {
  readonly signal?: AbortSignal;
  readonly onProgress?: (generationProgress: GenerationProgress) => void;
}
