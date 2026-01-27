export class SimpleLimiter {
  private active = 0;
  private queue: Array<() => void> = [];

  constructor(private readonly concurrency: number) {
    this.concurrency = Math.max(1, concurrency);
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.concurrency) {
      await new Promise<void>(resolve => this.queue.push(resolve));
    }

    this.active++;

    try {
      return await task();
    } finally {
      this.active--;
      const next = this.queue.shift();
      if (next) {
        next();
      }
    }
  }
}
