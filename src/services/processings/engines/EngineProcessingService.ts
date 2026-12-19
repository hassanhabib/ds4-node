import type { LoggingBroker } from "../../../brokers/loggings/LoggingBroker.js";
import type { EngineHandle, SessionHandle } from "../../../models/brokers/addons/Ds4Addon.js";
import type { ContextMemoryEstimate } from "../../../models/foundations/engines/ContextMemoryEstimate.js";
import type { EngineOpen } from "../../../models/foundations/engines/EngineOpen.js";
import type { GenerationOutcome } from "../../../models/foundations/engines/GenerationOutcome.js";
import type { GenerationRequest } from "../../../models/foundations/engines/GenerationRequest.js";
import type { SamplingOptions } from "../../../models/foundations/engines/SamplingOptions.js";
import type { ThinkMode } from "../../../models/foundations/engines/ThinkMode.js";
import type { ChatPrompt } from "../../../models/processings/engines/ChatPrompt.js";
import type { EngineSession } from "../../../models/processings/engines/EngineSession.js";
import type { GenerationOptions } from "../../../models/processings/engines/GenerationOptions.js";
import type { GenerationPiece, GenerationSegment } from "../../../models/processings/engines/GenerationPiece.js";
import type { GenerationResult } from "../../../models/processings/engines/GenerationResult.js";
import type { ModelReady } from "../../../models/processings/engines/ModelReady.js";
import type { EngineService } from "../../foundations/engines/EngineService.js";
import { createTryCatch, createTryCatchStream, type TryCatch, type TryCatchStream } from "./EngineProcessingService.Exceptions.js";
import {
  validateChatPrompt,
  validateChatPromptIsNotNull,
  validateContextSize,
  validateEngineOpenIsNotNull,
  validateGenerationOptions,
  validateGenerationRequest,
  validateGenerationRequestIsNotNull,
  validateModelIsNotOpen,
  validateModelIsOpen,
  validateSessionIsKnown,
  validateText,
  validateThinkMode,
  validateTokenId,
} from "./EngineProcessingService.Validations.js";

interface OpenModel {
  readonly engine: EngineHandle;
  readonly ready: ModelReady;
}

interface KnownSession {
  readonly handle: SessionHandle;
  readonly session: EngineSession;
}

// The engine processing: the life of one model in this process. It opens the model (one at a
// time, because ds4 keeps the loaded model in process-wide state), creates sessions on it,
// renders conversations for a session, runs one generation at a time and turns the engine's
// token ids into text pieces filed as thought or answer, and closes the model with its sessions.
export class EngineProcessingService {
  private readonly engineService: EngineService;
  private readonly loggingBroker: LoggingBroker;
  private readonly tryCatch: TryCatch;
  private readonly tryCatchStream: TryCatchStream;
  private openModel: OpenModel | undefined;
  private readonly sessions = new Map<string, KnownSession>();
  private sessionCount = 0;
  private turn: Promise<void> = Promise.resolve();

  public constructor(engineService: EngineService, loggingBroker: LoggingBroker) {
    this.engineService = engineService;
    this.loggingBroker = loggingBroker;
    this.tryCatch = createTryCatch(this.loggingBroker);
    this.tryCatchStream = createTryCatchStream(this.loggingBroker);
  }

  public retrieveBackend(): Promise<string> {
    return this.tryCatch(() => this.engineService.retrieveBackend());
  }

  public openEngineModel(engineOpen: EngineOpen): Promise<ModelReady> {
    return this.tryCatch(async () => {
      validateEngineOpenIsNotNull(engineOpen);
      validateModelIsNotOpen(this.openModel);

      const engine = await this.engineService.openEngine(engineOpen);
      const description = await this.engineService.retrieveEngineDescription(engine);
      const ready: ModelReady = { description, contextSize: engineOpen.contextSize };
      this.openModel = { engine, ready };
      await this.loggingBroker.logInformation(
        `ds4-node: opened ${description.modelName} (${description.family}) on ${description.backend} with a ${ready.contextSize}-token context`,
      );

      return ready;
    });
  }

  public retrieveModelReady(): Promise<ModelReady> {
    return this.tryCatch(async () => validateModelIsOpen(this.openModel).ready);
  }

  public closeEngineModel(): Promise<void> {
    return this.tryCatch(async () => {
      if (this.openModel === undefined) {
        return;
      }

      // Sessions go before the engine they belong to; a session the engine refuses to free is
      // noted and the close goes on, so a stuck session never keeps a model loaded.
      for (const [id, known] of this.sessions) {
        try {
          await this.engineService.freeSession(known.handle);
        } catch (error: unknown) {
          await this.loggingBroker.logWarning(`ds4-node: session ${id} did not free cleanly: ${(error as Error).message}`);
        }
      }

      this.sessions.clear();
      const engine = this.openModel.engine;
      this.openModel = undefined;
      await this.engineService.closeEngine(engine);
    });
  }

  public createEngineSession(contextSize?: number): Promise<EngineSession> {
    return this.tryCatch(async () => {
      const openModel = validateModelIsOpen(this.openModel);
      const size = contextSize ?? openModel.ready.contextSize;
      validateContextSize(size, openModel.ready.contextSize);

      const handle = await this.engineService.createSession(openModel.engine, size);
      this.sessionCount++;
      const session: EngineSession = { id: `session-${this.sessionCount}`, contextSize: size };
      this.sessions.set(session.id, { handle, session });

      return session;
    });
  }

  public freeEngineSession(session: EngineSession): Promise<void> {
    return this.tryCatch(async () => {
      validateModelIsOpen(this.openModel);
      const known = validateSessionIsKnown(this.sessions, session);

      this.sessions.delete(known.session.id);
      await this.engineService.freeSession(known.handle);
    });
  }

  public renderChatPrompt(session: EngineSession, chatPrompt: ChatPrompt): Promise<number[]> {
    return this.tryCatch(async () => {
      const openModel = validateModelIsOpen(this.openModel);
      const known = validateSessionIsKnown(this.sessions, session);
      validateChatPromptIsNotNull(chatPrompt);
      validateChatPrompt(chatPrompt);

      return await this.engineService.renderChat(openModel.engine, {
        messages: chatPrompt.messages,
        system: chatPrompt.system,
        thinkMode: chatPrompt.thinkMode,
        contextSize: known.session.contextSize,
      });
    });
  }

  // Yields each generated token as text, filed as thought or answer, and returns how the
  // generation ended. Generations on the engine run one at a time.
  public async *generate(
    session: EngineSession,
    generationRequest: GenerationRequest,
    generationOptions: GenerationOptions = {},
  ): AsyncGenerator<GenerationPiece, GenerationOutcome, undefined> {
    const release = await this.takeTurn();

    try {
      return yield* this.tryCatchStream(() => this.runGeneration(session, generationRequest, generationOptions));
    } finally {
      release();
    }
  }

  public async generateAll(
    session: EngineSession,
    generationRequest: GenerationRequest,
    generationOptions: GenerationOptions = {},
  ): Promise<GenerationResult> {
    const pieces: GenerationPiece[] = [];
    let thought = "";
    let answer = "";
    const generation = this.generate(session, generationRequest, generationOptions);

    for (;;) {
      const next = await generation.next();

      if (next.done === true) {
        return { pieces, thought, answer, outcome: next.value };
      }

      pieces.push(next.value);

      if (next.value.segment === "thought") {
        thought += next.value.text;
      } else {
        answer += next.value.text;
      }
    }
  }

  public tokenizeText(text: string): Promise<number[]> {
    return this.tryCatch(async () => {
      const openModel = validateModelIsOpen(this.openModel);
      validateText(text);

      return await this.engineService.tokenizeText(openModel.engine, text);
    });
  }

  public retrieveTokenText(tokenId: number): Promise<string> {
    return this.tryCatch(async () => {
      const openModel = validateModelIsOpen(this.openModel);
      validateTokenId(tokenId);

      return new TextDecoder().decode(await this.engineService.retrieveTokenBytes(openModel.engine, tokenId));
    });
  }

  public retrieveDefaultSampling(session: EngineSession, thinkMode: ThinkMode = "none"): Promise<SamplingOptions> {
    return this.tryCatch(async () => {
      const openModel = validateModelIsOpen(this.openModel);
      const known = validateSessionIsKnown(this.sessions, session);
      validateThinkMode(thinkMode);

      return await this.engineService.retrieveDefaultSampling(openModel.engine, thinkMode, known.session.contextSize);
    });
  }

  public retrieveContextMemoryEstimate(contextSize: number): Promise<ContextMemoryEstimate> {
    return this.tryCatch(async () => {
      const openModel = validateModelIsOpen(this.openModel);
      validateContextSize(contextSize, Number.MAX_SAFE_INTEGER);

      return await this.engineService.retrieveContextMemoryEstimate(openModel.engine, contextSize);
    });
  }

  private async *runGeneration(
    session: EngineSession,
    generationRequest: GenerationRequest,
    generationOptions: GenerationOptions,
  ): AsyncGenerator<GenerationPiece, GenerationOutcome, undefined> {
    const openModel = validateModelIsOpen(this.openModel);
    const known = validateSessionIsKnown(this.sessions, session);
    validateGenerationRequestIsNotNull(generationRequest);
    validateGenerationRequest(generationRequest, known.session.contextSize);
    validateGenerationOptions(generationOptions);

    const engine = openModel.engine;
    const decoder = new TextDecoder("utf-8", { fatal: false });
    const thinkMode = generationRequest.thinkMode ?? "none";
    // With thinking on, the rendered prompt leaves the model inside an open thought (ds4 appends
    // the think prefix), so the first tokens are reasoning until the model closes it. Mistral
    // keeps its reasoning in ordinary text.
    let segment: GenerationSegment = thinkMode !== "none" && openModel.ready.description.family !== "mistral-5" ? "thought" : "answer";
    const tokenIds: number[] = [];
    let wake: (() => void) | undefined;
    let settled: { outcome?: GenerationOutcome; error?: unknown } | undefined;
    const cancel = (): void => void this.engineService.cancelGeneration(known.handle).catch(() => undefined);

    if (generationOptions.signal?.aborted === true) {
      cancel();
    }

    generationOptions.signal?.addEventListener("abort", cancel, { once: true });

    const generation = this.engineService
      .generate(
        known.handle,
        generationRequest,
        known.session.contextSize,
        (tokenId) => {
          tokenIds.push(tokenId);
          wake?.();
        },
        (progress) => generationOptions.onProgress?.(progress),
      )
      .then(
        (outcome) => {
          settled = { outcome };
        },
        (error: unknown) => {
          settled = { error };
        },
      )
      .finally(() => wake?.());

    let finished = false;

    try {
      for (;;) {
        while (tokenIds.length > 0) {
          const tokenId = tokenIds.shift()!;

          if (await this.engineService.retrieveIsThinkingControlToken(engine, tokenId)) {
            segment = segment === "thought" ? "answer" : "thought";
            yield { tokenId, text: "", segment };
            continue;
          }

          const bytes = await this.engineService.retrieveTokenBytes(engine, tokenId);
          yield { tokenId, text: decoder.decode(bytes, { stream: true }), segment };
        }

        if (settled !== undefined) {
          break;
        }

        await new Promise<void>((resolve) => {
          wake = resolve;
        });
        wake = undefined;
      }

      finished = true;

      if (settled!.error !== undefined) {
        throw settled!.error;
      }

      return settled!.outcome!;
    } finally {
      generationOptions.signal?.removeEventListener("abort", cancel);

      if (!finished) {
        // The caller walked away mid-generation: stop the engine and wait for it, so the next
        // generation on this engine starts on an idle engine.
        cancel();
        await generation;
      }
    }
  }

  private async takeTurn(): Promise<() => void> {
    const previous = this.turn;
    let release: () => void = () => {};

    this.turn = new Promise<void>((resolve) => {
      release = resolve;
    });

    await previous;

    return release;
  }
}
