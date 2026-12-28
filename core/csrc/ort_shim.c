#include "onnxruntime_c_api.h"
#include <stdint.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
typedef HMODULE jort_lib_t;
static CRITICAL_SECTION g_lock;
static int g_lock_init = 0;
static __declspec(thread) char g_tls_err[1024] = {0};
static void lock_ensure(void) {
    if (!g_lock_init) {
        InitializeCriticalSection(&g_lock);
        g_lock_init = 1;
    }
}
static void lock_acquire(void) { lock_ensure(); EnterCriticalSection(&g_lock); }
static void lock_release(void) { LeaveCriticalSection(&g_lock); }
static jort_lib_t lib_open(const char* p) {
    wchar_t wp[1024];
    if (MultiByteToWideChar(CP_UTF8, 0, p, -1, wp, 1024) > 0) {
        return LoadLibraryW(wp);
    }
    return LoadLibraryA(p);
}
static void* lib_sym(jort_lib_t h, const char* s) { return (void*)GetProcAddress(h, s); }
static const char* lib_err(void) { return "LoadLibrary failed"; }
#else
#include <dlfcn.h>
#include <pthread.h>
#include <sys/stat.h>
typedef void* jort_lib_t;
static pthread_mutex_t g_lock = PTHREAD_MUTEX_INITIALIZER;
static _Thread_local char g_tls_err[1024] = {0};
static void lock_acquire(void) { pthread_mutex_lock(&g_lock); }
static void lock_release(void) { pthread_mutex_unlock(&g_lock); }
static jort_lib_t lib_open(const char* p) { return dlopen(p, RTLD_NOW | RTLD_LOCAL); }
static void* lib_sym(jort_lib_t h, const char* s) { return dlsym(h, s); }
static const char* lib_err(void) {
    const char* e = dlerror();
    return e ? e : "dlopen failed";
}
#endif

#define JORT_MAX_CACHE 3
#define JORT_EP_CPU      0
#define JORT_EP_COREML   1
#define JORT_EP_CUDA     2
#define JORT_EP_DIRECTML 3

typedef const OrtApiBase* (*OrtGetApiBaseFn)(void);
typedef OrtStatus* (*AppendCoreMlFn)(OrtSessionOptions*, uint32_t);
typedef OrtStatus* (*AppendCudaFn)(OrtSessionOptions*, int);
typedef OrtStatus* (*AppendDmlFn)(OrtSessionOptions*, int);

typedef struct {
    int in_use;
    uint64_t lru_tick;
    char model_path[1024];
    int32_t threads;
    int32_t use_gpu;
    int32_t active_ep;
    OrtSession* session;
    char* input_name;
    char* output_name;
    int64_t input_h;
    int64_t input_w;
    int32_t input_nhwc;
} CachedSession;

static jort_lib_t g_dl = NULL;
static const OrtApi* g_ort = NULL;
static OrtEnv* g_env = NULL;
static OrtAllocator* g_alloc = NULL;
static CachedSession g_cache[JORT_MAX_CACHE];
static uint64_t g_lru_counter = 0;
static int g_shutting_down = 0;
#ifndef _WIN32
static int g_atexit_registered = 0;
#endif

void jort_set_last_error(const uint8_t* msg, size_t len) {
    if (!msg || len == 0) {
        g_tls_err[0] = '\0';
        return;
    }
    size_t n = len < (sizeof(g_tls_err) - 1) ? len : (sizeof(g_tls_err) - 1);
    memcpy(g_tls_err, msg, n);
    g_tls_err[n] = '\0';
}

static void set_err_cstr(const char* msg) {
    if (!msg) msg = "unknown error";
    snprintf(g_tls_err, sizeof(g_tls_err), "%s", msg);
}

int64_t jort_get_last_error(uint8_t* out_buf, size_t out_cap) {
    size_t len = strlen(g_tls_err);
    if (!out_buf || out_cap == 0) {
        return (int64_t)len;
    }
    size_t n = len < out_cap ? len : out_cap;
    if (n > 0) {
        memcpy(out_buf, g_tls_err, n);
    }
    return (int64_t)n;
}

static int check_status(OrtStatus* st) {
    if (st != NULL) {
        const char* msg = g_ort->GetErrorMessage(st);
        set_err_cstr(msg);
        g_ort->ReleaseStatus(st);
        return -1;
    }
    return 0;
}

static void release_cached_slot(CachedSession* slot) {
    if (!slot || !slot->in_use) return;
    if (slot->input_name && g_alloc) g_alloc->Free(g_alloc, slot->input_name);
    if (slot->output_name && g_alloc) g_alloc->Free(g_alloc, slot->output_name);
    if (slot->session && g_ort) g_ort->ReleaseSession(slot->session);
    memset(slot, 0, sizeof(*slot));
}

static void jort_shutdown_locked(void) {
    if (g_shutting_down) {
        return;
    }
    g_shutting_down = 1;
    for (int i = 0; i < JORT_MAX_CACHE; i++) {
        release_cached_slot(&g_cache[i]);
    }
    if (g_env && g_ort) {
        g_ort->ReleaseEnv(g_env);
    }
    g_env = NULL;
    g_alloc = NULL;
    g_ort = NULL;
    /*
     * Intentionally keep g_dl mapped during process exit: releasing cached
     * OrtSession instances and OrtEnv before libonnxruntime's C++ static
     * destructors run prevents the __cxa_finalize_ranges mutex-destruction
     * SIGABRT on macOS/Linux, while avoiding unsafe dlclose() during atexit.
     */
}

int32_t jort_shutdown(void) {
    lock_acquire();
    jort_shutdown_locked();
    lock_release();
    return 0;
}

#ifndef _WIN32
static void jort_atexit_cleanup(void) {
    lock_acquire();
    jort_shutdown_locked();
    lock_release();
}

__attribute__((destructor))
static void jort_dso_destructor(void) {
    jort_atexit_cleanup();
}
#endif

int32_t jort_init(const char* lib_path) {
    lock_acquire();
    if (g_shutting_down) {
        set_err_cstr("ONNX Runtime is shutting down");
        lock_release();
        return -6;
    }
    if (g_ort != NULL && g_env != NULL && g_alloc != NULL) {
        lock_release();
        return 0;
    }
    g_dl = lib_open(lib_path);
    if (!g_dl) {
        set_err_cstr(lib_err());
        lock_release();
        return -1;
    }
    OrtGetApiBaseFn get_base = (OrtGetApiBaseFn)lib_sym(g_dl, "OrtGetApiBase");
    if (!get_base) {
        set_err_cstr("Failed to resolve OrtGetApiBase symbol");
        lock_release();
        return -2;
    }
    g_ort = get_base()->GetApi(ORT_API_VERSION);
    if (!g_ort) {
        set_err_cstr("OrtGetApiBase()->GetApi(ORT_API_VERSION) returned NULL");
        lock_release();
        return -3;
    }
    if (check_status(g_ort->CreateEnv(ORT_LOGGING_LEVEL_WARNING, "jevet_core", &g_env)) != 0) {
        g_ort = NULL;
        lock_release();
        return -4;
    }
    if (check_status(g_ort->GetAllocatorWithDefaultOptions(&g_alloc)) != 0) {
        g_ort->ReleaseEnv(g_env);
        g_env = NULL;
        g_ort = NULL;
        lock_release();
        return -5;
    }
#ifndef _WIN32
    /*
     * Register after dlopen(libonnxruntime) + CreateEnv so LIFO atexit order
     * tears down cached sessions and OrtEnv before libonnxruntime's own C++
     * static destructors run in __cxa_finalize_ranges.
     */
    if (!g_atexit_registered) {
        if (atexit(jort_atexit_cleanup) == 0) {
            g_atexit_registered = 1;
        }
    }
#endif
    lock_release();
    return 0;
}

int32_t jort_is_initialized(void) {
    lock_acquire();
    int32_t ok = (!g_shutting_down && g_ort != NULL && g_env != NULL && g_alloc != NULL) ? 1 : 0;
    lock_release();
    return ok;
}

static int32_t try_enable_hw_ep(OrtSessionOptions* opts) {
#if defined(__APPLE__)
    /*
     * Use CoreML with CPUAndGPU + MLProgram + disk cache.
     * Passing flags=0 routes large 1024x1024 segmentation graphs (RMBG 1.4 / ISNet / BRIA)
     * through ANECompilerService (Apple Neural Engine), which can stall for many minutes
     * without returning. CPUAndGPU compiles in <1s and runs at full Metal GPU speed.
     */
    if (g_ort && g_ort->SessionOptionsAppendExecutionProvider) {
        char cache_dir[1024] = {0};
        const char* home = getenv("HOME");
        if (home && home[0] != '\0') {
            char parent_cache[1024] = {0};
            snprintf(parent_cache, sizeof(parent_cache), "%s/.cache", home);
            mkdir(parent_cache, 0755);
            snprintf(cache_dir, sizeof(cache_dir), "%s/.cache/jevet-coreml-cache", home);
            mkdir(cache_dir, 0755);
        }

        const char* keys[4] = {
            "MLComputeUnits",
            "ModelFormat",
            "SpecializationStrategy",
            "ModelCacheDirectory"
        };
        const char* vals[4] = {
            "CPUAndGPU",
            "MLProgram",
            "FastPrediction",
            cache_dir
        };
        size_t num_keys = (cache_dir[0] != '\0') ? 4 : 3;
        OrtStatus* st = g_ort->SessionOptionsAppendExecutionProvider(
            opts, "CoreML", keys, vals, num_keys
        );
        if (st == NULL) return JORT_EP_COREML;
        g_ort->ReleaseStatus(st);
    }

    AppendCoreMlFn fn = (AppendCoreMlFn)lib_sym(g_dl, "OrtSessionOptionsAppendExecutionProvider_CoreML");
    if (fn) {
        /* COREML_FLAG_CREATE_MLPROGRAM (0x010) | COREML_FLAG_USE_CPU_AND_GPU (0x020) */
        OrtStatus* st = fn(opts, 0x030u);
        if (st == NULL) return JORT_EP_COREML;
        g_ort->ReleaseStatus(st);
    }
#elif defined(_WIN32)
    AppendDmlFn fn = (AppendDmlFn)lib_sym(g_dl, "OrtSessionOptionsAppendExecutionProvider_DML");
    if (fn) {
        OrtStatus* st = fn(opts, 0);
        if (st == NULL) return JORT_EP_DIRECTML;
        g_ort->ReleaseStatus(st);
    }
#else
    AppendCudaFn fn = (AppendCudaFn)lib_sym(g_dl, "OrtSessionOptionsAppendExecutionProvider_CUDA");
    if (fn) {
        OrtStatus* st = fn(opts, 0);
        if (st == NULL) return JORT_EP_CUDA;
        g_ort->ReleaseStatus(st);
    }
#endif
    return JORT_EP_CPU;
}

static int create_session_from_utf8(
    const char* model_path,
    const OrtSessionOptions* opts,
    OrtSession** out_sess
) {
#ifdef _WIN32
    wchar_t wp[1024];
    if (MultiByteToWideChar(CP_UTF8, 0, model_path, -1, wp, 1024) <= 0) {
        set_err_cstr("Failed to convert model path from UTF-8 to UTF-16");
        return -1;
    }
    return check_status(g_ort->CreateSession(g_env, wp, opts, out_sess));
#else
    return check_status(g_ort->CreateSession(g_env, model_path, opts, out_sess));
#endif
}

static CachedSession* get_or_create_session_locked(
    const char* model_path,
    int32_t threads,
    int32_t use_gpu
) {
    if (g_shutting_down) {
        set_err_cstr("ONNX Runtime is shutting down");
        return NULL;
    }
    if (!g_ort || !g_env || !g_alloc) {
        set_err_cstr("ONNX Runtime is not initialized; call jevet_ort_init first");
        return NULL;
    }

    // 1. Check LRU cache hit
    for (int i = 0; i < JORT_MAX_CACHE; i++) {
        if (g_cache[i].in_use &&
            g_cache[i].threads == threads &&
            g_cache[i].use_gpu == use_gpu &&
            strcmp(g_cache[i].model_path, model_path) == 0) {
            g_cache[i].lru_tick = ++g_lru_counter;
            return &g_cache[i];
        }
    }

    // 2. Pick free slot or evict least-recently-used slot
    int target = -1;
    uint64_t oldest = UINT64_MAX;
    for (int i = 0; i < JORT_MAX_CACHE; i++) {
        if (!g_cache[i].in_use) {
            target = i;
            break;
        }
        if (g_cache[i].lru_tick < oldest) {
            oldest = g_cache[i].lru_tick;
            target = i;
        }
    }
    if (target < 0) target = 0;

    // 3. Create OrtSession with optional HW EP and automatic CPU fallback
    OrtSessionOptions* opts = NULL;
    if (check_status(g_ort->CreateSessionOptions(&opts)) != 0) return NULL;
    if (threads > 0) {
        g_ort->SetIntraOpNumThreads(opts, threads);
    }
    g_ort->SetSessionGraphOptimizationLevel(opts, ORT_ENABLE_ALL);

    int32_t active_ep = JORT_EP_CPU;
    if (use_gpu) {
        active_ep = try_enable_hw_ep(opts);
    }

    OrtSession* sess = NULL;
    int rc = create_session_from_utf8(model_path, opts, &sess);
    g_ort->ReleaseSessionOptions(opts);

    if (rc != 0 && active_ep != JORT_EP_CPU) {
        // Retry cleanly on CPU
        OrtSessionOptions* cpu_opts = NULL;
        if (check_status(g_ort->CreateSessionOptions(&cpu_opts)) != 0) return NULL;
        if (threads > 0) {
            g_ort->SetIntraOpNumThreads(cpu_opts, threads);
        }
        g_ort->SetSessionGraphOptimizationLevel(cpu_opts, ORT_ENABLE_ALL);
        rc = create_session_from_utf8(model_path, cpu_opts, &sess);
        g_ort->ReleaseSessionOptions(cpu_opts);
        active_ep = JORT_EP_CPU;
    }
    if (rc != 0 || !sess) {
        return NULL;
    }

    char* in_name = NULL;
    char* out_name = NULL;
    if (check_status(g_ort->SessionGetInputName(sess, 0, g_alloc, &in_name)) != 0 ||
        check_status(g_ort->SessionGetOutputName(sess, 0, g_alloc, &out_name)) != 0) {
        if (in_name) g_alloc->Free(g_alloc, in_name);
        if (out_name) g_alloc->Free(g_alloc, out_name);
        g_ort->ReleaseSession(sess);
        return NULL;
    }

    int64_t in_h = 0;
    int64_t in_w = 0;
    int32_t in_nhwc = 0;
    OrtTypeInfo* ti = NULL;
    if (g_ort->SessionGetInputTypeInfo(sess, 0, &ti) == NULL && ti != NULL) {
        const OrtTensorTypeAndShapeInfo* tsi = NULL;
        if (g_ort->CastTypeInfoToTensorInfo(ti, &tsi) == NULL && tsi != NULL) {
            size_t ndims = 0;
            if (g_ort->GetDimensionsCount(tsi, &ndims) == NULL && ndims == 4) {
                int64_t dims[4] = {0};
                if (g_ort->GetDimensions(tsi, dims, 4) == NULL) {
                    if (dims[3] == 3 && dims[1] != 3) {
                        in_nhwc = 1;
                        if (dims[1] > 0) in_h = dims[1];
                        if (dims[2] > 0) in_w = dims[2];
                    } else {
                        if (dims[2] > 0) in_h = dims[2];
                        if (dims[3] > 0) in_w = dims[3];
                    }
                }
            }
        }
        g_ort->ReleaseTypeInfo(ti);
    }

    release_cached_slot(&g_cache[target]);
    CachedSession* slot = &g_cache[target];
    slot->in_use = 1;
    slot->lru_tick = ++g_lru_counter;
    snprintf(slot->model_path, sizeof(slot->model_path), "%s", model_path);
    slot->threads = threads;
    slot->use_gpu = use_gpu;
    slot->active_ep = active_ep;
    slot->session = sess;
    slot->input_name = in_name;
    slot->output_name = out_name;
    slot->input_h = in_h;
    slot->input_w = in_w;
    slot->input_nhwc = in_nhwc;
    return slot;
}

int32_t jort_session_warmup(
    const char* model_path,
    int32_t threads,
    int32_t use_gpu,
    int32_t* out_meta,
    size_t out_meta_len
) {
    lock_acquire();
    CachedSession* slot = get_or_create_session_locked(model_path, threads, use_gpu);
    if (!slot) {
        lock_release();
        return -1;
    }
    if (out_meta && out_meta_len >= 4) {
        out_meta[0] = (int32_t)slot->input_w;
        out_meta[1] = (int32_t)slot->input_h;
        out_meta[2] = slot->input_nhwc;
        out_meta[3] = slot->active_ep;
    }
    lock_release();
    return 0;
}

int32_t jort_clear_cache(void) {
    lock_acquire();
    for (int i = 0; i < JORT_MAX_CACHE; i++) {
        release_cached_slot(&g_cache[i]);
    }
    lock_release();
    return 0;
}

int32_t jort_cached_count(void) {
    lock_acquire();
    int32_t count = 0;
    for (int i = 0; i < JORT_MAX_CACHE; i++) {
        if (g_cache[i].in_use) count++;
    }
    lock_release();
    return count;
}

int64_t jort_run_image(
    const char* model_path,
    int32_t threads,
    int32_t use_gpu,
    const float* input_data, size_t input_len,
    int64_t height, int64_t width,
    int32_t is_nhwc,
    float* out_mask, size_t out_cap,
    int32_t* out_info, size_t out_info_len
) {
    lock_acquire();
    CachedSession* slot = get_or_create_session_locked(model_path, threads, use_gpu);
    if (!slot) {
        lock_release();
        return -1;
    }

    OrtMemoryInfo* mem_info = NULL;
    if (check_status(g_ort->CreateCpuMemoryInfo(OrtArenaAllocator, OrtMemTypeDefault, &mem_info)) != 0) {
        lock_release();
        return -2;
    }

    int64_t in_shape[4];
    if (is_nhwc) {
        in_shape[0] = 1; in_shape[1] = height; in_shape[2] = width; in_shape[3] = 3;
    } else {
        in_shape[0] = 1; in_shape[1] = 3; in_shape[2] = height; in_shape[3] = width;
    }

    OrtValue* in_tensor = NULL;
    int rc = check_status(g_ort->CreateTensorWithDataAsOrtValue(
        mem_info,
        (void*)input_data,
        input_len * sizeof(float),
        in_shape,
        4,
        ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT,
        &in_tensor
    ));
    g_ort->ReleaseMemoryInfo(mem_info);
    if (rc != 0) {
        lock_release();
        return -3;
    }

    const char* input_names[] = { slot->input_name };
    const char* output_names[] = { slot->output_name };
    OrtValue* out_tensor = NULL;

    rc = check_status(g_ort->Run(
        slot->session,
        NULL,
        input_names,
        (const OrtValue* const*)&in_tensor,
        1,
        output_names,
        1,
        &out_tensor
    ));
    g_ort->ReleaseValue(in_tensor);
    if (rc != 0) {
        lock_release();
        return -4;
    }

    OrtTensorTypeAndShapeInfo* type_info = NULL;
    rc = check_status(g_ort->GetTensorTypeAndShape(out_tensor, &type_info));
    if (rc != 0) {
        g_ort->ReleaseValue(out_tensor);
        lock_release();
        return -5;
    }

    size_t elem_count = 0;
    rc = check_status(g_ort->GetTensorShapeElementCount(type_info, &elem_count));
    size_t ndims = 0;
    int64_t odims[4] = {0, 0, 0, 0};
    if (rc == 0 && g_ort->GetDimensionsCount(type_info, &ndims) == NULL && ndims >= 2 && ndims <= 4) {
        g_ort->GetDimensions(type_info, odims, ndims);
    }
    g_ort->ReleaseTensorTypeAndShapeInfo(type_info);
    if (rc != 0) {
        g_ort->ReleaseValue(out_tensor);
        lock_release();
        return -6;
    }

    // Resolve output mask H, W (supports [1,1,H,W], [1,H,W], [H,W], [1,H,W,1])
    int64_t out_h = height;
    int64_t out_w = width;
    if (ndims == 4) {
        if (odims[1] == 1) { out_h = odims[2]; out_w = odims[3]; }
        else if (odims[3] == 1) { out_h = odims[1]; out_w = odims[2]; }
        else { out_h = odims[2]; out_w = odims[3]; }
    } else if (ndims == 3) {
        if (odims[0] == 1) { out_h = odims[1]; out_w = odims[2]; }
        else { out_h = odims[0]; out_w = odims[1]; }
    } else if (ndims == 2) {
        out_h = odims[0]; out_w = odims[1];
    }

    size_t copy_count = (size_t)(out_h * out_w);
    if (copy_count > elem_count) copy_count = elem_count;
    if (copy_count > out_cap) {
        set_err_cstr("Output mask buffer capacity too small");
        g_ort->ReleaseValue(out_tensor);
        lock_release();
        return -7;
    }

    float* out_data = NULL;
    rc = check_status(g_ort->GetTensorMutableData(out_tensor, (void**)&out_data));
    if (rc != 0) {
        g_ort->ReleaseValue(out_tensor);
        lock_release();
        return -8;
    }

    memcpy(out_mask, out_data, copy_count * sizeof(float));
    g_ort->ReleaseValue(out_tensor);

    if (out_info && out_info_len >= 3) {
        out_info[0] = (int32_t)out_w;
        out_info[1] = (int32_t)out_h;
        out_info[2] = slot->active_ep;
    }
    lock_release();
    return (int64_t)copy_count;
}
