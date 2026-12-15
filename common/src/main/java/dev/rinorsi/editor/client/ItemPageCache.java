package dev.rinorsi.editor.client;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import dev.oriel.engine.dom.Document;
import dev.oriel.mod.client.OrielScreen;
import dev.oriel.mod.internal.client.render.McGui;
import dev.rinorsi.editor.registry.RegistryBridge;
import java.util.LinkedHashMap;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;
import java.util.function.Predicate;
import net.minecraft.client.Minecraft;
import net.minecraft.locale.Language;
import org.slf4j.LoggerFactory;

/** Short-lived local documents. Gameplay state and write authorization never come from the cache. */
final class ItemPageCache {
    static final long TTL = 30_000_000_000L;

    /** The host owns the current server session. A document only needs the stable slot address. */
    static JsonObject presentation(JsonObject item) {
        var view = item.deepCopy();
        view.getAsJsonObject("slot").remove("token");
        return view;
    }

    record Key(
            Object level,
            Object player,
            Object connection,
            Object menu,
            Object language,
            long reload,
            int slot,
            Object mode,
            boolean operator,
            JsonElement hello,
            JsonElement prefs,
            String stack) {
        static Key current(Minecraft mc, JsonElement prefs, JsonElement stack) {
            return new Key(
                    mc.level,
                    mc.player,
                    mc.getConnection(),
                    mc.player.inventoryMenu,
                    Language.getInstance(),
                    RegistryBridge.reloadVersion(),
                    mc.player.getInventory().getSelectedSlot(),
                    mc.gameMode.getPlayerMode(),
                    mc.player.permissions().hasPermission(net.minecraft.server.permissions.Permissions.COMMANDS_GAMEMASTER),
                    ServerLink.info(),
                    prefs.deepCopy(),
                    stack.toString());
        }

        boolean sameSession(Minecraft mc) {
            return mc.level == level
                    && mc.player == player
                    && mc.getConnection() == connection
                    && mc.player.containerMenu == menu
                    && mc.gameMode != null
                    && mc.gameMode.getPlayerMode() == mode
                    && Language.getInstance() == language
                    && RegistryBridge.reloadVersion() == reload
                    && ServerLink.connected()
                    && mc.player.permissions().hasPermission(net.minecraft.server.permissions.Permissions.COMMANDS_GAMEMASTER) == operator;
        }
    }

    private record Entry(EditorScreen page, Document document, Key key, long parkedAt) {
        boolean valid(Minecraft mc) {
            return System.nanoTime() - parkedAt < TTL
                    && key.sameSession(mc)
                    && page.driver().document() == document
                    && healthy(page);
        }
    }

    // A slot is only an index into this small working set. An exact fresh Key match
    // is still required before a document may become visible again.
    static final class Slots<T> {
        private final LinkedHashMap<Integer, T> parked = new LinkedHashMap<>();
        private final Consumer<T> dispose;

        Slots(Consumer<T> dispose) {
            this.dispose = dispose;
        }

        boolean isEmpty() {
            return parked.isEmpty();
        }

        T take(int slot, int limit) {
            if (limit == 0) {
                trim(0);
                return null;
            }
            T candidate = parked.remove(slot);
            trim(limit - 1);
            return candidate;
        }

        void park(int slot, T value, int limit) {
            T old = parked.remove(slot);
            if (old != null) dispose.accept(old);
            parked.put(slot, value);
            trim(limit);
        }

        void expire(Predicate<T> invalid) {
            var it = parked.values().iterator();
            while (it.hasNext()) {
                var entry = it.next();
                if (!invalid.test(entry)) continue;
                it.remove();
                dispose.accept(entry);
            }
        }

        void trim(int limit) {
            while (parked.size() > limit) dispose.accept(parked.pollFirstEntry().getValue());
        }
    }

    private final Slots<Entry> idle = new Slots<>(entry -> entry.page.driver().close());
    private RenderProfile profile;
    private long nextMemoryCheck;

    private int limit() {
        if (profile == null) profile = RenderProfile.detect();
        return profile.pageLimit();
    }

    boolean canPrepare() {
        return idle.isEmpty() && limit() >= 2;
    }

    private static boolean healthy(EditorScreen page) {
        var driver = page.driver();
        var doc = driver.document();
        return doc != null
                && doc.error() == null
                && doc.scripts() != null
                && !driver.serverSession()
                && !driver.typing()
                && driver.pageErrorCount() == 0
                && !EditorPageRecovery.active(driver);
    }

    private static boolean transition(EditorScreen page, String action) {
        try {
            String result = page.driver()
                    .document()
                    .scripts()
                    .evaluateToJson(
                            "typeof EditorReopen !== 'undefined' && EditorReopen." + action + "()", "item-" + action);
            return "true".equals(result);
        } catch (RuntimeException failure) {
            LoggerFactory.getLogger(ItemPageCache.class)
                    .warn("Item page {} failed; reopening normally", action, failure);
            return false;
        }
    }

    void watch(EditorScreen page, Key key, BooleanSupplier stillCurrent, Runnable endSession) {
        var document = page.driver().document();
        page.onItemClose(() -> {
            var mc = Minecraft.getInstance();
            int capacity = limit();
            if (capacity == 0
                    || !stillCurrent.getAsBoolean()
                    || !key.sameSession(mc)
                    || mc.player.getInventory().getSelectedSlot() != key.slot
                    || page.driver().document() != document
                    || !healthy(page)
                    || !transition(page, "park")) return false;
            endSession.run();
            page.driver().mouseLeave();
            McGui.resetCursor();
            RegistryBridge.pauseDelivery(page.driver(), true);
            idle.park(key.slot, new Entry(page, document, key, System.nanoTime()), capacity);
            return true;
        });
    }

    EditorScreen take(Key key, long started) {
        if (key == null) {
            clear();
            return null;
        }
        var entry = idle.take(key.slot, limit());
        if (entry == null) return null;
        var page = entry.page;
        if (entry.key.equals(key) && entry.valid(Minecraft.getInstance())) {
            EditorPageHost.traceReopen(page, started);
            if (transition(page, "resume")) {
                page.reopened(started);
                return page;
            }
        }
        page.driver().close();
        return null;
    }

    void tick(Minecraft mc, OrielScreen active) {
        if (idle.isEmpty()) return;
        var visible = mc.gui.screen();
        if (visible != null && (visible != active || visible.getClass() != EditorScreen.class)) {
            clear();
            return;
        }
        idle.expire(entry -> !entry.valid(mc));
        long now = System.nanoTime();
        if (now - nextMemoryCheck >= 0) {
            nextMemoryCheck = now + 1_000_000_000L;
            idle.trim(Math.max(0, limit() - (visible == null ? 0 : 1)));
        }
    }

    void clear() {
        idle.trim(0);
    }
}
