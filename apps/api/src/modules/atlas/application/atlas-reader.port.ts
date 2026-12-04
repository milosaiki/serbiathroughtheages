import type { Atlas } from '@srb/contracts';

/** PORT: reads every content table, in the contract's order, as one consistent aggregate. */
export abstract class AtlasReader {
  abstract read(): Promise<Atlas>;
}
