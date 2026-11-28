import { Archive } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ModulePlaceholder } from "@/components/module-placeholder";

export default async function ArchivePage() {
  const t = await getTranslations("modules.archive");

  return (
    <ModulePlaceholder
      title={t("title")}
      description={t("description")}
      icon={Archive}
    />
  );
}
