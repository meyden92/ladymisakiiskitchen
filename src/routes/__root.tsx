// Imported before any component so its rules precede theirs in every bundle;
// the layer order itself is also prepended to every module (see vite.config.ts).
import '@/styles/globals.css';
import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/fraunces/full-italic.css';
import '@fontsource/m-plus-rounded-1c/400.css';
import '@fontsource/m-plus-rounded-1c/500.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { createRootRouteWithContext, HeadContent, Outlet, redirect, Scripts } from '@tanstack/react-router';
import { AppShell } from '@/components/layout/AppShell';
import { AppToaster } from '@/components/layout/app-toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { queryKeys } from '@/libs/query-keys';
import { getRuntimeConfig, runtimeConfigScript } from '@/libs/runtime-config';
import type { RootRouteContext } from '@/route-context';
import { getCurrentSession } from '@/server/fns/session';

/** `--color-bg`: a meta tag cannot read a CSS custom property. */
const THEME_COLOR = '#18161B';

export const Route = createRootRouteWithContext<RootRouteContext>()({
  // Runs on every navigation. Through the query client, the session fetched
  // during SSR hydrates into the browser cache, so client-side navigations
  // read it from there instead of a server round trip per click.
  // An account without a Benutzername chooses one before it goes anywhere else.
  beforeLoad: async ({ context, location }) => {
    const session = await context.queryClient.ensureQueryData({
      queryKey: queryKeys.session,
      queryFn: () => getCurrentSession(),
      staleTime: 30_000,
      revalidateIfStale: true,
    });
    if (session && session.user.username === null && location.pathname !== '/benutzername') {
      throw redirect({ to: '/benutzername', search: { redirect: location.href } });
    }
    return { session };
  },
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'JulsKitchen' },
      { name: 'description', content: 'Juls liebste Rezepte zum Nachkochen.' },
      { name: 'theme-color', content: THEME_COLOR },
      { property: 'og:site_name', content: 'JulsKitchen' },
      { property: 'og:image', content: new URL('/og-default.png', getRuntimeConfig().siteUrl).href },
    ],
    links: [
      { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
      { rel: 'icon', href: '/favicon-32.png', type: 'image/png', sizes: '32x32' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
    ],
  }),
  component: RootComponent,
});

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  // Resolves from process.env during SSR and from the injected snapshot in the
  // browser, so both renders produce identical markup.
  const runtimeConfig = getRuntimeConfig();

  return (
    <html lang="de">
      <head>
        {/* Must precede <Scripts /> so the snapshot exists before any module
            initialises against it. */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: serialised config, escaped in runtimeConfigScript
          dangerouslySetInnerHTML={{ __html: runtimeConfigScript(runtimeConfig) }}
        />
        <HeadContent />
      </head>
      <body>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider delay={200}>
            <AppShell>
              <Outlet />
            </AppShell>
            <AppToaster />
          </TooltipProvider>
        </QueryClientProvider>
        <Scripts />
      </body>
    </html>
  );
}
