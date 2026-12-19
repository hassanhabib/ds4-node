import type { AddonBackend } from "../addons/AddonLocation.js";

// What ds4 knows about the model it opened: its shape, its family (which decides templates,
// stop rules and sampling defaults), and what the file carries.
export interface EngineDescription {
  readonly modelName: string;
  readonly family: ModelFamily;
  readonly backend: AddonBackend;
  readonly modelId: number;
  readonly vocabularySize: number;
  readonly layerCount: number;
  readonly embeddingSize: number;
  readonly modelBytes: number;
  readonly prefillChunk: number;
  readonly routedQuantBits: number;
  readonly endOfSequenceToken: number;
  readonly hasVision: boolean;
  readonly hasMtp: boolean;
  readonly hasOutputHead: boolean;
}

export type ModelFamily = "deepseek-v4" | "deepseek-v4.1" | "glm" | "glm-5.3" | "qwen3.8" | "qwen4-35b-a3b" | "mistral-5";

export const MODEL_FAMILIES: readonly ModelFamily[] = [
  "deepseek-v4",
  "deepseek-v4.1",
  "glm",
  "glm-5.3",
  "qwen3.8",
  "qwen4-35b-a3b",
  "mistral-5",
];
