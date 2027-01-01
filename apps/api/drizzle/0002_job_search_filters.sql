ALTER TABLE "jobs" ADD COLUMN "latitude" double precision;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "longitude" double precision;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "location_state" text;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "experience_level" text;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_experience_level_check" CHECK ("jobs"."experience_level" IS NULL OR "jobs"."experience_level" IN ('NO_EXPERIENCE', 'ENTRY', 'MID', 'SENIOR'));