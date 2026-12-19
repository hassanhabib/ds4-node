// How far the engine is through reading the prompt: ds4 reports each event by name (for
// example prefill) with a position and a total.
export interface GenerationProgress {
  readonly event: string;
  readonly current: number;
  readonly total: number;
}
