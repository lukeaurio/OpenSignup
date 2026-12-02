// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CustomSignupTheme, SignupTheme } from '@/lib/signup-theme';
import { ThemeDesigner, type ThemeDesignerText } from './theme-designer';

vi.mock('@/app/s/[slug]/theme-heading', () => ({
  ThemeHeadingArt: () => <div data-testid="heading-art" />,
}));

const custom: CustomSignupTheme = {
  kind: 'custom',
  background: '#FFFFFF',
  surface: '#F4F4F4',
  text: '#111111',
  accent: '#2255AA',
  headingFont: 'sans',
  bodyFont: 'sans',
  pattern: 'none',
  corners: 'soft',
  ornament: 'none',
  banner: 'data:image/jpeg;base64,AA==',
};

const text: ThemeDesignerText = {
  title: 'Theme',
  description: 'Make it yours',
  startingPoint: 'Starting point',
  custom: 'Custom',
  classic: 'Classic',
  christmas: 'Christmas',
  dark: 'Dark',
  importTheme: 'Import theme',
  exportTheme: 'Export theme',
  invalidTheme: 'Invalid theme',
  colors: 'Colors',
  background: 'Background',
  surface: 'Surface',
  text: 'Text',
  accent: 'Accent',
  hex: {
    background: 'Background hex',
    surface: 'Surface hex',
    text: 'Text hex',
    accent: 'Accent hex',
  },
  fonts: 'Fonts',
  fontNote: 'Available fonts depend on your device.',
  headingFont: 'Heading font',
  bodyFont: 'Body font',
  pattern: 'Pattern',
  corners: 'Corners',
  ornament: 'Ornament',
  banner: 'Banner',
  uploadBanner: 'Upload banner',
  removeBanner: 'Remove banner',
  bannerNote: 'Decorative image',
  preview: 'Preview',
  previewGroup: 'Saturday',
  previewStatus: '2 spots left',
  previewCta: 'Sign up',
  contrastWarning: 'Choose colors with more contrast',
  save: 'Save',
  saving: 'Saving',
  saved: 'Saved',
  saveFailed: 'Could not save',
  reset: 'Reset',
  invalidImage: 'Use JPEG, PNG, or WebP',
  imageTooLarge: 'Image is too large',
  imageProcessingFailed: 'Could not process image',
  fontOptions: {
    sans: 'Sans',
    serif: 'Serif',
    rounded: 'Rounded',
    mono: 'Mono',
    humanist: 'Humanist',
    geometric: 'Geometric',
    oldstyle: 'Classic book',
    slab: 'Slab serif',
  },
  patternOptions: { none: 'None', dots: 'Dots', grid: 'Grid', stripes: 'Stripes' },
  cornerOptions: { soft: 'Soft', round: 'Round', square: 'Square' },
  ornamentOptions: { none: 'None', sprig: 'Sprig', stars: 'Stars', hearts: 'Hearts' },
};

describe('<ThemeDesigner />', () => {
  it('imports a dark preset and saves it', async () => {
    const save = vi.fn(async (_theme: SignupTheme) => null);
    render(<ThemeDesigner initial="classic" title="Bake sale" save={save} text={text} />);
    const file = new File(['"dark"'], 'theme.json', { type: 'application/json' });
    Object.defineProperty(file, 'text', { value: async () => '"dark"' });
    fireEvent.change(screen.getByLabelText('Import theme'), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByLabelText('Dark')).toBeChecked());
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('dark'));
  });

  it('rejects an invalid imported file', async () => {
    render(<ThemeDesigner initial="classic" title="Bake sale" save={vi.fn()} text={text} />);
    const file = new File(['{}'], 'theme.json');
    Object.defineProperty(file, 'text', { value: async () => '{}' });
    fireEvent.change(screen.getByLabelText('Import theme'), { target: { files: [file] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid theme');
    expect(screen.getByLabelText('Classic')).toBeChecked();
  });

  it('rejects an oversized file without reading it', async () => {
    render(<ThemeDesigner initial="classic" title="Bake sale" save={vi.fn()} text={text} />);
    const file = new File([' '.repeat(100 * 1024 + 1)], 'theme.json');
    const read = vi.fn();
    Object.defineProperty(file, 'text', { value: read });
    fireEvent.change(screen.getByLabelText('Import theme'), { target: { files: [file] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid theme');
    expect(read).not.toHaveBeenCalled();
  });

  it('exports a custom theme that can be imported again', async () => {
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:theme');
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      const theme = { ...custom, banner: null };
      render(<ThemeDesigner initial={theme} title="Bake sale" save={vi.fn()} text={text} />);
      fireEvent.click(screen.getByRole('button', { name: 'Export theme' }));
      const blob = createObjectURL.mock.calls[0]![0];
      const source = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsText(blob);
      });
      expect(source).toBe(`${JSON.stringify(theme, null, 2)}\n`);
      fireEvent.click(screen.getByLabelText('Classic'));
      const file = new File([source], 'theme.json', { type: 'application/json' });
      Object.defineProperty(file, 'text', { value: async () => source });
      fireEvent.change(screen.getByLabelText('Import theme'), { target: { files: [file] } });
      await waitFor(() => expect(screen.getByLabelText('Custom')).toBeChecked());
      expect(screen.getByLabelText('Background hex')).toHaveValue(custom.background);
      expect(screen.queryByRole('button', { name: 'Remove banner' })).not.toBeInTheDocument();
    } finally {
      click.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('removes a banner and saves the edited custom theme', async () => {
    const save = vi.fn(async (_theme: SignupTheme) => null);
    render(<ThemeDesigner initial={custom} title="Bake sale" save={save} text={text} />);

    expect(screen.getByRole('heading', { name: 'Bake sale' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove banner' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(save.mock.calls.at(0)?.[0]).toMatchObject({ kind: 'custom', banner: null });
    expect(await screen.findByRole('status')).toHaveTextContent('Saved');
  });

  it('offers every font and saves a new font choice', async () => {
    const save = vi.fn(async (_theme: SignupTheme) => null);
    render(<ThemeDesigner initial={custom} title="Bake sale" save={save} text={text} />);

    expect(screen.getByLabelText('Heading font')).toHaveTextContent(
      'SansSerifRoundedMonoHumanistGeometricClassic bookSlab serif',
    );
    fireEvent.change(screen.getByLabelText('Heading font'), { target: { value: 'slab' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ headingFont: 'slab' })),
    );
  });

  it('warns when text and background lack contrast', () => {
    render(<ThemeDesigner initial={custom} title="Bake sale" save={vi.fn()} text={text} />);

    const input = screen.getByLabelText('Text hex');
    fireEvent.change(input, { target: { value: '#FFFFFF' } });
    fireEvent.blur(input);

    expect(screen.getByRole('alert')).toHaveTextContent('Choose colors with more contrast');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    const exportButton = screen.getByRole('button', { name: 'Export theme' });
    expect(exportButton).toBeDisabled();
    expect(exportButton).toHaveAccessibleDescription('Choose colors with more contrast');
    fireEvent.change(screen.getByLabelText('Text hex'), { target: { value: '#111111' } });
    expect(exportButton).toBeEnabled();
  });

  it('can save an original preset instead of converting it to custom', async () => {
    const save = vi.fn(async (_theme: SignupTheme) => null);
    render(<ThemeDesigner initial={custom} title="Bake sale" save={save} text={text} />);

    fireEvent.click(screen.getByLabelText('Classic'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(save).toHaveBeenCalledWith('classic'));
  });
});
