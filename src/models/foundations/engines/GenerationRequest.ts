import type { SamplingOptions } from "./SamplingOptions.js";
import type { ThinkMode } from "./ThinkMode.js";

// One generation on a session: the whole prompt as token ids (the session reuses the prefix it
// already holds and reads only what is new), how many tokens may follow, how they are sampled,
// and the think mode the prompt was rendered with, which decides which tokens end the answer.
export interface GenerationRequest {
  readonly promptTokenIds: readonly number[];
  readonly maxNewTokens: number;
  readonly sampling?: SamplingOptions;
  readonly thinkMode?: ThinkMode;
}
