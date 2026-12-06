ALTER TABLE "commitments" ADD COLUMN IF NOT EXISTS "name" text;
--> statement-breakpoint
ALTER TABLE "commitments" ADD COLUMN IF NOT EXISTS "share_note" boolean DEFAULT false NOT NULL;
