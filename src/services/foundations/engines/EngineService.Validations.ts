import type { EngineHandle, SessionHandle } from "../../../models/brokers/addons/Ds4Addon.js";
import { CHAT_ROLES, type ChatMessage } from "../../../models/foundations/engines/ChatMessage.js";
import type { ChatRender } from "../../../models/foundations/engines/ChatRender.js";
import type { EngineOpen } from "../../../models/foundations/engines/EngineOpen.js";
import { InvalidChatRenderException } from "../../../models/foundations/engines/exceptions/InvalidChatRenderException.js";
import { InvalidContextSizeException } from "../../../models/foundations/engines/exceptions/InvalidContextSizeException.js";
import { InvalidEngineHandleException } from "../../../models/foundations/engines/exceptions/InvalidEngineHandleException.js";
import { InvalidEngineOpenException } from "../../../models/foundations/engines/exceptions/InvalidEngineOpenException.js";
import { InvalidGenerationRequestException } from "../../../models/foundations/engines/exceptions/InvalidGenerationRequestException.js";
import { InvalidSessionHandleException } from "../../../models/foundations/engines/exceptions/InvalidSessionHandleException.js";
import { InvalidTextException } from "../../../models/foundations/engines/exceptions/InvalidTextException.js";
import { InvalidThinkModeException } from "../../../models/foundations/engines/exceptions/InvalidThinkModeException.js";
import { InvalidTokenIdException } from "../../../models/foundations/engines/exceptions/InvalidTokenIdException.js";
import { NullChatRenderException } from "../../../models/foundations/engines/exceptions/NullChatRenderException.js";
import { NullEngineOpenException } from "../../../models/foundations/engines/exceptions/NullEngineOpenException.js";
import { NullGenerationRequestException } from "../../../models/foundations/engines/exceptions/NullGenerationRequestException.js";
import type { GenerationRequest } from "../../../models/foundations/engines/GenerationRequest.js";
import { THINK_MODE_NAMES, type ThinkMode } from "../../../models/foundations/engines/ThinkMode.js";

// The widest context ds4 lays out, and the most tokens one request may ask for: both are the
// engine's own int range, kept to a whole number of tokens.
const LARGEST_CONTEXT = 2_147_483_647;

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
    throw new NullEngineOpenException("Engine open is null.");
  }
}

export function validateEngineOpen(engineOpen: EngineOpen): void {
  validate(
    new InvalidEngineOpenException("Invalid engine open. Please correct the errors and try again."),
    [isInvalidText(engineOpen.modelPath), "ModelPath"],
    [isInvalidWholeNumber(engineOpen.contextSize, 1, LARGEST_CONTEXT), "ContextSize"],
    [isInvalidBackend(engineOpen.backend), "Backend"],
    [isInvalidOptionalWholeNumber(engineOpen.threads, 1, 4096), "Threads"],
    [isInvalidOptionalText(engineOpen.mtpPath), "MtpPath"],
    [isInvalidOptionalText(engineOpen.visionPath), "VisionPath"],
    [isInvalidOptionalText(engineOpen.expertProfilePath), "ExpertProfilePath"],
    [isInvalidOptionalWholeNumber(engineOpen.prefillChunk, 1, LARGEST_CONTEXT), "PrefillChunk"],
    [isInvalidOptionalWholeNumber(engineOpen.mtpDraftTokens, 1, 16), "MtpDraftTokens"],
    [isInvalidOptionalNumber(engineOpen.mtpMargin, 0, Infinity), "MtpMargin"],
    [isInvalidOptionalWholeNumber(engineOpen.powerPercent, 1, 100), "PowerPercent"],
    [isInvalidOptionalWholeNumber(engineOpen.sessionCountHint, 1, LARGEST_CONTEXT), "SessionCountHint"],
    [isInvalidOptionalNumber(engineOpen.ssdStreamingCacheBytes, 1, Infinity), "SsdStreamingCacheBytes"],
    [isInvalidOptionalWholeNumber(engineOpen.ssdStreamingCacheExperts, 1, LARGEST_CONTEXT), "SsdStreamingCacheExperts"],
  );
}

export function validateEngineHandle(engine: EngineHandle | null | undefined): asserts engine is EngineHandle {
  if (engine === null || engine === undefined) {
    throw new InvalidEngineHandleException("Engine handle is null. Open an engine and try again.");
  }
}

export function validateSessionHandle(session: SessionHandle | null | undefined): asserts session is SessionHandle {
  if (session === null || session === undefined) {
    throw new InvalidSessionHandleException("Session handle is null. Create a session and try again.");
  }
}

export function validateContextSize(contextSize: number): void {
  validate(
    new InvalidContextSizeException("Invalid context size. Please correct the errors and try again."),
    [isInvalidWholeNumber(contextSize, 1, LARGEST_CONTEXT), "ContextSize"],
  );
}

export function validateTokenId(tokenId: number): void {
  validate(
    new InvalidTokenIdException("Invalid token id. Please correct the errors and try again."),
    [isInvalidWholeNumber(tokenId, 0, LARGEST_CONTEXT), "TokenId"],
  );
}

export function validateText(text: string): void {
  validate(
    new InvalidTextException("Invalid text. Please correct the errors and try again."),
    [{ condition: typeof text !== "string", message: "Text is required" }, "Text"],
  );
}

export function validateThinkMode(thinkMode: ThinkMode): void {
  validate(
    new InvalidThinkModeException("Invalid think mode. Please correct the errors and try again."),
    [isInvalidThinkMode(thinkMode), "ThinkMode"],
  );
}

export function validateChatRenderIsNotNull(chatRender: ChatRender | null | undefined): asserts chatRender is ChatRender {
  if (chatRender === null || chatRender === undefined) {
    throw new NullChatRenderException("Chat render is null.");
  }
}

export function validateChatRender(chatRender: ChatRender): void {
  validate(
    new InvalidChatRenderException("Invalid chat render. Please correct the errors and try again."),
    [isInvalidMessages(chatRender.messages), "Messages"],
    [isInvalidWholeNumber(chatRender.contextSize, 1, LARGEST_CONTEXT), "ContextSize"],
    [isInvalidOptionalText(chatRender.system), "System"],
    [isInvalidOptionalThinkMode(chatRender.thinkMode), "ThinkMode"],
    [isInvalidOptionalBoolean(chatRender.assistantPrefix), "AssistantPrefix"],
  );
}

export function validateGenerationRequestIsNotNull(
  generationRequest: GenerationRequest | null | undefined,
): asserts generationRequest is GenerationRequest {
  if (generationRequest === null || generationRequest === undefined) {
    throw new NullGenerationRequestException("Generation request is null.");
  }
}

export function validateGenerationRequest(generationRequest: GenerationRequest): void {
  const sampling = generationRequest.sampling ?? {};

  validate(
    new InvalidGenerationRequestException("Invalid generation request. Please correct the errors and try again."),
    [isInvalidTokenIds(generationRequest.promptTokenIds), "PromptTokenIds"],
    [isInvalidWholeNumber(generationRequest.maxNewTokens, 1, LARGEST_CONTEXT), "MaxNewTokens"],
    [isInvalidOptionalThinkMode(generationRequest.thinkMode), "ThinkMode"],
    [isInvalidOptionalNumber(sampling.temperature, 0, Infinity), "Temperature"],
    [isInvalidOptionalNumber(sampling.topP, Number.MIN_VALUE, 1), "TopP"],
    [isInvalidOptionalWholeNumber(sampling.topK, 0, LARGEST_CONTEXT), "TopK"],
    [isInvalidOptionalNumber(sampling.minP, 0, 1), "MinP"],
    [isInvalidOptionalNumber(sampling.presencePenalty, 0, Infinity), "PresencePenalty"],
    [isInvalidOptionalWholeNumber(sampling.seed, 1, Number.MAX_SAFE_INTEGER), "Seed"],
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

function isInvalidText(text: string): ValidationRule {
  return { condition: typeof text !== "string" || text.trim().length === 0, message: "Text is required" };
}

function isInvalidOptionalText(text: string | undefined): ValidationRule {
  return { condition: text !== undefined && isInvalidText(text).condition, message: "Text is required when given" };
}

function isInvalidBackend(backend: string | undefined): ValidationRule {
  return {
    condition: backend !== undefined && !["auto", "metal", "cuda", "rocm", "cpu"].includes(backend),
    message: "Value must be auto, metal, cuda, rocm or cpu",
  };
}

function isInvalidThinkMode(thinkMode: ThinkMode | undefined): ValidationRule {
  const named = typeof thinkMode === "string" && THINK_MODE_NAMES.includes(thinkMode);
  const level = typeof thinkMode === "number" && Number.isInteger(thinkMode) && thinkMode >= 0 && thinkMode <= 100;

  return { condition: !named && !level, message: "Value must be none, low, medium, high, max or a whole number from 0 to 100" };
}

function isInvalidOptionalThinkMode(thinkMode: ThinkMode | undefined): ValidationRule {
  return { condition: thinkMode !== undefined && isInvalidThinkMode(thinkMode).condition, message: isInvalidThinkMode(thinkMode).message };
}

function isInvalidOptionalBoolean(value: boolean | undefined): ValidationRule {
  return { condition: value !== undefined && typeof value !== "boolean", message: "Value must be true or false" };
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

function isInvalidTokenIds(tokenIds: readonly number[]): ValidationRule {
  return {
    condition: !Array.isArray(tokenIds) || tokenIds.length === 0 || tokenIds.some((tokenId) => !isWholeNumber(tokenId, 0, LARGEST_CONTEXT)),
    message: "At least one token id is required, each a whole number of 0 or more",
  };
}

function isInvalidWholeNumber(value: number, minimum: number, maximum: number): ValidationRule {
  return { condition: !isWholeNumber(value, minimum, maximum), message: `Value must be a whole number from ${minimum} to ${maximum}` };
}

function isInvalidOptionalWholeNumber(value: number | undefined, minimum: number, maximum: number): ValidationRule {
  return {
    condition: value !== undefined && !isWholeNumber(value, minimum, maximum),
    message: `Value must be a whole number from ${minimum} to ${maximum}`,
  };
}

function isInvalidOptionalNumber(value: number | undefined, minimum: number, maximum: number): ValidationRule {
  return {
    condition: value !== undefined && (typeof value !== "number" || Number.isNaN(value) || value < minimum || value > maximum),
    message: "Value is out of range",
  };
}

function isWholeNumber(value: number, minimum: number, maximum: number): boolean {
  return Number.isSafeInteger(value) && value >= minimum && value <= maximum;
}
