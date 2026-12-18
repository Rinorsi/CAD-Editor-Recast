package dev.rinorsi.editor.client;

import com.google.gson.JsonObject;
import dev.oriel.engine.dom.Document;
import dev.oriel.mod.client.OrielScreen;
import dev.rinorsi.editor.registry.RegistryBridge;
import net.minecraft.client.Minecraft;
import net.minecraft.locale.Language;
import net.minecraft.resources.Identifier;
import net.minecraft.util.Util;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** One item-free bootstrap per client launch. All Oriel work stays on the client thread. */
final class ItemPagePrimer {
    private static final String PAGE = "cadeditor:ui/index.html";
    private static final Logger LOG = LoggerFactory.getLogger(ItemPagePrimer.class);
    private EditorScreen page;
    private Document document;
    private Language language;
    private long reload;
    private boolean attempted, complete;
    private int slices;
    private long startCost, scriptCost, maxSlice;

    void tick(Minecraft mc, ItemPageCache cache) {
        if (attempted && page == null) return;
        try {
            if (!attempted) {
                if (!mc.isGameLoadFinished() || mc.gui.screen() instanceof OrielScreen) return;
                attempted = true;
                // Parsing the document is indivisible. Do it only before gameplay.
                if (mc.level != null
                        || !cache.canPrepare()
                        || Boolean.getBoolean("cadeditor.disableItemPreparation")
                        || !bundled(mc)) return;
                long start = System.nanoTime();
                language = Language.getInstance();
                reload = RegistryBridge.clientResourceVersion();
                page = new EditorScreen(PAGE);
                EditorPageHost.prepareItem(page);
                document = page.driver().document();
                if (!valid()) {
                    close();
                    return;
                }
                document.frame(Util.getMillis());
                startCost = System.nanoTime() - start;
                return;
            }
            if (!valid() || !cache.canPrepare()) {
                close();
                return;
            }
            // An early key press can take over a partial bootstrap. Never keep
            // executing speculative scripts during normal in-world gameplay.
            if (complete || mc.level != null && mc.gui.screen() == null || mc.gui.screen() instanceof OrielScreen)
                return;
            long start = System.nanoTime();
            String result = document.scripts().evaluateToJson("EditorBoot.prepare()", "item-prepare");
            long cost = System.nanoTime() - start;
            maxSlice = Math.max(maxSlice, cost);
            scriptCost += cost;
            slices++;
            if ("true".equals(result)) {
                complete = true;
                LOG.info(
                        "[CAD-Editor-Perf] site=item.prepare document_us={} scripts_us={} max_slice_us={} slices={}",
                        startCost / 1000,
                        scriptCost / 1000,
                        maxSlice / 1000,
                        slices);
            } else if (!"false".equals(result) || slices > 64) {
                close();
            }
        } catch (RuntimeException e) {
            LOG.warn("Skipping item page preparation", e);
            close();
        }
    }

    private static boolean bundled(Minecraft mc) {
        // Never execute a replacement page or a resource pack's scripts speculatively.
        var scripts = EditorPageHost.pageScripts(mc.options.languageCode);
        if (System.getProperty("oriel.sourceRoot") != null) return false;
        if (scripts.length == 0 || !bundled(mc, PAGE) || !bundled(mc, "cadeditor:ui/js/editor-start.js")) return false;
        for (String script : scripts) if (!bundled(mc, "cadeditor:ui/" + script)) return false;
        return true;
    }

    private static boolean bundled(Minecraft mc, String path) {
        var source = mc.getResourceManager().getResource(Identifier.parse(path));
        if (source.isEmpty()) return false;
        var id = source.get().sourcePackId();
        if (id.equals("fabric") || id.equals("cadeditor") || id.equals("mod/cadeditor")) return true;
        LOG.info("Skipping item page preparation for resource pack {}", id);
        return false;
    }

    private boolean valid() {
        return document != null
                && document == page.driver().document()
                && language == Language.getInstance()
                && reload == RegistryBridge.clientResourceVersion()
                && document.scripts() != null
                && document.error() == null
                && page.driver().pageErrorCount() == 0
                && !EditorPageRecovery.active(page.driver());
    }

    EditorScreen take(Minecraft mc, ItemPageCache cache, JsonObject data, long started) {
        if (page == null) return null;
        try {
            if (mc.gui.screen() == null
                    && valid()
                    && cache.canPrepare()
                    && EditorPageHost.activateItem(page, data, started, complete)) {
                var ready = page;
                page = null;
                return ready;
            }
        } catch (RuntimeException e) {
            LOG.warn("Opening a fresh item page after preparation failed", e);
        } finally {
            close();
        }
        return null;
    }

    void close() {
        var old = page;
        attempted = true;
        page = null;
        document = null;
        language = null;
        if (old != null) old.driver().close();
    }
}
