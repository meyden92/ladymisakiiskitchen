import { useLocation, useNavigate } from '@tanstack/react-router';

/** Sends a visitor to sign in; afterwards they come back to the page they are on. */
export function useSignInFirst(): () => void {
  const navigate = useNavigate();
  const location = useLocation();
  return () => navigate({ to: '/anmelden', search: { redirect: location.href } });
}
