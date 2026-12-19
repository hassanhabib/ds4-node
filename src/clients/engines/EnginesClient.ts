import { EngineClientDependencyException } from "../../models/clients/engines/exceptions/EngineClientDependencyException.js";
import { EngineClientServiceException } from "../../models/clients/engines/exceptions/EngineClientServiceException.js";
import { EngineClientUnavailableException } from "../../models/clients/engines/exceptions/EngineClientUnavailableException.js";
import { EngineClientValidationException } from "../../models/clients/engines/exceptions/EngineClientValidationException.js";
import type { ContextMemoryEstimate } from "../../models/foundations/engines/ContextMemoryEstimate.js";
import type { EngineOpen } from "../../models/foundations/engines/EngineOpen.js";
import type { GenerationOutcome } from "../../models/foundations/engines/GenerationOutcome.js";
import type { GenerationRequest } from "../../models/foundations/engines/GenerationRequest.js";
import type { SamplingOptions } from "../../models/foundations/engines/SamplingOptions.js";
import type { ThinkMode } from "../../models/foundations/engines/ThinkMode.js";
import type { ChatPrompt } from "../../models/processings/engines/ChatPrompt.js";
import type { EngineSession } from "../../models/processings/engines/EngineSession.js";
import { EngineProcessingDependencyException } from "../../models/processings/engines/exceptions/EngineProcessingDependencyException.js";
import { EngineProcessingDependencyValidationException } from "../../models/processings/engines/exceptions/EngineProcessingDependencyValidationException.js";
import { EngineProcessingServiceException } from "../../models/processings/engines/exceptions/EngineProcessingServiceException.js";
import { EngineProcessingValidationException } from "../../models/processings/engines/exceptions/EngineProcessingValidationException.js";
import type { GenerationOptions } from "../../models/processings/engines/GenerationOptions.js";
import type { GenerationPiece } from "../../models/processings/engines/GenerationPiece.js";
import type { GenerationResult } from "../../models/processings/engines/GenerationResult.js";
import type { ModelReady } from "../../models/processings/engines/ModelReady.js";
import type { EngineProcessingService } from "../../services/processings/engines/EngineProcessingService.js";

// The engines client: what a host calls to run a ds4 model. It hands each call to the engine
// processing and turns its exceptions into three a host can act on: validation (fix the input),
// dependency (the engine or the machine failed) and service (a fault in this package). On a
// machine ds4 does not run on there is no processing: `isSupported` is false, `unavailableReason`
// says why, and every call throws an unavailable exception instead of trying.
export class EnginesClient {
  private readonly engineProcessingService: EngineProcessingService | undefined;
  public readonly unavailableReason: Error | undefined;

  public constructor(engineProcessingService: EngineProcessingService | undefined, unavailableReason?: Error) {
    this.engineProcessingService = engineProcessingService;
    this.unavailableReason = unavailableReason;
  }

  public get isSupported(): boolean {
    return this.engineProcessingService !== undefined;
  }

  public retrieveBackend(): Promise<string> {
    return tryCatch(() => this.processing().retrieveBackend());
  }

  public openModel(engineOpen: EngineOpen): Promise<ModelReady> {
    return tryCatch(() => this.processing().openEngineModel(engineOpen));
  }

  public retrieveModel(): Promise<ModelReady> {
    return tryCatch(() => this.processing().retrieveModelReady());
  }

  public closeModel(): Promise<void> {
    return tryCatch(() => this.processing().closeEngineModel());
  }

  public createSession(contextSize?: number): Promise<EngineSession> {
    return tryCatch(() => this.processing().createEngineSession(contextSize));
  }

  public freeSession(session: EngineSession): Promise<void> {
    return tryCatch(() => this.processing().freeEngineSession(session));
  }

  public renderChat(session: EngineSession, chatPrompt: ChatPrompt): Promise<number[]> {
    return tryCatch(() => this.processing().renderChatPrompt(session, chatPrompt));
  }

  public generate(
    session: EngineSession,
    generationRequest: GenerationRequest,
    generationOptions?: GenerationOptions,
  ): AsyncGenerator<GenerationPiece, GenerationOutcome, undefined> {
    return tryCatchStream(() => this.processing().generate(session, generationRequest, generationOptions));
  }

  public generateAll(session: EngineSession, generationRequest: GenerationRequest, generationOptions?: GenerationOptions): Promise<GenerationResult> {
    return tryCatch(() => this.processing().generateAll(session, generationRequest, generationOptions));
  }

  public tokenizeText(text: string): Promise<number[]> {
    return tryCatch(() => this.processing().tokenizeText(text));
  }

  public retrieveTokenText(tokenId: number): Promise<string> {
    return tryCatch(() => this.processing().retrieveTokenText(tokenId));
  }

  public retrieveDefaultSampling(session: EngineSession, thinkMode?: ThinkMode): Promise<SamplingOptions> {
    return tryCatch(() => this.processing().retrieveDefaultSampling(session, thinkMode));
  }

  public retrieveContextMemoryEstimate(contextSize: number): Promise<ContextMemoryEstimate> {
    return tryCatch(() => this.processing().retrieveContextMemoryEstimate(contextSize));
  }

  private processing(): EngineProcessingService {
    if (this.engineProcessingService === undefined) {
      throw new EngineClientUnavailableException(
        "ds4 is not available on this machine; check isSupported before using the engine.",
        this.unavailableReason ?? new Error("No addon was resolved for this machine."),
      );
    }

    return this.engineProcessingService;
  }
}

async function tryCatch<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error: unknown) {
    throw toClientException(error);
  }
}

async function* tryCatchStream<T, R>(stream: () => AsyncGenerator<T, R, undefined>): AsyncGenerator<T, R, undefined> {
  try {
    return yield* stream();
  } catch (error: unknown) {
    throw toClientException(error);
  }
}

function toClientException(error: unknown): unknown {
  if (error instanceof EngineClientUnavailableException) {
    return error;
  }

  if (error instanceof EngineProcessingValidationException || error instanceof EngineProcessingDependencyValidationException) {
    return new EngineClientValidationException("Engine client validation error occurred, fix the errors and try again.", error.innerError);
  }

  if (error instanceof EngineProcessingDependencyException || error instanceof EngineProcessingServiceException) {
    return new EngineClientDependencyException("Engine client dependency error occurred, contact support.", error.innerError);
  }

  return new EngineClientServiceException(
    "Engine client service error occurred, contact support.",
    error instanceof Error ? error : new Error(String(error)),
  );
}
