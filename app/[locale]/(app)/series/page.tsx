import { ListOrdered } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ModulePlaceholder } from "@/components/module-placeholder";

export default async function SeriesPage() {
  const t = await getTranslations("modules.series");

  return (
    <ModulePlaceholder
      title={t("title")}
      description={t("description")}
      icon={ListOrdered}
    />
  );
}
