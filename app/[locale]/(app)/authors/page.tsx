import { Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ModulePlaceholder } from "@/components/module-placeholder";

export default async function AuthorsPage() {
  const t = await getTranslations("modules.authors");

  return (
    <ModulePlaceholder
      title={t("title")}
      description={t("description")}
      icon={Users}
    />
  );
}
