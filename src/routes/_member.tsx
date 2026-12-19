import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';

/** Guard of every member page: a visitor is sent to sign in and comes back afterwards. */
export const Route = createFileRoute('/_member')({
  beforeLoad: ({ context, location }) => {
    if (!context.session) throw redirect({ to: '/anmelden', search: { redirect: location.href } });
  },
  component: Outlet,
});
