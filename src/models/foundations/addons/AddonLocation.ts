// Where this machine's addon is: the target it was built for (`<platform>-<arch>-<backend>`),
// the addon file, and for Metal the folder of shader sources the engine compiles at run time.
// A machine ds4 does not run on has no location; the addon service says why.
export interface AddonLocation {
  readonly target: string;
  readonly platform: string;
  readonly architecture: string;
  readonly backend: AddonBackend;
  readonly addonPath: string;
  readonly shadersPath?: string;
}

export type AddonBackend = "metal" | "cuda" | "rocm" | "cpu";

export const ADDON_FILE_NAME = "ds4-addon.node";
export const SHADERS_DIRECTORY_NAME = "metal";
