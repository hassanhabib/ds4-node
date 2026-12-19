import { describe, expect, it } from "vitest";

import type { AddonLocation } from "../../../models/foundations/addons/AddonLocation.js";
import { createAddonServiceTests, createRandomString, setMachine, verifyNoOtherCalls } from "./AddonServiceTests.js";

describe("AddonService.resolveAddonLocation", () => {
  it("ShouldResolveAddonLocationOnAppleSilicon", async () => {
    // given
    const tests = createAddonServiceTests();
    const packageDirectory = `/${createRandomString()}/ds4-node`;
    const addonPath = `${packageDirectory}/bins/darwin-arm64-metal/ds4-addon.node`;
    setMachine(tests, "darwin", "arm64", packageDirectory, [addonPath]);

    const expectedAddonLocation: AddonLocation = {
      target: "darwin-arm64-metal",
      platform: "darwin",
      architecture: "arm64",
      backend: "metal",
      addonPath,
      shadersPath: `${packageDirectory}/bins/darwin-arm64-metal/metal`,
    };

    // when
    const actualAddonLocation = await tests.addonService.resolveAddonLocation();

    // then
    expect(actualAddonLocation).toEqual(expectedAddonLocation);
    expect(tests.platformBrokerMock.selectPlatform).toHaveBeenCalledTimes(1);
    expect(tests.platformBrokerMock.selectArchitecture).toHaveBeenCalledTimes(1);
    expect(tests.platformBrokerMock.selectPackageDirectory).toHaveBeenCalledTimes(1);
    expect(tests.environmentBrokerMock.selectVariable).toHaveBeenCalledWith("DS4_NODE_BACKEND");
    expect(tests.platformBrokerMock.selectFileExists).toHaveBeenCalledWith(addonPath);
    verifyNoOtherCalls(tests, [
      tests.platformBrokerMock.selectPlatform,
      tests.platformBrokerMock.selectArchitecture,
      tests.platformBrokerMock.selectPackageDirectory,
      tests.platformBrokerMock.selectFileExists,
      tests.environmentBrokerMock.selectVariable,
    ]);
  });

  it("ShouldResolveFirstPresentAddonLocationOnLinux", async () => {
    // given
    const tests = createAddonServiceTests();
    const packageDirectory = `/${createRandomString()}/ds4-node`;
    const cudaPath = `${packageDirectory}/bins/linux-x64-cuda/ds4-addon.node`;
    const rocmPath = `${packageDirectory}/bins/linux-x64-rocm/ds4-addon.node`;
    setMachine(tests, "linux", "x64", packageDirectory, [rocmPath]);

    const expectedAddonLocation: AddonLocation = {
      target: "linux-x64-rocm",
      platform: "linux",
      architecture: "x64",
      backend: "rocm",
      addonPath: rocmPath,
    };

    // when
    const actualAddonLocation = await tests.addonService.resolveAddonLocation();

    // then
    expect(actualAddonLocation).toEqual(expectedAddonLocation);
    expect(tests.platformBrokerMock.selectFileExists).toHaveBeenNthCalledWith(1, cudaPath);
    expect(tests.platformBrokerMock.selectFileExists).toHaveBeenNthCalledWith(2, rocmPath);
    expect(tests.platformBrokerMock.selectFileExists).toHaveBeenCalledTimes(2);
  });

  it("ShouldResolveOverriddenBackendAddonLocation", async () => {
    // given
    const tests = createAddonServiceTests();
    const packageDirectory = `/${createRandomString()}/ds4-node`;
    const cpuPath = `${packageDirectory}/bins/linux-arm64-cpu/ds4-addon.node`;
    const cudaPath = `${packageDirectory}/bins/linux-arm64-cuda/ds4-addon.node`;
    setMachine(tests, "linux", "arm64", packageDirectory, [cpuPath, cudaPath], "cpu");

    const expectedAddonLocation: AddonLocation = {
      target: "linux-arm64-cpu",
      platform: "linux",
      architecture: "arm64",
      backend: "cpu",
      addonPath: cpuPath,
    };

    // when
    const actualAddonLocation = await tests.addonService.resolveAddonLocation();

    // then
    expect(actualAddonLocation).toEqual(expectedAddonLocation);
    expect(tests.platformBrokerMock.selectFileExists).toHaveBeenCalledTimes(1);
    expect(tests.platformBrokerMock.selectFileExists).toHaveBeenCalledWith(cpuPath);
  });
});
