import { Scroll, Text, View } from "nsh";
import {
  clearOrtSessionCache,
  coreStatus,
  formatBytes,
  models,
  modelsLoading,
  refreshModels,
  settings,
  updateSettings,
  warmupModel,
} from "../store/appStore";
import { Badge, Button, Card, SectionHeader } from "../ui";

export function ModelsPage() {
  return (
    <View class="flex-1 bg-background">
      <SectionHeader
        title="ONNX Models & Session Cache"
        subtitle="MD5 checksum verification with .md5 sidecar cache and 3-slot LRU OrtSession reuse"
        action={
          <View class="flex-row items-center gap-2">
            <Badge
              label={`Cached Sessions: ${coreStatus().cachedSessions}/3`}
              tone={coreStatus().cachedSessions > 0 ? "primary" : "neutral"}
            />
            <Button
              label="Clear Cache"
              variant="secondary"
              size="sm"
              icon="trash"
              disabled={coreStatus().cachedSessions === 0}
              onPress={() => {
                void clearOrtSessionCache();
              }}
            />
            <Button
              label="Scan Directory"
              variant="primary"
              size="sm"
              icon="refresh"
              busy={modelsLoading()}
              onPress={() => {
                void refreshModels();
              }}
            />
          </View>
        }
      />

      <Scroll class="flex-1 p-5">
        <View class="gap-3">
          <Card
            title="Model Directory"
            description={settings().modelDir}
          >
            <Text class="text-xs text-muted-foreground">
              Place downloaded .onnx weights in this folder. Blood verifies each model&apos;s RFC 1321 MD5
              and writes a .md5 sidecar for fast subsequent startups.
            </Text>
          </Card>

          <If
            when={models().length > 0}
            else={
              <Card>
                <Text class="text-sm text-muted-foreground">
                  No scan results yet. Click Scan Directory once Blood core is loaded.
                </Text>
              </Card>
            }
          >
            <Each of={models()} key={(m) => m.filename}>
              {(model) => (
                <Card>
                  <View class="flex-row items-center justify-between gap-4">
                    <View class="flex-1 gap-1">
                      <View class="flex-row items-center gap-2">
                        <Text class="text-sm font-semibold text-foreground">
                          {model().filename}
                        </Text>
                        <Badge
                          label={
                            model().downloaded
                              ? "Verified"
                              : model().exists
                                ? "Checksum Mismatch"
                                : "Not Downloaded"
                          }
                          tone={
                            model().downloaded
                              ? "success"
                              : model().exists
                                ? "destructive"
                                : "neutral"
                          }
                        />
                        <If when={settings().selectedModel === model().filename}>
                          <Badge label="Active" tone="primary" />
                        </If>
                      </View>
                      <Text class="text-xs font-mono text-muted-foreground">
                        {`${model().width}×${model().height} · ${model().sizeLabel} · norm=${model().normMode} · license=${model().license}`}
                      </Text>
                      <Text class="text-xs font-mono text-muted-foreground">
                        {`MD5: ${model().expectedMd5}${model().fileSize > 0 ? ` · on disk: ${formatBytes(model().fileSize)}` : ""}`}
                      </Text>
                    </View>

                    <View class="flex-row items-center gap-2">
                      <Button
                        label="Use Model"
                        variant={settings().selectedModel === model().filename ? "primary" : "secondary"}
                        size="sm"
                        onPress={() => {
                          void updateSettings({ selectedModel: model().filename });
                        }}
                      />
                      <Button
                        label="Warmup"
                        variant="ghost"
                        size="sm"
                        disabled={!model().downloaded || !coreStatus().ortInitialized}
                        onPress={() => {
                          void warmupModel(model().path);
                        }}
                      />
                    </View>
                  </View>
                </Card>
              )}
            </Each>
          </If>
        </View>
      </Scroll>
    </View>
  );
}
