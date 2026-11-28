import { Layers } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ModulePlaceholder } from "@/components/module-placeholder";

export default async function CollectionsPage() {
  const t = await getTranslations("modules.collections");

  return (
    <ModulePlaceholder
      title={t("title")}
      description={t("description")}
      icon={Layers}
    />
  );
}
