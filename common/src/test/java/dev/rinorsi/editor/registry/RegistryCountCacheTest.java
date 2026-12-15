package dev.rinorsi.editor.registry;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertSame;

import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

class RegistryCountCacheTest {
    @Test
    void reusesStableMetadataWithoutHidingLateCountsOrReloads() {
        var cache = new RegistryBridge.LazyCounts();
        var live = new HashMap<>(Map.of("minecraft:item", 1400));
        var search = new HashMap<>(Map.of("minecraft:recipe", -1));
        var extra = new HashMap<String, Integer>();
        var initial = cache.get(live, search, extra);
        assertEquals(
                1400, initial.getAsJsonObject("minecraft:item").get("count").getAsInt());
        assertFalse(initial.has("recipes"));
        assertSame(initial, cache.get(Map.copyOf(live), Map.copyOf(search), Map.of()));
        search.put("minecraft:recipe", 100);
        var ready = cache.get(live, search, extra);
        assertEquals(100, ready.getAsJsonObject("recipes").get("count").getAsInt());
        assertFalse(initial.has("recipes"));
        extra.put("item_model", 123);
        var supplemented = cache.get(live, search, extra);
        assertEquals(
                123, supplemented.getAsJsonObject("item_model").get("count").getAsInt());
        live.put("minecraft:item", 1470);
        var changed = cache.get(live, search, extra);
        assertEquals(
                1470, changed.getAsJsonObject("minecraft:item").get("count").getAsInt());
        cache.reset();
        var reloaded = cache.get(live, search, extra);
        assertNotSame(changed, reloaded);
        assertEquals(changed, reloaded);
    }
}
