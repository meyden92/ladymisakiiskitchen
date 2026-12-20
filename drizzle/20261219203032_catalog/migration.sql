CREATE TABLE "category" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"slug" text NOT NULL UNIQUE,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ingredient" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"aisle" text NOT NULL,
	"density_g_per_ml" numeric,
	"kcal_per_100g" numeric,
	"protein_g_per_100g" numeric,
	"fat_g_per_100g" numeric,
	"carbs_g_per_100g" numeric,
	"source" text NOT NULL,
	"fdc_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ingredient_aisle_check" CHECK ("aisle" in ('produce', 'bakery', 'chilled', 'meat_fish', 'frozen', 'dry_baking', 'spices_oils', 'canned', 'drinks', 'other')),
	CONSTRAINT "ingredient_source_check" CHECK ("source" in ('usda', 'manual')),
	CONSTRAINT "ingredient_density_check" CHECK ("density_g_per_ml" > 0),
	CONSTRAINT "ingredient_per_100g_check" CHECK ("kcal_per_100g" >= 0 and "protein_g_per_100g" >= 0 and "fat_g_per_100g" >= 0 and "carbs_g_per_100g" >= 0)
);
--> statement-breakpoint
CREATE TABLE "ingredient_unit_weight" (
	"ingredient_id" text,
	"unit" text,
	"grams" numeric NOT NULL,
	CONSTRAINT "ingredient_unit_weight_pkey" PRIMARY KEY("ingredient_id","unit"),
	CONSTRAINT "ingredient_unit_weight_unit_check" CHECK ("unit" in ('Stück', 'Prise', 'Bund', 'Packung', 'Dose')),
	CONSTRAINT "ingredient_unit_weight_grams_check" CHECK ("grams" > 0)
);
--> statement-breakpoint
CREATE TABLE "tag" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"slug" text NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE UNIQUE INDEX "category_name_lower_key" ON "category" (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "ingredient_name_lower_key" ON "ingredient" (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "tag_name_lower_key" ON "tag" (lower("name"));--> statement-breakpoint
ALTER TABLE "ingredient_unit_weight" ADD CONSTRAINT "ingredient_unit_weight_ingredient_id_ingredient_id_fkey" FOREIGN KEY ("ingredient_id") REFERENCES "ingredient"("id") ON DELETE CASCADE;