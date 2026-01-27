export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  retries: number = 2,
  delayMs: number = 200,
  maxDelayMs: number = 1000
): Promise<T> {
  let attempt = 0;
  let currentDelay = delayMs;

  while (true) {
    try {
      return await fn();
    } catch (error) {
      attempt++;
      if (attempt > retries) {
        throw error;
      }
      await new Promise(resolve => setTimeout(resolve, Math.min(currentDelay, maxDelayMs)));
      currentDelay *= 2;
    }
  }
}
