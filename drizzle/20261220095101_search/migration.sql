ALTER TABLE "recipe" ADD COLUMN "search_document" tsvector DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX "recipe_status_published_at_idx" ON "recipe" ("status","published_at");--> statement-breakpoint
CREATE INDEX "recipe_search_document_idx" ON "recipe" USING gin ("search_document");--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent;--> statement-breakpoint
-- Accents dropped (ä → a, ß → ss); the `german` stemmer then meets "Käse" and "Kaese" in 'kas'.
-- Immutable so an index may use it; `unaccent()` itself is only stable because its dictionary is looked up by name.
CREATE FUNCTION jk_unaccent(input text) RETURNS text
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
  RETURN public.unaccent('public.unaccent'::regdictionary, input);--> statement-breakpoint
-- The one definition of a recipe's search document: title (A), tags and ingredient names (B), summary (C).
-- `refreshSearchDocuments` (src/db/queries/recipe-search.ts) and the backfill below both use it.
CREATE FUNCTION jk_recipe_search_document(target_id text) RETURNS tsvector
  LANGUAGE sql STABLE
  RETURN (
    SELECT setweight(to_tsvector('german', jk_unaccent(r.title)), 'A')
      || setweight(to_tsvector('german', jk_unaccent(coalesce(
           (SELECT string_agg(t.name, ' ') FROM recipe_tag rt JOIN tag t ON t.id = rt.tag_id WHERE rt.recipe_id = r.id), ''))), 'B')
      || setweight(to_tsvector('german', jk_unaccent(coalesce(
           (SELECT string_agg(i.name, ' ') FROM ingredient_group g
              JOIN recipe_ingredient ri ON ri.group_id = g.id
              JOIN ingredient i ON i.id = ri.ingredient_id
            WHERE g.recipe_id = r.id), ''))), 'B')
      || setweight(to_tsvector('german', jk_unaccent(r.summary)), 'C')
    FROM recipe r WHERE r.id = target_id
  );--> statement-breakpoint
UPDATE "recipe" SET "search_document" = jk_recipe_search_document("id");
