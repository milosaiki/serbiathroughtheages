import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  type EntitySource,
  type EntitySourceCreate,
  entitySourceCreateSchema,
} from '@srb/contracts';
import { JwtAuthGuard } from '../../auth/presentation/jwt-auth.guard.js';
import {
  CreateEntitySourceUseCase,
  DeleteEntitySourceUseCase,
  ListEntitySourcesUseCase,
} from '../application/sources.use-cases.js';
import {
  type EntityItemParams,
  entityItemParams,
  type EntityParams,
  entityParams,
} from './wiki-sync.params.js';

/** Extra source URLs per record, read for text by that record's per-record sync. */
@Controller('admin/entity-sources')
@UseGuards(JwtAuthGuard)
export class EntitySourcesController {
  constructor(
    private readonly listSources: ListEntitySourcesUseCase,
    private readonly createSource: CreateEntitySourceUseCase,
    private readonly deleteSource: DeleteEntitySourceUseCase,
  ) {}

  @Get(':entityType/:entityId')
  list(
    @Param({ schema: entityParams }) params: EntityParams,
  ): Promise<EntitySource[]> {
    return this.listSources.execute(params);
  }

  /** 201 with the source; 404 unknown record, 400 source_limit, 409 source_exists. */
  @Post(':entityType/:entityId')
  create(
    @Param({ schema: entityParams }) params: EntityParams,
    @Body({ schema: entitySourceCreateSchema }) body: EntitySourceCreate,
  ): Promise<EntitySource> {
    return this.createSource.execute(params, body);
  }

  @Delete(':entityType/:entityId/:id')
  @HttpCode(204)
  async remove(
    @Param({ schema: entityItemParams }) params: EntityItemParams,
  ): Promise<void> {
    await this.deleteSource.execute(
      { entityType: params.entityType, entityId: params.entityId },
      params.id,
    );
  }
}
