type Bucket = { count: number; expiresAt: number };

export function fixedWindowLimiter(capacity: number, windowMs: number, clock = () => performance.now()) {
 const buckets = new Map<string, Bucket>();

 return (key: string, limit: number): boolean => {
  const now = clock();
  const current = buckets.get(key);
  if (current && current.expiresAt > now) {
   if (current.count >= limit) return true;
   current.count++;
   return false;
  }

  if (current) buckets.delete(key);
  if (buckets.size >= capacity) {
   // With a monotonic clock and a fixed window, insertion order is expiry order.
   const oldest = buckets.entries().next().value;
   if (!oldest || oldest[1].expiresAt > now) return true;
   buckets.delete(oldest[0]);
  }
  buckets.set(key, { count: 1, expiresAt: now + windowMs });
  return false;
 };
}
