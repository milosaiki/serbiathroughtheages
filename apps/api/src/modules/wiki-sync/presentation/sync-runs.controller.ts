import {
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  type AdminIdentity,
  type SyncRun,
  type SyncRunListQuery,
  syncRunListQuerySchema,
} from '@srb/contracts';
import {
  CurrentAdmin,
  JwtAuthGuard,
} from '../../auth/presentation/jwt-auth.guard.js';
import { GetRunUseCase } from '../application/get-run.use-case.js';
import { ListRunsUseCase } from '../application/list-runs.use-case.js';
import { TriggerSyncUseCase } from '../application/trigger-sync.use-case.js';
import {
  type EntityParams,
  entityParams,
  type UuidParams,
  uuidParams,
} from './wiki-sync.params.js';

/** Full runs (/sync/runs) and per-record runs (/sync/entities/:entityType/:entityId). */
@Controller('admin/sync')
@UseGuards(JwtAuthGuard)
export class SyncRunsController {
  constructor(
    private readonly trigger: TriggerSyncUseCase,
    private readonly listRuns: ListRunsUseCase,
    private readonly getRun: GetRunUseCase,
  ) {}

  /** 202 with the new run; 409 while one is running. */
  @Post('runs')
  @HttpCode(202)
  start(@CurrentAdmin() admin: AdminIdentity): Promise<SyncRun> {
    return this.trigger.execute({
      trigger: 'manual',
      triggeredBy: admin.email,
    });
  }

  /** Latest 50, newest first; `entityType` + `entityId` narrow it to that record's per-record runs. */
  @Get('runs')
  list(
    @Query({ schema: syncRunListQuerySchema }) query: SyncRunListQuery,
  ): Promise<SyncRun[]> {
    const { entityType, entityId } = query;
    return this.listRuns.execute(
      entityType !== undefined && entityId !== undefined
        ? { entityType, entityId }
        : undefined,
    );
  }

  @Get('runs/:id')
  get(@Param({ schema: uuidParams }) params: UuidParams): Promise<SyncRun> {
    return this.getRun.execute(params.id);
  }

  /** 202 with the new per-record run; 404 unknown record; 409 while any run is running. */
  @Post('entities/:entityType/:entityId')
  @HttpCode(202)
  syncEntity(
    @Param({ schema: entityParams }) params: EntityParams,
    @CurrentAdmin() admin: AdminIdentity,
  ): Promise<SyncRun> {
    return this.trigger.execute({
      trigger: 'manual',
      triggeredBy: admin.email,
      scope: { entityType: params.entityType, entityId: params.entityId },
    });
  }
}
