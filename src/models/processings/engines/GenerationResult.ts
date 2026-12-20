import type { GenerationOutcome } from "../../foundations/engines/GenerationOutcome.js";
import type { GenerationPiece } from "./GenerationPiece.js";

// A whole generation at once: every piece, the thought and the answer as text, and how it ended.
export interface GenerationResult {
  readonly pieces: readonly GenerationPiece[];
  readonly thought: string;
  readonly answer: string;
  readonly outcome: GenerationOutcome;
}
