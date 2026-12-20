ALTER TABLE "user" ADD COLUMN "username" text;--> statement-breakpoint
CREATE UNIQUE INDEX "user_username_lower_idx" ON "user" (lower("username"));--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_username_length_check" CHECK (char_length("username") between 3 and 24);