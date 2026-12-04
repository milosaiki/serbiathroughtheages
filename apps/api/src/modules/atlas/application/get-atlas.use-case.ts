import { Injectable } from '@nestjs/common';
import { AtlasSnapshot } from '../domain/atlas-snapshot.js';
import { AtlasCache } from './atlas-cache.port.js';
import { AtlasReader } from './atlas-reader.port.js';

@Injectable()
export class GetAtlasUseCase {
  constructor(
    private readonly cache: AtlasCache,
    private readonly reader: AtlasReader,
  ) {}

  execute(): Promise<AtlasSnapshot> {
    return this.cache.getOrLoad(async () =>
      AtlasSnapshot.of(await this.reader.read()),
    );
  }
}
