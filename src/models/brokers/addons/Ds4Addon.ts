// The native addon's surface (native/ds4_addon.c), as the engine broker sees it. Handles are
// opaque: an engine is ds4's loaded model, a session is one mutable inference timeline with its
// own KV cache. Every function is one ds4 call; errors come as Error with a `code` the addon
// sets (DS4_OPEN_FAILED, DS4_SYNC_FAILED, DS4_EVAL_FAILED, DS4_SAMPLE_FAILED, DS4_SESSION_FAILED,
// DS4_ENGINE_CLOSED, DS4_SESSION_FREED, DS4_ADDON_ARGUMENT, DS4_ADDON_INTERNAL).

export type EngineHandle = { readonly __engineHandle: unique symbol };
export type SessionHandle = { readonly __sessionHandle: unique symbol };

export interface NativeEngineOptions {
  readonly modelPath: string;
  readonly backend?: string;
  readonly contextSize?: number;
  readonly threads?: number;
  readonly mtpPath?: string;
  readonly visionPath?: string;
  readonly expertProfilePath?: string;
  readonly prefillChunk?: number;
  readonly mtpDraftTokens?: number;
  readonly mtpMargin?: number;
  readonly powerPercent?: number;
  readonly sessionCountHint?: number;
  readonly warmWeights?: boolean;
  readonly quality?: boolean;
  readonly glmMtp?: boolean;
  readonly dspark?: boolean;
  readonly ngramsInRam?: boolean;
  readonly ssdStreaming?: boolean;
  readonly ssdStreamingCold?: boolean;
  readonly ssdStreamingCacheBytes?: number;
  readonly ssdStreamingCacheExperts?: number;
}

export interface NativeEngineDescription {
  readonly modelName: string;
  readonly family: string;
  readonly backend: string;
  readonly modelId: number;
  readonly vocabularySize: number;
  readonly layerCount: number;
  readonly embeddingSize: number;
  readonly modelBytes: number;
  readonly prefillChunk: number;
  readonly routedQuantBits: number;
  readonly endOfSequenceToken: number;
  readonly hasVision: boolean;
  readonly hasMtp: boolean;
  readonly hasOutputHead: boolean;
}

export interface NativeContextMemory {
  readonly totalBytes: number;
  readonly rawBytes: number;
  readonly compressedBytes: number;
  readonly scratchBytes: number;
  readonly prefillCap: number;
}

export interface NativeThink {
  readonly thinkMode?: string;
  readonly contextSize?: number;
}

export interface NativeSampling {
  readonly temperature: number;
  readonly topP: number;
  readonly topK: number;
  readonly minP: number;
  readonly presencePenalty: number;
}

export interface NativeChat extends NativeThink {
  readonly system?: string;
  readonly messages: ReadonlyArray<{ readonly role: string; readonly content: string }>;
  readonly assistantPrefix?: boolean;
}

export interface NativeGenerationOptions extends NativeThink {
  readonly maxNewTokens: number;
  readonly temperature?: number;
  readonly topK?: number;
  readonly topP?: number;
  readonly minP?: number;
  readonly presencePenalty?: number;
  readonly seed?: number;
}

export interface NativeGenerationOutcome {
  readonly finishReason: string;
  readonly promptTokens: number;
  readonly generatedTokens: number;
  readonly stopToken: number;
  readonly promptMilliseconds: number;
  readonly generationMilliseconds: number;
  readonly contextPosition: number;
}

export type NativeTokenCallback = (tokenId: number) => void;
export type NativeProgressCallback = (event: string, current: number, total: number) => void;

export interface Ds4Addon {
  readonly backend: string;
  openEngine(options: NativeEngineOptions): Promise<EngineHandle>;
  closeEngine(engine: EngineHandle): void;
  describeEngine(engine: EngineHandle): NativeEngineDescription;
  estimateContextMemory(engine: EngineHandle, contextSize: number): NativeContextMemory;
  defaultSampling(engine: EngineHandle, think: NativeThink): NativeSampling;
  tokenizeText(engine: EngineHandle, text: string): Int32Array;
  renderChat(engine: EngineHandle, chat: NativeChat): Int32Array;
  tokenText(engine: EngineHandle, tokenId: number): Uint8Array;
  isStopToken(engine: EngineHandle, tokenId: number, think: NativeThink): boolean;
  isThinkingControlToken(engine: EngineHandle, tokenId: number): boolean;
  createSession(engine: EngineHandle, contextSize: number): SessionHandle;
  freeSession(session: SessionHandle): void;
  sessionPosition(session: SessionHandle): number;
  generate(
    session: SessionHandle,
    promptTokens: Int32Array,
    options: NativeGenerationOptions,
    onToken: NativeTokenCallback,
    onProgress: NativeProgressCallback,
  ): Promise<NativeGenerationOutcome>;
  cancelGeneration(session: SessionHandle): void;
}
