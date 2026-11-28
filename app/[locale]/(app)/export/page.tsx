import { Download } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ModulePlaceholder } from "@/components/module-placeholder";

export default async function ExportPage() {
  const t = await getTranslations("modules.export");

  return (
    <ModulePlaceholder
      title={t("title")}
      description={t("description")}
      icon={Download}
    />
  );
}
