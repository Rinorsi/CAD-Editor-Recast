package dev.rinorsi.editor.client;

import dev.rinorsi.editor.EditorI18n;

import com.google.gson.JsonObject;
import dev.oriel.mod.client.DocumentDriver;
import dev.oriel.mod.client.OrielScreen;
import dev.oriel.mod.client.OrielScreens;
import dev.rinorsi.editor.platform.Platform;
import dev.rinorsi.editor.registry.RegistryBridge;
import net.minecraft.client.Minecraft;

/** Common channels for every editor page, including custom OrielScreen subclasses. */
final class EditorPageHost {
    private static final String PAGE = "cadeditor:ui/index.html";
    private static final EditorClipboard clipboard = new EditorClipboard(System::nanoTime);
    private static final EditorUiLog uiLog = EditorUiLog.live();
    private static final java.util.Map<dev.oriel.mod.client.DocumentDriver, EditorPageTrace> traces = new java.util.WeakHashMap<>();
    private static final java.util.Map<OrielScreen, PageAudio> audioPages = new java.util.IdentityHashMap<>();
    private static boolean initialized;
    private static String precompileLanguage;
    private static long noticeSequence;

    private EditorPageHost() {}

    static void initialize() {
        if (initialized) return;
        initialized = true;
        dev.rinorsi.editor.platform.ClientPlatform.get().onTick(mc -> {
            registerPrecompile(mc.options.languageCode);
            dev.rinorsi.editor.vault.VaultFileDialog.poll();
            for (var entry : java.util.List.copyOf(audioPages.entrySet())) entry.getValue().tick(mc.gui.screen() == entry.getKey());
        });
        dev.rinorsi.editor.platform.ClientPlatform.get().onDisconnect(mc -> {
            for (var audio : java.util.List.copyOf(audioPages.values())) audio.stop();
            audioPages.clear();
        });
        // Before scripts: boot errors and timings must work for items, entities, players and the vault.
        OrielScreens.onPageLoad(PAGE, driver -> {
            if (driver.serverSession()) return;
            if (driver.owner() instanceof EditorScreen screen && screen.preparing) return;
            driver.uiScale(uiScalePreference());
            bindPage(driver, new EditorPageTrace(uiLog, System::nanoTime));
        });
    }

    private static void bindPage(DocumentDriver driver, EditorPageTrace loadTrace) {
        EditorPageRecovery.loading(driver);
        if (traces.containsKey(driver)) {
            // Oriel restores controller state immediately after parsing a reload, before any frame.
            // Only the first mount may defer creation of Store.doc().
            if (driver.owner() instanceof EditorScreen) driver.patchJson("hotbarItem", null);
            var locale = new JsonObject();
            declareLocale(locale);
            driver.patch("uiLocale", locale.get("uiLocale"));
            driver.patch("uiTranslations", locale.get("uiTranslations"));
        } else {
            EditorChangelog.attach(driver);
            driver.onMessage("log", uiLog::accept);
            driver.onMessage("editor_ready", value -> { var trace = traces.get(driver); if (trace != null) trace.accept(value); });
            driver.onMessage("item_controls", value -> {
                if (driver.owner() instanceof EditorScreen screen) screen.controlsReady();
            });
            // The page batches its stage marks and log lines, so they don't use up its Oriel message budget.
            driver.onMessage("diag_batch", value -> {
                if (!value.isJsonObject()
                        || !value.getAsJsonObject().has("items")
                        || !value.getAsJsonObject().get("items").isJsonArray()) return;
                var trace = traces.get(driver);
                int count = 0;
                for (var item : value.getAsJsonObject().getAsJsonArray("items")) {
                    if (++count > 64) break;
                    if (!item.isJsonObject()) continue;
                    var entry = item.getAsJsonObject();
                    var data = entry.get("data");
                    if (data == null
                            || !entry.has("channel")
                            || !entry.get("channel").isJsonPrimitive()) continue;
                    switch (entry.get("channel").getAsString()) {
                        case "log" -> uiLog.accept(data);
                        case "editor_ready" -> {
                            if (trace != null) trace.accept(data);
                        }
                        default -> {}
                    }
                }
            });
            driver.onMessage("editor_recovery_preview", value -> Minecraft.getInstance().schedule(() -> EditorPageRecovery.preview(driver)));
            driver.onClose(() -> {
                var trace = traces.remove(driver);
                if (trace != null) trace.finish("closed");
                EditorPageRecovery.closed(driver);
            });
        }
        var previous = traces.put(driver, loadTrace);
        if (previous != null) previous.finish("reloaded");
    }

    static String[] pageScripts(String requested) {
        String locale = EditorI18n.normalize(requested);
        String catalog = switch (locale) {
            case "zh_cn", "zh_tw" -> locale;
            default -> "en_us";
        };
        try (var stream = EditorPageHost.class.getResourceAsStream("/assets/cadeditor/ui/js/editor-start.js")) {
            if (stream == null) return new String[0];
            var files = new java.util.ArrayList<>(java.util.List.of("js/diagnostics.js", "js/editor-scripts.js",
                    "js/editor-features.js", "js/app.js", "js/i18n-catalogs-" + catalog + ".js"));
            try (var html = EditorPageHost.class.getResourceAsStream("/assets/cadeditor/ui/index.html")) {
                if (html == null) return new String[0];
                if (new String(html.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8).contains("EditorBoot.settings()")) {
                    files.add("js/experimental/settings-layout/settings.js");
                    files.add("js/experimental/settings-layout/adapter.js");
                }
            }
            var source = new String(stream.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8);
            var manifest = java.util.regex.Pattern.compile("(?s)var EditorStartupFiles = (\\[.*?\\]);").matcher(source);
            if (!manifest.find()) return new String[0];
            for (var file : com.google.gson.JsonParser.parseString(manifest.group(1)).getAsJsonArray())
                files.add("js/" + file.getAsString() + ".js");
            return files.toArray(String[]::new);
        } catch (java.io.IOException | RuntimeException unavailable) {
            return new String[0];
        }
    }

    private static void registerPrecompile(String requested) {
        // Oriel queues new extras and refreshes its snapshots on resource reload.
        if (requested == null || requested.equals(precompileLanguage)) return;
        OrielScreens.precompilePage(PAGE, pageScripts(requested));
        precompileLanguage = requested;
    }

    static void closeLog() { uiLog.close(); }

    static void traceReopen(EditorScreen screen, long started) {
        var trace = new EditorPageTrace(uiLog, System::nanoTime, started);
        trace.recordNanos("item.reuse", System.nanoTime() - started);
        var old = traces.put(screen.driver(), trace);
        if (old != null) old.finish("closed");
    }

    static void traceExtract(long nanos) {
        uiLog.perf(EditorUiLog.Level.INFO, "[CAD-Editor-Perf] site=item.reopen first_extract_us=" + nanos / 1000);
    }

    static void traceFirstPaint(long firstNanos, long controlsNanos) {
        uiLog.perf(
                EditorUiLog.Level.INFO,
                "[CAD-Editor-Perf] site=item.first first_extract_us=" + firstNanos / 1000 + " controls_extract_us="
                        + controlsNanos / 1000);
    }

    static boolean sendInitialItem(EditorScreen page, JsonObject item) {
        long at = System.nanoTime();
        boolean sent = RegistryBridge.sendInitialItem(page.driver(), item);
        var trace = traces.get(page.driver());
        if (trace != null) trace.recordNanos(sent ? "item.facts" : "item.lookup", System.nanoTime() - at);
        return sent;
    }

    static void prepareItem(EditorScreen screen) {
        var data = new JsonObject();
        data.addProperty("prepareItem", true);
        declareLocale(data);
        declareItemFeatures(data);
        screen.preparing = true;
        screen.driver().pushData(data.toString());
        var window = Minecraft.getInstance().getWindow();
        screen.driver().resize(window.getGuiScaledWidth(), window.getGuiScaledHeight());
    }

    static boolean activateItem(EditorScreen screen, JsonObject data, long started, boolean complete) {
        var driver = screen.driver();
        declare(data);
        driver.pushData(data.toString());
        if (!"true".equals(driver.document().scripts().evaluateToJson("EditorBoot.activate()", "item-activate"))) {
            org.slf4j.LoggerFactory.getLogger(EditorPageHost.class).warn("Prepared item page declined activation");
            return false;
        }
        screen.preparing = false;
        var trace = new EditorPageTrace(uiLog, System::nanoTime, started);
        trace.recordNanos(complete ? "item.prepared" : "item.partial", System.nanoTime() - started);
        bindPage(driver, trace);
        attachCommon(screen, null);
        return true;
    }

    static String lastStage(dev.oriel.mod.client.DocumentDriver driver) {
        var trace = traces.get(driver);
        return trace == null ? EditorI18n.tr("cadeditor.message.editorpagehost.1b3a6854e5") : trace.lastStage();
    }

    static OrielScreen open(String page, JsonObject data) {
        return open(page, data, -1);
    }

    static OrielScreen open(String page, JsonObject data, long snapshotNanos) {
        long start = System.nanoTime();
        declare(data);
        long afterData = System.nanoTime();
        OrielScreen screen;
        if (Minecraft.getInstance().gui.screen() instanceof net.minecraft.client.gui.screens.inventory.AbstractContainerScreen<?> parent) {
            var layer = new EditorLayerScreen(page, parent);
            layer.driver().pushData(data.toString());
            layer.show();
            screen = layer;
        } else if (data.has("hotbarItem")) {
            var item = new EditorScreen(page);
            item.driver().pushData(data.toString());
            Minecraft.getInstance().gui.setScreen(item);
            screen = item;
        } else screen = OrielScreens.open(page, data);
        long afterOpen = System.nanoTime();
        attachCommon(screen, null);
        var trace = traces.get(screen.driver());
        if (trace != null) {
            if (snapshotNanos >= 0) trace.recordNanos("java.item_snapshot", snapshotNanos);
            trace.recordNanos("java.page_data", afterData - start);
            trace.recordNanos("java.page_open", afterOpen - afterData);
            trace.recordNanos("java.page_attach", System.nanoTime() - afterOpen);
        }
        return screen;
    }

    static void attachCommon(OrielScreen screen, JsonObject dataOrNull) {
        if (dataOrNull != null) {
            declare(dataOrNull);
            screen.driver().pushData(dataOrNull.toString());
        }
        EditorClipboardHost.attach(screen, clipboard);
        if (!audioPages.containsKey(screen)) {
            var audio = new PageAudio(screen);
            audioPages.put(screen, audio);
            screen.driver().onMessage("sound_preview", value -> {
                var document = screen.driver().document();
                Minecraft.getInstance().execute(() -> {
                    if (Minecraft.getInstance().gui.screen() == screen && document != null && screen.driver().document() == document) audio.accept(value);
                });
            });
            screen.driver().onClose(() -> { audioPages.remove(screen); audio.stop(); });
        }
        screen.driver().uiScale(uiScalePreference());
        screen.driver().onMessage("prefs", value -> {
            EditorPrefs.accept(value);
            // Keep this Document and its focus/drafts; only its viewport changes.
            screen.driver().uiScale(uiScalePreference());
            EditorToast.refreshScale();
        });
        RegistryBridge.attach(screen.driver());
        dev.rinorsi.editor.registry.CodeAssistChannel.attach(screen.driver());
        dev.rinorsi.editor.registry.CommandChannel.attach(screen.driver());
        dev.rinorsi.editor.registry.ImageArtChannel.attach(screen.driver());
        HistoryClient.attach(screen.driver());
    }

    static int uiScalePreference() {
        var value = EditorPrefs.read().get("uiScale");
        return value == null ? 0 : value.getAsInt();
    }

    /** Navigation failures belong above this page, not in the HUD behind it. */
    static void notice(OrielScreen owner, String text) {
        if (owner == null || Minecraft.getInstance().gui.screen() != owner) return;
        var notice = new JsonObject();
        notice.addProperty("text", text == null ? EditorI18n.tr("cadeditor.message.editorpagehost.e448895192") : text);
        notice.addProperty("kind", "error");
        notice.addProperty("sequence", ++noticeSequence);
        owner.driver().patch("notice", notice);
    }

    private static void declare(JsonObject data) {
        var hello = ServerLink.info();
        if (ServerLink.connected() && hello != null && hello.get("capabilities") instanceof JsonObject capabilities) {
            data.add("serverCaps", capabilities);
        }
        declareLocale(data);
        declareItemFeatures(data);
        EditorClipboardHost.declare(data);
        data.addProperty("hostPrefs", true);
        data.addProperty("hostAudio", true);
        var about = new JsonObject();
        about.addProperty("version", modVersion());
        about.addProperty("recoveryPreview", true);
        about.addProperty("changelog", true);
        data.add("about", about);
    }

    private static void declareItemFeatures(JsonObject data) {
        var itemFeatures = new JsonObject();
        itemFeatures.addProperty("tooltipSplitLines", dev.rinorsi.editor.registry.TooltipPreview.supportsSplitLines());
        boolean dispenseBehavior = false;
        //? if >=26.4 {
        /*dispenseBehavior = net.minecraft.core.registries.BuiltInRegistries.DATA_COMPONENT_TYPE
                .containsKey(net.minecraft.resources.Identifier.withDefaultNamespace("dispense_behavior"));
        *///?}
        itemFeatures.addProperty("dispenseBehavior", dispenseBehavior);
        data.add("itemFeatures", itemFeatures);
    }

    private record Overrides(Object language, String locale, long reload, JsonObject values) {}
    private static Overrides overrides;

    private static void declareLocale(JsonObject data) {
        data.addProperty("uiLocale", Minecraft.getInstance().options.languageCode);
        var translations = new JsonObject();
        var language = net.minecraft.locale.Language.getInstance();
        var locale = EditorI18n.locale();
        long generation = RegistryBridge.clientResourceVersion();
        if (overrides != null && overrides.language == language && overrides.locale.equals(locale)
                && overrides.reload == generation) {
            data.add("uiTranslations", overrides.values);
            return;
        }
        EditorI18n.catalog(locale).forEach((key, fallback) -> {
            if ((key.startsWith("cadeditor.ui.") || key.startsWith("cadeditor.data.")) && language.has(key)) {
                String translated = language.getOrDefault(key);
                if (!translated.equals(fallback)) translations.addProperty(key, translated);
            }
        });
        overrides = new Overrides(language, locale, generation, translations);
        data.add("uiTranslations", translations);
    }

    /** A reload replaces the Document without closing its Screen. Never carry playback into it. */
    private static final class PageAudio {
        private final OrielScreen screen;
        private Object document;
        private EditorSoundPreview preview;
        PageAudio(OrielScreen screen) { this.screen = screen; }
        void accept(com.google.gson.JsonElement value) {
            Object current = screen.driver().document();
            if (current == null) return;
            if (document != current) { stop(); document = current; }
            if (preview == null) preview = new EditorSoundPreview(state -> {
                if (document != null && screen.driver().document() == document) screen.driver().patch("sound_preview", state);
            });
            preview.accept(value);
        }
        void tick(boolean visible) {
            if (preview == null) return;
            if (!visible || screen.driver().document() != document) { stop(); return; }
            preview.tick();
        }
        void stop() { if (preview != null) { preview.stop(); preview = null; } document = null; }
    }

    private static String modVersion() {
        try {
            String version = Platform.get().modVersion("cadeditor");
            return version == null || version.isBlank() ? "unknown" : version;
        } catch (RuntimeException | LinkageError unavailable) {
            return "unknown";
        }
    }
}
