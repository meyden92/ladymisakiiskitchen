import { Link, useRouteContext } from '@tanstack/react-router';
import { MenuIcon } from 'lucide-react';
import { useState } from 'react';
import { SavedRecipesNavLink } from '@/components/saved/SavedRecipesNavLink';
import { buttonVariants } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { HeaderAccountSlot } from './HeaderAccountSlot';
import { MAIN_NAV } from './nav-links';
import styles from './SiteHeader.module.css';

/** Logo, wordmark and navigation: a bar on the desktop, a menu (sheet) on a phone, which also offers a visitor sign-in. */
function SiteHeader() {
  const { session } = useRouteContext({ from: '__root__' });
  // The author keeps no Einkaufsliste.
  const isMember = session?.user.role === 'member';
  // Router links navigate without a page load, which would leave the open menu over the new page.
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <header
      className={styles.root}
      data-print="hide"
    >
      <Link
        to="/"
        className={styles.brand}
      >
        <img
          src="/logo.webp"
          srcSet="/logo.webp 1x, /logo@2x.webp 2x"
          width={40}
          height={40}
          alt="JulsKitchen"
          className={styles.logo}
        />
        <span
          className={styles.wordmark}
          aria-hidden
        >
          JulsKitchen
        </span>
      </Link>

      <nav
        aria-label="Hauptnavigation"
        className={styles.desktopNav}
      >
        {MAIN_NAV.map((item) => (
          <a
            key={item.href}
            href={item.href}
            className={styles.link}
          >
            {item.label}
          </a>
        ))}
        {session && <SavedRecipesNavLink className={styles.link} />}
        {isMember && (
          <>
            <Link
              to="/einkaufsliste"
              className={styles.link}
            >
              Einkaufsliste
            </Link>
          </>
        )}
      </nav>

      <div className={styles.end}>
        <HeaderAccountSlot />
        <Sheet
          open={menuOpen}
          onOpenChange={setMenuOpen}
        >
          <SheetTrigger
            className={`${buttonVariants({ variant: 'ghost', size: 'icon' })} ${styles.menuButton}`}
            aria-label="Menü"
          >
            <MenuIcon aria-hidden />
          </SheetTrigger>
          <SheetContent side="right">
            <SheetHeader>
              <SheetTitle>Menü</SheetTitle>
            </SheetHeader>
            <nav
              aria-label="Hauptnavigation"
              className={styles.mobileNav}
              onClick={(event) => {
                if (event.target instanceof Element && event.target.closest('a')) setMenuOpen(false);
              }}
            >
              {MAIN_NAV.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className={styles.link}
                >
                  {item.label}
                </a>
              ))}
              {session && <SavedRecipesNavLink className={styles.link} />}
              {isMember && (
                <>
                  <Link
                    to="/einkaufsliste"
                    className={styles.link}
                  >
                    Einkaufsliste
                  </Link>
                </>
              )}
              {!session && (
                <>
                  <a
                    href="/anmelden"
                    className={styles.link}
                  >
                    Anmelden
                  </a>
                  <a
                    href="/registrieren"
                    className={styles.link}
                  >
                    Registrieren
                  </a>
                </>
              )}
            </nav>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}

export { SiteHeader };
