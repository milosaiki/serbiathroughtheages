import {
  Body,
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
  type Suggestion,
  type SuggestionAccept,
  suggestionAcceptSchema,
  type SuggestionDecision,
  type SuggestionListQuery,
  suggestionListQuerySchema,
  type SuggestionPage,
} from '@srb/contracts';
import {
  CurrentAdmin,
  JwtAuthGuard,
} from '../../auth/presentation/jwt-auth.guard.js';
import { AcceptSuggestionUseCase } from '../application/accept-suggestion.use-case.js';
import { GetSuggestionUseCase } from '../application/get-suggestion.use-case.js';
import { ListSuggestionsUseCase } from '../application/list-suggestions.use-case.js';
import { RejectSuggestionUseCase } from '../application/reject-suggestion.use-case.js';
import { type UuidParams, uuidParams } from './wiki-sync.params.js';

@Controller('admin/suggestions')
@UseGuards(JwtAuthGuard)
export class SuggestionsController {
  constructor(
    private readonly listSuggestions: ListSuggestionsUseCase,
    private readonly getSuggestion: GetSuggestionUseCase,
    private readonly acceptSuggestion: AcceptSuggestionUseCase,
    private readonly rejectSuggestion: RejectSuggestionUseCase,
  ) {}

  @Get()
  list(
    @Query({ schema: suggestionListQuerySchema }) query: SuggestionListQuery,
  ): Promise<SuggestionPage> {
    return this.listSuggestions.execute(query);
  }

  /** One suggestion in any status, or 404. */
  @Get(':id')
  get(@Param({ schema: uuidParams }) params: UuidParams): Promise<Suggestion> {
    return this.getSuggestion.execute(params.id);
  }

  /** The body is optional for link/field/event; express leaves it undefined when absent. */
  @Post(':id/accept')
  @HttpCode(200)
  accept(
    @Param({ schema: uuidParams }) params: UuidParams,
    @Body({ schema: suggestionAcceptSchema.optional() })
    body: SuggestionAccept | undefined,
    @CurrentAdmin() admin: AdminIdentity,
  ): Promise<SuggestionDecision> {
    return this.acceptSuggestion.execute(params.id, body?.payload, admin.email);
  }

  @Post(':id/reject')
  @HttpCode(200)
  reject(
    @Param({ schema: uuidParams }) params: UuidParams,
    @CurrentAdmin() admin: AdminIdentity,
  ): Promise<SuggestionDecision> {
    return this.rejectSuggestion.execute(params.id, admin.email);
  }
}
