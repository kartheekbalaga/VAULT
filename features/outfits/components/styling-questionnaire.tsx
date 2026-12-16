'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, CloudSun, LocateFixed, SkipForward, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui';
import type { WeatherCondition, WeatherSnapshot } from '@/features/intelligence/types';
import type { TempUnit } from '@/features/profiles/types';
import {
  createManualWeatherSnapshot,
  formatWeatherTemp,
  WEATHER_CONDITION_OPTIONS,
} from '@/lib/weather/weather-provider';
import { FASHION_COLORS, OCCASION_OPTIONS, SEASON_OPTIONS } from '@/features/wardrobe/constants';
import type { WardrobeItem } from '@/features/wardrobe/types';
import {
  FORMALITY_OPTIONS,
  MOOD_OPTIONS,
  type FormalityOption,
  type PriorityOption,
} from '@/features/outfits/types';
import type { StylingPreferences } from '@/features/outfits/engine/types';
import { cn } from '@/lib/utils';

interface StylingQuestionnaireProps {
  preferences: StylingPreferences;
  eligibleItems: WardrobeItem[];
  tempUnit?: TempUnit;
  onChange: (next: StylingPreferences) => void;
  onGenerate: () => void;
  generating: boolean;
}

const STEPS = [
  { id: 'occasion', title: 'Occasion', prompt: 'Where are you heading?' },
  { id: 'mood', title: 'Mood', prompt: 'What mood are you going for?' },
  { id: 'colors', title: 'Palette', prompt: 'Which colors feel right today?' },
  { id: 'priority', title: 'Priority', prompt: 'Comfort or visual sharpness?' },
  { id: 'formality', title: 'Formality', prompt: 'How dressed-up should it feel?' },
  { id: 'mustWear', title: 'Anchor Piece', prompt: 'Any piece you definitely want to wear?' },
  { id: 'avoid', title: 'Avoid', prompt: 'Any colors or pieces to skip today?' },
  { id: 'season', title: 'Weather', prompt: 'What season or weather are you dressing for?' },
] as const;

export function StylingQuestionnaire({
  preferences,
  eligibleItems,
  tempUnit = 'C',
  onChange,
  onGenerate,
  generating,
}: StylingQuestionnaireProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [weatherSnapshot, setWeatherSnapshot] = useState<WeatherSnapshot | null>(null);
  const [weatherStatus, setWeatherStatus] = useState<string | null>(null);
  const [fetchingWeather, setFetchingWeather] = useState(false);
  const pushedWizardStepsRef = useRef(0);
  const current = STEPS[stepIdx];

  useEffect(() => {
    const onPopState = () => {
      if (pushedWizardStepsRef.current > 0) {
        pushedWizardStepsRef.current -= 1;
        setStepIdx((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function goToStep(nextIndex: number) {
    const clamped = Math.max(0, Math.min(STEPS.length - 1, nextIndex));
    if (clamped > stepIdx) {
      try {
        window.history.pushState(
          { ...(window.history.state ?? {}), __vaultWizardStep: clamped },
          '',
        );
        pushedWizardStepsRef.current += 1;
      } catch {
        // Ignore
      }
    }
    setStepIdx(clamped);
  }

  function handleRequestLocationWeather() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setWeatherStatus('Browser location unavailable. Pick weather manually below.');
      return;
    }

    setFetchingWeather(true);
    setWeatherStatus(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch(
            `/api/weather?lat=${encodeURIComponent(pos.coords.latitude)}&lon=${encodeURIComponent(pos.coords.longitude)}`,
          );
          const json = (await res.json()) as {
            available?: boolean;
            snapshot?: WeatherSnapshot | null;
            message?: string;
          };
          if (json.available && json.snapshot) {
            setWeatherSnapshot(json.snapshot);
            setWeatherStatus(null);
            onChange({
              ...preferences,
              weatherCondition: json.snapshot.condition,
              season: json.snapshot.suggestedSeason,
            });
          } else {
            setWeatherStatus(
              json.message ?? 'Live weather unavailable. Use manual weather selection below.',
            );
          }
        } catch {
          setWeatherStatus('Could not reach weather service. Select weather manually below.');
        } finally {
          setFetchingWeather(false);
        }
      },
      () => {
        setFetchingWeather(false);
        setWeatherStatus('Location permission declined. Choose weather manually below.');
      },
      { timeout: 6000 },
    );
  }

  function handleSelectManualWeather(condition: WeatherCondition) {
    const active = preferences.weatherCondition === condition;
    if (active) {
      setWeatherSnapshot(null);
      onChange({ ...preferences, weatherCondition: undefined });
      return;
    }
    const snap = createManualWeatherSnapshot(condition);
    setWeatherSnapshot(snap);
    onChange({
      ...preferences,
      weatherCondition: condition,
      season: preferences.season ?? snap.suggestedSeason,
    });
  }

  function toggleList(list: string[] | undefined, value: string): string[] {
    const base = list ?? [];
    return base.includes(value) ? base.filter((v) => v !== value) : [...base, value];
  }

  function nextOrGenerate() {
    if (stepIdx < STEPS.length - 1) {
      goToStep(stepIdx + 1);
    } else {
      onGenerate();
    }
  }

  function skipStep() {
    const patch: Partial<StylingPreferences> = {};
    switch (current.id) {
      case 'occasion':
        patch.occasion = undefined;
        break;
      case 'mood':
        patch.mood = undefined;
        break;
      case 'colors':
        patch.preferredColors = [];
        break;
      case 'priority':
        patch.priority = undefined;
        break;
      case 'formality':
        patch.formality = undefined;
        break;
      case 'mustWear':
        patch.mustWearItemId = undefined;
        break;
      case 'avoid':
        patch.avoidColors = [];
        patch.avoidItemIds = [];
        break;
      case 'season':
        patch.season = undefined;
        patch.weatherCondition = undefined;
        break;
    }
    onChange({ ...preferences, ...patch });
    nextOrGenerate();
  }

  return (
    <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-8">
      {/* Step Pills */}
      <div className="mb-6 flex items-center gap-2 overflow-x-auto pb-1">
        {STEPS.map((s, idx) => {
          const isCurrent = idx === stepIdx;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => goToStep(idx)}
              className={cn(
                'shrink-0 cursor-pointer rounded-full border px-3 py-1.5 text-[11px] font-medium tracking-[0.14em] uppercase transition-colors',
                isCurrent
                  ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
              )}
            >
              {idx + 1}. {s.title}
            </button>
          );
        })}
      </div>

      {/* Step Body (GPU transform + opacity only) */}
      <AnimatePresence mode="wait">
        <motion.div
          key={current.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="min-h-[180px]"
        >
          <p className="text-[11px] tracking-[0.2em] text-[var(--accent-champagne)] uppercase">
            Step {stepIdx + 1} of {STEPS.length} · Optional
          </p>
          <h2 className="font-editorial mt-1.5 text-3xl font-medium text-[var(--text-primary)]">
            {current.prompt}
          </h2>

          <div className="mt-5">
            {current.id === 'occasion' ? (
              <div className="flex flex-wrap gap-2.5">
                {OCCASION_OPTIONS.map((occ) => {
                  const active = preferences.occasion === occ;
                  return (
                    <button
                      key={occ}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...preferences,
                          occasion: active ? undefined : occ,
                        })
                      }
                      className={cn(
                        'cursor-pointer rounded-full border px-4 py-2 text-xs font-medium tracking-wider uppercase transition-colors',
                        active
                          ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne)] text-[var(--text-on-accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                      )}
                    >
                      {occ}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {current.id === 'mood' ? (
              <div className="flex flex-wrap gap-2.5">
                {MOOD_OPTIONS.map((mood) => {
                  const active = preferences.mood === mood;
                  return (
                    <button
                      key={mood}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...preferences,
                          mood: active ? undefined : mood,
                        })
                      }
                      className={cn(
                        'cursor-pointer rounded-full border px-4 py-2 text-xs font-medium tracking-wider uppercase transition-colors',
                        active
                          ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne)] text-[var(--text-on-accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                      )}
                    >
                      {mood}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {current.id === 'colors' ? (
              <div className="flex flex-wrap gap-2">
                {FASHION_COLORS.map((color) => {
                  const active = (preferences.preferredColors ?? []).includes(color.name);
                  return (
                    <button
                      key={color.name}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...preferences,
                          preferredColors: toggleList(preferences.preferredColors, color.name),
                        })
                      }
                      className={cn(
                        'inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors',
                        active
                          ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                      )}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-white/25"
                        style={{ backgroundColor: color.hex }}
                      />
                      {color.name}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {current.id === 'priority' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {(
                  [
                    {
                      value: 'comfort',
                      label: 'Comfort First',
                      desc: 'Relaxed silhouettes & breathable ease',
                    },
                    {
                      value: 'balanced',
                      label: 'Balanced',
                      desc: 'Harmonious blend of ease & polish',
                    },
                    {
                      value: 'appearance',
                      label: 'Sharp Appearance',
                      desc: 'Tailored lines & elevated layering',
                    },
                  ] as Array<{ value: PriorityOption; label: string; desc: string }>
                ).map((opt) => {
                  const active = preferences.priority === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...preferences,
                          priority: active ? undefined : opt.value,
                        })
                      }
                      className={cn(
                        'cursor-pointer rounded-2xl border p-4 text-left transition-colors',
                        active
                          ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]',
                      )}
                    >
                      <p className="font-medium text-[var(--text-primary)]">{opt.label}</p>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            ) : null}

            {current.id === 'formality' ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {FORMALITY_OPTIONS.map((opt) => {
                  const active = preferences.formality === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...preferences,
                          formality: active ? undefined : (opt.value as FormalityOption),
                        })
                      }
                      className={cn(
                        'cursor-pointer rounded-2xl border px-4 py-3 text-xs font-medium tracking-wider uppercase transition-colors',
                        active
                          ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne)] text-[var(--text-on-accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {current.id === 'mustWear' ? (
              <div className="space-y-3">
                <select
                  aria-label="Select a must-wear wardrobe piece"
                  value={preferences.mustWearItemId ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...preferences,
                      mustWearItemId: e.target.value || undefined,
                    })
                  }
                  className="h-11 w-full max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"
                >
                  <option value="">No anchor piece required</option>
                  {eligibleItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.category_name} · {item.primary_color})
                    </option>
                  ))}
                </select>
                <p className="text-xs text-[var(--text-muted)]">
                  Only active, non-laundry pieces from your vault are eligible.
                </p>
              </div>
            ) : null}

            {current.id === 'avoid' ? (
              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-xs tracking-wider text-[var(--text-muted)] uppercase">
                    Colors to avoid
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {FASHION_COLORS.map((color) => {
                      const active = (preferences.avoidColors ?? []).includes(color.name);
                      return (
                        <button
                          key={color.name}
                          type="button"
                          onClick={() =>
                            onChange({
                              ...preferences,
                              avoidColors: toggleList(preferences.avoidColors, color.name),
                            })
                          }
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors',
                            active
                              ? 'border-[var(--status-danger)] bg-[var(--status-danger-soft)] text-[var(--status-danger)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
                          )}
                        >
                          {color.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {eligibleItems.length > 0 ? (
                  <div>
                    <p className="mb-2 text-xs tracking-wider text-[var(--text-muted)] uppercase">
                      Pieces to exclude
                    </p>
                    <div className="flex max-h-28 flex-wrap gap-2 overflow-y-auto">
                      {eligibleItems.slice(0, 18).map((item) => {
                        const active = (preferences.avoidItemIds ?? []).includes(item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() =>
                              onChange({
                                ...preferences,
                                avoidItemIds: toggleList(preferences.avoidItemIds, item.id),
                              })
                            }
                            className={cn(
                              'cursor-pointer rounded-full border px-3 py-1 text-xs transition-colors',
                              active
                                ? 'border-[var(--status-danger)] bg-[var(--status-danger-soft)] text-[var(--status-danger)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
                            )}
                          >
                            {item.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {current.id === 'season' ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    isLoading={fetchingWeather}
                    onClick={handleRequestLocationWeather}
                  >
                    <LocateFixed className="h-3.5 w-3.5 text-[var(--accent-champagne)]" />
                    Check Local Weather
                  </Button>
                  {weatherSnapshot ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-champagne)]/40 bg-[var(--accent-champagne-soft)] px-3 py-1 text-xs text-[var(--accent-champagne)]">
                      <CloudSun className="h-3.5 w-3.5" />
                      {formatWeatherTemp(weatherSnapshot, tempUnit)} · {weatherSnapshot.description}
                      {weatherSnapshot.source === 'manual' ? ' (Manual)' : ' (Live)'}
                    </span>
                  ) : null}
                </div>

                {weatherStatus ? (
                  <p className="text-xs text-[var(--status-warning)]" role="status">
                    {weatherStatus}
                  </p>
                ) : null}

                <div>
                  <p className="mb-2 text-[11px] tracking-[0.14em] text-[var(--text-muted)] uppercase">
                    Weather condition (auto or manual fallback)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {WEATHER_CONDITION_OPTIONS.map((opt) => {
                      const active = preferences.weatherCondition === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleSelectManualWeather(opt.value)}
                          className={cn(
                            'cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
                            active
                              ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-[11px] tracking-[0.14em] text-[var(--text-muted)] uppercase">
                    Season
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    {SEASON_OPTIONS.map((season) => {
                      const active = preferences.season === season;
                      return (
                        <button
                          key={season}
                          type="button"
                          onClick={() =>
                            onChange({
                              ...preferences,
                              season: active ? undefined : season,
                            })
                          }
                          className={cn(
                            'cursor-pointer rounded-full border px-4 py-2 text-xs font-medium tracking-wider uppercase transition-colors',
                            active
                              ? 'border-[var(--accent-champagne)] bg-[var(--accent-champagne)] text-[var(--text-on-accent)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                          )}
                        >
                          {season}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Step Controls */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-5">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((prev) => Math.max(0, prev - 1))}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={skipStep}>
            <SkipForward className="h-3.5 w-3.5" />
            Skip
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onGenerate}
            isLoading={generating}
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-champagne)]" />
            Generate Outfits
          </Button>
          {stepIdx < STEPS.length - 1 ? (
            <Button type="button" size="sm" onClick={nextOrGenerate}>
              Next
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={onGenerate} isLoading={generating}>
              <Check className="h-3.5 w-3.5" />
              Style Me
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
