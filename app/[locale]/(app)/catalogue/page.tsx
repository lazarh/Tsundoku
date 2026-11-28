import { BookOpen } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ModulePlaceholder } from "@/components/module-placeholder";

export default async function CataloguePage() {
  const t = await getTranslations("modules.catalogue");

  return (
    <ModulePlaceholder
      title={t("title")}
      description={t("description")}
      icon={BookOpen}
    />
  );
}
