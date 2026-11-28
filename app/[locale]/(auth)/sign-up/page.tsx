import { getTranslations } from "next-intl/server";
import { SignUpForm } from "@/components/auth/sign-up-form";

export default async function SignUpPage() {
  const t = await getTranslations("auth");
  const inviteRequired = Boolean(
    process.env.REGISTRATION_INVITE_CODE?.trim(),
  );

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("signUpTitle")}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("signUpSubtitle")}</p>
      <div className="mt-8">
        <SignUpForm inviteRequired={inviteRequired} />
      </div>
    </div>
  );
}
