import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, notFound } from '@tanstack/react-router';
import { useState } from 'react';
import { NotFoundPage } from '@/components/layout/NotFoundPage';
import { MarkdownBody } from '@/components/pages/PageView';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAppMutation } from '@/hooks/use-app-mutation';
import { queryKeys } from '@/libs/query-keys';
import { PAGE_BODY_MAX_LENGTH, type PageSlug, pageSlugSchema } from '@/schemas/page-schema';
import { getPageForEditing, previewPage, savePage } from '@/server/fns/pages';
import styles from './seiten.module.css';

const pageForEditingQuery = (slug: PageSlug) =>
  queryOptions({ queryKey: queryKeys.pages.edit(slug), queryFn: () => getPageForEditing({ data: { slug } }) });

export const Route = createFileRoute('/_author/verwaltung/seiten/$slug')({
  loader: async ({ context, params }) => {
    const slug = pageSlugSchema.safeParse(params.slug);
    if (!slug.success) throw notFound();
    const page = await context.queryClient.ensureQueryData(pageForEditingQuery(slug.data));
    return { title: page.title };
  },
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.title ?? 'Seite'} | Verwaltung | JulsKitchen` }] }),
  notFoundComponent: NotFoundPage,
  component: PageEditorPage,
});

function PageEditorPage() {
  // The loader let only a known slug through.
  const slug = pageSlugSchema.parse(Route.useParams().slug);
  const { data } = useSuspenseQuery(pageForEditingQuery(slug));
  const [title, setTitle] = useState(data.title);
  const [bodyMarkdown, setBodyMarkdown] = useState(data.bodyMarkdown);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const save = useAppMutation(savePage, { invalidates: [queryKeys.pages.all], successMessage: 'Die Seite ist gespeichert.' });
  const preview = useAppMutation(previewPage, { onSuccess: ({ html }) => setPreviewHtml(html) });

  return (
    <form
      className={styles.editor}
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({ slug, title, bodyMarkdown });
      }}
    >
      <h1 className={styles.title}>{data.title} bearbeiten</h1>
      <div className={styles.field}>
        <Label htmlFor="page-title">Titel</Label>
        <Input
          id="page-title"
          value={title}
          required
          maxLength={100}
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>
      <Tabs
        defaultValue="text"
        onValueChange={(tab) => {
          if (tab !== 'preview') return;
          setPreviewHtml(null);
          preview.mutate({ bodyMarkdown });
        }}
      >
        <TabsList>
          <TabsTrigger value="text">Text</TabsTrigger>
          <TabsTrigger value="preview">Vorschau</TabsTrigger>
        </TabsList>
        <TabsContent
          value="text"
          className={styles.field}
        >
          <Label htmlFor="page-body">Text (Markdown)</Label>
          <Textarea
            id="page-body"
            rows={20}
            maxLength={PAGE_BODY_MAX_LENGTH}
            aria-describedby="page-body-hint"
            value={bodyMarkdown}
            onChange={(event) => setBodyMarkdown(event.target.value)}
          />
          <p
            id="page-body-hint"
            className={styles.hint}
          >
            „## Überschrift“, „- Listenpunkt“, „**fett**“, „*kursiv*“ und „[Linktext](https://…)“. HTML wird nicht übernommen.
          </p>
        </TabsContent>
        <TabsContent
          value="preview"
          className={styles.preview}
        >
          {previewHtml === null ? <Spinner /> : <MarkdownBody html={previewHtml} />}
        </TabsContent>
      </Tabs>
      <div>
        <Button
          type="submit"
          disabled={save.isPending}
        >
          Speichern
        </Button>
      </div>
    </form>
  );
}
