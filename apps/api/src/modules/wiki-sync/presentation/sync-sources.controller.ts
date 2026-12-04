import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  type SyncSource,
  type SyncSourceCreate,
  syncSourceCreateSchema,
  type SyncSourceUpdate,
  syncSourceUpdateSchema,
} from '@srb/contracts';
import { JwtAuthGuard } from '../../auth/presentation/jwt-auth.guard.js';
import {
  CreateSyncSourceUseCase,
  DeleteSyncSourceUseCase,
  ListSyncSourcesUseCase,
  UpdateSyncSourceUseCase,
} from '../application/sources.use-cases.js';
import { type UuidParams, uuidParams } from './wiki-sync.params.js';

/** Global sources the full run reads, in `sort` order. */
@Controller('admin/sync/sources')
@UseGuards(JwtAuthGuard)
export class SyncSourcesController {
  constructor(
    private readonly listSources: ListSyncSourcesUseCase,
    private readonly createSource: CreateSyncSourceUseCase,
    private readonly updateSource: UpdateSyncSourceUseCase,
    private readonly deleteSource: DeleteSyncSourceUseCase,
  ) {}

  @Get()
  list(): Promise<SyncSource[]> {
    return this.listSources.execute();
  }

  /** 201 with the source; 409 source_exists for a URL already listed. */
  @Post()
  create(
    @Body({ schema: syncSourceCreateSchema }) body: SyncSourceCreate,
  ): Promise<SyncSource> {
    return this.createSource.execute(body);
  }

  @Patch(':id')
  update(
    @Param({ schema: uuidParams }) params: UuidParams,
    @Body({ schema: syncSourceUpdateSchema }) body: SyncSourceUpdate,
  ): Promise<SyncSource> {
    return this.updateSource.execute(params.id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Param({ schema: uuidParams }) params: UuidParams,
  ): Promise<void> {
    await this.deleteSource.execute(params.id);
  }
}
