import asyncio
import statistics
import time
import httpx

BASE_URL = "http://127.0.0.1:8000"
API_KEY = "ff_dev_uuLMgkTNccyZVZtiJk3vFQV8PFuC9LAP47lzg3lskfk"  # Replace with your ff_dev_... key


async def run_pass(bypass_cache: bool, total_requests: int = 100, concurrency: int = 10):
    latencies: list[float] = []
    sem = asyncio.Semaphore(concurrency)

    async with httpx.AsyncClient(timeout=15.0) as client:
        # Warm up cache once when testing Redis
        if not bypass_cache:
            await client.post(
                f"{BASE_URL}/v1/evaluate?bypass_cache=false",
                headers={"X-API-Key": API_KEY},
                json={"user_id": "bench_warmup", "attributes": {"country": "IN"}},
            )

        async def one_req(i: int):
            async with sem:
                t0 = time.perf_counter()
                r = await client.post(
                    f"{BASE_URL}/v1/evaluate?bypass_cache={str(bypass_cache).lower()}",
                    headers={"X-API-Key": API_KEY},
                    json={"user_id": f"user_{i % 50}", "attributes": {"country": "IN"}},
                )
                r.raise_for_status()
                latencies.append((time.perf_counter() - t0) * 1000)

        wall_start = time.perf_counter()
        await asyncio.gather(*(one_req(i) for i in range(total_requests)))
        elapsed = time.perf_counter() - wall_start

    latencies.sort()
    p50 = statistics.median(latencies)
    p95 = latencies[int(0.95 * len(latencies)) - 1]
    p99 = latencies[int(0.99 * len(latencies)) - 1]
    rps = total_requests / elapsed
    return {"p50_ms": round(p50, 2), "p95_ms": round(p95, 2), "p99_ms": round(p99, 2), "rps": round(rps, 1)}


async def main():
    db_stats = await run_pass(bypass_cache=True)
    redis_stats = await run_pass(bypass_cache=False)
    print("Direct Postgres (bypass_cache=true):", db_stats)
    print("Redis Cached   (bypass_cache=false):", redis_stats)


if __name__ == "__main__":
    asyncio.run(main())