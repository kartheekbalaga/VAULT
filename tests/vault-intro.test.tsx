import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { VaultIntro } from '@/features/intro/vault-intro';

function mockMatchMedia(reducedMotion: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reducedMotion : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('VaultIntro', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it('plays once per session and can be skipped', () => {
    mockMatchMedia(false);
    render(<VaultIntro />);

    const skipButton = screen.getByRole('button', { name: /skip intro/i });
    expect(skipButton).toBeInTheDocument();

    fireEvent.click(skipButton);
    expect(window.sessionStorage.getItem('vault_intro_seen')).toBe('1');
  });

  it('does not play when prefers-reduced-motion is enabled', () => {
    mockMatchMedia(true);
    render(<VaultIntro />);

    expect(screen.queryByRole('dialog', { name: /vault brand introduction/i })).toBeNull();
    expect(window.sessionStorage.getItem('vault_intro_seen')).toBe('1');
  });

  it('does not play again after already seen in session', () => {
    mockMatchMedia(false);
    window.sessionStorage.setItem('vault_intro_seen', '1');
    render(<VaultIntro />);

    expect(screen.queryByRole('dialog', { name: /vault brand introduction/i })).toBeNull();
  });
});
