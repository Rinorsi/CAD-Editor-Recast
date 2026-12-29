package dev.rinorsi.editor.client;

import com.google.gson.JsonObject;
import dev.oriel.mod.client.OrielScreen;
import net.minecraft.client.Minecraft;

/** Minecraft/Oriel wiring kept separate from the OS-free clipboard policy. */
final class EditorClipboardHost {
    private EditorClipboardHost() {}

    static void declare(JsonObject data) {
        data.addProperty("hostClip", true);
    }

    static void attach(OrielScreen owner, EditorClipboard bridge) {
        owner.driver().onMessage("clipboard", value -> {
            var mc = Minecraft.getInstance();
            var document = owner.driver().document();
            var id = value != null && value.isJsonObject() ? value.getAsJsonObject().get("requestId") : null;
            bridge.accept(value, mc::execute, () -> mc.gui.screen() == owner && owner.driver().document() == document,
                    text -> mc.keyboardHandler.setClipboard(text), ok -> {
                        if (id == null || !id.isJsonPrimitive() || !id.getAsJsonPrimitive().isString()
                                || id.getAsString().length() > 128 || owner.driver().document() != document) return;
                        var result = new JsonObject();
                        result.addProperty("requestId", id.getAsString());
                        result.addProperty("ok", ok);
                        owner.driver().patch("clipboard.result", result);
                    });
        });
    }
}
