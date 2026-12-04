import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import {
  type MediaImage,
  type MediaUpdate,
  mediaUpdateSchema,
} from '@srb/contracts';
import { JwtAuthGuard } from '../../auth/presentation/jwt-auth.guard.js';
import {
  ListMediaUseCase,
  UpdateMediaUseCase,
} from '../application/media.use-cases.js';
import {
  type EntityParams,
  entityParams,
  type UuidParams,
  uuidParams,
} from './wiki-sync.params.js';

@Controller('admin/media')
@UseGuards(JwtAuthGuard)
export class MediaController {
  constructor(
    private readonly listMedia: ListMediaUseCase,
    private readonly updateMedia: UpdateMediaUseCase,
  ) {}

  @Get(':entityType/:entityId')
  list(
    @Param({ schema: entityParams }) params: EntityParams,
  ): Promise<MediaImage[]> {
    return this.listMedia.execute(params);
  }

  @Patch(':id')
  update(
    @Param({ schema: uuidParams }) params: UuidParams,
    @Body({ schema: mediaUpdateSchema }) body: MediaUpdate,
  ): Promise<MediaImage> {
    return this.updateMedia.execute(params.id, body.hidden);
  }
}
