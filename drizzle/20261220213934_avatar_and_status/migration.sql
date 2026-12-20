ALTER TABLE "user" ADD COLUMN "avatar_image_id" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "status" text;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_avatar_image_id_image_id_fkey" FOREIGN KEY ("avatar_image_id") REFERENCES "image"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_status_length_check" CHECK (char_length("status") between 1 and 80);