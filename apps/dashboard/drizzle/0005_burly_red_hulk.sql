CREATE TABLE "study_assignments" (
	"study_id" text NOT NULL,
	"slot" text NOT NULL,
	"item_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reassigned_from" text,
	"first_opened_at" timestamp with time zone,
	"last_opened_at" timestamp with time zone,
	CONSTRAINT "study_assignments_study_id_slot_item_id_pk" PRIMARY KEY("study_id","slot","item_id"),
	CONSTRAINT "study_assignments_one_item_per_position" UNIQUE("study_id","slot","position"),
	CONSTRAINT "study_assignments_position_not_negative" CHECK ("study_assignments"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "study_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"study_id" text NOT NULL,
	"kind" text NOT NULL,
	"program_id" text NOT NULL,
	"tier" text NOT NULL,
	"seen" boolean NOT NULL,
	"model_id" text NOT NULL,
	"detail_picture" text NOT NULL,
	"semantic_picture" text NOT NULL,
	"concept_picture" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "study_items_one_per_zoom" UNIQUE("study_id","program_id","model_id")
);
--> statement-breakpoint
CREATE TABLE "study_participants" (
	"study_id" text NOT NULL,
	"slot" text NOT NULL,
	"user_id" text,
	"consented_at" timestamp with time zone,
	"experience" text,
	"experience_asked_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"closing_comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "study_participants_study_id_slot_pk" PRIMARY KEY("study_id","slot"),
	CONSTRAINT "study_participants_one_slot_per_user" UNIQUE("study_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "study_reviews" (
	"study_id" text NOT NULL,
	"slot" text NOT NULL,
	"item_id" uuid NOT NULL,
	"user_id" text,
	"semantic_faithful" smallint NOT NULL,
	"semantic_complete" smallint NOT NULL,
	"concept_faithful" smallint NOT NULL,
	"concept_complete" smallint NOT NULL,
	"concept_count" text NOT NULL,
	"grouping_comment" text,
	"useful" smallint NOT NULL,
	"comment" text,
	"opened_at" timestamp with time zone NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "study_reviews_study_id_slot_item_id_pk" PRIMARY KEY("study_id","slot","item_id"),
	CONSTRAINT "study_reviews_ratings_1_to_5" CHECK ("study_reviews"."semantic_faithful" BETWEEN 1 AND 5 AND "study_reviews"."semantic_complete" BETWEEN 1 AND 5 AND "study_reviews"."concept_faithful" BETWEEN 1 AND 5 AND "study_reviews"."concept_complete" BETWEEN 1 AND 5 AND "study_reviews"."useful" BETWEEN 1 AND 5)
);
--> statement-breakpoint
ALTER TABLE "study_assignments" ADD CONSTRAINT "study_assignments_item_id_study_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."study_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_assignments" ADD CONSTRAINT "study_assignments_participant_fk" FOREIGN KEY ("study_id","slot") REFERENCES "public"."study_participants"("study_id","slot") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_participants" ADD CONSTRAINT "study_participants_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_reviews" ADD CONSTRAINT "study_reviews_item_id_study_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."study_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_reviews" ADD CONSTRAINT "study_reviews_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_reviews" ADD CONSTRAINT "study_reviews_participant_fk" FOREIGN KEY ("study_id","slot") REFERENCES "public"."study_participants"("study_id","slot") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_reviews" ADD CONSTRAINT "study_reviews_assignment_fk" FOREIGN KEY ("study_id","slot","item_id") REFERENCES "public"."study_assignments"("study_id","slot","item_id") ON DELETE restrict ON UPDATE no action;