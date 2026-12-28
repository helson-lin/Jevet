import { computed, List, signal, Text, View } from "nsh";
import { clearLogs, logs } from "../store/appStore";
import { Badge, Button, Card, SectionHeader, SegmentedTabs } from "../ui";

type LevelFilter = "all" | "info" | "warn" | "error";

export function LogsPage() {
  const filter = signal<LevelFilter>("all");

  const filteredLogs = computed(() => {
    const mode = filter();
    const all = logs();
    if (mode === "all") return all;
    return all.filter((entry) => entry.level === mode);
  });

  return (
    <View class="flex-1 bg-background">
      <SectionHeader
        title="Runtime Logs"
        subtitle="Structured diagnostics across TSX UI, Rust nshm bridge, and Blood cdylib"
        action={
          <View class="flex-row items-center gap-2">
            <SegmentedTabs<LevelFilter>
              label="Log level filter"
              value={filter()}
              onChange={filter.set}
              options={[
                { value: "all", label: "All" },
                { value: "info", label: "Info" },
                { value: "warn", label: "Warn" },
                { value: "error", label: "Error" },
              ]}
              class="w-60"
            />
            <Button
              label="Clear Logs"
              variant="secondary"
              size="sm"
              icon="trash"
              disabled={logs().length === 0}
              onPress={clearLogs}
            />
          </View>
        }
      />

      <View class="flex-1 p-5">
        <Card title={`Events (${filteredLogs().length})`} class="flex-1">
          <If
            when={filteredLogs().length > 0}
            else={
              <View class="flex-1 items-center justify-center py-10">
                <Text class="text-sm text-muted-foreground">No log entries match this filter.</Text>
              </View>
            }
          >
            <List
              each={filteredLogs()}
              keyExtractor={(entry) => entry.id}
              estimatedItemSize={36}
              class="flex-1"
            >
              {(entry) => (
                <View class="flex-row items-center gap-2.5 border-b border-border py-2">
                  <Text class="w-16 font-mono text-xs text-muted-foreground">{entry().time}</Text>
                  <Badge
                    label={entry().level.toUpperCase()}
                    tone={
                      entry().level === "error"
                        ? "destructive"
                        : entry().level === "warn"
                          ? "warning"
                          : "neutral"
                    }
                  />
                  <Text class="w-20 font-mono text-xs font-medium text-foreground">
                    {entry().scope}
                  </Text>
                  <Text class="flex-1 font-mono text-xs text-foreground">{entry().message}</Text>
                </View>
              )}
            </List>
          </If>
        </Card>
      </View>
    </View>
  );
}
