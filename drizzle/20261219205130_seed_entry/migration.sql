CREATE TABLE "seed_entry" (
	"kind" text,
	"name" text,
	CONSTRAINT "seed_entry_pkey" PRIMARY KEY("kind","name"),
	CONSTRAINT "seed_entry_kind_check" CHECK ("kind" in ('ingredient', 'category'))
);
