import { BarChart3 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ModulePlaceholder } from "@/components/module-placeholder";

export default async function StatisticsPage() {
  const t = await getTranslations("modules.statistics");

  return (
    <ModulePlaceholder
      title={t("title")}
      description={t("description")}
      icon={BarChart3}
    />
  );
}
