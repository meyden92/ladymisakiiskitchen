CREATE TABLE "recipe_note" (
	"user_id" text,
	"recipe_id" text,
	"text" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipe_note_pkey" PRIMARY KEY("user_id","recipe_id"),
	CONSTRAINT "recipe_note_text_check" CHECK (char_length("text") between 1 and 5000)
);
--> statement-breakpoint
CREATE TABLE "saved_recipe" (
	"user_id" text,
	"recipe_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "saved_recipe_pkey" PRIMARY KEY("user_id","recipe_id")
);
--> statement-breakpoint
CREATE INDEX "recipe_note_recipe_id_idx" ON "recipe_note" ("recipe_id");--> statement-breakpoint
CREATE INDEX "saved_recipe_recipe_id_idx" ON "saved_recipe" ("recipe_id");--> statement-breakpoint
ALTER TABLE "recipe_note" ADD CONSTRAINT "recipe_note_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recipe_note" ADD CONSTRAINT "recipe_note_recipe_id_recipe_id_fkey" FOREIGN KEY ("recipe_id") REFERENCES "recipe"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "saved_recipe" ADD CONSTRAINT "saved_recipe_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "saved_recipe" ADD CONSTRAINT "saved_recipe_recipe_id_recipe_id_fkey" FOREIGN KEY ("recipe_id") REFERENCES "recipe"("id") ON DELETE CASCADE;