// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ColorMode } from './color-mode';

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset.colorMode;
  vi.unstubAllGlobals();
});

it('follows the system preference until the user chooses a mode', () => {
  let listener: (() => void) | undefined;
  const media = {
    matches: true,
    addEventListener: (_: string, callback: () => void) => (listener = callback),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal('matchMedia', () => media);
  render(<ColorMode lang="en" />);
  expect(document.documentElement).toHaveAttribute('data-color-mode', 'dark');
  expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));
  expect(screen.getByRole('button', { name: 'Switch to light mode' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(localStorage.getItem('color-mode')).toBe('light');
  expect(document.documentElement).toHaveAttribute('data-color-mode', 'light');
  media.matches = false;
  listener?.();
  expect(document.documentElement).toHaveAttribute('data-color-mode', 'light');
});

it('places the switch in the header slot when present', () => {
  const slot = document.createElement('div');
  slot.id = 'color-mode-slot';
  document.body.appendChild(slot);
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  render(<ColorMode lang="en" />);
  expect(slot.querySelector('.color-mode-toggle')).toBeInTheDocument();
  slot.remove();
});
