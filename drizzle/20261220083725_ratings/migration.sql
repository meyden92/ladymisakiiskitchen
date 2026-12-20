CREATE TABLE "rating" (
	"user_id" text,
	"recipe_id" text,
	"stars" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rating_pkey" PRIMARY KEY("user_id","recipe_id"),
	CONSTRAINT "rating_stars_check" CHECK ("stars" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "recipe" ADD COLUMN "rating_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "recipe" ADD COLUMN "rating_avg" numeric(3,2);--> statement-breakpoint
ALTER TABLE "recipe" ADD COLUMN "popularity_score" numeric DEFAULT '0' NOT NULL;--> statement-breakpoint
CREATE INDEX "rating_recipe_id_idx" ON "rating" ("recipe_id");--> statement-breakpoint
CREATE INDEX "recipe_popularity_score_idx" ON "recipe" ("popularity_score");--> statement-breakpoint
ALTER TABLE "rating" ADD CONSTRAINT "rating_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "rating" ADD CONSTRAINT "rating_recipe_id_recipe_id_fkey" FOREIGN KEY ("recipe_id") REFERENCES "recipe"("id") ON DELETE CASCADE;