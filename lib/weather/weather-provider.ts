import type { WeatherCondition, WeatherSnapshot } from '@/features/intelligence/types';
import type { TempUnit } from '@/features/profiles/types';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface WeatherProvider {
  readonly providerName: string;
  getCurrentWeather(coords: Coordinates): Promise<WeatherSnapshot | null>;
}

const MANUAL_WEATHER_DEFAULTS: Record<
  WeatherCondition,
  { tempC: number; description: string; suggestedSeason: string }
> = {
  cold: { tempC: 8, description: 'Cold & Crisp', suggestedSeason: 'Winter' },
  cool: { tempC: 16, description: 'Cool Breeze', suggestedSeason: 'Autumn' },
  mild: { tempC: 23, description: 'Mild & Pleasant', suggestedSeason: 'Spring' },
  warm: { tempC: 29, description: 'Warm & Sunny', suggestedSeason: 'Summer' },
  hot: { tempC: 36, description: 'Hot Weather', suggestedSeason: 'Summer' },
  rainy: { tempC: 20, description: 'Rainy / Wet', suggestedSeason: 'Monsoon' },
};

export const WEATHER_CONDITION_OPTIONS: {
  value: WeatherCondition;
  label: string;
  suggestedSeason: string;
}[] = [
  { value: 'cold', label: 'Cold', suggestedSeason: 'Winter' },
  { value: 'cool', label: 'Cool', suggestedSeason: 'Autumn' },
  { value: 'mild', label: 'Mild', suggestedSeason: 'Spring' },
  { value: 'warm', label: 'Warm', suggestedSeason: 'Summer' },
  { value: 'hot', label: 'Hot', suggestedSeason: 'Summer' },
  { value: 'rainy', label: 'Rainy', suggestedSeason: 'Monsoon' },
];

export function celsiusToFahrenheit(tempC: number): number {
  return Math.round((tempC * 9) / 5 + 32);
}

export function formatWeatherTemp(snapshot: WeatherSnapshot, unit: TempUnit): string {
  return unit === 'F' ? `${snapshot.tempF}°F` : `${Math.round(snapshot.tempC)}°C`;
}

export function createManualWeatherSnapshot(
  condition: WeatherCondition,
  locationLabel = 'Manual selection',
): WeatherSnapshot {
  const preset = MANUAL_WEATHER_DEFAULTS[condition];
  return {
    tempC: preset.tempC,
    tempF: celsiusToFahrenheit(preset.tempC),
    condition,
    description: preset.description,
    suggestedSeason: preset.suggestedSeason,
    locationLabel,
    source: 'manual',
    fetchedAt: new Date().toISOString(),
  };
}
