package dev.rinorsi.editor.platform;

import com.mojang.authlib.GameProfile;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.PlayerAdvancements;
import net.minecraft.server.level.ClientInformation;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.stats.ServerStatsCounter;
import net.minecraft.world.inventory.PlayerEnderChestContainer;
import net.minecraft.world.level.GameType;

public interface ModPlatform extends Platform {
    /** Keep the join requirement when another installed mod depends on Oriel. */
    boolean otherModRequiresOriel();

    @Override
    default int enderChestSize() { return new PlayerEnderChestContainer().getContainerSize(); }

    @Override
    default void setGameModeQuietly(ServerPlayer player, GameType mode) {
        player.gameMode.setGameModeForPlayer(mode, player.gameMode());
    }

    @Override
    default ServerPlayer detachedPlayer(MinecraftServer server, ServerLevel level, GameProfile profile,
            ServerStatsCounter stats, PlayerAdvancements advancements) {
        var list = server.getPlayerList();
        if (list.stats.containsKey(profile.id()) || list.advancements.containsKey(profile.id()))
            throw new IllegalStateException("Temporary player already exists");
        list.stats.put(profile.id(), stats);
        list.advancements.put(profile.id(), advancements);
        try {
            return new ServerPlayer(server, level, profile, ClientInformation.createDefault());
        } catch (RuntimeException | Error failure) {
            list.stats.remove(profile.id());
            list.advancements.remove(profile.id());
            throw failure;
        }
    }

    @Override
    default void releaseDetachedPlayer(ServerPlayer player) {
        var list = player.level().getServer().getPlayerList();
        list.stats.remove(player.getUUID());
        list.advancements.remove(player.getUUID());
    }
}
