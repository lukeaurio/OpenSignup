import type { SignupTheme } from '@/lib/signup-theme';
import { ChristmasSprig } from './christmas-sprig';

const ornaments = { stars: '✦ · ✧ · ✦', hearts: '♥ · ♡ · ♥' };

/** Decorative heading art. The signup title remains the accessible heading. */
export function ThemeHeadingArt({ theme }: { theme: SignupTheme }) {
  if (theme === 'boho-christmas') return <ChristmasSprig />;
  if (typeof theme === 'string') return null;

  return (
    <>
      {theme.banner ? (
        // The schema accepts only decorative JPEG data URLs.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={theme.banner}
          alt=""
          width="1024"
          height="342"
          className="signup-heading-banner"
        />
      ) : null}
      {theme.ornament === 'sprig' ? (
        <svg
          className="signup-heading-ornament"
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 160 34"
        >
          <path d="M16 27c25 0 42-8 64-21 22 13 39 21 64 21M37 23l-8-12m27 5-2-13m69 20 8-12m-27 5 2-13" />
        </svg>
      ) : theme.ornament !== 'none' ? (
        <div className="signup-heading-ornament" aria-hidden="true">
          {ornaments[theme.ornament]}
        </div>
      ) : null}
    </>
  );
}
