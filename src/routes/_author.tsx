import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';

/**
 * Guard of the author's pages. A visitor is sent to sign in, a member to the
 * 403 page, both before any child loader runs.
 */
export const Route = createFileRoute('/_author')({
  beforeLoad: ({ context, location }) => {
    if (!context.session) throw redirect({ to: '/anmelden', search: { redirect: location.href } });
    if (context.session.user.role !== 'author') throw redirect({ to: '/kein-zutritt' });
  },
  component: Outlet,
});
