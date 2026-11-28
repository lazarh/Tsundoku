import { DatabaseBackup } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ModulePlaceholder } from "@/components/module-placeholder";

export default async function BackupRestorePage() {
  const t = await getTranslations("modules.backupRestore");

  return (
    <ModulePlaceholder
      title={t("title")}
      description={t("description")}
      icon={DatabaseBackup}
    />
  );
}
