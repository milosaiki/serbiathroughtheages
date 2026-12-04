// Per-host concurrency limit shared by the outbound HTTP clients (Wikimedia and arbitrary web pages).

export class HostLimiter {
  private active = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(private readonly limit: number) {}

  /** A finished task hands its slot straight to the next waiter, so the limit holds without races. */
  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.limit) {
      await new Promise<void>((resolve) => this.waiting.push(resolve));
    } else {
      this.active += 1;
    }
    try {
      return await task();
    } finally {
      const next = this.waiting.shift();
      if (next) {
        next();
      } else {
        this.active -= 1;
      }
    }
  }
}

/** One limiter per host, created on first use. */
export class HostLimiters {
  private readonly limiters = new Map<string, HostLimiter>();

  constructor(private readonly perHost: number) {}

  for(host: string): HostLimiter {
    let limiter = this.limiters.get(host);
    if (!limiter) {
      limiter = new HostLimiter(this.perHost);
      this.limiters.set(host, limiter);
    }
    return limiter;
  }
}
