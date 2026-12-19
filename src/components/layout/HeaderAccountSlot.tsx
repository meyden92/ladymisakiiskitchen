import { Link, useNavigate, useRouteContext } from '@tanstack/react-router';
import { CircleUserRound } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { authClient } from '@/libs/auth/auth-client';
import styles from './HeaderAccountSlot.module.css';

/**
 * The sign-in area at the right of the header: sign-in links for a visitor
 * (from 48rem; narrower, they sit in the menu sheet), the account menu once signed in.
 */
function HeaderAccountSlot() {
  const { session } = useRouteContext({ from: '__root__' });
  const navigate = useNavigate();

  if (!session) {
    return (
      <div className={styles.visitor}>
        <Link
          to="/anmelden"
          className={buttonVariants({ variant: 'ghost', size: 'sm' })}
        >
          Anmelden
        </Link>
        <Link
          to="/registrieren"
          className={buttonVariants({ size: 'sm' })}
        >
          Registrieren
        </Link>
      </div>
    );
  }

  return (
    <div className={styles.root}>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={buttonVariants({ variant: 'ghost', size: 'icon' })}
          aria-label="Konto-Menü"
        >
          <CircleUserRound aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => navigate({ to: '/konto' })}>Mein Konto</DropdownMenuItem>
          {session.user.role === 'author' && (
            <DropdownMenuItem onClick={() => navigate({ to: '/verwaltung' })}>Verwaltung</DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={async () => {
              await authClient.signOut();
              // A full load, so every route reads the ended session.
              window.location.href = '/';
            }}
          >
            Abmelden
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export { HeaderAccountSlot };
