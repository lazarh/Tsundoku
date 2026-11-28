import { Heart } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ModulePlaceholder } from "@/components/module-placeholder";

export default async function ToAcquirePage() {
  const t = await getTranslations("modules.toAcquire");

  return (
    <ModulePlaceholder
      title={t("title")}
      description={t("description")}
      icon={Heart}
    />
  );
}
