#pragma once
#include <sys/time.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define REDIS_REPLY_STRING  1
#define REDIS_REPLY_ARRAY   2
#define REDIS_REPLY_INTEGER 3
#define REDIS_REPLY_NIL     4
#define REDIS_REPLY_STATUS  5
#define REDIS_REPLY_ERROR   6

typedef struct redisReply {
    int type;
    long long integer;
    size_t len;
    char* str;
    size_t elements;
    struct redisReply** element;
} redisReply;

typedef struct redisContext {
    int err;
    char errstr[128];
} redisContext;

static inline redisContext* redisConnectWithTimeout(const char*, int, const struct timeval) {
    // Local dev without Redis: return nullptr so AccountStore gracefully falls back to in-memory storage.
    return nullptr;
}
static inline void redisFree(redisContext*) {}
static inline void* redisCommand(redisContext*, const char*, ...) { return nullptr; }
static inline void freeReplyObject(void*) {}

#ifdef __cplusplus
}
#endif
