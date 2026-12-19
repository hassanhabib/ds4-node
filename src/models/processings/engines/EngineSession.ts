// One session on the opened model: an inference timeline with its own KV cache, holding up to
// `contextSize` tokens. A conversation lives in one session so its prefix is reused turn to turn.
export interface EngineSession {
  readonly id: string;
  readonly contextSize: number;
}
