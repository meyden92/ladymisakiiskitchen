import { FOOTER_NAV } from './nav-links';
import styles from './SiteFooter.module.css';

function SiteFooter() {
  return (
    <footer
      className={styles.root}
      data-print="hide"
    >
      <nav
        aria-label="Rechtliches"
        className={styles.links}
      >
        {FOOTER_NAV.map((item) => (
          <a
            key={item.href}
            href={item.href}
            className={styles.link}
          >
            {item.label}
          </a>
        ))}
      </nav>
    </footer>
  );
}

export { SiteFooter };
