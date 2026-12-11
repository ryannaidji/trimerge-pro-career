CREATE TABLE "ai_match_evaluations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"candidate_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"overall_score" integer NOT NULL,
	"recommendation" text NOT NULL,
	"confidence_score" integer NOT NULL,
	"confidence_level" text NOT NULL,
	"confidence_reason" text NOT NULL,
	"score_breakdown" jsonb NOT NULL,
	"matched_skills" text[] DEFAULT '{}'::text[] NOT NULL,
	"missing_skills" text[] DEFAULT '{}'::text[] NOT NULL,
	"required_skills_matched" text[] DEFAULT '{}'::text[] NOT NULL,
	"required_skills_missing" text[] DEFAULT '{}'::text[] NOT NULL,
	"preferred_skills_matched" text[] DEFAULT '{}'::text[] NOT NULL,
	"preferred_skills_missing" text[] DEFAULT '{}'::text[] NOT NULL,
	"strengths" text[] DEFAULT '{}'::text[] NOT NULL,
	"concerns" text[] DEFAULT '{}'::text[] NOT NULL,
	"evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"recruiter_summary" text NOT NULL,
	"detailed_recruiter_analysis" text NOT NULL,
	"candidate_message" text NOT NULL,
	"job_snapshot" jsonb NOT NULL,
	"resume_text_hash" text NOT NULL,
	"cover_letter_hash" text,
	"job_content_hash" text NOT NULL,
	"ai_model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"raw_response" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_match_evaluations_applicationId_unique" UNIQUE("application_id"),
	CONSTRAINT "ai_match_overall_score_check" CHECK ("ai_match_evaluations"."overall_score" BETWEEN 0 AND 100),
	CONSTRAINT "ai_match_confidence_score_check" CHECK ("ai_match_evaluations"."confidence_score" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE "applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"candidate_id" uuid,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"interest" text,
	"is_us_citizen" boolean,
	"cover_letter" text,
	"cover_letter_file_url" text,
	"cover_letter_public_id" text,
	"cover_letter_original_name" text,
	"cover_letter_mime_type" text,
	"cover_letter_size" integer,
	"cover_letter_extension" text,
	"cover_letter_text_extracted_at" timestamp with time zone,
	"cover_letter_parsing_status" text DEFAULT 'NOT_PROVIDED' NOT NULL,
	"cover_letter_parsing_error" text,
	"resume_file_url" text,
	"resume_public_id" text,
	"resume_original_name" text,
	"resume_mime_type" text,
	"resume_size" integer,
	"resume_extension" text,
	"resume_text" text,
	"resume_text_extracted_at" timestamp with time zone,
	"resume_parsing_status" text DEFAULT 'NOT_PROVIDED' NOT NULL,
	"resume_parsing_error" text,
	"ai_match_status" text DEFAULT 'NOT_STARTED' NOT NULL,
	"ai_evaluation_id" uuid,
	"ai_overall_score" integer,
	"ai_recommendation" text,
	"ai_evaluated_at" timestamp with time zone,
	"ai_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "applications_status_check" CHECK ("applications"."status" IN ('PENDING', 'REVIEWED', 'SHORTLISTED', 'INTERVIEWING', 'REJECTED', 'HIRED')),
	CONSTRAINT "applications_interest_check" CHECK ("applications"."interest" IS NULL OR "applications"."interest" IN ('YES', 'MAYBE', 'NO')),
	CONSTRAINT "applications_ai_score_check" CHECK ("applications"."ai_overall_score" IS NULL OR "applications"."ai_overall_score" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE "bookmarks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"candidate_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "candidate_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"headline" text,
	"skills" text[] DEFAULT '{}'::text[] NOT NULL,
	"experience_level" text,
	"location" text,
	"bio" text,
	"resume_url" text,
	"resume_public_id" text,
	"resume_original_name" text,
	"resume_mime_type" text,
	"resume_size" integer,
	"resume_extension" text,
	"resume_text" text,
	"resume_text_extracted_at" timestamp with time zone,
	"resume_parsing_status" text DEFAULT 'NOT_UPLOADED' NOT NULL,
	"resume_parsing_error" text,
	"resume_uploaded_at" timestamp with time zone,
	"portfolio_url" text,
	"linkedin_url" text,
	"github_url" text,
	"phone_number" text,
	"job_title_or_desired_role" text,
	"years_of_experience" text,
	"professional_summary" text,
	"searchable" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "candidate_profiles_userId_unique" UNIQUE("user_id"),
	CONSTRAINT "candidate_profiles_resume_parsing_check" CHECK ("candidate_profiles"."resume_parsing_status" IN ('NOT_UPLOADED', 'PENDING', 'SUCCESS', 'FAILED'))
);
--> statement-breakpoint
CREATE TABLE "employer_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"first_name" text,
	"last_name" text,
	"token_hash" text NOT NULL,
	"invited_by" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"accepted_user_id" uuid,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employer_invitations_tokenHash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "employer_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"company_name" text NOT NULL,
	"company_website" text,
	"company_size" text,
	"industry" text,
	"location" text,
	"about" text,
	"contact_email" text,
	"contact_phone" text,
	"your_role" text,
	"job_title" text,
	"company_overview" text,
	"benefits_and_opportunities" text,
	"primary_hiring_needs" text[] DEFAULT '{}'::text[] NOT NULL,
	"logo_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employer_profiles_userId_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employer_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"requirements" text,
	"location" text,
	"employment_type" text NOT NULL,
	"department" text NOT NULL,
	"salary_min" integer,
	"salary_max" integer,
	"currency" text DEFAULT 'USD',
	"location_type" text,
	"residency_required" boolean DEFAULT false NOT NULL,
	"us_citizen_required" boolean DEFAULT false NOT NULL,
	"number_of_hires" integer,
	"hiring_timeframe" text,
	"pay_display" text,
	"pay_rate" text,
	"benefits" text[] DEFAULT '{}'::text[] NOT NULL,
	"screening_questions" text[] DEFAULT '{}'::text[] NOT NULL,
	"application_settings" jsonb DEFAULT '{"method":"PLATFORM","resume":"OPTIONAL","fairChance":false,"backgroundCheck":false}'::jsonb NOT NULL,
	"skills" text[] DEFAULT '{}'::text[] NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jobs_status_check" CHECK ("jobs"."status" IN ('OPEN', 'CLOSED', 'DRAFT')),
	CONSTRAINT "jobs_employment_type_check" CHECK ("jobs"."employment_type" IN ('FULL_TIME', 'PART_TIME', 'CONTRACT', 'TEMPORARY', 'INTERNSHIP')),
	CONSTRAINT "jobs_department_check" CHECK ("jobs"."department" IN ('PROFESSIONAL_SERVICES', 'GOVERNMENT', 'TECHNOLOGY', 'FINANCE', 'ENGINEERING', 'HEALTHCARE', 'EMERGENCY_MANAGEMENT', 'ADMINISTRATION', 'DATA_ANALYTICS', 'CONSULTING', 'HR', 'NONPROFIT', 'MARKETING', 'SALES', 'DESIGN', 'OPERATIONS')),
	CONSTRAINT "jobs_number_of_hires_check" CHECK ("jobs"."number_of_hires" IS NULL OR "jobs"."number_of_hires" >= 1)
);
--> statement-breakpoint
CREATE TABLE "otp_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"code_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "otp_codes_type_check" CHECK ("otp_codes"."type" IN ('VERIFY_EMAIL', 'RESET_PASSWORD'))
);
--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"user_agent" text,
	"ip_address" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"account_type" text NOT NULL,
	"is_verified" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'PENDING_VERIFICATION' NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"phone" text,
	"company_name" text,
	"avatar_url" text,
	"last_login_at" timestamp with time zone,
	"agreed_to_terms_at" timestamp with time zone,
	"receive_updates" boolean DEFAULT false NOT NULL,
	"onboarding_step" integer DEFAULT 1 NOT NULL,
	"onboarding_completed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_account_type_check" CHECK ("users"."account_type" IN ('EMPLOYER', 'TALENT', 'ADMIN')),
	CONSTRAINT "users_status_check" CHECK ("users"."status" IN ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED'))
);
--> statement-breakpoint
ALTER TABLE "ai_match_evaluations" ADD CONSTRAINT "ai_match_evaluations_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_match_evaluations" ADD CONSTRAINT "ai_match_evaluations_candidate_id_users_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_match_evaluations" ADD CONSTRAINT "ai_match_evaluations_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_candidate_id_users_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookmarks" ADD CONSTRAINT "bookmarks_candidate_id_users_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookmarks" ADD CONSTRAINT "bookmarks_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_profiles" ADD CONSTRAINT "candidate_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employer_invitations" ADD CONSTRAINT "employer_invitations_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employer_invitations" ADD CONSTRAINT "employer_invitations_accepted_user_id_users_id_fk" FOREIGN KEY ("accepted_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employer_profiles" ADD CONSTRAINT "employer_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_employer_id_users_id_fk" FOREIGN KEY ("employer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "otp_codes" ADD CONSTRAINT "otp_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_match_job_score_idx" ON "ai_match_evaluations" USING btree ("job_id","overall_score" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "ai_match_candidate_created_idx" ON "ai_match_evaluations" USING btree ("candidate_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "ai_match_job_hash_idx" ON "ai_match_evaluations" USING btree ("job_id","job_content_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "applications_job_candidate_unique" ON "applications" USING btree ("job_id","candidate_id");--> statement-breakpoint
CREATE INDEX "applications_candidate_created_idx" ON "applications" USING btree ("candidate_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "applications_job_created_idx" ON "applications" USING btree ("job_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "applications_job_ai_score_idx" ON "applications" USING btree ("job_id","ai_overall_score" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "applications_ai_status_idx" ON "applications" USING btree ("ai_match_status");--> statement-breakpoint
CREATE UNIQUE INDEX "bookmarks_candidate_job_unique" ON "bookmarks" USING btree ("candidate_id","job_id");--> statement-breakpoint
CREATE INDEX "bookmarks_candidate_created_idx" ON "bookmarks" USING btree ("candidate_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "employer_invitations_email_idx" ON "employer_invitations" USING btree ("email");--> statement-breakpoint
CREATE INDEX "jobs_employer_created_idx" ON "jobs" USING btree ("employer_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "jobs_tags_idx" ON "jobs" USING gin ("tags");--> statement-breakpoint
CREATE INDEX "jobs_public_listing_idx" ON "jobs" USING btree ("status","employment_type","department","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "otp_codes_user_type_idx" ON "otp_codes" USING btree ("user_id","type");--> statement-breakpoint
CREATE INDEX "otp_codes_expires_idx" ON "otp_codes" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "refresh_tokens_user_idx" ON "refresh_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "refresh_tokens_hash_idx" ON "refresh_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "refresh_tokens_expires_idx" ON "refresh_tokens" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_unique" ON "users" USING btree (lower("email"));