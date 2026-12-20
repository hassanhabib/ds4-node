import type { LoggingBroker } from "../../../brokers/loggings/LoggingBroker.js";
import { EngineDependencyException } from "../../../models/foundations/engines/exceptions/EngineDependencyException.js";
import { EngineDependencyValidationException } from "../../../models/foundations/engines/exceptions/EngineDependencyValidationException.js";
import { EngineServiceException } from "../../../models/foundations/engines/exceptions/EngineServiceException.js";
import { EngineValidationException } from "../../../models/foundations/engines/exceptions/EngineValidationException.js";
import { AlreadyOpenModelProcessingException } from "../../../models/processings/engines/exceptions/AlreadyOpenModelProcessingException.js";
import { EngineProcessingDependencyException } from "../../../models/processings/engines/exceptions/EngineProcessingDependencyException.js";
import { EngineProcessingDependencyValidationException } from "../../../models/processings/engines/exceptions/EngineProcessingDependencyValidationException.js";
import { EngineProcessingServiceException } from "../../../models/processings/engines/exceptions/EngineProcessingServiceException.js";
import { EngineProcessingValidationException } from "../../../models/processings/engines/exceptions/EngineProcessingValidationException.js";
import { FailedEngineProcessingServiceException } from "../../../models/processings/engines/exceptions/FailedEngineProcessingServiceException.js";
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

export type TryCatch = <T>(logic: () => Promise<T>) => Promise<T>;

export type TryCatchStream = <T, R>(stream: () => AsyncGenerator<T, R, undefined>) => AsyncGenerator<T, R, undefined>;

export function createTryCatch(loggingBroker: LoggingBroker): TryCatch {
  return async <T>(logic: () => Promise<T>): Promise<T> => {
    try {
      return await logic();
    } catch (error: unknown) {
      throw await localiseException(loggingBroker, error);
    }
  };
}

export function createTryCatchStream(loggingBroker: LoggingBroker): TryCatchStream {
  return async function* tryCatchStream<T, R>(stream: () => AsyncGenerator<T, R, undefined>): AsyncGenerator<T, R, undefined> {
    try {
      return yield* stream();
    } catch (error: unknown) {
      throw await localiseException(loggingBroker, error);
    }
  };
}

async function localiseException(loggingBroker: LoggingBroker, error: unknown): Promise<unknown> {
  if (
    error instanceof NullEngineOpenProcessingException ||
    error instanceof AlreadyOpenModelProcessingException ||
    error instanceof NotOpenModelProcessingException ||
    error instanceof UnknownSessionProcessingException ||
    error instanceof InvalidContextSizeProcessingException ||
    error instanceof InvalidTextProcessingException ||
    error instanceof InvalidTokenIdProcessingException ||
    error instanceof InvalidThinkModeProcessingException ||
    error instanceof NullChatPromptProcessingException ||
    error instanceof InvalidChatPromptProcessingException ||
    error instanceof NullGenerationRequestProcessingException ||
    error instanceof InvalidGenerationRequestProcessingException ||
    error instanceof InvalidGenerationOptionsProcessingException ||
    false
  ) {
    return await createAndLogValidationException(loggingBroker, error);
  }

  if (error instanceof EngineValidationException || error instanceof EngineDependencyValidationException) {
    return await createAndLogDependencyValidationException(loggingBroker, error.innerError);
  }

  if (error instanceof EngineDependencyException || error instanceof EngineServiceException) {
    return await createAndLogDependencyException(loggingBroker, error.innerError);
  }

  const failedEngineProcessingServiceException = new FailedEngineProcessingServiceException(
    "Failed engine processing service error occurred, contact support.",
    error instanceof Error ? error : new Error(String(error)),
  );

  return await createAndLogServiceException(loggingBroker, failedEngineProcessingServiceException);
}

async function createAndLogValidationException(loggingBroker: LoggingBroker, innerError: Error): Promise<EngineProcessingValidationException> {
  const engineProcessingValidationException = new EngineProcessingValidationException(
    "Engine processing validation error occurred, fix the errors and try again.",
    innerError,
  );

  await loggingBroker.logError(engineProcessingValidationException);

  return engineProcessingValidationException;
}

async function createAndLogDependencyValidationException(
  loggingBroker: LoggingBroker,
  innerError: Error,
): Promise<EngineProcessingDependencyValidationException> {
  const engineProcessingDependencyValidationException = new EngineProcessingDependencyValidationException(
    "Engine processing dependency validation error occurred, fix the errors and try again.",
    innerError,
  );

  await loggingBroker.logError(engineProcessingDependencyValidationException);

  return engineProcessingDependencyValidationException;
}

async function createAndLogDependencyException(loggingBroker: LoggingBroker, innerError: Error): Promise<EngineProcessingDependencyException> {
  const engineProcessingDependencyException = new EngineProcessingDependencyException(
    "Engine processing dependency error occurred, contact support.",
    innerError,
  );

  await loggingBroker.logError(engineProcessingDependencyException);

  return engineProcessingDependencyException;
}

async function createAndLogServiceException(loggingBroker: LoggingBroker, innerError: Error): Promise<EngineProcessingServiceException> {
  const engineProcessingServiceException = new EngineProcessingServiceException(
    "Engine processing service error occurred, contact support.",
    innerError,
  );

  await loggingBroker.logError(engineProcessingServiceException);

  return engineProcessingServiceException;
}
