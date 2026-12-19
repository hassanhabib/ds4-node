import { describe, expect, it } from "vitest";

import type { EngineHandle, SessionHandle } from "../../../models/brokers/addons/Ds4Addon.js";
import type { ChatRender } from "../../../models/foundations/engines/ChatRender.js";
import type { EngineOpen } from "../../../models/foundations/engines/EngineOpen.js";
import { EngineValidationException } from "../../../models/foundations/engines/exceptions/EngineValidationException.js";
import { InvalidChatRenderException } from "../../../models/foundations/engines/exceptions/InvalidChatRenderException.js";
import { InvalidContextSizeException } from "../../../models/foundations/engines/exceptions/InvalidContextSizeException.js";
import { InvalidEngineHandleException } from "../../../models/foundations/engines/exceptions/InvalidEngineHandleException.js";
import { InvalidEngineOpenException } from "../../../models/foundations/engines/exceptions/InvalidEngineOpenException.js";
import { InvalidGenerationRequestException } from "../../../models/foundations/engines/exceptions/InvalidGenerationRequestException.js";
import { InvalidSessionHandleException } from "../../../models/foundations/engines/exceptions/InvalidSessionHandleException.js";
import { InvalidTokenIdException } from "../../../models/foundations/engines/exceptions/InvalidTokenIdException.js";
import { NullChatRenderException } from "../../../models/foundations/engines/exceptions/NullChatRenderException.js";
import { NullEngineOpenException } from "../../../models/foundations/engines/exceptions/NullEngineOpenException.js";
import { NullGenerationRequestException } from "../../../models/foundations/engines/exceptions/NullGenerationRequestException.js";
import type { GenerationRequest } from "../../../models/foundations/engines/GenerationRequest.js";
import {
  createEngineHandle,
  createEngineServiceTests,
  createRandomChatRender,
  createRandomGenerationRequest,
  createRandomNumber,
  createSessionHandle,
  expectSameExceptionAs,
  verifyNoOtherCalls,
  type EngineServiceTests,
} from "./EngineServiceTests.js";

function expectValidationException(tests: EngineServiceTests, actualError: unknown, innerError: Error): void {
  const expectedEngineValidationException = new EngineValidationException(
    "Engine validation error occurred, fix the errors and try again.",
    innerError,
  );

  expectSameExceptionAs(actualError, expectedEngineValidationException);
  expect(tests.loggingBrokerMock.logError).toHaveBeenCalledTimes(1);
  expectSameExceptionAs(tests.loggingBrokerMock.logError.mock.calls[0]?.[0], expectedEngineValidationException);
  verifyNoOtherCalls(tests, [tests.loggingBrokerMock.logError]);
}

describe("EngineService validations", () => {
  it("ShouldThrowValidationExceptionOnOpenIfEngineOpenIsNullAndLogIt", async () => {
    // given
    const tests = createEngineServiceTests();
    const nullEngineOpen = null as unknown as EngineOpen;
    const nullEngineOpenException = new NullEngineOpenException("Engine open is null.");

    // when
    const openTask = tests.engineService.openEngine(nullEngineOpen);

    // then
    const actualError = await openTask.catch((error: unknown) => error);
    expectValidationException(tests, actualError, nullEngineOpenException);
  });
});
