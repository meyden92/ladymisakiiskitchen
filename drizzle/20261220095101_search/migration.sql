ALTER TABLE "recipe" ADD COLUMN "search_document" tsvector DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX "recipe_status_published_at_idx" ON "recipe" ("status","published_at");--> statement-breakpoint
CREATE INDEX "recipe_search_document_idx" ON "recipe" USING gin ("search_document");--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent SCHEMA public;--> statement-breakpoint
-- German stop words are dropped while they still have their umlauts ("für", "über"), then accents
-- go (ä → a, ß → ss), then the German stemmer runs, which also meets "Käse" and "Kaese" in 'kas'.
CREATE TEXT SEARCH DICTIONARY german_stop (TEMPLATE = simple, STOPWORDS = german, ACCEPT = false);--> statement-breakpoint
CREATE TEXT SEARCH CONFIGURATION jk_german (COPY = german);--> statement-breakpoint
ALTER TEXT SEARCH CONFIGURATION jk_german
  ALTER MAPPING FOR asciiword, asciihword, hword_asciipart, word, hword, hword_part
  WITH german_stop, public.unaccent, german_stem;--> statement-breakpoint
-- The one definition of a recipe's search document: title (A), tags and ingredient names (B), summary (C).
-- `refreshSearchDocuments` (src/db/queries/recipe-search.ts) and the backfill below both use it.
CREATE FUNCTION jk_recipe_search_document(target_id text) RETURNS tsvector
  LANGUAGE sql STABLE
  RETURN (
    SELECT setweight(to_tsvector('jk_german', r.title), 'A')
      || setweight(to_tsvector('jk_german', coalesce(
           (SELECT string_agg(t.name, ' ') FROM recipe_tag rt JOIN tag t ON t.id = rt.tag_id WHERE rt.recipe_id = r.id), '')), 'B')
      || setweight(to_tsvector('jk_german', coalesce(
           (SELECT string_agg(i.name, ' ') FROM ingredient_group g
              JOIN recipe_ingredient ri ON ri.group_id = g.id
              JOIN ingredient i ON i.id = ri.ingredient_id
            WHERE g.recipe_id = r.id), '')), 'B')
      || setweight(to_tsvector('jk_german', r.summary), 'C')
    FROM recipe r WHERE r.id = target_id
  );--> statement-breakpoint
UPDATE "recipe" SET "search_document" = jk_recipe_search_document("id");
