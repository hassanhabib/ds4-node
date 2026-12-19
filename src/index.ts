// ds4-node: the ds4 (DwarfStar) inference engine from Node.js. This module is the package's only
// entry point; nothing under src/ is reachable except through it.
export { Ds4Client, type Ds4ClientOptions } from "./clients/Ds4Client.js";
export type { EnginesClient } from "./clients/engines/EnginesClient.js";
export type { Logger } from "./models/brokers/loggings/Logger.js";
export { DS4_NODE_VERSION, DS4_UPSTREAM_COMMIT, DS4_UPSTREAM_DATE } from "./Version.js";

export type { AddonBackend, AddonLocation } from "./models/foundations/addons/AddonLocation.js";
export type { EngineOpen } from "./models/foundations/engines/EngineOpen.js";
export type { EngineDescription, ModelFamily } from "./models/foundations/engines/EngineDescription.js";
export type { ContextMemoryEstimate } from "./models/foundations/engines/ContextMemoryEstimate.js";
export type { ChatMessage, ChatRole } from "./models/foundations/engines/ChatMessage.js";
export type { ThinkMode } from "./models/foundations/engines/ThinkMode.js";
export type { SamplingOptions } from "./models/foundations/engines/SamplingOptions.js";
export type { GenerationRequest } from "./models/foundations/engines/GenerationRequest.js";
export type { GenerationOutcome, FinishReason } from "./models/foundations/engines/GenerationOutcome.js";
export type { GenerationProgress } from "./models/foundations/engines/GenerationProgress.js";
export type { ModelReady } from "./models/processings/engines/ModelReady.js";
export type { EngineSession } from "./models/processings/engines/EngineSession.js";
export type { ChatPrompt } from "./models/processings/engines/ChatPrompt.js";
export type { GenerationOptions } from "./models/processings/engines/GenerationOptions.js";
export type { GenerationPiece, GenerationSegment } from "./models/processings/engines/GenerationPiece.js";
export type { GenerationResult } from "./models/processings/engines/GenerationResult.js";

export { EngineClientValidationException } from "./models/clients/engines/exceptions/EngineClientValidationException.js";
export { EngineClientDependencyException } from "./models/clients/engines/exceptions/EngineClientDependencyException.js";
export { EngineClientServiceException } from "./models/clients/engines/exceptions/EngineClientServiceException.js";
export { EngineClientUnavailableException } from "./models/clients/engines/exceptions/EngineClientUnavailableException.js";

// What a client exception's innerError can be when the machine or the engine itself is the cause.
export { UnsupportedPlatformAddonException } from "./models/foundations/addons/exceptions/UnsupportedPlatformAddonException.js";
export { NotFoundAddonException } from "./models/foundations/addons/exceptions/NotFoundAddonException.js";
export { FailedEngineOpenException } from "./models/foundations/engines/exceptions/FailedEngineOpenException.js";
export { FailedEngineSessionException } from "./models/foundations/engines/exceptions/FailedEngineSessionException.js";
export { FailedEngineGenerationException } from "./models/foundations/engines/exceptions/FailedEngineGenerationException.js";
export { AlreadyOpenModelProcessingException } from "./models/processings/engines/exceptions/AlreadyOpenModelProcessingException.js";
export { NotOpenModelProcessingException } from "./models/processings/engines/exceptions/NotOpenModelProcessingException.js";
export { UnknownSessionProcessingException } from "./models/processings/engines/exceptions/UnknownSessionProcessingException.js";
