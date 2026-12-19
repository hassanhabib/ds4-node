// How much the model may think before it answers, in ds4's own terms. The names are the modes
// every ds4 model knows (DeepSeek, GLM and Qwen4 render them in their templates; Qwen3.8 knows
// low and medium too); a number from 0 to 100 is DeepSeek V4.1's explicit reasoning effort.
// "none" closes the thinking tag in the prompt, so the model answers directly.
export type ThinkMode = "none" | "low" | "medium" | "high" | "max" | number;

export const THINK_MODE_NAMES: readonly string[] = ["none", "low", "medium", "high", "max"];
