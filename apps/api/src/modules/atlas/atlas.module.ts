import { Module } from '@nestjs/common';
import { AtlasCache } from './application/atlas-cache.port.js';
import { AtlasReader } from './application/atlas-reader.port.js';
import { GetAtlasUseCase } from './application/get-atlas.use-case.js';
import { InMemoryAtlasCache } from './infrastructure/in-memory-atlas.cache.js';
import { PrismaAtlasReader } from './infrastructure/prisma-atlas.reader.js';
import { AtlasController } from './presentation/atlas.controller.js';

@Module({
  controllers: [AtlasController],
  providers: [
    GetAtlasUseCase,
    { provide: AtlasReader, useClass: PrismaAtlasReader },
    {
      provide: AtlasCache,
      useFactory: (): AtlasCache => new InMemoryAtlasCache(),
    },
  ],
  exports: [AtlasCache],
})
export class AtlasModule {}
