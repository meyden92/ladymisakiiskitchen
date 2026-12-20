CREATE TABLE "shopping_list_check" (
	"user_id" text,
	"line_key" text,
	CONSTRAINT "shopping_list_check_pkey" PRIMARY KEY("user_id","line_key")
);
--> statement-breakpoint
CREATE TABLE "shopping_list_item" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"text" text NOT NULL,
	"checked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shopping_list_item_text_check" CHECK (char_length("text") between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE "shopping_list_recipe" (
	"user_id" text,
	"recipe_id" text,
	"servings" integer NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shopping_list_recipe_pkey" PRIMARY KEY("user_id","recipe_id"),
	CONSTRAINT "shopping_list_recipe_servings_check" CHECK ("servings" > 0)
);
--> statement-breakpoint
CREATE INDEX "shopping_list_item_user_id_idx" ON "shopping_list_item" ("user_id");--> statement-breakpoint
CREATE INDEX "shopping_list_recipe_recipe_id_idx" ON "shopping_list_recipe" ("recipe_id");--> statement-breakpoint
ALTER TABLE "shopping_list_check" ADD CONSTRAINT "shopping_list_check_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "shopping_list_item" ADD CONSTRAINT "shopping_list_item_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "shopping_list_recipe" ADD CONSTRAINT "shopping_list_recipe_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "shopping_list_recipe" ADD CONSTRAINT "shopping_list_recipe_recipe_id_recipe_id_fkey" FOREIGN KEY ("recipe_id") REFERENCES "recipe"("id") ON DELETE CASCADE;