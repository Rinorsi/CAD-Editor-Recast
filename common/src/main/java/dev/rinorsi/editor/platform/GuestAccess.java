package dev.rinorsi.editor.platform;

import dev.oriel.mod.internal.net.OrielNetwork;
import dev.rinorsi.editor.EditorPackets;
import java.util.function.Predicate;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;

/** Applies only to Oriel's failed join check, never to editor authorization or packet delivery. */
public final class GuestAccess {
    private GuestAccess() {}

    public static boolean allowed(boolean fullOriel, boolean requiredElsewhere,
                                  Predicate<CustomPacketPayload.Type<?>> canReceive) {
        if (fullOriel || requiredElsewhere || canReceive.test(EditorPackets.Reply.TYPE)) return false;
        for (var channel : OrielNetwork.CLIENTBOUND) {
            if (canReceive.test(channel.type())) return false;
        }
        return true;
    }
}
