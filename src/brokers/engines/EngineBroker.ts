import type {
  EngineHandle,
  NativeChat,
  NativeContextMemory,
  NativeEngineDescription,
  NativeEngineOptions,
  NativeGenerationOptions,
  NativeGenerationOutcome,
  NativeProgressCallback,
  NativeSampling,
  NativeThink,
  NativeTokenCallback,
  SessionHandle,
} from "../../models/brokers/addons/Ds4Addon.js";

// The ds4 engine, as the native addon exposes it: one call each, in the engine's own terms.
// Which backend the addon was built for is a fact of the file that was loaded.
export interface EngineBroker {
  selectBackend(): Promise<string>;
  openEngine(options: NativeEngineOptions): Promise<EngineHandle>;
  closeEngine(engine: EngineHandle): Promise<void>;
  selectEngineDescription(engine: EngineHandle): Promise<NativeEngineDescription>;
  selectContextMemory(engine: EngineHandle, contextSize: number): Promise<NativeContextMemory>;
  selectDefaultSampling(engine: EngineHandle, think: NativeThink): Promise<NativeSampling>;
  tokenizeText(engine: EngineHandle, text: string): Promise<Int32Array>;
  renderChat(engine: EngineHandle, chat: NativeChat): Promise<Int32Array>;
  selectTokenBytes(engine: EngineHandle, tokenId: number): Promise<Uint8Array>;
  selectIsStopToken(engine: EngineHandle, tokenId: number, think: NativeThink): Promise<boolean>;
  selectIsThinkingControlToken(engine: EngineHandle, tokenId: number): Promise<boolean>;
  createSession(engine: EngineHandle, contextSize: number): Promise<SessionHandle>;
  freeSession(session: SessionHandle): Promise<void>;
  selectSessionPosition(session: SessionHandle): Promise<number>;
  generate(
    session: SessionHandle,
    promptTokens: Int32Array,
    options: NativeGenerationOptions,
    onToken: NativeTokenCallback,
    onProgress: NativeProgressCallback,
  ): Promise<NativeGenerationOutcome>;
  cancelGeneration(session: SessionHandle): Promise<void>;
}
