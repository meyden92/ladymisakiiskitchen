import { SOCIAL_LINKS } from './nav-links';
import styles from './SocialLinks.module.css';

/** Icon links to the site's channels; the navigation and the footer both render it. */
function SocialLinks() {
  return (
    <ul className={styles.list}>
      {SOCIAL_LINKS.map((link) => (
        <li key={link.platform}>
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={link.label}
            className={styles.link}
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden
              className={styles.icon}
            >
              <path
                d={link.iconPath}
                fill="currentColor"
              />
            </svg>
          </a>
        </li>
      ))}
    </ul>
  );
}

export { SocialLinks };
