import { Injectable } from '@nestjs/common';
import type { SuggestionDecision } from '@srb/contracts';
import {
  suggestionNotFound,
  suggestionNotPending,
} from '../domain/wiki-sync.errors.js';
import { SuggestionRepository } from './ports/repositories.port.js';

/** POST /suggestions/:id/reject. The fingerprint stays, so the same proposal never comes back. */
@Injectable()
export class RejectSuggestionUseCase {
  constructor(private readonly suggestions: SuggestionRepository) {}

  async execute(id: string, admin: string): Promise<SuggestionDecision> {
    const suggestion = await this.suggestions.findById(id);
    if (!suggestion) {
      throw suggestionNotFound(id);
    }
    if (suggestion.status !== 'pending') {
      throw suggestionNotPending(suggestion.status);
    }
    const decided = await this.suggestions.decide(id, 'rejected', admin);
    if (!decided) {
      const latest = await this.suggestions.findById(id);
      throw suggestionNotPending(latest?.status ?? 'superseded');
    }
    return { suggestion: decided, entityId: decided.entityId };
  }
}
