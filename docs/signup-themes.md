# Signup themes

Each signup has its own theme. Existing signups keep **Classic**, the original
blue appearance, until a workspace owner or admin changes it.

## Choose a theme

1. Open a signup and choose **Settings**.
2. Under **Signup theme**, choose **Classic**, **Boho Christmas** or **Dark**.
3. Choose **Save**, then **Preview** to check the result.

## Make your own theme

Open **Settings → Theme designer**. Pick **Classic**, **Boho Christmas** or **Dark** as a
starting point, then select **Custom theme**. Change the page, card, text and
accent colors with the color pickers or hex codes. Choose heading and body
fonts, a background pattern, card corners and a decoration. The sample slots
in the live preview update as you work. Low-contrast text must be fixed
before you can save. Button label colors are chosen for you.

Use **Export theme JSON** to download the current design, including any banner.
Use **Import theme JSON** to load a previously exported file, then save it to
apply it. The import validates colors, options and banner data.

### Fonts

Choose from sans serif, serif, rounded, monospace, humanist, geometric, classic
book and slab serif styles. The four additional styles use Cabin, Outfit, Libre
Baskerville and Roboto Slab, bundled with OpenSignup under open-source licenses.
The browser downloads a selected font from your OpenSignup site, not a font
service. The original four styles use system fonts and may vary by device.

You can upload one decorative JPEG, PNG or WebP banner up to 8 MiB. Your browser
converts it to a small JPEG and strips its metadata before saving. The result is stored with the signup
and shown to anyone who can open its page. Keep important details in the signup
text. Choose **Remove picture** and **Save theme** to take it down.

Choose **Save theme** to apply the look, then open **Preview** to check the
result with your actual slots. To restore a preset, select it in the designer
and save again. That replaces the custom theme and its picture.

Boho Christmas uses warm cream, evergreen, muted berry, a serif title and a
decorative evergreen sprig. The shared signup page, its slot groups, sign-up
dialog, and participant edit and unsubscribe pages use the saved palette.
Preview uses the same renderer as the shared page.

Changing the theme does not publish a draft, change the signup's link, alter
slots or commitments, or send an email. Existing shared links show the new theme
on their next visit. Emails, plain-text share messages, QR codes, the organizer's
Build tab, and the rest of the site keep their existing appearance.

There are no separate invitation or social-group records: share the signup's
existing link, and use its existing field-based slot grouping.

## API and storage

The preset or custom design lives in `signups.settings.theme`. No migration
is needed. `POST /api/signups` and `PATCH /api/signups/[id]` accept
`settings.theme` as `"classic"`, `"boho-christmas"`, `"dark"` or a validated custom object
with `kind: "custom"`, four `#RRGGBB` colors (`background`, `surface`, `text`,
`accent`), `headingFont`, `bodyFont`, `pattern`, `corners`, `ornament` and `banner`.
The enums are defined in [`signup-theme.ts`](../src/lib/signup-theme.ts). `banner`
is `null` or a baseline JPEG data URL, at most 1024 × 512 and 64 KiB decoded.
The update API and the AI connector's `update_signup` tool also accept `null` to
clear the theme back to Classic.
The AI connector writes presets only.
`GET /api/signups` keeps the custom design but omits a stored banner image;
`GET /api/signups/[id]` returns the complete theme. AI connector tool responses
replace a stored banner image with `[image omitted]` and retain `null` when no
picture is set.

Only workspace owners and admins may set or clear a theme, including through the
API or AI connector. Editors keep their normal access to other signup settings.
Omitting `theme` leaves it unchanged. Unknown saved presets display as Classic
without preventing unrelated edits; unknown presets in a new request are refused.

Themes do not accept arbitrary CSS, HTML, remote images or uploaded fonts.
They add no external requests, cookies or database queries.
