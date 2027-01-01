ALTER TABLE "candidate_profiles" ADD COLUMN "country" text;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD COLUMN "state" text;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD COLUMN "postal_code" text;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD COLUMN "willing_to_relocate" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD COLUMN "desired_job_types" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD COLUMN "desired_work_settings" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD COLUMN "desired_pay_min" integer;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD COLUMN "desired_pay_period" text;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD COLUMN "availability" text;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD COLUMN "work_authorized" boolean;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD COLUMN "requires_sponsorship" boolean;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD COLUMN "security_clearance" text;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD COLUMN "education_level" text;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD COLUMN "recent_job_title" text;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD COLUMN "recent_employer" text;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD CONSTRAINT "candidate_profiles_pay_period_check" CHECK ("candidate_profiles"."desired_pay_period" IN ('HOUR', 'DAY', 'WEEK', 'MONTH', 'YEAR'));--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD CONSTRAINT "candidate_profiles_availability_check" CHECK ("candidate_profiles"."availability" IN ('IMMEDIATELY', 'WITHIN_2_WEEKS', 'WITHIN_1_MONTH', 'MORE_THAN_1_MONTH'));--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD CONSTRAINT "candidate_profiles_clearance_check" CHECK ("candidate_profiles"."security_clearance" IN ('NONE', 'PUBLIC_TRUST', 'SECRET', 'TOP_SECRET', 'TS_SCI'));--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD CONSTRAINT "candidate_profiles_education_check" CHECK ("candidate_profiles"."education_level" IN ('HIGH_SCHOOL', 'ASSOCIATE', 'BACHELOR', 'MASTER', 'DOCTORATE', 'OTHER'));--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD CONSTRAINT "candidate_profiles_pay_min_check" CHECK ("candidate_profiles"."desired_pay_min" >= 0);