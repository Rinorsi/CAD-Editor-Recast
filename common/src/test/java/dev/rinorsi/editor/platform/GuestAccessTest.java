package dev.rinorsi.editor.platform;

import static org.junit.jupiter.api.Assertions.*;

import dev.oriel.mod.internal.net.OrielNetwork;
import dev.rinorsi.editor.EditorPackets;
import org.junit.jupiter.api.Test;

final class GuestAccessTest {
    @Test
    void onlyAnAbsentClientOnAnEditorOnlyServerGetsTheException() {
        assertTrue(GuestAccess.allowed(false, false, type -> false));
        assertFalse(GuestAccess.allowed(true, false, type -> false));
        assertFalse(GuestAccess.allowed(false, true, type -> false));
        assertFalse(GuestAccess.allowed(false, false, EditorPackets.Reply.TYPE::equals));
        for (var channel : OrielNetwork.CLIENTBOUND) {
            assertFalse(GuestAccess.allowed(false, false, channel.type()::equals), channel.type().id().toString());
        }
        assertFalse(GuestAccess.allowed(false, false, type -> true));
    }
}
