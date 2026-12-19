// ds4 on Metal compiles its shaders from source at run time and looks for each file beside the
// running executable or in the working directory, or at the path an environment variable names
// (ds4_metal.m, ds4_gpu_full_source). Inside Node the executable is node itself, so the engine
// service points every variable at the sources shipped with the addon before opening an engine.
export const METAL_SHADER_SOURCES: ReadonlyArray<readonly [environmentVariable: string, fileName: string]> = [
  ["DS4_METAL_FLASH_ATTN_SOURCE", "flash_attn.metal"],
  ["DS4_METAL_DENSE_SOURCE", "dense.metal"],
  ["DS4_METAL_GLM53_BF16_SOURCE", "glm53_bf16.metal"],
  ["DS4_METAL_GLM53_VISION_SOURCE", "glm53_vision.metal"],
  ["DS4_METAL_DEEPSEEK4_VISION_SOURCE", "deepseek4_vision.metal"],
  ["DS4_METAL_GLM53_KDA_SOURCE", "glm53_kda.metal"],
  ["DS4_METAL_MOE_SOURCE", "moe.metal"],
  ["DS4_METAL_DSV4_HC_SOURCE", "dsv4_hc.metal"],
  ["DS4_METAL_UNARY_SOURCE", "unary.metal"],
  ["DS4_METAL_DSV4_KV_SOURCE", "dsv4_kv.metal"],
  ["DS4_METAL_DSV41_SOURCE", "dsv41.metal"],
  ["DS4_METAL_DSV4_ROPE_SOURCE", "dsv4_rope.metal"],
  ["DS4_METAL_DSV4_MISC_SOURCE", "dsv4_misc.metal"],
  ["DS4_METAL_ARGSORT_SOURCE", "argsort.metal"],
  ["DS4_METAL_CPY_SOURCE", "cpy.metal"],
  ["DS4_METAL_CONCAT_SOURCE", "concat.metal"],
  ["DS4_METAL_GET_ROWS_SOURCE", "get_rows.metal"],
  ["DS4_METAL_SUM_ROWS_SOURCE", "sum_rows.metal"],
  ["DS4_METAL_SOFTMAX_SOURCE", "softmax.metal"],
  ["DS4_METAL_REPEAT_SOURCE", "repeat.metal"],
  ["DS4_METAL_GLU_SOURCE", "glu.metal"],
  ["DS4_METAL_NORM_SOURCE", "norm.metal"],
  ["DS4_METAL_BIN_SOURCE", "bin.metal"],
  ["DS4_METAL_SET_ROWS_SOURCE", "set_rows.metal"],
  ["DS4_METAL_QWEN4_SOURCE", "qwen4.metal"],
  ["DS4_METAL_QWEN4_VISION_SOURCE", "qwen4_vision.metal"],
  ["DS4_METAL_MISTRAL5_SOURCE", "mistral5.metal"],
];

// ds4 refuses to start while another ds4 holds this lock file (by default /tmp/ds4.lock), and it
// exits the process when it cannot take it. Each Node process gets a lock of its own so two hosts
// on one machine, or a host and ds4's own CLI, do not end each other.
export const LOCK_FILE_VARIABLE = "DS4_LOCK_FILE";
