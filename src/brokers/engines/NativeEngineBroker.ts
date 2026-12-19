import { createRequire } from "node:module";

import type {
  Ds4Addon,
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
import type { EngineBroker } from "./EngineBroker.js";

// The ds4 engine over the native addon at the given path, loaded when the broker is made. Each
// method is the addon's function of the same meaning; the addon's errors come through as they
// are, for the engine service to localise.
export class NativeEngineBroker implements EngineBroker {
  private readonly addon: Ds4Addon;

  public constructor(addonPath: string) {
    this.addon = createRequire(import.meta.url)(addonPath) as Ds4Addon;
  }

  public async selectBackend(): Promise<string> {
    return this.addon.backend;
  }

  public openEngine(options: NativeEngineOptions): Promise<EngineHandle> {
    return this.addon.openEngine(options);
  }

  public async closeEngine(engine: EngineHandle): Promise<void> {
    this.addon.closeEngine(engine);
  }

  public async selectEngineDescription(engine: EngineHandle): Promise<NativeEngineDescription> {
    return this.addon.describeEngine(engine);
  }

  public async selectContextMemory(engine: EngineHandle, contextSize: number): Promise<NativeContextMemory> {
    return this.addon.estimateContextMemory(engine, contextSize);
  }

  public async selectDefaultSampling(engine: EngineHandle, think: NativeThink): Promise<NativeSampling> {
    return this.addon.defaultSampling(engine, think);
  }

  public async tokenizeText(engine: EngineHandle, text: string): Promise<Int32Array> {
    return this.addon.tokenizeText(engine, text);
  }

  public async renderChat(engine: EngineHandle, chat: NativeChat): Promise<Int32Array> {
    return this.addon.renderChat(engine, chat);
  }

  public async selectTokenBytes(engine: EngineHandle, tokenId: number): Promise<Uint8Array> {
    return this.addon.tokenText(engine, tokenId);
  }

  public async selectIsStopToken(engine: EngineHandle, tokenId: number, think: NativeThink): Promise<boolean> {
    return this.addon.isStopToken(engine, tokenId, think);
  }

  public async selectIsThinkingControlToken(engine: EngineHandle, tokenId: number): Promise<boolean> {
    return this.addon.isThinkingControlToken(engine, tokenId);
  }

  public async createSession(engine: EngineHandle, contextSize: number): Promise<SessionHandle> {
    return this.addon.createSession(engine, contextSize);
  }

  public async freeSession(session: SessionHandle): Promise<void> {
    this.addon.freeSession(session);
  }

  public async selectSessionPosition(session: SessionHandle): Promise<number> {
    return this.addon.sessionPosition(session);
  }

  public generate(
    session: SessionHandle,
    promptTokens: Int32Array,
    options: NativeGenerationOptions,
    onToken: NativeTokenCallback,
    onProgress: NativeProgressCallback,
  ): Promise<NativeGenerationOutcome> {
    return this.addon.generate(session, promptTokens, options, onToken, onProgress);
  }

  public async cancelGeneration(session: SessionHandle): Promise<void> {
    this.addon.cancelGeneration(session);
  }
}
