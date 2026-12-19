// How one generation ended: on a stop token (which one), on the token budget, or cancelled;
// with its counts and times. The context position is where the session now stands, so a caller
// can tell how much room the next turn has.
export interface GenerationOutcome {
  readonly finishReason: FinishReason;
  readonly promptTokens: number;
  readonly generatedTokens: number;
  /** The token that ended the answer, or -1 when none did. */
  readonly stopToken: number;
  readonly promptMilliseconds: number;
  readonly generationMilliseconds: number;
  readonly contextPosition: number;
}

export type FinishReason = "stop" | "length" | "cancelled";

export const FINISH_REASONS: readonly FinishReason[] = ["stop", "length", "cancelled"];
