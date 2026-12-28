#include "jevet_core.h"
#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static void print_last_error(const char* ctx) {
    uint8_t buf[512];
    int64_t n = jevet_last_error(buf, sizeof(buf) - 1);
    if (n < 0) n = 0;
    buf[n] = '\0';
    printf("  [last_error @ %s]: %s\n", ctx, (const char*)buf);
}

static void assert_contains(const char* haystack, const char* needle, const char* label) {
    if (!strstr(haystack, needle)) {
        fprintf(stderr, "FAIL [%s]: expected '%s' in '%s'\n", label, needle, haystack);
        exit(1);
    }
}

int main(int argc, char** argv) {
    if (argc < 4) {
        fprintf(stderr, "Usage: %s <libonnxruntime.so> <model_dir_with_silueta> <sample.jpg>\n", argv[0]);
        return 2;
    }
    const char* lib_ort = argv[1];
    const char* model_dir = argv[2];
    const char* sample_jpg = argv[3];

    char silueta_path[1024];
    snprintf(silueta_path, sizeof(silueta_path), "%s/silueta.onnx", model_dir);

    blood_thread_enter();

    uint8_t out[8192];
    int64_t n = 0;

    // 1. Version & small buffer check
    n = jevet_version(out, sizeof(out) - 1);
    assert(n > 0);
    out[n] = '\0';
    printf("[PASS] 1a. jevet_version -> %s\n", (const char*)out);
    assert(strcmp((const char*)out, "0.1.0") == 0);

    uint8_t tiny[2];
    n = jevet_version(tiny, sizeof(tiny));
    assert(n == -6); // ERR_BUFFER_TOO_SMALL
    print_last_error("tiny_buf");
    printf("[PASS] 1b. small output buffer returns -6 (ERR_BUFFER_TOO_SMALL)\n");

    // 2. Probe image file (valid + missing)
    n = jevet_probe_image_file((const uint8_t*)sample_jpg, strlen(sample_jpg), out, sizeof(out) - 1);
    assert(n > 0);
    out[n] = '\0';
    printf("[PASS] 2a. jevet_probe_image_file -> %s\n", (const char*)out);
    assert_contains((const char*)out, "\"format\":\"jpeg\"", "probe_format");
    int orig_w = 0, orig_h = 0;
    const char* wp = strstr((const char*)out, "\"width\":");
    const char* hp = strstr((const char*)out, "\"height\":");
    assert(wp != NULL && hp != NULL);
    orig_w = atoi(wp + 8);
    orig_h = atoi(hp + 9);
    assert(orig_w > 0 && orig_h > 0);

    const char* missing = "/tmp/does_not_exist_jevet_xyz.jpg";
    n = jevet_probe_image_file((const uint8_t*)missing, strlen(missing), out, sizeof(out) - 1);
    assert(n == -4); // ERR_IO
    print_last_error("missing_probe");
    printf("[PASS] 2b. missing file returns -4 (ERR_IO)\n");

    // 3. Compress / transcode (WebP contain, PNG cover, ICO, invalid JSON)
    const char* out_webp = "/tmp/jevet_cabi_test.webp";
    const char* opt_webp = "{\"width\":400,\"height\":400,\"fit\":\"contain\",\"format\":\"webp\"}";
    n = jevet_compress_file(
        (const uint8_t*)sample_jpg, strlen(sample_jpg),
        (const uint8_t*)out_webp, strlen(out_webp),
        (const uint8_t*)opt_webp, strlen(opt_webp),
        out, sizeof(out) - 1
    );
    assert(n > 0);
    out[n] = '\0';
    printf("[PASS] 3a. compress JPEG->WebP contain -> %s\n", (const char*)out);
    assert_contains((const char*)out, "\"format\":\"webp\"", "webp_fmt");
    const char* owp = strstr((const char*)out, "\"out_w\":");
    const char* ohp = strstr((const char*)out, "\"out_h\":");
    assert(owp != NULL && ohp != NULL);
    int out_w = atoi(owp + 8);
    int out_h = atoi(ohp + 8);
    assert(out_w > 0 && out_w <= 400 && out_h > 0 && out_h <= 400);

    const char* out_png = "/tmp/jevet_cabi_test_cover.png";
    const char* opt_png = "{\"width\":200,\"height\":200,\"fit\":\"cover\",\"format\":\"png\"}";
    n = jevet_compress_file(
        (const uint8_t*)sample_jpg, strlen(sample_jpg),
        (const uint8_t*)out_png, strlen(out_png),
        (const uint8_t*)opt_png, strlen(opt_png),
        out, sizeof(out) - 1
    );
    assert(n > 0);
    out[n] = '\0';
    printf("[PASS] 3b. compress JPEG->PNG cover -> %s\n", (const char*)out);
    assert_contains((const char*)out, "\"out_w\":200", "png_w");
    assert_contains((const char*)out, "\"out_h\":200", "png_h");

    const char* out_ico = "/tmp/jevet_cabi_test.ico";
    const char* opt_ico = "{\"format\":\"ico\"}";
    n = jevet_compress_file(
        (const uint8_t*)sample_jpg, strlen(sample_jpg),
        (const uint8_t*)out_ico, strlen(out_ico),
        (const uint8_t*)opt_ico, strlen(opt_ico),
        out, sizeof(out) - 1
    );
    assert(n > 0);
    out[n] = '\0';
    printf("[PASS] 3c. compress JPEG->ICO -> %s\n", (const char*)out);
    assert_contains((const char*)out, "\"format\":\"ico\"", "ico_fmt");

    const char* bad_json = "{not valid json";
    n = jevet_compress_file(
        (const uint8_t*)sample_jpg, strlen(sample_jpg),
        (const uint8_t*)out_png, strlen(out_png),
        (const uint8_t*)bad_json, strlen(bad_json),
        out, sizeof(out) - 1
    );
    assert(n == -2); // ERR_INVALID_JSON
    print_last_error("bad_json");
    printf("[PASS] 3d. invalid JSON returns -2 (ERR_INVALID_JSON)\n");

    // 4. MD5 verification & model directory scan
    const char* silueta_md5 = "55e59e0d8062d2f5d013f4725ee84782";
    int32_t md5_ok = jevet_verify_md5(
        (const uint8_t*)silueta_path, strlen(silueta_path),
        (const uint8_t*)silueta_md5, strlen(silueta_md5)
    );
    assert(md5_ok == 1);
    const char* wrong_md5 = "00000000000000000000000000000000";
    int32_t md5_bad = jevet_verify_md5(
        (const uint8_t*)silueta_path, strlen(silueta_path),
        (const uint8_t*)wrong_md5, strlen(wrong_md5)
    );
    assert(md5_bad == 0);
    printf("[PASS] 4a. jevet_verify_md5 verified 43MB silueta.onnx (match=1, mismatch=0)\n");

    n = jevet_models_scan((const uint8_t*)model_dir, strlen(model_dir), out, sizeof(out) - 1);
    assert(n > 0);
    out[n] = '\0';
    assert_contains((const char*)out, "\"filename\":\"silueta.onnx\"", "scan_silueta");
    assert_contains((const char*)out, "\"downloaded\":true", "scan_downloaded");
    printf("[PASS] 4b. jevet_models_scan returned %lld bytes with silueta.onnx downloaded=true\n", (long long)n);

    // 5. Uninitialized ORT guard
    const char* out_rmbg_png = "/tmp/jevet_cabi_cutout.png";
    n = jevet_remove_bg_file(
        (const uint8_t*)silueta_path, strlen(silueta_path),
        (const uint8_t*)sample_jpg, strlen(sample_jpg),
        (const uint8_t*)out_rmbg_png, strlen(out_rmbg_png),
        (const uint8_t*)"{}", 2,
        out, sizeof(out) - 1
    );
    assert(n == -10); // ERR_ORT_NOT_INIT
    print_last_error("ort_not_init");
    printf("[PASS] 5. remove_bg before ort_init returns -10 (ERR_ORT_NOT_INIT)\n");

    // 6. Bad ORT library path fails cleanly, then real ORT loads
    const char* bad_lib = "/tmp/libonnxruntime_nonexistent.so";
    int32_t rc = jevet_ort_init((const uint8_t*)bad_lib, strlen(bad_lib));
    assert(rc == -11); // ERR_ORT_LOAD
    print_last_error("bad_ort_lib");

    rc = jevet_ort_init((const uint8_t*)lib_ort, strlen(lib_ort));
    assert(rc == 0);
    printf("[PASS] 6. jevet_ort_init loaded %s cleanly\n", lib_ort);

    // 7. Session warmup & 3-slot LRU cache eviction test
    assert(jevet_ort_cached_sessions() == 0);
    assert(jevet_ort_session_warmup((const uint8_t*)silueta_path, strlen(silueta_path), 4, 0) == 0);
    assert(jevet_ort_cached_sessions() == 1);
    // Cache hit with identical parameters
    assert(jevet_ort_session_warmup((const uint8_t*)silueta_path, strlen(silueta_path), 4, 0) == 0);
    assert(jevet_ort_cached_sessions() == 1);
    // GPU request gracefully falls back to CPU on headless Linux
    assert(jevet_ort_session_warmup((const uint8_t*)silueta_path, strlen(silueta_path), 4, 1) == 0);
    assert(jevet_ort_cached_sessions() == 2);
    // Fill 3rd and 4th distinct entries -> LRU cap stays at 3
    assert(jevet_ort_session_warmup((const uint8_t*)silueta_path, strlen(silueta_path), 2, 0) == 0);
    assert(jevet_ort_cached_sessions() == 3);
    assert(jevet_ort_session_warmup((const uint8_t*)silueta_path, strlen(silueta_path), 1, 0) == 0);
    assert(jevet_ort_cached_sessions() == 3);
    printf("[PASS] 7. LRU session cache hit, GPU->CPU fallback, and 3-slot eviction cap verified\n");

    // 8a. Real silueta.onnx background removal -> transparent RGBA PNG
    n = jevet_remove_bg_file(
        (const uint8_t*)silueta_path, strlen(silueta_path),
        (const uint8_t*)sample_jpg, strlen(sample_jpg),
        (const uint8_t*)out_rmbg_png, strlen(out_rmbg_png),
        (const uint8_t*)"{}", 2,
        out, sizeof(out) - 1
    );
    assert(n > 0);
    out[n] = '\0';
    printf("[PASS] 8a. remove_bg transparent PNG -> %s\n", (const char*)out);
    char expected_dim[64];
    snprintf(expected_dim, sizeof(expected_dim), "\"orig_w\":%d", orig_w);
    assert_contains((const char*)out, expected_dim, "rmbg_w");
    snprintf(expected_dim, sizeof(expected_dim), "\"orig_h\":%d", orig_h);
    assert_contains((const char*)out, expected_dim, "rmbg_h");
    assert_contains((const char*)out, "\"output_format\":\"png\"", "rmbg_fmt");
    assert_contains((const char*)out, "\"active_ep\":\"cpu\"", "rmbg_ep");

    // Probe output PNG to confirm alpha channel preserved
    n = jevet_probe_image_file((const uint8_t*)out_rmbg_png, strlen(out_rmbg_png), out, sizeof(out) - 1);
    assert(n > 0);
    out[n] = '\0';
    assert_contains((const char*)out, "\"has_alpha\":true", "rmbg_png_alpha");

    // 8b. Solid white background JPEG + hard threshold
    const char* out_rmbg_jpg = "/tmp/jevet_cabi_cutout_white.jpg";
    const char* opt_white = "{\"output_format\":\"jpeg\",\"quality\":90,\"bg_hex\":\"#ffffff\",\"alpha_threshold\":128,\"threads\":4}";
    n = jevet_remove_bg_file(
        (const uint8_t*)silueta_path, strlen(silueta_path),
        (const uint8_t*)sample_jpg, strlen(sample_jpg),
        (const uint8_t*)out_rmbg_jpg, strlen(out_rmbg_jpg),
        (const uint8_t*)opt_white, strlen(opt_white),
        out, sizeof(out) - 1
    );
    assert(n > 0);
    out[n] = '\0';
    printf("[PASS] 8b. remove_bg white-bg JPEG -> %s\n", (const char*)out);
    assert_contains((const char*)out, "\"output_format\":\"jpeg\"", "rmbg_jpg_fmt");

    // 8c. Transparent WebP cutout
    const char* out_rmbg_webp = "/tmp/jevet_cabi_cutout.webp";
    const char* opt_rmbg_webp = "{\"output_format\":\"webp\",\"threads\":4}";
    n = jevet_remove_bg_file(
        (const uint8_t*)silueta_path, strlen(silueta_path),
        (const uint8_t*)sample_jpg, strlen(sample_jpg),
        (const uint8_t*)out_rmbg_webp, strlen(out_rmbg_webp),
        (const uint8_t*)opt_rmbg_webp, strlen(opt_rmbg_webp),
        out, sizeof(out) - 1
    );
    assert(n > 0);
    out[n] = '\0';
    printf("[PASS] 8c. remove_bg transparent WebP -> %s\n", (const char*)out);
    assert_contains((const char*)out, "\"output_format\":\"webp\"", "rmbg_webp_fmt");

    // 9. Clear session cache and verify zero traps
    assert(jevet_ort_clear_cache() == 0);
    assert(jevet_ort_cached_sessions() == 0);
    assert(blood_last_trap_code() == 0);
    printf("[PASS] 9. jevet_ort_clear_cache -> cached=0, blood_last_trap_code=0\n");

    blood_thread_leave();
    printf("\nALL C-ABI INTEGRATION TESTS PASSED!\n");
    return 0;
}
