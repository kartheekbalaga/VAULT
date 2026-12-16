import type { WeatherCondition, WeatherSnapshot } from '@/features/intelligence/types';
import {
  celsiusToFahrenheit,
  type Coordinates,
  type WeatherProvider,
} from '@/lib/weather/weather-provider';

const RAIN_CODES = new Set([
  51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99,
]);

export function mapTemperatureAndCodeToWeather(
  tempC: number,
  weatherCode: number,
  locationLabel = 'Current location',
): WeatherSnapshot {
  let condition: WeatherCondition;
  let description: string;
  let suggestedSeason: string;

  if (RAIN_CODES.has(weatherCode)) {
    condition = 'rainy';
    description = 'Rainy / Showers';
    suggestedSeason = 'Monsoon';
  } else if (tempC <= 12) {
    condition = 'cold';
    description = 'Cold';
    suggestedSeason = 'Winter';
  } else if (tempC <= 19) {
    condition = 'cool';
    description = 'Cool';
    suggestedSeason = 'Autumn';
  } else if (tempC <= 26) {
    condition = 'mild';
    description = 'Mild & Clear';
    suggestedSeason = 'Spring';
  } else if (tempC <= 32) {
    condition = 'warm';
    description = 'Warm';
    suggestedSeason = 'Summer';
  } else {
    condition = 'hot';
    description = 'Hot';
    suggestedSeason = 'Summer';
  }

  return {
    tempC: Math.round(tempC * 10) / 10,
    tempF: celsiusToFahrenheit(tempC),
    condition,
    description,
    suggestedSeason,
    locationLabel,
    source: 'open-meteo',
    fetchedAt: new Date().toISOString(),
  };
}

export class OpenMeteoWeatherProvider implements WeatherProvider {
  readonly providerName = 'open-meteo';

  async getCurrentWeather(coords: Coordinates): Promise<WeatherSnapshot | null> {
    if (
      !Number.isFinite(coords.latitude) ||
      !Number.isFinite(coords.longitude) ||
      Math.abs(coords.latitude) > 90 ||
      Math.abs(coords.longitude) > 180
    ) {
      return null;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    try {
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.searchParams.set('latitude', coords.latitude.toFixed(4));
      url.searchParams.set('longitude', coords.longitude.toFixed(4));
      url.searchParams.set('current', 'temperature_2m,weather_code');
      url.searchParams.set('timezone', 'auto');

      const res = await fetch(url.toString(), {
        signal: controller.signal,
        cache: 'no-store',
      });

      if (!res.ok) return null;

      const json = (await res.json()) as {
        current?: {
          temperature_2m?: number;
          weather_code?: number;
        };
      };

      const tempC = json.current?.temperature_2m;
      const code = json.current?.weather_code ?? 0;

      if (typeof tempC !== 'number' || !Number.isFinite(tempC)) {
        return null;
      }

      return mapTemperatureAndCodeToWeather(tempC, code, 'Your location');
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}

export function getWeatherProvider(): WeatherProvider {
  return new OpenMeteoWeatherProvider();
}
