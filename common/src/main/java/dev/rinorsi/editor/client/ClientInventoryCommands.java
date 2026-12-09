package dev.rinorsi.editor.client;

import dev.rinorsi.editor.EditorI18n;

import dev.rinorsi.editor.EditorSessions;
import dev.rinorsi.editor.EditorWriteLog;
import net.minecraft.client.Minecraft;
import net.minecraft.world.item.ItemStack;

/** Shared client-only transport for editor saves and detached vault inserts. */
public final class ClientInventoryCommands {
    private static HotbarCommandSession inFlight;
    private static Object leaseConnection;
    private static long leaseUntil;
    private ClientInventoryCommands() {}

    public static HotbarCommandSession.Context context(Minecraft mc, int index) {
        if (mc.player == null || mc.level == null || mc.getConnection() == null) return null;
        HotbarCommandCodec.requireSlot(index);
        return new HotbarCommandSession.Context(mc.getConnection(), mc.level, mc.player, mc.player.containerMenu,
                mc.player.containerMenu.getStateId(), fingerprint(mc.player.getInventory().getItem(index), mc));
    }

    public static String fingerprint(ItemStack stack, Minecraft mc) {
        return stack.isEmpty() ? "empty-inventory-slot" : EditorSessions.fingerprint(stack, mc.level.registryAccess());
    }

    public static void requireAvailable(Minecraft mc) {
        if (mc.player == null || mc.level == null || mc.getConnection() == null)
            EditorSessions.fail("not_connected", EditorI18n.tr("cadeditor.message.clientinventorycommands.b78075b9f7"));
        var permissions = mc.player.permissions();
        if (!permissions.hasPermission(net.minecraft.server.permissions.Permissions.COMMANDS_GAMEMASTER))
            EditorSessions.fail("command_unavailable", EditorI18n.tr("cadeditor.message.clientinventorycommands.4c3c5e0d14"));
        if (leaseBlocks(inFlight, mc.getConnection() == leaseConnection, System.nanoTime(), leaseUntil))
            EditorSessions.fail("request_pending", EditorI18n.tr("cadeditor.message.clientinventorycommands.fbd7f99936"));
        var root = dev.rinorsi.editor.registry.CommandChannel.commandRoot(mc.player.connection);
        requireCommands(root.getChild("execute") != null, root.getChild("item") != null);
    }

    // Closing/reloading a page invalidates its callback, not an already sent network command.
    static boolean leaseBlocks(HotbarCommandSession session, boolean sameConnection, long now, long until) {
        return session != null && sameConnection && !session.confirmed() && now < until;
    }

    public static void requireCommands(boolean execute, boolean item) {
        if (!execute || !item) EditorSessions.fail("command_unavailable",
                EditorI18n.tr("cadeditor.message.clientinventorycommands.4c3c5e0d14"));
    }

    public static String capabilityHint(Minecraft mc) {
        if (mc.player == null || mc.level == null || mc.getConnection() == null) return EditorI18n.tr("cadeditor.message.clientinventorycommands.ef313e0f44");
        var root = dev.rinorsi.editor.registry.CommandChannel.commandRoot(mc.player.connection);
        if (root.getChild("execute") == null || root.getChild("item") == null)
            return EditorI18n.tr("cadeditor.message.clientinventorycommands.db8c1818da");
        return EditorI18n.tr("cadeditor.message.clientinventorycommands.358ee572e7");
    }

    public static void send(Minecraft mc, HotbarCommandSession session, String id, ItemStack original, ItemStack next) {
        var commands = mc.player == null ? null : dev.rinorsi.editor.registry.CommandChannel.commandRoot(mc.player.connection);
        EditorWriteLog.event("client.command.preflight", id, "inventory_index=" + session.index()
                + " execute_visible=" + (commands != null && commands.getChild("execute") != null)
                + " item_visible=" + (commands != null && commands.getChild("item") != null));
        requireAvailable(mc);
        String command;
        try { command = HotbarCommandCodec.compile(session.index(), original, next, mc.level.registryAccess()); }
        catch (RuntimeException failure) {
            EditorWriteLog.failure("client.command.compile_rejected", id, "inventory_index=" + session.index(), failure);
            throw failure;
        }
        requireCommandLength(command);
        long now = System.nanoTime();
        session.begin(context(mc, session.index()), id, fingerprint(next, mc), now);
        inFlight = session;
        leaseConnection = mc.getConnection(); leaseUntil = now + 10_000_000_000L;
        try {
            mc.player.connection.sendCommand(command);
            EditorWriteLog.event("client.command.sent", id, "inventory_index=" + session.index()
                    + " command_chars=" + command.length() + " menu_revision=" + mc.player.containerMenu.getStateId());
        }
        catch (RuntimeException failure) {
            EditorWriteLog.failure("client.command.send_failure", id, "inventory_index=" + session.index(), failure);
            session.invalidate(); throw failure;
        }
    }

    static void requireCommandLength(String command) {
        final int max = 256;
        if (command.length() > max || command.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > max * 3)
            EditorSessions.fail("command_too_long", EditorI18n.tr("cadeditor.message.hotbarcommandcodec.toolong", command.length(), max));
    }
}
