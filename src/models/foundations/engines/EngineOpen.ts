import type { AddonBackend } from "../addons/AddonLocation.js";

// How an engine is opened: the model's GGUF (one the ds4 project produced), the context size
// the engine lays out memory for, and the engine's own knobs, each named as ds4's programs name
// it. Left out, ds4's defaults apply: the backend the addon was built for, the engine's thread
// count, no speculative decoding, weights read from disk as needed.
export interface EngineOpen {
  readonly modelPath: string;
  readonly contextSize: number;
  readonly backend?: AddonBackend | "auto";
  readonly threads?: number;
  /** A multi-token-prediction (MTP) draft model for speculative decoding (`--mtp-model`). */
  readonly mtpPath?: string;
  /** A vision encoder for image input (`--vision`). */
  readonly visionPath?: string;
  readonly expertProfilePath?: string;
  readonly prefillChunk?: number;
  readonly mtpDraftTokens?: number;
  readonly mtpMargin?: number;
  /** 1 to 100: how hard the engine may drive the GPU. */
  readonly powerPercent?: number;
  /** How many sessions the engine should reserve memory for; one unless given. */
  readonly sessionCountHint?: number;
  readonly warmWeights?: boolean;
  readonly quality?: boolean;
  readonly glmMtp?: boolean;
  readonly dspark?: boolean;
  readonly ngramsInRam?: boolean;
  /** Keep the routed experts on the SSD and cache the hot ones in memory. */
  readonly ssdStreaming?: boolean;
  readonly ssdStreamingCold?: boolean;
  readonly ssdStreamingCacheBytes?: number;
  readonly ssdStreamingCacheExperts?: number;
}
