package dev.rinorsi.editor.client;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import com.google.gson.JsonObject;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

final class ItemPageCacheTest {
    @Test
    void visiblePageCountsAgainstTheLimitAndNewestCloseWins() {
        var closed = new ArrayList<String>();
        var slots = new ItemPageCache.Slots<String>(closed::add);
        slots.park(8, "apple", 2);
        assertNull(slots.take(7, 2));
        slots.park(7, "paper", 2);
        assertEquals("apple", slots.take(8, 2));
        slots.park(8, "apple", 2);
        assertNull(slots.take(6, 2));
        assertEquals(List.of("paper"), closed);
        slots.park(6, "carrot", 2);
        slots.park(6, "replacement", 2);
        slots.expire("apple"::equals);
        assertEquals(List.of("paper", "carrot", "apple"), closed);
        assertNull(slots.take(6, 0));
        assertEquals(List.of("paper", "carrot", "apple", "replacement"), closed);
        slots.trim(0);
        assertEquals(4, closed.size());
    }

    @Test
    void singlePageFallbackDoesNotKeepOtherSlots() {
        var closed = new ArrayList<String>();
        var slots = new ItemPageCache.Slots<String>(closed::add);
        slots.park(8, "apple", 1);
        assertNull(slots.take(7, 1));
        assertEquals(List.of("apple"), closed);
    }

    private final Object world = new Object();
    private final Object player = new Object();
    private final Object connection = new Object();
    private final Object inventory = new Object();
    private final Object locale = new Object();

    private ItemPageCache.Key key(
            long version, int slot, boolean operator, String baseline, int count, int scale, boolean write) {
        JsonObject stack = new JsonObject();
        stack.addProperty("id", "minecraft:apple");
        stack.addProperty("baseline", baseline);
        stack.addProperty("count", count);
        JsonObject hello = new JsonObject();
        hello.addProperty("edit", write);
        JsonObject prefs = new JsonObject();
        prefs.addProperty("uiScale", scale);
        return new ItemPageCache.Key(
                world,
                player,
                connection,
                inventory,
                locale,
                version,
                slot,
                "survival",
                operator,
                hello,
                prefs,
                stack.toString());
    }

    @Test
    void aFreshServerOpenOnlyReusesTheViewAndNeverThePreviousSession() {
        var item = new JsonObject();
        var slot = new JsonObject();
        slot.addProperty("kind", "inventory");
        slot.addProperty("index", 8);
        slot.addProperty("token", "first");
        item.add("slot", slot);
        item.addProperty("count", 3);
        item.addProperty("baseline", "original");
        var view = ItemPageCache.presentation(item);
        assertEquals("first", slot.get("token").getAsString());
        assertNull(view.getAsJsonObject("slot").get("token"));
        slot.addProperty("token", "second");
        assertEquals(view, ItemPageCache.presentation(item));
        assertEquals("second", slot.get("token").getAsString());
        slot.addProperty("index", 7);
        assertNotEquals(view, ItemPageCache.presentation(item));
        slot.addProperty("index", 8);
        item.addProperty("count", 4);
        assertNotEquals(view, ItemPageCache.presentation(item));
        item.addProperty("count", 3);
        item.addProperty("baseline", "changed");
        assertNotEquals(view, ItemPageCache.presentation(item));
    }

    @Test
    void comparesFreshInventoryAndPreferenceSnapshotsByValue() {
        var current = key(2, 8, true, "original", 3, 2, true);
        assertEquals(current, key(2, 8, true, "original", 3, 2, true));
        assertNotEquals(current, key(2, 7, true, "original", 3, 2, true));
        assertNotEquals(current, key(2, 8, true, "another", 3, 2, true));
        assertNotEquals(current, key(2, 8, true, "original", 4, 2, true));
        assertNotEquals(current, key(2, 8, true, "original", 3, 3, true));
        assertNotEquals(current, key(2, 8, false, "original", 3, 2, true));
        assertNotEquals(current, key(2, 8, true, "original", 3, 2, false));
        assertNotEquals(current, key(3, 8, true, "original", 3, 2, true));
    }
}
