import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  type Type,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/presentation/jwt-auth.guard.js';
import { CreateContentUseCase } from '../application/create-content.use-case.js';
import { DeleteContentUseCase } from '../application/delete-content.use-case.js';
import { GetContentUseCase } from '../application/get-content.use-case.js';
import { ListContentUseCase } from '../application/list-content.use-case.js';
import { UpdateContentUseCase } from '../application/update-content.use-case.js';
import type {
  CreateInput,
  Entity,
  Resource,
  UpdateInput,
} from '../domain/content.types.js';
import type { ContentRoute, IdParams } from './content-routes.js';

function pascal(resource: string): string {
  return resource.charAt(0).toUpperCase() + resource.slice(1);
}

/**
 * Builds the thin CRUD controller for `/v1/admin/{resource}`. Each route decodes the request
 * with the resource's shared zod schema, calls one use case, and returns the contract entity.
 */
export function createContentController<R extends Resource>(
  route: ContentRoute<R>,
): Type<unknown> {
  const { resource } = route;

  @Controller(`admin/${resource}`)
  @UseGuards(JwtAuthGuard)
  class ContentController {
    constructor(
      @Inject(ListContentUseCase)
      private readonly listContent: ListContentUseCase,
      @Inject(GetContentUseCase) private readonly getContent: GetContentUseCase,
      @Inject(CreateContentUseCase)
      private readonly createContent: CreateContentUseCase,
      @Inject(UpdateContentUseCase)
      private readonly updateContent: UpdateContentUseCase,
      @Inject(DeleteContentUseCase)
      private readonly deleteContent: DeleteContentUseCase,
    ) {}

    @Get()
    list(): Promise<Entity<R>[]> {
      return this.listContent.execute(resource);
    }

    @Get(':id')
    get(@Param({ schema: route.params }) params: IdParams): Promise<Entity<R>> {
      return this.getContent.execute(resource, params.id);
    }

    @Post()
    create(
      @Body({ schema: route.create }) body: CreateInput<R>,
    ): Promise<Entity<R>> {
      return this.createContent.execute(resource, body);
    }

    @Put(':id')
    update(
      @Param({ schema: route.params }) params: IdParams,
      @Body({ schema: route.update }) body: UpdateInput<R>,
    ): Promise<Entity<R>> {
      return this.updateContent.execute(resource, params.id, body);
    }

    @Delete(':id')
    @HttpCode(204)
    async remove(
      @Param({ schema: route.params }) params: IdParams,
    ): Promise<void> {
      await this.deleteContent.execute(resource, params.id);
    }
  }

  Object.defineProperty(ContentController, 'name', {
    value: `Admin${pascal(resource)}Controller`,
  });
  return ContentController;
}
