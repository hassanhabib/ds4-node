import { CHAT_ROLES, type ChatMessage } from "../../../models/foundations/engines/ChatMessage.js";
import type { EngineOpen } from "../../../models/foundations/engines/EngineOpen.js";
import type { GenerationRequest } from "../../../models/foundations/engines/GenerationRequest.js";
import { THINK_MODE_NAMES, type ThinkMode } from "../../../models/foundations/engines/ThinkMode.js";
import type { ChatPrompt } from "../../../models/processings/engines/ChatPrompt.js";
import type { EngineSession } from "../../../models/processings/engines/EngineSession.js";
import { AlreadyOpenModelProcessingException } from "../../../models/processings/engines/exceptions/AlreadyOpenModelProcessingException.js";
import { InvalidChatPromptProcessingException } from "../../../models/processings/engines/exceptions/InvalidChatPromptProcessingException.js";
import { InvalidContextSizeProcessingException } from "../../../models/processings/engines/exceptions/InvalidContextSizeProcessingException.js";
import { InvalidGenerationOptionsProcessingException } from "../../../models/processings/engines/exceptions/InvalidGenerationOptionsProcessingException.js";
import { InvalidGenerationRequestProcessingException } from "../../../models/processings/engines/exceptions/InvalidGenerationRequestProcessingException.js";
import { InvalidTextProcessingException } from "../../../models/processings/engines/exceptions/InvalidTextProcessingException.js";
import { InvalidThinkModeProcessingException } from "../../../models/processings/engines/exceptions/InvalidThinkModeProcessingException.js";
import { InvalidTokenIdProcessingException } from "../../../models/processings/engines/exceptions/InvalidTokenIdProcessingException.js";
import { NotOpenModelProcessingException } from "../../../models/processings/engines/exceptions/NotOpenModelProcessingException.js";
import { NullChatPromptProcessingException } from "../../../models/processings/engines/exceptions/NullChatPromptProcessingException.js";
import { NullEngineOpenProcessingException } from "../../../models/processings/engines/exceptions/NullEngineOpenProcessingException.js";
import { NullGenerationRequestProcessingException } from "../../../models/processings/engines/exceptions/NullGenerationRequestProcessingException.js";
import { UnknownSessionProcessingException } from "../../../models/processings/engines/exceptions/UnknownSessionProcessingException.js";
import type { GenerationOptions } from "../../../models/processings/engines/GenerationOptions.js";

interface ValidationRule {
  readonly condition: boolean;
  readonly message: string;
}

type ValidationEntry = readonly [ValidationRule, string];

interface DataListException {
  upsertDataList(key: string, value: string): void;
  throwIfContainsErrors(): void;
}

export function validateEngineOpenIsNotNull(engineOpen: EngineOpen | null | undefined): asserts engineOpen is EngineOpen {
  if (engineOpen === null || engineOpen === undefined) {
    throw new NullEngineOpenProcessingException("Engine open is null.");
  }
}

export function validateModelIsNotOpen(openModel: unknown): void {
  if (openModel !== undefined) {
    throw new AlreadyOpenModelProcessingException("A model is already open in this process. Close it before opening another.");
  }
}

export function validateModelIsOpen<T>(openModel: T | undefined): T {
  if (openModel === undefined) {
    throw new NotOpenModelProcessingException("No model is open. Open one and try again.");
  }

  return openModel;
}

export function validateSessionIsKnown<T>(sessions: ReadonlyMap<string, T>, session: EngineSession | null | undefined): T {
  const known = session === null || session === undefined || typeof session.id !== "string" ? undefined : sessions.get(session.id);

  if (known === undefined) {
    throw new UnknownSessionProcessingException("The session is not one of this model's, or it was freed. Create a session and try again.");
  }

  return known;
}

// A session may not be wider than the context the model was opened for.
export function validateContextSize(contextSize: number, maximum: number): void {
  validate(
    new InvalidContextSizeProcessingException("Invalid context size. Please correct the errors and try again."),
    [isInvalidWholeNumber(contextSize, 1, maximum), "ContextSize"],
  );
}

export function validateText(text: string): void {
  validate(
    new InvalidTextProcessingException("Invalid text. Please correct the errors and try again."),
    [{ condition: typeof text !== "string", message: "Text is required" }, "Text"],
  );
}

export function validateTokenId(tokenId: number): void {
  validate(
    new InvalidTokenIdProcessingException("Invalid token id. Please correct the errors and try again."),
    [isInvalidWholeNumber(tokenId, 0, Number.MAX_SAFE_INTEGER), "TokenId"],
  );
}

export function validateThinkMode(thinkMode: ThinkMode): void {
  validate(
    new InvalidThinkModeProcessingException("Invalid think mode. Please correct the errors and try again."),
    [isInvalidThinkMode(thinkMode), "ThinkMode"],
  );
}

export function validateChatPromptIsNotNull(chatPrompt: ChatPrompt | null | undefined): asserts chatPrompt is ChatPrompt {
  if (chatPrompt === null || chatPrompt === undefined) {
    throw new NullChatPromptProcessingException("Chat prompt is null.");
  }
}

export function validateChatPrompt(chatPrompt: ChatPrompt): void {
  validate(
    new InvalidChatPromptProcessingException("Invalid chat prompt. Please correct the errors and try again."),
    [isInvalidMessages(chatPrompt.messages), "Messages"],
    [isInvalidOptionalText(chatPrompt.system), "System"],
    [isInvalidOptionalThinkMode(chatPrompt.thinkMode), "ThinkMode"],
  );
}

export function validateGenerationRequestIsNotNull(
  generationRequest: GenerationRequest | null | undefined,
): asserts generationRequest is GenerationRequest {
  if (generationRequest === null || generationRequest === undefined) {
    throw new NullGenerationRequestProcessingException("Generation request is null.");
  }
}

// What the processing itself uses: the prompt must leave room in the session for at least one
// new token. The rest is the foundation's.
export function validateGenerationRequest(generationRequest: GenerationRequest, contextSize: number): void {
  const promptLength = Array.isArray(generationRequest.promptTokenIds) ? generationRequest.promptTokenIds.length : 0;

  validate(
    new InvalidGenerationRequestProcessingException("Invalid generation request. Please correct the errors and try again."),
    [
      { condition: promptLength === 0 || promptLength >= contextSize, message: `The prompt must hold from 1 to ${contextSize - 1} tokens for this session` },
      "PromptTokenIds",
    ],
    [isInvalidOptionalThinkMode(generationRequest.thinkMode), "ThinkMode"],
  );
}

export function validateGenerationOptions(generationOptions: GenerationOptions): void {
  validate(
    new InvalidGenerationOptionsProcessingException("Invalid generation options. Please correct the errors and try again."),
    [
      {
        condition: generationOptions.signal !== undefined && !(generationOptions.signal instanceof AbortSignal),
        message: "Value must be an AbortSignal",
      },
      "Signal",
    ],
    [
      { condition: generationOptions.onProgress !== undefined && typeof generationOptions.onProgress !== "function", message: "Value must be a function" },
      "OnProgress",
    ],
  );
}

function validate(exception: DataListException, ...entries: readonly ValidationEntry[]): void {
  for (const [rule, parameter] of entries) {
    if (rule.condition) {
      exception.upsertDataList(parameter, rule.message);
    }
  }

  exception.throwIfContainsErrors();
}

function isInvalidOptionalText(text: string | undefined): ValidationRule {
  return { condition: text !== undefined && (typeof text !== "string" || text.trim().length === 0), message: "Text is required when given" };
}

function isInvalidThinkMode(thinkMode: ThinkMode | undefined): ValidationRule {
  const named = typeof thinkMode === "string" && THINK_MODE_NAMES.includes(thinkMode);
  const level = typeof thinkMode === "number" && Number.isInteger(thinkMode) && thinkMode >= 0 && thinkMode <= 100;

  return { condition: !named && !level, message: "Value must be none, low, medium, high, max or a whole number from 0 to 100" };
}

function isInvalidOptionalThinkMode(thinkMode: ThinkMode | undefined): ValidationRule {
  return { condition: thinkMode !== undefined && isInvalidThinkMode(thinkMode).condition, message: isInvalidThinkMode(thinkMode).message };
}

function isInvalidMessages(messages: readonly ChatMessage[]): ValidationRule {
  return {
    condition:
      !Array.isArray(messages) ||
      messages.length === 0 ||
      messages.some((message) => message === null || typeof message !== "object" || !CHAT_ROLES.includes(message.role) || typeof message.content !== "string"),
    message: "At least one message is required, each with a role of system, user, assistant or tool and text content",
  };
}

function isInvalidWholeNumber(value: number, minimum: number, maximum: number): ValidationRule {
  return {
    condition: !(Number.isSafeInteger(value) && value >= minimum && value <= maximum),
    message: `Value must be a whole number from ${minimum} to ${maximum}`,
  };
}
