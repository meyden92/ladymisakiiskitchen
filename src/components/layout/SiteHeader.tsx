import { Link, useRouteContext } from '@tanstack/react-router';
import { MenuIcon } from 'lucide-react';
import { useState } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { HeaderAccountSlot } from './HeaderAccountSlot';
import styles from './SiteHeader.module.css';
import { SiteNav } from './SiteNav';

/** Logo, wordmark and the account slot; on a phone also the menu (sheet) with the navigation and a visitor sign-in. */
function SiteHeader() {
  const { session } = useRouteContext({ from: '__root__' });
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
          width={128}
          height={128}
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
            {/* Router links navigate without a page load, so a click on one closes the sheet. */}
            <div
              className={styles.sheetBody}
              onClick={(event) => {
                if (event.target instanceof Element && event.target.closest('a')) setMenuOpen(false);
              }}
            >
              <SiteNav />
              {!session && (
                <div className={styles.signIn}>
                  <Link
                    to="/anmelden"
                    className={styles.link}
                  >
                    Anmelden
                  </Link>
                  <Link
                    to="/registrieren"
                    className={styles.link}
                  >
                    Registrieren
                  </Link>
                </div>
              )}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}

export { SiteHeader };
