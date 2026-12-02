import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireOrganizerSession, toActor } from '@/auth/session';
import { localeOfOrganizer } from '@/i18n/locale';
import { getServerTranslator } from '@/i18n/server';
import { workspaceRole } from '@/lib/policy';
import { signupTheme } from '@/lib/signup-theme-schema';
import { loadSignupForOrganizer } from '@/services/signups.cached';
import { saveThemeAction } from './actions';
import { ThemeDesigner, type ThemeDesignerText } from './theme-designer';

export default async function ThemeDesignerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireOrganizerSession();
  const actor = toActor(session);
  const result = await loadSignupForOrganizer(actor, id);
  if (!result.ok || result.value.workspaceId === null) notFound();
  const signup = result.value;
  const role = workspaceRole(actor, result.value.workspaceId);
  if (role !== 'owner' && role !== 'admin') notFound();

  const locale = localeOfOrganizer(session);
  const t = getServerTranslator(locale, 'organizer.themeDesigner');
  const settings = getServerTranslator(locale, 'organizer.signupSettings');
  const text: ThemeDesignerText = {
    title: settings('theme.design'),
    description: t('description'),
    startingPoint: t('startingPoint'),
    custom: settings('theme.custom'),
    classic: settings('theme.classic'),
    christmas: settings('theme.boho-christmas'),
    dark: settings('theme.dark'),
    importTheme: t('importTheme'),
    exportTheme: t('exportTheme'),
    invalidTheme: t('invalidTheme'),
    colors: t('colors'),
    background: t('background'),
    surface: t('surface'),
    text: t('text'),
    accent: t('accent'),
    hex: {
      background: t('hex', { color: t('background') }),
      surface: t('hex', { color: t('surface') }),
      text: t('hex', { color: t('text') }),
      accent: t('hex', { color: t('accent') }),
    },
    fonts: t('fonts'),
    fontNote: t('fontNote'),
    headingFont: t('headingFont'),
    bodyFont: t('bodyFont'),
    pattern: t('pattern'),
    corners: t('corners'),
    ornament: t('ornament'),
    banner: t('banner'),
    uploadBanner: t('uploadBanner'),
    removeBanner: t('removeBanner'),
    bannerNote: t('bannerNote'),
    preview: t('preview'),
    previewGroup: t('previewGroup'),
    previewStatus: t('previewStatus'),
    previewCta: t('previewCta'),
    contrastWarning: t('contrastWarning'),
    save: t('save'),
    saving: settings('saving'),
    saved: getServerTranslator(locale, 'organizer.saveNotice')('saved'),
    saveFailed: getServerTranslator(locale, 'organizer.errors')('code.internal'),
    reset: t('reset'),
    invalidImage: t('invalidImage'),
    imageTooLarge: t('imageTooLarge'),
    imageProcessingFailed: t('imageProcessingFailed'),
    fontOptions: {
      sans: t('font.sans'),
      serif: t('font.serif'),
      rounded: t('font.rounded'),
      mono: t('font.mono'),
      humanist: t('font.humanist'),
      geometric: t('font.geometric'),
      oldstyle: t('font.oldstyle'),
      slab: t('font.slab'),
    },
    patternOptions: {
      none: t('none'),
      dots: t('patternOption.dots'),
      grid: t('patternOption.grid'),
      stripes: t('patternOption.stripes'),
    },
    cornerOptions: {
      soft: t('corner.soft'),
      round: t('corner.round'),
      square: t('corner.square'),
    },
    ornamentOptions: {
      none: t('none'),
      sprig: t('ornamentOption.sprig'),
      stars: t('ornamentOption.stars'),
      hearts: t('ornamentOption.hearts'),
    },
  };
  return (
    <section className="space-y-3">
      <Link
        href={`/app/signups/${id}/settings`}
        className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline"
      >
        {t('back')}
      </Link>
      <ThemeDesigner
        initial={signupTheme(signup.settings.theme)}
        title={signup.title}
        save={saveThemeAction.bind(null, id)}
        text={text}
      />
    </section>
  );
}
