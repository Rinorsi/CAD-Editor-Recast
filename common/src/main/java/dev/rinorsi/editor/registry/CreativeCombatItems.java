package dev.rinorsi.editor.registry;

import dev.rinorsi.editor.EditorDiagnostics;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import net.minecraft.client.Minecraft;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.world.item.CreativeModeTabs;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;

final class CreativeCombatItems {
    private static final Identifier COMBAT_TAB_ID = Identifier.withDefaultNamespace("combat");
    private static Set<Item> items = Set.of();
    private static Object builtFor;

    private CreativeCombatItems() {}

    static Set<Item> current(Minecraft client) {
        var connection = client.getConnection();
        if (client.player == null || connection == null || client.level == null) {
            items = Set.of();
            builtFor = null;
            return items;
        }
        var access = client.level.registryAccess();
        var features = connection.enabledFeatures();
        boolean operatorTab = client.player.canUseGameMasterBlocks() && client.options.operatorItemsTab().get();
        var key = List.of(connection, access, features, operatorTab);
        if (key.equals(builtFor)) return items;
        builtFor = key;
        try {
            if (CreativeModeTabs.tryRebuildTabContents(features, operatorTab, access)) {
                var search = List.copyOf(CreativeModeTabs.searchTab().getDisplayItems());
                connection.searchTrees().updateCreativeTooltips(access, search);
                connection.searchTrees().updateCreativeTags(search);
            }
            items = CreativeModeTabs.allTabs().stream()
                    .filter(tab -> COMBAT_TAB_ID.equals(BuiltInRegistries.CREATIVE_MODE_TAB.getKey(tab)))
                    .flatMap(tab -> tab.getDisplayItems().stream())
                    .map(ItemStack::getItem)
                    .collect(Collectors.toUnmodifiableSet());
        } catch (RuntimeException error) {
            items = Set.of();
            EditorDiagnostics.warning("registry.creative_combat", "Could not read creative combat tab; using component facts", error);
        }
        return items;
    }
}
