/* ds4-node native addon: the ds4 engine (deps/ds4, ds4.h) inside the Node.js process over N-API.
 *
 * This file is the resource the engine broker wraps. It holds no policy: every function is one
 * ds4 call, or the smallest loop ds4's own API makes necessary (a generation is sample, emit,
 * eval until a stop token, the token budget or a cancel). Validation, defaults and error
 * categories live in the TypeScript services above it.
 *
 * Threading: opening an engine and running a generation happen on a libuv worker thread
 * (napi_async_work) so the event loop stays free; tokens and prompt progress reach JavaScript
 * through thread-safe functions. One engine per process: ds4 keeps the loaded model's shape in
 * process-wide state, as its own programs do.
 */

#define NAPI_VERSION 8
#include <node_api.h>

#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include "ds4.h"

#define DS4_ADDON_ERROR_LENGTH 512

/* ---------------------------------------------------------------------------------------------
 * Small N-API helpers
 * ------------------------------------------------------------------------------------------ */

#define NAPI_CALL(env, call)                                                                     \
    do {                                                                                         \
        napi_status napi_call_status = (call);                                                   \
        if (napi_call_status != napi_ok) {                                                       \
            const napi_extended_error_info *napi_error_info = NULL;                              \
            napi_get_last_error_info((env), &napi_error_info);                                   \
            bool napi_is_pending = false;                                                        \
            napi_is_exception_pending((env), &napi_is_pending);                                  \
            if (!napi_is_pending) {                                                              \
                const char *napi_message =                                                       \
                    (napi_error_info != NULL && napi_error_info->error_message != NULL)          \
                        ? napi_error_info->error_message                                         \
                        : "N-API call failed";                                                   \
                napi_throw_error((env), "DS4_ADDON_INTERNAL", napi_message);                     \
            }                                                                                    \
            return NULL;                                                                         \
        }                                                                                        \
    } while (0)

static napi_value throw_coded_error(napi_env env, const char *code, const char *message) {
    napi_throw_error(env, code, message);
    return NULL;
}

static napi_value make_coded_error(napi_env env, const char *code, const char *message) {
    napi_value code_value, message_value, error;
    napi_create_string_utf8(env, code, NAPI_AUTO_LENGTH, &code_value);
    napi_create_string_utf8(env, message, NAPI_AUTO_LENGTH, &message_value);
    napi_create_error(env, code_value, message_value, &error);
    return error;
}

static char *read_string_value(napi_env env, napi_value value) {
    size_t length = 0;
    if (napi_get_value_string_utf8(env, value, NULL, 0, &length) != napi_ok) return NULL;
    char *text = malloc(length + 1);
    if (text == NULL) return NULL;
    if (napi_get_value_string_utf8(env, value, text, length + 1, &length) != napi_ok) {
        free(text);
        return NULL;
    }
    return text;
}

/* A UTF-8 copy of a string property, NULL when the property is absent or not a string. */
static char *read_optional_string(napi_env env, napi_value object, const char *name) {
    napi_value value;
    napi_valuetype type;
    if (napi_get_named_property(env, object, name, &value) != napi_ok) return NULL;
    if (napi_typeof(env, value, &type) != napi_ok || type != napi_string) return NULL;
    return read_string_value(env, value);
}

static bool read_optional_double(napi_env env, napi_value object, const char *name, double *out) {
    napi_value value;
    napi_valuetype type;
    if (napi_get_named_property(env, object, name, &value) != napi_ok) return false;
    if (napi_typeof(env, value, &type) != napi_ok || type != napi_number) return false;
    return napi_get_value_double(env, value, out) == napi_ok;
}

static bool read_optional_bool(napi_env env, napi_value object, const char *name, bool fallback) {
    napi_value value;
    napi_valuetype type;
    bool result = fallback;
    if (napi_get_named_property(env, object, name, &value) != napi_ok) return fallback;
    if (napi_typeof(env, value, &type) != napi_ok || type != napi_boolean) return fallback;
    if (napi_get_value_bool(env, value, &result) != napi_ok) return fallback;
    return result;
}

static int read_optional_int(napi_env env, napi_value object, const char *name, int fallback) {
    double number;
    if (!read_optional_double(env, object, name, &number)) return fallback;
    return (int)number;
}

static float read_optional_float(napi_env env, napi_value object, const char *name, float fallback) {
    double number;
    if (!read_optional_double(env, object, name, &number)) return fallback;
    return (float)number;
}

static void set_named_number(napi_env env, napi_value object, const char *name, double number) {
    napi_value value;
    napi_create_double(env, number, &value);
    napi_set_named_property(env, object, name, value);
}

static void set_named_bool(napi_env env, napi_value object, const char *name, bool flag) {
    napi_value value;
    napi_get_boolean(env, flag, &value);
    napi_set_named_property(env, object, name, value);
}

static void set_named_string(napi_env env, napi_value object, const char *name, const char *text) {
    napi_value value;
    napi_create_string_utf8(env, text != NULL ? text : "", NAPI_AUTO_LENGTH, &value);
    napi_set_named_property(env, object, name, value);
}

/* ---------------------------------------------------------------------------------------------
 * Engine and session handles
 * ------------------------------------------------------------------------------------------ */

typedef struct {
    ds4_engine *engine;
} engine_handle;

typedef struct {
    ds4_session *session;
    engine_handle *owner;
    volatile int cancel_requested;
} session_handle;

static void finalize_engine_handle(napi_env env, void *data, void *hint) {
    (void)env;
    (void)hint;
    engine_handle *handle = data;
    if (handle->engine != NULL) {
        ds4_engine_close(handle->engine);
        handle->engine = NULL;
    }
    free(handle);
}

static void finalize_session_handle(napi_env env, void *data, void *hint) {
    (void)env;
    (void)hint;
    session_handle *handle = data;
    if (handle->session != NULL) {
        ds4_session_free(handle->session);
        handle->session = NULL;
    }
    free(handle);
}

static void *unwrap_external(napi_env env, napi_value value, const char *expectation) {
    void *data = NULL;
    napi_valuetype type;
    if (napi_typeof(env, value, &type) != napi_ok || type != napi_external ||
        napi_get_value_external(env, value, &data) != napi_ok || data == NULL) {
        throw_coded_error(env, "DS4_ADDON_ARGUMENT", expectation);
        return NULL;
    }
    return data;
}

static engine_handle *unwrap_engine(napi_env env, napi_value value) {
    engine_handle *handle = unwrap_external(env, value, "an engine handle was expected");
    if (handle == NULL) return NULL;
    if (handle->engine == NULL) {
        throw_coded_error(env, "DS4_ENGINE_CLOSED", "the engine is closed");
        return NULL;
    }
    return handle;
}

static session_handle *unwrap_session(napi_env env, napi_value value) {
    session_handle *handle = unwrap_external(env, value, "a session handle was expected");
    if (handle == NULL) return NULL;
    if (handle->session == NULL) {
        throw_coded_error(env, "DS4_SESSION_FREED", "the session is freed");
        return NULL;
    }
    if (handle->owner->engine == NULL) {
        throw_coded_error(env, "DS4_ENGINE_CLOSED", "the session's engine is closed");
        return NULL;
    }
    return handle;
}

/* ---------------------------------------------------------------------------------------------
 * Backends and think modes as text
 * ------------------------------------------------------------------------------------------ */

static ds4_backend default_backend(void) {
#if defined(DS4_NO_GPU)
    return DS4_BACKEND_CPU;
#elif defined(__APPLE__)
    return DS4_BACKEND_METAL;
#else
    return DS4_BACKEND_CUDA;
#endif
}

static const char *compiled_backend_name(void) {
#if defined(DS4_NO_GPU)
    return "cpu";
#elif defined(__APPLE__)
    return "metal";
#elif defined(DS4_ROCM_BUILD)
    return "rocm";
#else
    return "cuda";
#endif
}

static bool parse_backend(const char *text, ds4_backend *out) {
    if (text == NULL || text[0] == '\0' || strcmp(text, "auto") == 0) {
        *out = default_backend();
        return true;
    }
    if (strcmp(text, "metal") == 0) {
        *out = DS4_BACKEND_METAL;
        return true;
    }
    if (strcmp(text, "cuda") == 0 || strcmp(text, "rocm") == 0) {
        *out = DS4_BACKEND_CUDA;
        return true;
    }
    if (strcmp(text, "cpu") == 0) {
        *out = DS4_BACKEND_CPU;
        return true;
    }
    return false;
}

static bool parse_think_mode(const char *text, ds4_think_mode *out) {
    if (text == NULL || text[0] == '\0' || strcmp(text, "none") == 0) {
        *out = DS4_THINK_NONE;
        return true;
    }
    if (strcmp(text, "low") == 0) {
        *out = DS4_THINK_LOW;
        return true;
    }
    if (strcmp(text, "medium") == 0) {
        *out = DS4_THINK_MEDIUM;
        return true;
    }
    if (strcmp(text, "high") == 0) {
        *out = DS4_THINK_HIGH;
        return true;
    }
    if (strcmp(text, "max") == 0) {
        *out = DS4_THINK_MAX;
        return true;
    }
    return ds4_think_mode_parse_level(text, out);
}

/* The think mode named by a property, as the engine applies it at this context size. */
static bool read_think_mode(napi_env env, napi_value object, int context_size, ds4_think_mode *out) {
    char *text = read_optional_string(env, object, "thinkMode");
    ds4_think_mode mode;
    bool parsed = parse_think_mode(text, &mode);
    free(text);
    if (!parsed) return false;
    *out = ds4_think_mode_for_context(mode, context_size);
    return true;
}

#define THINK_MODE_EXPECTATION "thinkMode must be none, low, medium, high, max or a level 0-100"

/* ---------------------------------------------------------------------------------------------
 * Token vectors between ds4 and JavaScript
 * ------------------------------------------------------------------------------------------ */

static napi_value tokens_to_int32_array(napi_env env, const ds4_tokens *tokens) {
    napi_value array_buffer, typed_array;
    void *data = NULL;
    size_t count = tokens->len > 0 ? (size_t)tokens->len : 0;
    size_t bytes = count * sizeof(int32_t);
    NAPI_CALL(env, napi_create_arraybuffer(env, bytes, &data, &array_buffer));
    if (bytes > 0) memcpy(data, tokens->v, bytes);
    NAPI_CALL(env, napi_create_typedarray(env, napi_int32_array, count, array_buffer, 0, &typed_array));
    return typed_array;
}

/* Copies an Int32Array into a ds4 token vector the caller frees with ds4_tokens_free. */
static bool int32_array_to_tokens(napi_env env, napi_value value, ds4_tokens *out) {
    bool is_typed_array = false;
    napi_typedarray_type type;
    size_t length = 0;
    void *data = NULL;
    napi_value array_buffer;
    size_t byte_offset = 0;
    memset(out, 0, sizeof(*out));
    if (napi_is_typedarray(env, value, &is_typed_array) != napi_ok || !is_typed_array) return false;
    if (napi_get_typedarray_info(env, value, &type, &length, &data, &array_buffer, &byte_offset) != napi_ok) return false;
    if (type != napi_int32_array) return false;
    for (size_t i = 0; i < length; i++) ds4_tokens_push(out, ((int32_t *)data)[i]);
    return true;
}

/* ---------------------------------------------------------------------------------------------
 * openEngine(options) -> Promise<engine>
 * ------------------------------------------------------------------------------------------ */

typedef struct {
    napi_async_work work;
    napi_deferred deferred;
    ds4_engine_options options;
    char *model_path;
    char *mtp_path;
    char *vision_path;
    char *expert_profile_path;
    ds4_engine *engine;
    int result;
} open_engine_work;

static void free_open_engine_work(napi_env env, open_engine_work *work) {
    if (work->work != NULL) napi_delete_async_work(env, work->work);
    free(work->model_path);
    free(work->mtp_path);
    free(work->vision_path);
    free(work->expert_profile_path);
    free(work);
}

static void execute_open_engine(napi_env env, void *data) {
    (void)env;
    open_engine_work *work = data;
    work->result = ds4_engine_open(&work->engine, &work->options);
}

static void complete_open_engine(napi_env env, napi_status status, void *data) {
    open_engine_work *work = data;
    if (status != napi_ok || work->result != 0 || work->engine == NULL) {
        char message[DS4_ADDON_ERROR_LENGTH];
        snprintf(message, sizeof(message),
                 "ds4 could not open %s; the engine's own report is on standard error",
                 work->model_path != NULL ? work->model_path : "the model");
        napi_reject_deferred(env, work->deferred, make_coded_error(env, "DS4_OPEN_FAILED", message));
        free_open_engine_work(env, work);
        return;
    }
    engine_handle *handle = calloc(1, sizeof(*handle));
    if (handle == NULL) {
        ds4_engine_close(work->engine);
        napi_reject_deferred(env, work->deferred, make_coded_error(env, "DS4_ADDON_INTERNAL", "out of memory"));
        free_open_engine_work(env, work);
        return;
    }
    handle->engine = work->engine;
    napi_value external;
    if (napi_create_external(env, handle, finalize_engine_handle, NULL, &external) != napi_ok) {
        ds4_engine_close(handle->engine);
        free(handle);
        napi_reject_deferred(env, work->deferred, make_coded_error(env, "DS4_ADDON_INTERNAL", "could not wrap the engine"));
        free_open_engine_work(env, work);
        return;
    }
    napi_resolve_deferred(env, work->deferred, external);
    free_open_engine_work(env, work);
}

static napi_value open_engine(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value argv[1];
    NAPI_CALL(env, napi_get_cb_info(env, info, &argc, argv, NULL, NULL));
    napi_valuetype type;
    if (argc < 1 || napi_typeof(env, argv[0], &type) != napi_ok || type != napi_object) {
        return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "openEngine takes an options object");
    }

    open_engine_work *work = calloc(1, sizeof(*work));
    if (work == NULL) return throw_coded_error(env, "DS4_ADDON_INTERNAL", "out of memory");

    work->model_path = read_optional_string(env, argv[0], "modelPath");
    if (work->model_path == NULL || work->model_path[0] == '\0') {
        free_open_engine_work(env, work);
        return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "openEngine needs modelPath");
    }
    work->mtp_path = read_optional_string(env, argv[0], "mtpPath");
    work->vision_path = read_optional_string(env, argv[0], "visionPath");
    work->expert_profile_path = read_optional_string(env, argv[0], "expertProfilePath");

    char *backend_text = read_optional_string(env, argv[0], "backend");
    ds4_backend backend;
    bool backend_known = parse_backend(backend_text, &backend);
    free(backend_text);
    if (!backend_known) {
        free_open_engine_work(env, work);
        return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "backend must be auto, metal, cuda, rocm or cpu");
    }

    ds4_engine_options *options = &work->options;
    options->model_path = work->model_path;
    options->mtp_path = work->mtp_path;
    options->vision_path = work->vision_path;
    options->expert_profile_path = work->expert_profile_path;
    options->backend = backend;
    options->n_threads = read_optional_int(env, argv[0], "threads", 0);
    options->context_size = read_optional_int(env, argv[0], "contextSize", 0);
    options->placement_ctx_hint = options->context_size;
    options->placement_session_count_hint = read_optional_int(env, argv[0], "sessionCountHint", 1);
    options->prefill_chunk = (uint32_t)read_optional_int(env, argv[0], "prefillChunk", 0);
    options->mtp_draft_tokens = read_optional_int(env, argv[0], "mtpDraftTokens", 0);
    options->mtp_margin = read_optional_float(env, argv[0], "mtpMargin", -1.0f);
    options->power_percent = read_optional_int(env, argv[0], "powerPercent", 0);
    options->warm_weights = read_optional_bool(env, argv[0], "warmWeights", false);
    options->quality = read_optional_bool(env, argv[0], "quality", false);
    options->glm_mtp = read_optional_bool(env, argv[0], "glmMtp", false);
    options->dspark = read_optional_bool(env, argv[0], "dspark", false);
    options->ngrams_in_ram = read_optional_bool(env, argv[0], "ngramsInRam", false);
    options->ssd_streaming = read_optional_bool(env, argv[0], "ssdStreaming", false);
    options->ssd_streaming_cold = read_optional_bool(env, argv[0], "ssdStreamingCold", false);
    double cache_bytes;
    if (read_optional_double(env, argv[0], "ssdStreamingCacheBytes", &cache_bytes) && cache_bytes > 0) {
        options->ssd_streaming_cache_bytes = (uint64_t)cache_bytes;
    }
    double cache_experts;
    if (read_optional_double(env, argv[0], "ssdStreamingCacheExperts", &cache_experts) && cache_experts > 0) {
        options->ssd_streaming_cache_experts = (uint32_t)cache_experts;
    }

    napi_value promise, resource_name;
    NAPI_CALL(env, napi_create_promise(env, &work->deferred, &promise));
    NAPI_CALL(env, napi_create_string_utf8(env, "ds4-node:openEngine", NAPI_AUTO_LENGTH, &resource_name));
    NAPI_CALL(env, napi_create_async_work(env, NULL, resource_name, execute_open_engine, complete_open_engine, work, &work->work));
    NAPI_CALL(env, napi_queue_async_work(env, work->work));
    return promise;
}

/* ---------------------------------------------------------------------------------------------
 * closeEngine(engine), describeEngine(engine), estimateContextMemory(engine, contextSize)
 * ------------------------------------------------------------------------------------------ */

static napi_value close_engine(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value argv[1];
    NAPI_CALL(env, napi_get_cb_info(env, info, &argc, argv, NULL, NULL));
    if (argc < 1) return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "closeEngine takes an engine");
    engine_handle *handle = unwrap_engine(env, argv[0]);
    if (handle == NULL) return NULL;
    ds4_engine_close(handle->engine);
    handle->engine = NULL;
    return NULL;
}

static const char *model_family_name(ds4_engine *engine) {
    if (ds4_engine_is_deepseek41(engine)) return "deepseek-v4.1";
    if (ds4_engine_is_glm53(engine)) return "glm-5.3";
    if (ds4_engine_is_glm_dsa(engine)) return "glm";
    if (ds4_engine_is_qwen4_35b(engine)) return "qwen4-35b-a3b";
    if (ds4_engine_is_qwen4(engine)) return "qwen3.8";
    if (ds4_engine_is_mistral5(engine)) return "mistral-5";
    return "deepseek-v4";
}

static napi_value describe_engine(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value argv[1];
    NAPI_CALL(env, napi_get_cb_info(env, info, &argc, argv, NULL, NULL));
    if (argc < 1) return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "describeEngine takes an engine");
    engine_handle *handle = unwrap_engine(env, argv[0]);
    if (handle == NULL) return NULL;
    ds4_engine *engine = handle->engine;

    napi_value description;
    NAPI_CALL(env, napi_create_object(env, &description));
    set_named_string(env, description, "modelName", ds4_engine_model_name(engine));
    set_named_string(env, description, "family", model_family_name(engine));
    set_named_string(env, description, "backend", compiled_backend_name());
    set_named_number(env, description, "modelId", ds4_engine_model_id(engine));
    set_named_number(env, description, "vocabularySize", ds4_engine_vocab_size(engine));
    set_named_number(env, description, "layerCount", ds4_engine_layer_count(engine));
    set_named_number(env, description, "embeddingSize", ds4_engine_embd_dim(engine));
    set_named_number(env, description, "modelBytes", (double)ds4_engine_model_bytes(engine));
    set_named_number(env, description, "prefillChunk", (double)ds4_engine_prefill_chunk(engine));
    set_named_number(env, description, "routedQuantBits", ds4_engine_routed_quant_bits(engine));
    set_named_number(env, description, "endOfSequenceToken", ds4_token_eos(engine));
    set_named_bool(env, description, "hasVision", ds4_engine_has_vision(engine));
    set_named_bool(env, description, "hasMtp", ds4_engine_has_mtp(engine));
    set_named_bool(env, description, "hasOutputHead", ds4_engine_has_output_head(engine));
    return description;
}

static napi_value estimate_context_memory(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value argv[2];
    NAPI_CALL(env, napi_get_cb_info(env, info, &argc, argv, NULL, NULL));
    if (argc < 2) return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "estimateContextMemory takes an engine and a context size");
    engine_handle *handle = unwrap_engine(env, argv[0]);
    if (handle == NULL) return NULL;
    int32_t context_size = 0;
    NAPI_CALL(env, napi_get_value_int32(env, argv[1], &context_size));

    ds4_context_memory memory = ds4_context_memory_estimate_with_prefill(
        default_backend(), context_size, ds4_engine_prefill_chunk(handle->engine));
    napi_value estimate;
    NAPI_CALL(env, napi_create_object(env, &estimate));
    set_named_number(env, estimate, "totalBytes", (double)memory.total_bytes);
    set_named_number(env, estimate, "rawBytes", (double)memory.raw_bytes);
    set_named_number(env, estimate, "compressedBytes", (double)memory.compressed_bytes);
    set_named_number(env, estimate, "scratchBytes", (double)memory.scratch_bytes);
    set_named_number(env, estimate, "prefillCap", (double)memory.prefill_cap);
    return estimate;
}

/* The sampling ds4's own CLI would use for this model and think mode: ds4's general defaults,
 * then the model family's (Qwen4-35B and Mistral through ds4's own helper, GLM as the CLI). */
static napi_value default_sampling(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value argv[2];
    NAPI_CALL(env, napi_get_cb_info(env, info, &argc, argv, NULL, NULL));
    napi_valuetype type;
    if (argc < 2 || napi_typeof(env, argv[1], &type) != napi_ok || type != napi_object) {
        return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "defaultSampling takes an engine and a think object");
    }
    engine_handle *handle = unwrap_engine(env, argv[0]);
    if (handle == NULL) return NULL;
    int context_size = read_optional_int(env, argv[1], "contextSize", 0);
    ds4_think_mode think_mode;
    if (!read_think_mode(env, argv[1], context_size, &think_mode)) {
        return throw_coded_error(env, "DS4_ADDON_ARGUMENT", THINK_MODE_EXPECTATION);
    }

    ds4_sampling_options sampling = {0};
    sampling.temperature = DS4_DEFAULT_TEMPERATURE;
    sampling.top_p = DS4_DEFAULT_TOP_P;
    sampling.min_p = DS4_DEFAULT_MIN_P;
    ds4_apply_qwen4_sampling_defaults(handle->engine, think_mode, &sampling);
    if (ds4_engine_is_glm_dsa(handle->engine)) {
        if (!sampling.temperature_set) sampling.temperature = 1.0f;
        if (!sampling.top_p_set) sampling.top_p = 0.95f;
        if (!sampling.min_p_set) sampling.min_p = 0.0f;
    }

    napi_value result;
    NAPI_CALL(env, napi_create_object(env, &result));
    set_named_number(env, result, "temperature", sampling.temperature);
    set_named_number(env, result, "topP", sampling.top_p);
    set_named_number(env, result, "topK", sampling.top_k);
    set_named_number(env, result, "minP", sampling.min_p);
    set_named_number(env, result, "presencePenalty", sampling.presence_penalty);
    return result;
}

/* ---------------------------------------------------------------------------------------------
 * tokenizeText(engine, text), renderChat(engine, chat), tokenText(engine, token),
 * isStopToken(engine, token, think), isThinkingControlToken(engine, token)
 * ------------------------------------------------------------------------------------------ */

static napi_value tokenize_text(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value argv[2];
    NAPI_CALL(env, napi_get_cb_info(env, info, &argc, argv, NULL, NULL));
    if (argc < 2) return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "tokenizeText takes an engine and text");
    engine_handle *handle = unwrap_engine(env, argv[0]);
    if (handle == NULL) return NULL;
    char *text = read_string_value(env, argv[1]);
    if (text == NULL) return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "tokenizeText takes text");

    ds4_tokens tokens = {0};
    ds4_tokenize_text(handle->engine, text, &tokens);
    free(text);
    napi_value result = tokens_to_int32_array(env, &tokens);
    ds4_tokens_free(&tokens);
    return result;
}

/* Renders a conversation the way ds4's own CLI does: the think prefix (before the system message,
 * or after it for Mistral), the system message, each message in turn, then the assistant prefix
 * that invites the model to answer. Roles are the engine's: system, user, assistant, tool. */
static napi_value render_chat(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value argv[2];
    NAPI_CALL(env, napi_get_cb_info(env, info, &argc, argv, NULL, NULL));
    napi_valuetype type;
    if (argc < 2 || napi_typeof(env, argv[1], &type) != napi_ok || type != napi_object) {
        return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "renderChat takes an engine and a chat object");
    }
    engine_handle *handle = unwrap_engine(env, argv[0]);
    if (handle == NULL) return NULL;
    ds4_engine *engine = handle->engine;

    int context_size = read_optional_int(env, argv[1], "contextSize", 0);
    ds4_think_mode think_mode;
    if (!read_think_mode(env, argv[1], context_size, &think_mode)) {
        return throw_coded_error(env, "DS4_ADDON_ARGUMENT", THINK_MODE_EXPECTATION);
    }
    bool assistant_prefix = read_optional_bool(env, argv[1], "assistantPrefix", true);

    napi_value messages;
    bool is_array = false;
    uint32_t message_count = 0;
    if (napi_get_named_property(env, argv[1], "messages", &messages) != napi_ok ||
        napi_is_array(env, messages, &is_array) != napi_ok || !is_array ||
        napi_get_array_length(env, messages, &message_count) != napi_ok) {
        return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "renderChat needs messages, an array of {role, content}");
    }

    char *system = read_optional_string(env, argv[1], "system");
    const bool mistral = ds4_engine_is_mistral5(engine);
    ds4_tokens tokens = {0};
    ds4_chat_begin(engine, &tokens);
    if (!mistral) ds4_chat_append_think_prefix(engine, &tokens, think_mode);
    if (system != NULL && system[0] != '\0') ds4_chat_append_message(engine, &tokens, "system", system);
    if (mistral) ds4_chat_append_think_prefix(engine, &tokens, think_mode);
    free(system);

    for (uint32_t i = 0; i < message_count; i++) {
        napi_value message;
        if (napi_get_element(env, messages, i, &message) != napi_ok) break;
        char *role = read_optional_string(env, message, "role");
        char *content = read_optional_string(env, message, "content");
        ds4_chat_append_message(engine, &tokens, role != NULL ? role : "user", content != NULL ? content : "");
        free(role);
        free(content);
    }
    if (assistant_prefix) ds4_chat_append_assistant_prefix(engine, &tokens, think_mode);

    napi_value result = tokens_to_int32_array(env, &tokens);
    ds4_tokens_free(&tokens);
    return result;
}

/* The bytes of one token. Bytes, not text: a token can hold part of a UTF-8 sequence, so the
 * caller decodes a stream of them. */
static napi_value token_text(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value argv[2];
    NAPI_CALL(env, napi_get_cb_info(env, info, &argc, argv, NULL, NULL));
    if (argc < 2) return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "tokenText takes an engine and a token id");
    engine_handle *handle = unwrap_engine(env, argv[0]);
    if (handle == NULL) return NULL;
    int32_t token = 0;
    NAPI_CALL(env, napi_get_value_int32(env, argv[1], &token));

    size_t length = 0;
    char *text = ds4_token_text(handle->engine, token, &length);
    napi_value buffer;
    void *data = NULL;
    napi_status status = napi_create_buffer_copy(env, length, text, &data, &buffer);
    free(text);
    if (status != napi_ok) return throw_coded_error(env, "DS4_ADDON_INTERNAL", "could not copy the token text");
    return buffer;
}

static napi_value is_stop_token(napi_env env, napi_callback_info info) {
    size_t argc = 3;
    napi_value argv[3];
    NAPI_CALL(env, napi_get_cb_info(env, info, &argc, argv, NULL, NULL));
    napi_valuetype type;
    if (argc < 3 || napi_typeof(env, argv[2], &type) != napi_ok || type != napi_object) {
        return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "isStopToken takes an engine, a token id and a think object");
    }
    engine_handle *handle = unwrap_engine(env, argv[0]);
    if (handle == NULL) return NULL;
    int32_t token = 0;
    NAPI_CALL(env, napi_get_value_int32(env, argv[1], &token));
    int context_size = read_optional_int(env, argv[2], "contextSize", 0);
    ds4_think_mode think_mode;
    if (!read_think_mode(env, argv[2], context_size, &think_mode)) {
        return throw_coded_error(env, "DS4_ADDON_ARGUMENT", THINK_MODE_EXPECTATION);
    }
    napi_value result;
    NAPI_CALL(env, napi_get_boolean(env, ds4_token_is_stop_for_think_mode(handle->engine, token, think_mode), &result));
    return result;
}

static napi_value is_thinking_control_token(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value argv[2];
    NAPI_CALL(env, napi_get_cb_info(env, info, &argc, argv, NULL, NULL));
    if (argc < 2) return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "isThinkingControlToken takes an engine and a token id");
    engine_handle *handle = unwrap_engine(env, argv[0]);
    if (handle == NULL) return NULL;
    int32_t token = 0;
    NAPI_CALL(env, napi_get_value_int32(env, argv[1], &token));
    napi_value result;
    NAPI_CALL(env, napi_get_boolean(env, ds4_token_is_thinking_control(handle->engine, token), &result));
    return result;
}

/* ---------------------------------------------------------------------------------------------
 * createSession(engine, contextSize), freeSession(session), sessionPosition(session)
 * ------------------------------------------------------------------------------------------ */

static napi_value create_session(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value argv[2];
    NAPI_CALL(env, napi_get_cb_info(env, info, &argc, argv, NULL, NULL));
    if (argc < 2) return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "createSession takes an engine and a context size");
    engine_handle *owner = unwrap_engine(env, argv[0]);
    if (owner == NULL) return NULL;
    int32_t context_size = 0;
    NAPI_CALL(env, napi_get_value_int32(env, argv[1], &context_size));
    if (context_size <= 0) return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "contextSize must be above 0");

    ds4_session *session = NULL;
    if (ds4_session_create(&session, owner->engine, context_size) != 0 || session == NULL) {
        return throw_coded_error(env, "DS4_SESSION_FAILED",
                                 "ds4 could not create a session; the engine's own report is on standard error");
    }
    session_handle *handle = calloc(1, sizeof(*handle));
    if (handle == NULL) {
        ds4_session_free(session);
        return throw_coded_error(env, "DS4_ADDON_INTERNAL", "out of memory");
    }
    handle->session = session;
    handle->owner = owner;
    napi_value external;
    if (napi_create_external(env, handle, finalize_session_handle, NULL, &external) != napi_ok) {
        ds4_session_free(session);
        free(handle);
        return throw_coded_error(env, "DS4_ADDON_INTERNAL", "could not wrap the session");
    }
    return external;
}

static napi_value free_session(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value argv[1];
    NAPI_CALL(env, napi_get_cb_info(env, info, &argc, argv, NULL, NULL));
    if (argc < 1) return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "freeSession takes a session");
    session_handle *handle = unwrap_external(env, argv[0], "a session handle was expected");
    if (handle == NULL) return NULL;
    if (handle->session != NULL) {
        ds4_session_free(handle->session);
        handle->session = NULL;
    }
    return NULL;
}

static napi_value session_position(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value argv[1];
    NAPI_CALL(env, napi_get_cb_info(env, info, &argc, argv, NULL, NULL));
    if (argc < 1) return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "sessionPosition takes a session");
    session_handle *handle = unwrap_session(env, argv[0]);
    if (handle == NULL) return NULL;
    napi_value result;
    NAPI_CALL(env, napi_create_int32(env, ds4_session_pos(handle->session), &result));
    return result;
}

/* ---------------------------------------------------------------------------------------------
 * generate(session, promptTokens, options, onToken, onProgress) -> Promise<outcome>
 * cancelGeneration(session)
 * ------------------------------------------------------------------------------------------ */

typedef struct {
    char event[48];
    int current;
    int total;
} progress_report;

typedef struct {
    napi_async_work work;
    napi_deferred deferred;
    napi_threadsafe_function on_token;
    napi_threadsafe_function on_progress;
    session_handle *session;
    ds4_tokens prompt;
    int max_new_tokens;
    float temperature;
    int top_k;
    float top_p;
    float min_p;
    float presence_penalty;
    uint64_t seed;
    ds4_think_mode think_mode;
    /* Results */
    int generated_tokens;
    int stop_token;
    const char *finish_reason;
    double prompt_milliseconds;
    double generation_milliseconds;
    char error_code[48];
    char error_message[DS4_ADDON_ERROR_LENGTH];
} generation_work;

static double now_milliseconds(void) {
    struct timespec ts;
    timespec_get(&ts, TIME_UTC);
    return (double)ts.tv_sec * 1000.0 + (double)ts.tv_nsec / 1.0e6;
}

static void call_on_token(napi_env env, napi_value callback, void *context, void *data) {
    (void)context;
    int token = (int)(intptr_t)data;
    if (env == NULL || callback == NULL) return;
    napi_value undefined, argument;
    napi_get_undefined(env, &undefined);
    napi_create_int32(env, token, &argument);
    napi_call_function(env, undefined, callback, 1, &argument, NULL);
}

static void call_on_progress(napi_env env, napi_value callback, void *context, void *data) {
    (void)context;
    progress_report *report = data;
    if (env != NULL && callback != NULL) {
        napi_value undefined, arguments[3];
        napi_get_undefined(env, &undefined);
        napi_create_string_utf8(env, report->event, NAPI_AUTO_LENGTH, &arguments[0]);
        napi_create_int32(env, report->current, &arguments[1]);
        napi_create_int32(env, report->total, &arguments[2]);
        napi_call_function(env, undefined, callback, 3, arguments, NULL);
    }
    free(report);
}

static void report_progress(void *user_data, const char *event, int current, int total) {
    generation_work *work = user_data;
    if (work->on_progress == NULL) return;
    progress_report *report = calloc(1, sizeof(*report));
    if (report == NULL) return;
    snprintf(report->event, sizeof(report->event), "%s", event != NULL ? event : "");
    report->current = current;
    report->total = total;
    if (napi_call_threadsafe_function(work->on_progress, report, napi_tsfn_nonblocking) != napi_ok) free(report);
}

static bool cancel_requested(void *user_data) {
    generation_work *work = user_data;
    return work->session->cancel_requested != 0;
}

static void fail_generation(generation_work *work, const char *code, const char *message) {
    snprintf(work->error_code, sizeof(work->error_code), "%s", code);
    snprintf(work->error_message, sizeof(work->error_message), "%s", message);
}

static void execute_generation(napi_env env, void *data) {
    (void)env;
    generation_work *work = data;
    ds4_session *session = work->session->session;
    ds4_engine *engine = work->session->owner->engine;
    char error[DS4_ADDON_ERROR_LENGTH] = "";

    work->session->cancel_requested = 0;
    ds4_session_set_progress(session, report_progress, work);
    ds4_session_set_cancel(session, cancel_requested, work);

    const double started = now_milliseconds();
    const int synced = ds4_session_sync(session, &work->prompt, error, sizeof(error));
    const double prompt_done = now_milliseconds();
    work->prompt_milliseconds = prompt_done - started;
    ds4_session_set_progress(session, NULL, NULL);
    ds4_session_set_cancel(session, NULL, NULL);

    if (synced == DS4_SESSION_SYNC_INTERRUPTED) {
        work->finish_reason = "cancelled";
        return;
    }
    if (synced != 0) {
        fail_generation(work, "DS4_SYNC_FAILED", error[0] != '\0' ? error : "ds4 could not read the prompt");
        return;
    }

    ds4_session_begin_sampling(session, work->presence_penalty);
    uint64_t rng = work->seed;
    work->finish_reason = "length";

    while (work->generated_tokens < work->max_new_tokens) {
        if (work->session->cancel_requested) {
            work->finish_reason = "cancelled";
            break;
        }
        const int token = ds4_session_sample(session, work->temperature, work->top_k, work->top_p, work->min_p, &rng);
        if (token < 0) {
            fail_generation(work, "DS4_SAMPLE_FAILED", "ds4 had no logits to sample from");
            break;
        }
        if (ds4_token_is_stop_for_think_mode(engine, token, work->think_mode)) {
            work->stop_token = token;
            work->finish_reason = "stop";
            break;
        }
        ds4_session_note_output(session, token);
        work->generated_tokens++;
        if (work->on_token != NULL) {
            napi_call_threadsafe_function(work->on_token, (void *)(intptr_t)token, napi_tsfn_blocking);
        }
        if (work->generated_tokens >= work->max_new_tokens) break;
        if (ds4_session_eval(session, token, error, sizeof(error)) != 0) {
            fail_generation(work, "DS4_EVAL_FAILED", error[0] != '\0' ? error : "ds4 could not evaluate a token");
            break;
        }
    }
    work->generation_milliseconds = now_milliseconds() - prompt_done;
}

static void complete_generation(napi_env env, napi_status status, void *data) {
    generation_work *work = data;
    if (work->on_token != NULL) napi_release_threadsafe_function(work->on_token, napi_tsfn_release);
    if (work->on_progress != NULL) napi_release_threadsafe_function(work->on_progress, napi_tsfn_release);

    if (status != napi_ok) {
        napi_reject_deferred(env, work->deferred, make_coded_error(env, "DS4_ADDON_INTERNAL", "the generation work was cancelled"));
    } else if (work->error_code[0] != '\0') {
        napi_reject_deferred(env, work->deferred, make_coded_error(env, work->error_code, work->error_message));
    } else {
        napi_value outcome;
        napi_create_object(env, &outcome);
        set_named_string(env, outcome, "finishReason", work->finish_reason);
        set_named_number(env, outcome, "promptTokens", work->prompt.len);
        set_named_number(env, outcome, "generatedTokens", work->generated_tokens);
        set_named_number(env, outcome, "stopToken", work->stop_token);
        set_named_number(env, outcome, "promptMilliseconds", work->prompt_milliseconds);
        set_named_number(env, outcome, "generationMilliseconds", work->generation_milliseconds);
        set_named_number(env, outcome, "contextPosition", ds4_session_pos(work->session->session));
        napi_resolve_deferred(env, work->deferred, outcome);
    }

    napi_delete_async_work(env, work->work);
    ds4_tokens_free(&work->prompt);
    free(work);
}

static napi_value generate(napi_env env, napi_callback_info info) {
    size_t argc = 5;
    napi_value argv[5];
    NAPI_CALL(env, napi_get_cb_info(env, info, &argc, argv, NULL, NULL));
    napi_valuetype type;
    if (argc < 3 || napi_typeof(env, argv[2], &type) != napi_ok || type != napi_object) {
        return throw_coded_error(env, "DS4_ADDON_ARGUMENT",
                                 "generate takes a session, prompt tokens, options, onToken and onProgress");
    }
    session_handle *session = unwrap_session(env, argv[0]);
    if (session == NULL) return NULL;

    generation_work *work = calloc(1, sizeof(*work));
    if (work == NULL) return throw_coded_error(env, "DS4_ADDON_INTERNAL", "out of memory");
    work->session = session;
    work->stop_token = -1;
    work->finish_reason = "length";

    if (!int32_array_to_tokens(env, argv[1], &work->prompt) || work->prompt.len <= 0) {
        ds4_tokens_free(&work->prompt);
        free(work);
        return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "prompt tokens must be a non-empty Int32Array");
    }

    const int context_size = ds4_session_ctx(session->session);
    work->max_new_tokens = read_optional_int(env, argv[2], "maxNewTokens", 1);
    work->temperature = read_optional_float(env, argv[2], "temperature", DS4_DEFAULT_TEMPERATURE);
    work->top_k = read_optional_int(env, argv[2], "topK", 0);
    work->top_p = read_optional_float(env, argv[2], "topP", DS4_DEFAULT_TOP_P);
    work->min_p = read_optional_float(env, argv[2], "minP", DS4_DEFAULT_MIN_P);
    work->presence_penalty = read_optional_float(env, argv[2], "presencePenalty", 0.0f);
    double seed;
    if (read_optional_double(env, argv[2], "seed", &seed) && seed > 0) {
        work->seed = (uint64_t)seed;
    } else {
        work->seed = (uint64_t)now_milliseconds() * 6364136223846793005ULL + 1442695040888963407ULL;
    }
    if (!read_think_mode(env, argv[2], context_size, &work->think_mode)) {
        ds4_tokens_free(&work->prompt);
        free(work);
        return throw_coded_error(env, "DS4_ADDON_ARGUMENT", THINK_MODE_EXPECTATION);
    }
    if (work->max_new_tokens <= 0) {
        ds4_tokens_free(&work->prompt);
        free(work);
        return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "maxNewTokens must be above 0");
    }

    napi_value resource_name;
    NAPI_CALL(env, napi_create_string_utf8(env, "ds4-node:generate", NAPI_AUTO_LENGTH, &resource_name));
    if (argc > 3 && napi_typeof(env, argv[3], &type) == napi_ok && type == napi_function) {
        NAPI_CALL(env, napi_create_threadsafe_function(env, argv[3], NULL, resource_name, 0, 1, NULL, NULL, NULL,
                                                       call_on_token, &work->on_token));
    }
    if (argc > 4 && napi_typeof(env, argv[4], &type) == napi_ok && type == napi_function) {
        NAPI_CALL(env, napi_create_threadsafe_function(env, argv[4], NULL, resource_name, 0, 1, NULL, NULL, NULL,
                                                       call_on_progress, &work->on_progress));
    }

    napi_value promise;
    NAPI_CALL(env, napi_create_promise(env, &work->deferred, &promise));
    NAPI_CALL(env, napi_create_async_work(env, NULL, resource_name, execute_generation, complete_generation, work, &work->work));
    NAPI_CALL(env, napi_queue_async_work(env, work->work));
    return promise;
}

static napi_value cancel_generation(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value argv[1];
    NAPI_CALL(env, napi_get_cb_info(env, info, &argc, argv, NULL, NULL));
    if (argc < 1) return throw_coded_error(env, "DS4_ADDON_ARGUMENT", "cancelGeneration takes a session");
    session_handle *handle = unwrap_external(env, argv[0], "a session handle was expected");
    if (handle == NULL) return NULL;
    handle->cancel_requested = 1;
    return NULL;
}

/* ---------------------------------------------------------------------------------------------
 * Module
 * ------------------------------------------------------------------------------------------ */

static napi_value module_init(napi_env env, napi_value exports) {
    const struct {
        const char *name;
        napi_callback callback;
    } functions[] = {
        {"openEngine", open_engine},
        {"closeEngine", close_engine},
        {"describeEngine", describe_engine},
        {"estimateContextMemory", estimate_context_memory},
        {"defaultSampling", default_sampling},
        {"tokenizeText", tokenize_text},
        {"renderChat", render_chat},
        {"tokenText", token_text},
        {"isStopToken", is_stop_token},
        {"isThinkingControlToken", is_thinking_control_token},
        {"createSession", create_session},
        {"freeSession", free_session},
        {"sessionPosition", session_position},
        {"generate", generate},
        {"cancelGeneration", cancel_generation},
    };
    for (size_t i = 0; i < sizeof(functions) / sizeof(functions[0]); i++) {
        napi_value function;
        NAPI_CALL(env, napi_create_function(env, functions[i].name, NAPI_AUTO_LENGTH, functions[i].callback, NULL, &function));
        NAPI_CALL(env, napi_set_named_property(env, exports, functions[i].name, function));
    }
    set_named_string(env, exports, "backend", compiled_backend_name());
    return exports;
}

NAPI_MODULE(ds4_addon, module_init)
