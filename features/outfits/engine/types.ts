import type { LearnedStyleProfile, WeatherCondition } from '@/features/intelligence/types';
import type { WardrobeItem } from '@/features/wardrobe/types';
import type {
  FormalityOption,
  MoodOption,
  OutfitSlot,
  PriorityOption,
} from '@/features/outfits/types';

export interface StylingPreferences {
  occasion?: string;
  mood?: MoodOption | string;
  preferredColors?: string[];
  priority?: PriorityOption;
  formality?: FormalityOption;
  mustWearItemId?: string;
  avoidColors?: string[];
  avoidItemIds?: string[];
  season?: string;
  weatherCondition?: WeatherCondition | null;
  shuffleSeed?: number;
}

export interface WearHistoryEntry {
  itemIds: string[];
  wornDate: string; // ISO date YYYY-MM-DD
}

export interface RecommendedSlot {
  slot: OutfitSlot;
  item: WardrobeItem;
}

export interface OutfitScoreBreakdown {
  colorScore: number;
  pairingScore: number;
  occasionScore: number;
  seasonScore: number;
  styleScore: number;
  weatherScore: number;
  learnedScore: number;
  recencyPenalty: number;
  total: number;
}

export interface OutfitRecommendation {
  id: string;
  title: string;
  styleTag: string;
  score: number;
  slots: RecommendedSlot[];
  reasons: string[];
  scoreBreakdown: OutfitScoreBreakdown;
}

export interface RecommendationResult {
  recommendations: OutfitRecommendation[];
  missingHints: string[];
  excludedSummary: {
    archived: number;
    laundry: number;
    avoided: number;
  };
}

export interface RecommendInput {
  items: WardrobeItem[];
  preferences: StylingPreferences;
  wearHistory?: WearHistoryEntry[];
  learnedPreferences?: LearnedStyleProfile | null;
  referenceDate?: Date;
  limit?: number;
}

export interface OutfitRecommender {
  readonly engineName: string;
  recommend(input: RecommendInput): RecommendationResult;
}
