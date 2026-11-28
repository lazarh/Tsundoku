import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins";
import nodemailer from "nodemailer";
import { prisma } from "@/lib/db";

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

/**
 * Sends the invitation link by email when SMTP is configured.
 * Without SMTP, the link is logged to the server console so the
 * invitation flow can still be exercised in development. Invitees
 * can also accept pending invitations from the Onboarding screen
 * after signing in with the invited email address.
 */
async function sendInvitationEmail(data: {
  id: string;
  email: string;
  organization: { name: string };
}) {
  const url = `${appUrl}/onboarding?invitationId=${data.id}`;
  const host = process.env.SMTP_HOST;

  if (!host) {
    console.info(
      `[invite] No SMTP configured. Invitation for ${data.email} (${data.organization.name}): ${url}`,
    );
    return;
  }

  const transporter = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASS
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM ?? "Tsundoku <no-reply@example.com>",
    to: data.email,
    subject: `Invitation to join "${data.organization.name}" on Tsundoku`,
    text: `You have been invited to join the family "${data.organization.name}" on Tsundoku.\n\nAccept the invitation: ${url}\n\nIf you don't have an account yet, sign up with this email address and accept the invitation from the onboarding screen.`,
  });
}

export const auth = betterAuth({
  appName: "Tsundoku",
  baseURL: appUrl,
  secret: process.env.AUTH_SECRET,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  // The e2e suite creates several accounts in quick succession; the default
  // 3-per-10s auth rate limit would otherwise reject the later sign-ups.
  rateLimit:
    process.env.E2E_DISABLE_RATE_LIMIT === "1" ? { enabled: false } : undefined,
  emailAndPassword: {
    enabled: true,
  },
  user: {
    additionalFields: {
      displayName: {
        type: "string",
        required: false,
        defaultValue: "",
      },
    },
  },
  plugins: [
    nextCookies(),
    organization({
      // Phase 1: any user may create a family; the app flow enforces
      // "one family per user" in the onboarding UI.
      allowUserToCreateOrganization: () => true,
      teams: { enabled: false },
      // Phase 1 has no email-verification flow; invitations are accepted
      // from the signed-in account's email address.
      requireEmailVerificationOnInvitation: false,
      sendInvitationEmail,
    }),
  ],
});
