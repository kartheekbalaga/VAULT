import type { CurrencyCode, TempUnit } from '@/features/profiles/types';

export type WeightMap = Record<string, number>;

export interface CombinationPair {
  itemAId: string;
  itemBId: string;
  weight: number;
}

export type ComfortBias = 'comfort' | 'balanced' | 'appearance';

export interface LearnedStyleProfile {
  profile_id: string;
  learning_enabled: boolean;
  influence_weight: number;
  color_weights: WeightMap;
  style_weights: WeightMap;
  item_weights: WeightMap;
  accessory_weights: WeightMap;
  combination_pairs: CombinationPair[];
  comfort_bias: ComfortBias;
  last_computed_at: string | null;
}

export type WeatherCondition = 'cold' | 'cool' | 'mild' | 'warm' | 'hot' | 'rainy';

export interface WeatherSnapshot {
  tempC: number;
  tempF: number;
  condition: WeatherCondition;
  description: string;
  suggestedSeason: string;
  locationLabel: string;
  source: 'open-meteo' | 'manual';
  fetchedAt: string;
}

export interface WeatherUnitsConfig {
  tempUnit: TempUnit;
  currency: CurrencyCode;
}

export interface AnalyticsItemStat {
  itemId: string;
  name: string;
  categoryName: string;
  subcategoryName: string;
  primaryColor: string;
  wearCount: number;
  photoUrl: string | null;
}

export interface CategoryAnalyticsCount {
  categorySlug: string;
  categoryName: string;
  count: number;
  percentage: number;
}

export interface DuplicateHint {
  key: string;
  subcategoryName: string;
  color: string;
  count: number;
  itemNames: string[];
  message: string;
}

export interface CostPerWearEntry {
  itemId: string;
  name: string;
  categoryName: string;
  purchasePrice: number;
  wearCount: number;
  costPerWear: number | null;
  currency: CurrencyCode;
}

export interface WardrobeAnalyticsReport {
  totalActiveItems: number;
  totalArchivedItems: number;
  favoriteCount: number;
  totalWearsRecorded: number;
  statusCounts: {
    clean: number;
    worn: number;
    laundry: number;
  };
  categoryBreakdown: CategoryAnalyticsCount[];
  mostWorn: AnalyticsItemStat[];
  leastWorn: AnalyticsItemStat[];
  rarelyUsed: AnalyticsItemStat[];
  gaps: string[];
  duplicateHints: DuplicateHint[];
  costPerWear: CostPerWearEntry[];
}

export interface OutfitCalendarEntry {
  id: string;
  profile_id: string;
  planned_date: string; // YYYY-MM-DD
  outfit_id: string | null;
  outfit_name: string;
  item_ids: string[];
  occasion: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface RecommendationFeedbackRecord {
  id: string;
  profile_id: string;
  outfit_snapshot: Record<string, unknown>;
  item_ids: string[];
  feedback_type: 'like' | 'reject';
  reason: string | null;
  created_at: string;
}

export interface RepetitionWarning {
  severity: 'outfit' | 'item';
  source: 'history' | 'calendar';
  date: string;
  daysDifference: number;
  message: string;
  itemId?: string;
}
