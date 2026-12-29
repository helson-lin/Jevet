import { Clipboard, Text, View } from "nsh";
import { Button as BaseButton, Dialog, Input } from "nsh/base";
import { t } from "../i18n";
import { showToast } from "../store/appStore";
import {
  importWorkflowJson,
  workflowJsonDraft,
  workflowJsonModalOpen,
} from "../store/workflowStore";
import { Button, Icon, motion } from "../ui";

export function WorkflowJsonDialog() {
  const handleCopy = async () => {
    try {
      await Clipboard.writeText(workflowJsonDraft());
      showToast(t("jsonCopied"), "success");
    } catch {
      showToast(t("jsonCopied"), "info");
    }
  };

  const handleImport = () => {
    if (importWorkflowJson(workflowJsonDraft())) {
      workflowJsonModalOpen.set(false);
    }
  };

  return (
    <Dialog
      open={workflowJsonModalOpen()}
      onOpenChange={({ open }) => {
        if (!open) workflowJsonModalOpen.set(false);
      }}
      closeOnEscape
      closeOnBackdropPress
      backdropClass="bg-black/45"
      class="m-auto w-124 max-w-[94%] max-h-[86%] overflow-hidden rounded-2xl border border-border bg-popover p-5 shadow-2xl"
    >
      <View class="gap-3">
        <View class="flex-row items-center justify-between">
          <Text class="text-base font-semibold text-popover-foreground">
            {t("importWorkflowJson")}
          </Text>
          <BaseButton
            accessibilityLabel={t("close")}
            onPress={() => workflowJsonModalOpen.set(false)}
            class={`size-7 items-center justify-center rounded-md hover:bg-secondary/80 ${motion.colorFade}`}
          >
            <Icon name="x" size={15} tone="muted" />
          </BaseButton>
        </View>

        <Input
          testID="wf-json-input"
          multiline
          value={workflowJsonDraft()}
          onChange={({ value }) => workflowJsonDraft.set(value)}
          class="h-64 rounded-xl border border-border bg-surface-inset p-3 font-mono text-xs text-foreground"
        />

        <View class="flex-row items-center justify-end gap-2 pt-1">
          <Button
            label={t("copyJson")}
            variant="secondary"
            size="sm"
            icon="copy"
            onPress={() => void handleCopy()}
          />
          <Button
            testID="wf-json-import-btn"
            label={t("applyJson")}
            variant="primary"
            size="sm"
            onPress={handleImport}
          />
        </View>
      </View>
    </Dialog>
  );
}
