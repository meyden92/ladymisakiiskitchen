import { Link, useRouteContext } from '@tanstack/react-router';
import { ChevronDownIcon } from 'lucide-react';
import { Avatar } from '@/components/account/Avatar';
import { buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { authClient } from '@/libs/auth/auth-client';
import styles from './HeaderAccountSlot.module.css';

/**
 * The sign-in area at the right of the header: sign-in links for a visitor
 * (from 48rem; narrower, they sit in the menu sheet), the account menu once signed in.
 */
function HeaderAccountSlot() {
  const { session } = useRouteContext({ from: '__root__' });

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
          className={`${buttonVariants({ variant: 'outline' })} ${styles.trigger}`}
          aria-label="Konto-Menü"
        >
          <Avatar
            imageId={session.user.avatarImageId}
            name={session.user.username ?? session.user.email}
            size="sm"
            className={styles.avatar}
          />
          <span className={styles.label}>Konto</span>
          <ChevronDownIcon
            aria-hidden
            className={styles.chevron}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLinkItem render={<Link to="/konto" />}>Mein Konto</DropdownMenuLinkItem>
          {session.user.role === 'author' && <DropdownMenuLinkItem render={<Link to="/verwaltung" />}>Verwaltung</DropdownMenuLinkItem>}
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
