// One generated token as the caller sees it: its id, its text (empty for a token that completes
// no character yet, or a control token), and whether it belongs to the model's thinking or to
// its answer.
export interface GenerationPiece {
  readonly tokenId: number;
  readonly text: string;
  readonly segment: GenerationSegment;
}

export type GenerationSegment = "thought" | "answer";
