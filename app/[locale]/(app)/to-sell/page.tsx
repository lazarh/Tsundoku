import { Tag } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ModulePlaceholder } from "@/components/module-placeholder";

export default async function ToSellPage() {
  const t = await getTranslations("modules.toSell");

  return (
    <ModulePlaceholder
      title={t("title")}
      description={t("description")}
      icon={Tag}
    />
  );
}
