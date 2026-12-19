import type { EngineBroker } from "../../../brokers/engines/EngineBroker.js";
import type { EnvironmentBroker } from "../../../brokers/environments/EnvironmentBroker.js";
import type { LoggingBroker } from "../../../brokers/loggings/LoggingBroker.js";
import type { EngineHandle, NativeEngineOptions, NativeThink, SessionHandle } from "../../../models/brokers/addons/Ds4Addon.js";
import { LOCK_FILE_VARIABLE, METAL_SHADER_SOURCES } from "../../../models/foundations/addons/MetalShaderSources.js";
import type { ChatRender } from "../../../models/foundations/engines/ChatRender.js";
import type { ContextMemoryEstimate } from "../../../models/foundations/engines/ContextMemoryEstimate.js";
import type { EngineDescription, ModelFamily } from "../../../models/foundations/engines/EngineDescription.js";
import type { EngineOpen } from "../../../models/foundations/engines/EngineOpen.js";
import type { FinishReason, GenerationOutcome } from "../../../models/foundations/engines/GenerationOutcome.js";
import type { GenerationProgress } from "../../../models/foundations/engines/GenerationProgress.js";
import type { GenerationRequest } from "../../../models/foundations/engines/GenerationRequest.js";
import type { SamplingOptions } from "../../../models/foundations/engines/SamplingOptions.js";
import type { ThinkMode } from "../../../models/foundations/engines/ThinkMode.js";
import { createTryCatch, type TryCatch } from "./EngineService.Exceptions.js";
import {
  validateChatRender,
  validateChatRenderIsNotNull,
  validateContextSize,
  validateEngineHandle,
  validateEngineOpen,
  validateEngineOpenIsNotNull,
  validateGenerationRequest,
  validateGenerationRequestIsNotNull,
  validateSessionHandle,
  validateText,
  validateThinkMode,
  validateTokenId,
} from "./EngineService.Validations.js";

export type TokenListener = (tokenId: number) => void;
export type ProgressListener = (generationProgress: GenerationProgress) => void;

// The engine foundation: ds4's engine and sessions through the native addon, one call each, in
// business language, with every input validated and every native failure localised. Before an
// engine opens it points ds4 at a lock file of this process's own and, on Metal, at the shader
// sources shipped with the addon. It decides nothing about the life of an engine.
export class EngineService {
  private readonly engineBroker: EngineBroker;
  private readonly environmentBroker: EnvironmentBroker;
  private readonly loggingBroker: LoggingBroker;
  private readonly shadersPath: string | undefined;
  private readonly tryCatch: TryCatch;

  public constructor(engineBroker: EngineBroker, environmentBroker: EnvironmentBroker, loggingBroker: LoggingBroker, shadersPath?: string) {
    this.engineBroker = engineBroker;
    this.environmentBroker = environmentBroker;
    this.loggingBroker = loggingBroker;
    this.shadersPath = shadersPath;
    this.tryCatch = createTryCatch(this.loggingBroker);
  }

  public retrieveBackend(): Promise<string> {
    return this.tryCatch(async () => this.engineBroker.selectBackend());
  }

  public openEngine(engineOpen: EngineOpen): Promise<EngineHandle> {
    return this.tryCatch(async () => {
      validateEngineOpenIsNotNull(engineOpen);
      validateEngineOpen(engineOpen);

      const temporaryDirectory = await this.environmentBroker.selectTemporaryDirectory();
      const processId = await this.environmentBroker.selectProcessId();
      await this.environmentBroker.updateVariable(LOCK_FILE_VARIABLE, `${temporaryDirectory}/ds4-node-${processId}.lock`);

      if (this.shadersPath !== undefined) {
        for (const [variable, fileName] of METAL_SHADER_SOURCES) {
          await this.environmentBroker.updateVariable(variable, `${this.shadersPath}/${fileName}`);
        }
      }

      return await this.engineBroker.openEngine(toNativeEngineOptions(engineOpen));
    });
  }

  public closeEngine(engine: EngineHandle): Promise<void> {
    return this.tryCatch(async () => {
      validateEngineHandle(engine);

      await this.engineBroker.closeEngine(engine);
    });
  }

  public retrieveEngineDescription(engine: EngineHandle): Promise<EngineDescription> {
    return this.tryCatch(async () => {
      validateEngineHandle(engine);

      const description = await this.engineBroker.selectEngineDescription(engine);

      return {
        modelName: description.modelName,
        family: description.family as ModelFamily,
        backend: description.backend as EngineDescription["backend"],
        modelId: description.modelId,
        vocabularySize: description.vocabularySize,
        layerCount: description.layerCount,
        embeddingSize: description.embeddingSize,
        modelBytes: description.modelBytes,
        prefillChunk: description.prefillChunk,
        routedQuantBits: description.routedQuantBits,
        endOfSequenceToken: description.endOfSequenceToken,
        hasVision: description.hasVision,
        hasMtp: description.hasMtp,
        hasOutputHead: description.hasOutputHead,
      };
    });
  }

  public retrieveContextMemoryEstimate(engine: EngineHandle, contextSize: number): Promise<ContextMemoryEstimate> {
    return this.tryCatch(async () => {
      validateEngineHandle(engine);
      validateContextSize(contextSize);

      const memory = await this.engineBroker.selectContextMemory(engine, contextSize);

      return {
        contextSize,
        totalBytes: memory.totalBytes,
        rawBytes: memory.rawBytes,
        compressedBytes: memory.compressedBytes,
        scratchBytes: memory.scratchBytes,
        prefillCap: memory.prefillCap,
      };
    });
  }

  public retrieveDefaultSampling(engine: EngineHandle, thinkMode: ThinkMode, contextSize: number): Promise<SamplingOptions> {
    return this.tryCatch(async () => {
      validateEngineHandle(engine);
      validateThinkMode(thinkMode);
      validateContextSize(contextSize);

      const sampling = await this.engineBroker.selectDefaultSampling(engine, toNativeThink(thinkMode, contextSize));

      return {
        temperature: sampling.temperature,
        topP: sampling.topP,
        topK: sampling.topK,
        minP: sampling.minP,
        presencePenalty: sampling.presencePenalty,
      };
    });
  }

  public tokenizeText(engine: EngineHandle, text: string): Promise<number[]> {
    return this.tryCatch(async () => {
      validateEngineHandle(engine);
      validateText(text);

      return Array.from(await this.engineBroker.tokenizeText(engine, text));
    });
  }

  public renderChat(engine: EngineHandle, chatRender: ChatRender): Promise<number[]> {
    return this.tryCatch(async () => {
      validateEngineHandle(engine);
      validateChatRenderIsNotNull(chatRender);
      validateChatRender(chatRender);

      const tokens = await this.engineBroker.renderChat(engine, {
        ...toNativeThink(chatRender.thinkMode ?? "none", chatRender.contextSize),
        system: chatRender.system,
        messages: chatRender.messages.map((message) => ({ role: message.role, content: message.content })),
        assistantPrefix: chatRender.assistantPrefix ?? true,
      });

      return Array.from(tokens);
    });
  }

  public retrieveTokenBytes(engine: EngineHandle, tokenId: number): Promise<Uint8Array> {
    return this.tryCatch(async () => {
      validateEngineHandle(engine);
      validateTokenId(tokenId);

      return await this.engineBroker.selectTokenBytes(engine, tokenId);
    });
  }

  public retrieveIsStopToken(engine: EngineHandle, tokenId: number, thinkMode: ThinkMode, contextSize: number): Promise<boolean> {
    return this.tryCatch(async () => {
      validateEngineHandle(engine);
      validateTokenId(tokenId);
      validateThinkMode(thinkMode);
      validateContextSize(contextSize);

      return await this.engineBroker.selectIsStopToken(engine, tokenId, toNativeThink(thinkMode, contextSize));
    });
  }

  public retrieveIsThinkingControlToken(engine: EngineHandle, tokenId: number): Promise<boolean> {
    return this.tryCatch(async () => {
      validateEngineHandle(engine);
      validateTokenId(tokenId);

      return await this.engineBroker.selectIsThinkingControlToken(engine, tokenId);
    });
  }

  public createSession(engine: EngineHandle, contextSize: number): Promise<SessionHandle> {
    return this.tryCatch(async () => {
      validateEngineHandle(engine);
      validateContextSize(contextSize);

      return await this.engineBroker.createSession(engine, contextSize);
    });
  }

  public freeSession(session: SessionHandle): Promise<void> {
    return this.tryCatch(async () => {
      validateSessionHandle(session);

      await this.engineBroker.freeSession(session);
    });
  }

  public retrieveSessionPosition(session: SessionHandle): Promise<number> {
    return this.tryCatch(async () => {
      validateSessionHandle(session);

      return await this.engineBroker.selectSessionPosition(session);
    });
  }

  // Runs one generation to its end, handing each token id and each progress report to the
  // listeners as the engine produces them, and returns how it ended.
  public generate(
    session: SessionHandle,
    generationRequest: GenerationRequest,
    contextSize: number,
    onToken: TokenListener,
    onProgress: ProgressListener,
  ): Promise<GenerationOutcome> {
    return this.tryCatch(async () => {
      validateSessionHandle(session);
      validateGenerationRequestIsNotNull(generationRequest);
      validateGenerationRequest(generationRequest);
      validateContextSize(contextSize);

      const sampling = generationRequest.sampling ?? {};

      const outcome = await this.engineBroker.generate(
        session,
        Int32Array.from(generationRequest.promptTokenIds),
        {
          ...toNativeThink(generationRequest.thinkMode ?? "none", contextSize),
          maxNewTokens: generationRequest.maxNewTokens,
          temperature: sampling.temperature,
          topK: sampling.topK,
          topP: sampling.topP,
          minP: sampling.minP,
          presencePenalty: sampling.presencePenalty,
          seed: sampling.seed,
        },
        (tokenId) => onToken(tokenId),
        (event, current, total) => onProgress({ event, current, total }),
      );

      return {
        finishReason: outcome.finishReason as FinishReason,
        promptTokens: outcome.promptTokens,
        generatedTokens: outcome.generatedTokens,
        stopToken: outcome.stopToken,
        promptMilliseconds: outcome.promptMilliseconds,
        generationMilliseconds: outcome.generationMilliseconds,
        contextPosition: outcome.contextPosition,
      };
    });
  }

  public cancelGeneration(session: SessionHandle): Promise<void> {
    return this.tryCatch(async () => {
      validateSessionHandle(session);

      await this.engineBroker.cancelGeneration(session);
    });
  }
}

function toNativeThink(thinkMode: ThinkMode, contextSize: number): NativeThink {
  return { thinkMode: String(thinkMode), contextSize };
}

function toNativeEngineOptions(engineOpen: EngineOpen): NativeEngineOptions {
  return {
    modelPath: engineOpen.modelPath,
    backend: engineOpen.backend ?? "auto",
    contextSize: engineOpen.contextSize,
    threads: engineOpen.threads,
    mtpPath: engineOpen.mtpPath,
    visionPath: engineOpen.visionPath,
    expertProfilePath: engineOpen.expertProfilePath,
    prefillChunk: engineOpen.prefillChunk,
    mtpDraftTokens: engineOpen.mtpDraftTokens,
    mtpMargin: engineOpen.mtpMargin,
    powerPercent: engineOpen.powerPercent,
    sessionCountHint: engineOpen.sessionCountHint,
    warmWeights: engineOpen.warmWeights,
    quality: engineOpen.quality,
    glmMtp: engineOpen.glmMtp,
    dspark: engineOpen.dspark,
    ngramsInRam: engineOpen.ngramsInRam,
    ssdStreaming: engineOpen.ssdStreaming,
    ssdStreamingCold: engineOpen.ssdStreamingCold,
    ssdStreamingCacheBytes: engineOpen.ssdStreamingCacheBytes,
    ssdStreamingCacheExperts: engineOpen.ssdStreamingCacheExperts,
  };
}
