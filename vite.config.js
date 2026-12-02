import { defineConfig, loadEnv } from 'vite';

/**
 * VITE_SITE_URL — the public address used by link previews (WhatsApp, LinkedIn,
 * Facebook, X...). Those apps need ABSOLUTE https:// URLs for og:image.
 *
 * Order: VITE_SITE_URL from .env.production (set it for a custom domain)
 *        -> on Vercel: the project's production domain (automatic)
 *        -> the URL of this Vercel deployment (preview builds)
 *        -> http://localhost:4173 (local builds, `npm run preview`)
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  let site = (env.VITE_SITE_URL || '').trim();
  if (!site || site.includes('your-domain')) {
    const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
    // local builds: previews can't reach your computer anyway, but URLs must stay absolute
    site = host ? `https://${host}` : 'http://localhost:4173';
  }
  site = site.replace(/\/+$/, '');
  process.env.VITE_SITE_URL = site; // environment wins over .env files when Vite reads them

  return {
    plugins: [
      {
        // belt and braces: make sure no %VITE_SITE_URL% placeholder survives in index.html
        name: 'site-url',
        transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('%VITE_SITE_URL%', site) },
      },
    ],
  };
});
