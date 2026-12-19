import type { LoggingBroker } from "../../../brokers/loggings/LoggingBroker.js";
import { ClosedEngineException } from "../../../models/foundations/engines/exceptions/ClosedEngineException.js";
import { EngineDependencyException } from "../../../models/foundations/engines/exceptions/EngineDependencyException.js";
import { EngineDependencyValidationException } from "../../../models/foundations/engines/exceptions/EngineDependencyValidationException.js";
import { EngineServiceException } from "../../../models/foundations/engines/exceptions/EngineServiceException.js";
import { EngineValidationException } from "../../../models/foundations/engines/exceptions/EngineValidationException.js";
import { FailedEngineDependencyException } from "../../../models/foundations/engines/exceptions/FailedEngineDependencyException.js";
import { FailedEngineGenerationException } from "../../../models/foundations/engines/exceptions/FailedEngineGenerationException.js";
import { FailedEngineOpenException } from "../../../models/foundations/engines/exceptions/FailedEngineOpenException.js";
import { FailedEngineServiceException } from "../../../models/foundations/engines/exceptions/FailedEngineServiceException.js";
import { FailedEngineSessionException } from "../../../models/foundations/engines/exceptions/FailedEngineSessionException.js";
import { InvalidArgumentEngineException } from "../../../models/foundations/engines/exceptions/InvalidArgumentEngineException.js";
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

export type TryCatch = <T>(logic: () => Promise<T>) => Promise<T>;

// The addon's error codes (native/ds4_addon.c), by what they mean for the caller.

// The model or the context asked for cannot be opened here: the file is not one of ds4's, or the
// machine cannot hold it. The engine's own report is on standard error.
const OPEN_ERROR_CODE = "DS4_OPEN_FAILED";
const SESSION_ERROR_CODE = "DS4_SESSION_FAILED";

// The engine failed while it ran a generation.
const GENERATION_ERROR_CODES: readonly string[] = ["DS4_SYNC_FAILED", "DS4_EVAL_FAILED", "DS4_SAMPLE_FAILED"];

// The caller used an engine or session it had already closed.
const CLOSED_ERROR_CODES: readonly string[] = ["DS4_ENGINE_CLOSED", "DS4_SESSION_FREED"];

// The addon refused what it was handed.
const ARGUMENT_ERROR_CODE = "DS4_ADDON_ARGUMENT";

export function createTryCatch(loggingBroker: LoggingBroker): TryCatch {
  return async <T>(logic: () => Promise<T>): Promise<T> => {
    try {
      return await logic();
    } catch (error: unknown) {
      if (
        error instanceof NullEngineOpenException ||
        error instanceof InvalidEngineOpenException ||
        error instanceof InvalidEngineHandleException ||
        error instanceof InvalidSessionHandleException ||
        error instanceof InvalidContextSizeException ||
        error instanceof InvalidTokenIdException ||
        error instanceof InvalidTextException ||
        error instanceof InvalidThinkModeException ||
        error instanceof NullChatRenderException ||
        error instanceof InvalidChatRenderException ||
        error instanceof NullGenerationRequestException ||
        error instanceof InvalidGenerationRequestException ||
        false
      ) {
        throw await createAndLogValidationException(loggingBroker, error);
      }

      if (hasErrorCode(error, [OPEN_ERROR_CODE])) {
        const failedEngineOpenException = new FailedEngineOpenException(
          "Failed engine open error occurred: the model could not be opened on this machine, see the engine's report.",
          error,
        );

        throw await createAndLogDependencyValidationException(loggingBroker, failedEngineOpenException);
      }

      if (hasErrorCode(error, [SESSION_ERROR_CODE])) {
        const failedEngineSessionException = new FailedEngineSessionException(
          "Failed engine session error occurred: the session could not be created, see the engine's report.",
          error,
        );

        throw await createAndLogDependencyValidationException(loggingBroker, failedEngineSessionException);
      }

      if (hasErrorCode(error, CLOSED_ERROR_CODES)) {
        const closedEngineException = new ClosedEngineException(
          "Closed engine error occurred: the engine or session was already closed.",
          error,
        );

        throw await createAndLogDependencyValidationException(loggingBroker, closedEngineException);
      }

      if (hasErrorCode(error, [ARGUMENT_ERROR_CODE])) {
        const invalidArgumentEngineException = new InvalidArgumentEngineException(
          "Invalid engine argument error occurred, fix the errors and try again.",
          error,
        );

        throw await createAndLogDependencyValidationException(loggingBroker, invalidArgumentEngineException);
      }

      if (hasErrorCode(error, GENERATION_ERROR_CODES)) {
        const failedEngineGenerationException = new FailedEngineGenerationException(
          "Failed engine generation error occurred, contact support.",
          error,
        );

        throw await createAndLogDependencyException(loggingBroker, failedEngineGenerationException);
      }

      if (hasAnyErrorCode(error)) {
        const failedEngineDependencyException = new FailedEngineDependencyException(
          "Failed engine dependency error occurred, contact support.",
          error,
        );

        throw await createAndLogDependencyException(loggingBroker, failedEngineDependencyException);
      }

      const failedEngineServiceException = new FailedEngineServiceException(
        "Failed engine service error occurred, contact support.",
        error instanceof Error ? error : new Error(String(error)),
      );

      throw await createAndLogServiceException(loggingBroker, failedEngineServiceException);
    }
  };
}

async function createAndLogValidationException(loggingBroker: LoggingBroker, innerError: Error): Promise<EngineValidationException> {
  const engineValidationException = new EngineValidationException(
    "Engine validation error occurred, fix the errors and try again.",
    innerError,
  );

  await loggingBroker.logError(engineValidationException);

  return engineValidationException;
}

async function createAndLogDependencyValidationException(
  loggingBroker: LoggingBroker,
  innerError: Error,
): Promise<EngineDependencyValidationException> {
  const engineDependencyValidationException = new EngineDependencyValidationException(
    "Engine dependency validation error occurred, fix the errors and try again.",
    innerError,
  );

  await loggingBroker.logError(engineDependencyValidationException);

  return engineDependencyValidationException;
}

async function createAndLogDependencyException(loggingBroker: LoggingBroker, innerError: Error): Promise<EngineDependencyException> {
  const engineDependencyException = new EngineDependencyException("Engine dependency error occurred, contact support.", innerError);
  await loggingBroker.logError(engineDependencyException);

  return engineDependencyException;
}

async function createAndLogServiceException(loggingBroker: LoggingBroker, innerError: Error): Promise<EngineServiceException> {
  const engineServiceException = new EngineServiceException("Engine service error occurred, contact support.", innerError);
  await loggingBroker.logError(engineServiceException);

  return engineServiceException;
}

function hasErrorCode(error: unknown, codes: readonly string[]): error is Error {
  return error instanceof Error && "code" in error && codes.includes(String(error.code));
}

function hasAnyErrorCode(error: unknown): error is Error {
  return error instanceof Error && "code" in error && typeof error.code === "string";
}
