/** PORT: resolves when the database answers a trivial query, rejects otherwise. */
export abstract class DatabaseProbe {
  abstract ping(): Promise<void>;
}
