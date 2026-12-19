// What a context of a given size costs the opened model, in bytes, as ds4 prices it before a
// session is created: the KV cache in raw and compressed form, scratch, and the longest prompt
// chunk the engine fills at once.
export interface ContextMemoryEstimate {
  readonly contextSize: number;
  readonly totalBytes: number;
  readonly rawBytes: number;
  readonly compressedBytes: number;
  readonly scratchBytes: number;
  readonly prefillCap: number;
}
