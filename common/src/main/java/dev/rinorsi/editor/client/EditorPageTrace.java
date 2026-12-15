package dev.rinorsi.editor.client;

import dev.rinorsi.editor.EditorI18n;

import com.google.gson.JsonElement;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.StringJoiner;
import java.util.function.LongSupplier;

/** One local Document load, including reloads. Neither marker claims a GPU presentation. */
final class EditorPageTrace {
    private final EditorUiLog log;
    private final LongSupplier clock;
    private final long started;
    private final LinkedHashMap<String, Double> stages = new LinkedHashMap<>();
    private double scriptsMs = -1, bootMs = -1, frameMs = -1;
    private boolean reported;
    private String workStage;
    private boolean working;

    EditorPageTrace(EditorUiLog log, LongSupplier clock) {
        this(log, clock, clock.getAsLong());
    }

    EditorPageTrace(EditorUiLog log, LongSupplier clock, long started) {
        this.log = log; this.clock = clock; this.started = started;
    }

    void accept(JsonElement value) {
        if (value == null || !value.isJsonObject()) return;
        var object = value.getAsJsonObject();
        var phase = object.get("phase");
        if (phase == null || !phase.isJsonPrimitive() || !phase.getAsJsonPrimitive().isString()) return;
        String stage = phase.getAsString();
        if (stage.equals("work")) { work(object); return; }
        if (reported) return;
        if (stage.equals("scripts_start") && scriptsMs < 0 && bootMs < 0) scriptsMs = elapsedMs();
        else if (stage.equals("boot") && bootMs < 0) {
            bootMs = elapsedMs();
            if (object.get("renderStages") instanceof com.google.gson.JsonObject render) {
                for (String part : java.util.List.of("topbar", "shell", "hero", "tabbar", "cards", "footer", "layout")) {
                    var elapsed = render.get(part);
                    if (elapsed != null && elapsed.isJsonPrimitive() && elapsed.getAsJsonPrimitive().isNumber())
                        record("item.render." + part, elapsed.getAsDouble());
                }
            }
        }
        else if (stage.equals("first_frame_callback") && bootMs >= 0) {
            frameMs = elapsedMs();
            finish("ready");
        }
    }

    void recordNanos(String stage, long nanos) {
        record(stage, Math.max(0, nanos) / 1_000_000.0);
    }

    private void record(String stage, double millis) {
        if (!reported && Double.isFinite(millis) && millis >= 0 && (stages.size() < 32 || stages.containsKey(stage))) {
            stages.merge(stage, millis, Double::sum);
        }
    }

    private double elapsedMs() { return Math.max(0, clock.getAsLong() - started) / 1_000_000.0; }

    void finish(String status) {
        if (reported) return;
        reported = true;
        boolean slow = frameMs >= 250;
        var phases = new StringJoiner(",", "{", "}");
        stages.forEach((stage, millis) -> phases.add(stage + "=" + format(millis)));
        log.perf(slow ? EditorUiLog.Level.WARN : EditorUiLog.Level.INFO,
                "[CAD-Editor-Perf] page=cadeditor:ui/index.html status=" + status
                + " scripts_start_ms=" + format(scriptsMs) + " boot_ms=" + format(bootMs)
                + " first_frame_callback_ms=" + format(frameMs) + " slow=" + slow + " stages_ms=" + phases);
        stages.clear();
    }

    private static String format(double millis) {
        return millis < 0 ? "unavailable" : String.format(Locale.ROOT, "%.2f", millis);
    }

    private void work(com.google.gson.JsonObject object) {
        var name = object.get("stage"); var state = object.get("state");
        if (name == null || !name.isJsonPrimitive() || !name.getAsJsonPrimitive().isString() || state == null || !state.isJsonPrimitive() || !state.getAsJsonPrimitive().isString()) return;
        String site = name.getAsString(); if (site.length() > 180 || !site.matches("[A-Za-z0-9_.:/-]+")) return;
        boolean start = state.getAsString().equals("begin");
        if (!start && !state.getAsString().equals("end")) return;
        if (start) { workStage = site; working = true; } else if (site.equals(workStage)) working = false;
        var elapsed = object.get("elapsedMs");
        if (!start && elapsed != null && elapsed.isJsonPrimitive() && elapsed.getAsJsonPrimitive().isNumber()) {
            record(site, elapsed.getAsDouble());
        }
    }
    String lastStage() {
        return workStage == null ? EditorI18n.tr("cadeditor.message.editorpagehost.1b3a6854e5") : (working ? EditorI18n.tr("cadeditor.message.editorpagetrace.e6b02a08e6") : EditorI18n.tr("cadeditor.message.editorpagetrace.b4d62b5724")) + describe(workStage) + "（" + workStage + "）";
    }
    private static String describe(String site) {
        if (site.startsWith("registry.replay.")) return EditorI18n.tr("cadeditor.message.editorpagetrace.f7fe390e55");
        return switch (site) {
            case "boot.prefs" -> EditorI18n.tr("cadeditor.message.editorpagetrace.5563b48529"); case "boot.registry" -> EditorI18n.tr("cadeditor.message.editorpagetrace.05b962a5f1");
            case "boot.world" -> EditorI18n.tr("cadeditor.message.editorpagetrace.eeb8d48f80"); case "boot.vault" -> EditorI18n.tr("cadeditor.message.editorpagetrace.90b3a9912a");
            case "item.load" -> EditorI18n.tr("cadeditor.message.editorpagetrace.8b78064807"); case "item.render" -> EditorI18n.tr("cadeditor.message.editorpagetrace.f69f1c22fd");
            case "item.drafts" -> EditorI18n.tr("cadeditor.message.editorpagetrace.16585cb522"); default -> EditorI18n.tr("cadeditor.message.editorpagetrace.e33fba89d3");
        };
    }
}
