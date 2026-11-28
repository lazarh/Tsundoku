import { getTranslations } from "next-intl/server";
import { SignInForm } from "@/components/auth/sign-in-form";

export default async function SignInPage() {
  const t = await getTranslations("auth");

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("signInTitle")}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("signInSubtitle")}</p>
      <div className="mt-8">
        <SignInForm />
      </div>
    </div>
  );
}
