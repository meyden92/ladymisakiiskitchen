CREATE TABLE "page" (
	"slug" text PRIMARY KEY,
	"title" text NOT NULL,
	"body_markdown" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "page_slug_check" CHECK ("slug" in ('ueber-mich', 'impressum', 'datenschutz'))
);
