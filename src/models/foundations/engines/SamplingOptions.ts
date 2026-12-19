// How the next token is picked. Left out, ds4's defaults for the model family apply (the
// engine's own: temperature 1, top-p 1, min-p 0.05; Qwen4-35B and GLM have their own). A seed
// makes a generation repeatable.
export interface SamplingOptions {
  readonly temperature?: number;
  readonly topP?: number;
  readonly topK?: number;
  readonly minP?: number;
  readonly presencePenalty?: number;
  readonly seed?: number;
}
