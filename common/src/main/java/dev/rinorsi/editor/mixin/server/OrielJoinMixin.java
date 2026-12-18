package dev.rinorsi.editor.mixin.server;

import dev.oriel.kit.ReferenceContent;
import dev.oriel.mod.internal.net.OrielNetwork;
import dev.rinorsi.editor.platform.GuestAccess;
import dev.rinorsi.editor.platform.ModPlatform;
import dev.rinorsi.editor.platform.Platform;
import net.minecraft.server.level.ServerPlayer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Both LAN and dedicated servers run Oriel's join check. Never fake channel support for sends. */
@Mixin(value = OrielNetwork.class, remap = false)
abstract class OrielJoinMixin {
    @Inject(method = "requireOnClient", cancellable = true, at = @At(value = "INVOKE",
            target = "Ldev/oriel/mod/internal/net/ProtocolMessages;rejection(Z)Ljava/lang/String;"))
    private static void cadeditor$allowGuest(ServerPlayer player, CallbackInfoReturnable<Boolean> result) {
        if (Platform.get() instanceof ModPlatform platform && GuestAccess.allowed(
                ReferenceContent.available(), platform.otherModRequiresOriel(),
                type -> OrielNetwork.canReceive(player, type))) {
            result.setReturnValue(true);
        }
    }
}
