// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ColorMode, colorModeScript } from './color-mode';

const NativeMutationObserver = MutationObserver;
const observers: MutationObserver[] = [];
beforeEach(() => {
  vi.stubGlobal(
    'MutationObserver',
    class extends NativeMutationObserver {
      constructor(callback: MutationCallback) {
        super(callback);
        observers.push(this);
      }
    },
  );
});
afterEach(() => {
  observers.splice(0).forEach((observer) => observer.disconnect());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('bootstraps, synchronizes controls and follows navigation and preference changes', async () => {
  let systemChange = () => {};
  const media = {
    matches: true,
    addEventListener: (_: string, callback: () => void) => {
      systemChange = callback;
    },
  };
  vi.stubGlobal('matchMedia', () => media);
  localStorage.setItem('color-mode', 'light');
  window.eval(colorModeScript);
  expect(document.documentElement).toHaveAttribute('data-color-mode', 'light');

  const fallback = document.createElement('div');
  fallback.id = 'color-mode-fallback';
  document.body.appendChild(fallback);
  render(<ColorMode lang="en" />, { container: fallback });
  const light = screen.getByRole('button', { name: 'Switch to light mode' });
  const dark = screen.getByRole('button', { name: 'Switch to dark mode' });
  await waitFor(() => expect(light).toHaveAttribute('aria-pressed', 'true'));
  fireEvent.click(dark.querySelector('path')!);
  expect(localStorage.getItem('color-mode')).toBe('dark');
  expect(dark).toHaveAttribute('aria-pressed', 'true');
  media.matches = false;
  systemChange();
  expect(document.documentElement).toHaveAttribute('data-color-mode', 'dark');

  localStorage.removeItem('color-mode');
  window.dispatchEvent(new StorageEvent('storage', { key: 'color-mode' }));
  expect(document.documentElement).toHaveAttribute('data-color-mode', 'light');
  media.matches = true;
  systemChange();
  expect(document.documentElement).toHaveAttribute('data-color-mode', 'dark');

  const slot = document.createElement('div');
  slot.id = 'color-mode-slot';
  document.body.appendChild(slot);
  render(<ColorMode lang="en" />, { container: slot });
  await waitFor(() => expect(fallback).toHaveAttribute('hidden'));
  expect(slot.querySelector('[data-color-mode-choice="dark"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  slot.remove();
  await waitFor(() => expect(fallback).not.toHaveAttribute('hidden'));
  vi.unstubAllGlobals();
});

it('uses the system preference when storage is blocked and keeps a selection for this visit', () => {
  let systemChange = () => {};
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: (_: string, callback: () => void) => {
      systemChange = callback;
    },
  }));
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('Storage blocked');
  });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('Storage blocked');
  });
  window.eval(colorModeScript);
  expect(document.documentElement.dataset.colorMode).toBe('dark');
  document.body.innerHTML = '<button data-color-mode-choice="light"><svg></svg></button>';
  fireEvent.click(document.querySelector('svg')!);
  expect(document.documentElement.dataset.colorMode).toBe('light');
  systemChange();
  expect(document.documentElement.dataset.colorMode).toBe('light');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
