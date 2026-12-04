import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  type WikiLink,
  type WikiLinkSet,
  wikiLinkSetSchema,
} from '@srb/contracts';
import { JwtAuthGuard } from '../../auth/presentation/jwt-auth.guard.js';
import {
  DeleteWikiLinkUseCase,
  GetWikiLinkUseCase,
  SetWikiLinkUseCase,
} from '../application/wiki-link.use-cases.js';
import { type EntityParams, entityParams } from './wiki-sync.params.js';

@Controller('admin/wiki-links')
@UseGuards(JwtAuthGuard)
export class WikiLinksController {
  constructor(
    private readonly getLink: GetWikiLinkUseCase,
    private readonly setLink: SetWikiLinkUseCase,
    private readonly deleteLink: DeleteWikiLinkUseCase,
  ) {}

  @Get(':entityType/:entityId')
  get(
    @Param({ schema: entityParams }) params: EntityParams,
  ): Promise<WikiLink> {
    return this.getLink.execute(params);
  }

  @Put(':entityType/:entityId')
  set(
    @Param({ schema: entityParams }) params: EntityParams,
    @Body({ schema: wikiLinkSetSchema }) body: WikiLinkSet,
  ): Promise<WikiLink> {
    return this.setLink.execute(params, body.wikipediaTitle);
  }

  @Delete(':entityType/:entityId')
  @HttpCode(204)
  async remove(
    @Param({ schema: entityParams }) params: EntityParams,
  ): Promise<void> {
    await this.deleteLink.execute(params);
  }
}
