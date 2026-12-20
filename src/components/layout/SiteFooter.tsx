import { Link } from '@tanstack/react-router';
import { FOOTER_NAV } from './nav-links';
import styles from './SiteFooter.module.css';
import { SocialLinks } from './SocialLinks';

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
          <Link
            key={item.to}
            to={item.to}
            className={styles.link}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <div className={styles.social}>
        <SocialLinks />
      </div>
    </footer>
  );
}

export { SiteFooter };
