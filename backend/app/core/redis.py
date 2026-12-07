from upstash_redis import Redis

redis = Redis(url="https://thorough-crayfish-196334.upstash.io", token="gQAAAAAAAv7uAAIgcDE3MGI2MjQzZmFkNzg0MGNhODhjZmRiMDgzOGNlZTkxYQ")

redis.set("foo", "bar")
value = redis.get("foo")