import { Injectable } from '@nestjs/common';
import type { Suggestion } from '@srb/contracts';
import { suggestionNotFound } from '../domain/wiki-sync.errors.js';
import { SuggestionRepository } from './ports/repositories.port.js';

/** GET /suggestions/:id: one suggestion in any status. */
@Injectable()
export class GetSuggestionUseCase {
  constructor(private readonly suggestions: SuggestionRepository) {}

  async execute(id: string): Promise<Suggestion> {
    const suggestion = await this.suggestions.findById(id);
    if (!suggestion) {
      throw suggestionNotFound(id);
    }
    return suggestion;
  }
}
