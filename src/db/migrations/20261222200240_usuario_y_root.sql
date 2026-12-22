ALTER TYPE "public"."rol_usuario" ADD VALUE 'root' BEFORE 'admin';--> statement-breakpoint
ALTER TABLE "usuarios" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "usuario" text;--> statement-breakpoint
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_usuario_unique" UNIQUE("usuario");--> statement-breakpoint
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_usuario_o_email" CHECK ("usuarios"."usuario" is not null or "usuarios"."email" is not null);