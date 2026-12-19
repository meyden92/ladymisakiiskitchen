import { createFileRoute } from '@tanstack/react-router';
import { CookingPot } from 'lucide-react';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import styles from './index.module.css';

export const Route = createFileRoute('/')({
  component: HomePage,
});

function HomePage() {
  return (
    <div className={styles.root}>
      <h1 className={styles.title}>Willkommen in Juls Küche</h1>
      <p className={styles.lead}>Schön, dass du da bist! Hier teilt Jul ihre liebsten Rezepte.</p>
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CookingPot aria-hidden />
          </EmptyMedia>
          <EmptyTitle>Hier erscheinen bald Juls Rezepte</EmptyTitle>
          <EmptyDescription>Schau bald wieder vorbei.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </div>
  );
}
