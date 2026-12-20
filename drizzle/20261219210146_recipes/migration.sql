CREATE TABLE "image" (
	"id" text PRIMARY KEY,
	"original_key" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"variant_widths" integer[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ingredient_group" (
	"id" text PRIMARY KEY,
	"recipe_id" text NOT NULL,
	"name" text,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipe" (
	"id" text PRIMARY KEY,
	"slug" text NOT NULL UNIQUE,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"cover_image_id" text,
	"base_servings" integer NOT NULL,
	"prep_minutes" integer,
	"cook_minutes" integer,
	"rest_minutes" integer,
	"difficulty" text NOT NULL,
	"category_id" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipe_base_servings_check" CHECK ("base_servings" > 0),
	CONSTRAINT "recipe_minutes_check" CHECK ("prep_minutes" >= 0 and "cook_minutes" >= 0 and "rest_minutes" >= 0),
	CONSTRAINT "recipe_difficulty_check" CHECK ("difficulty" in ('easy', 'medium', 'hard')),
	CONSTRAINT "recipe_status_check" CHECK ("status" in ('draft', 'published'))
);
--> statement-breakpoint
CREATE TABLE "recipe_ingredient" (
	"id" text PRIMARY KEY,
	"group_id" text NOT NULL,
	"ingredient_id" text NOT NULL,
	"amount" numeric,
	"unit" text,
	"note" text,
	"position" integer NOT NULL,
	CONSTRAINT "recipe_ingredient_amount_check" CHECK ("amount" > 0),
	CONSTRAINT "recipe_ingredient_unit_check" CHECK ("unit" in ('g', 'kg', 'ml', 'l', 'TL', 'EL', 'Tasse', 'Stück', 'Prise', 'Bund', 'Packung', 'Dose')),
	CONSTRAINT "recipe_ingredient_quantity_check" CHECK (("amount" is null) = ("unit" is null))
);
--> statement-breakpoint
CREATE TABLE "recipe_step" (
	"id" text PRIMARY KEY,
	"recipe_id" text NOT NULL,
	"position" integer NOT NULL,
	"text" text NOT NULL,
	"image_id" text
);
--> statement-breakpoint
CREATE TABLE "recipe_tag" (
	"recipe_id" text,
	"tag_id" text,
	CONSTRAINT "recipe_tag_pkey" PRIMARY KEY("recipe_id","tag_id")
);
--> statement-breakpoint
CREATE INDEX "ingredient_group_recipe_id_idx" ON "ingredient_group" ("recipe_id");--> statement-breakpoint
CREATE INDEX "recipe_category_id_idx" ON "recipe" ("category_id");--> statement-breakpoint
CREATE INDEX "recipe_ingredient_group_id_idx" ON "recipe_ingredient" ("group_id");--> statement-breakpoint
CREATE INDEX "recipe_ingredient_ingredient_id_idx" ON "recipe_ingredient" ("ingredient_id");--> statement-breakpoint
CREATE INDEX "recipe_step_recipe_id_idx" ON "recipe_step" ("recipe_id");--> statement-breakpoint
CREATE INDEX "recipe_tag_tag_id_idx" ON "recipe_tag" ("tag_id");--> statement-breakpoint
ALTER TABLE "ingredient_group" ADD CONSTRAINT "ingredient_group_recipe_id_recipe_id_fkey" FOREIGN KEY ("recipe_id") REFERENCES "recipe"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recipe" ADD CONSTRAINT "recipe_cover_image_id_image_id_fkey" FOREIGN KEY ("cover_image_id") REFERENCES "image"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "recipe" ADD CONSTRAINT "recipe_category_id_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "category"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "recipe_ingredient" ADD CONSTRAINT "recipe_ingredient_group_id_ingredient_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ingredient_group"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recipe_ingredient" ADD CONSTRAINT "recipe_ingredient_ingredient_id_ingredient_id_fkey" FOREIGN KEY ("ingredient_id") REFERENCES "ingredient"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "recipe_step" ADD CONSTRAINT "recipe_step_recipe_id_recipe_id_fkey" FOREIGN KEY ("recipe_id") REFERENCES "recipe"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recipe_step" ADD CONSTRAINT "recipe_step_image_id_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "image"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "recipe_tag" ADD CONSTRAINT "recipe_tag_recipe_id_recipe_id_fkey" FOREIGN KEY ("recipe_id") REFERENCES "recipe"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recipe_tag" ADD CONSTRAINT "recipe_tag_tag_id_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tag"("id") ON DELETE CASCADE;