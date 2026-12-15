package dev.rinorsi.editor.client;

import dev.oriel.mod.client.OrielScreen;
import dev.rinorsi.editor.registry.RegistryBridge;
import java.util.function.BooleanSupplier;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.input.KeyEvent;

/** Only used for server-confirmed hotbar documents. Container layers keep their own lifecycle. */
final class EditorScreen extends OrielScreen {
    private BooleanSupplier park;
    private boolean closing;
    private boolean parked;
    private long reopenedAt;
    boolean preparing;
    private long firstOpenAt;
    private long firstExtract;
    private boolean controlsReady;
    private int deferredFrames;

    EditorScreen(String page) {
        super(page, null, -1);
    }

    void onItemClose(BooleanSupplier park) {
        this.park = park;
    }

    @Override
    public boolean keyPressed(KeyEvent event) {
        boolean handled = super.keyPressed(event);
        // Escape can remove the screen before its key-up arrives. A retained
        // document would see the next press as a repeat and keep the page open.
        if (parked && event.isEscape()) super.keyReleased(event);
        return handled;
    }

    @Override
    public void onClose() {
        closing = true;
        super.onClose();
    }

    @Override
    public void removed() {
        boolean normalClose = closing;
        closing = false;
        reopenedAt = 0;
        firstOpenAt = 0;
        deferredFrames = 0;
        parked = normalClose && park != null && park.getAsBoolean();
        if (!parked) super.removed();
    }

    void reopened(long started) {
        parked = false;
        reopenedAt = started;
    }

    void firstOpen(long started, boolean supplied) {
        firstOpenAt = started;
        firstExtract = 0;
        controlsReady = false;
        // The selected item already has its facts. Catalog updates between the
        // shell and body otherwise force an immediate second layout. Always
        // resume after two frames, even if the script callback never arrives.
        if (supplied) {
            deferredFrames = 2;
            RegistryBridge.pauseDelivery(driver(), true);
        }
    }

    void controlsReady() {
        controlsReady = true;
    }

    @Override
    //? if <26.4 {
    public void extractRenderState(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float partialTick) {
        super.extractRenderState(graphics, mouseX, mouseY, partialTick);
    //?} else {
    /*public void extractRenderState(GuiGraphicsExtractor graphics) {
        super.extractRenderState(graphics);
    *///?}
        if (deferredFrames > 0 && (--deferredFrames == 0 || controlsReady)) {
            deferredFrames = 0;
            RegistryBridge.pauseDelivery(driver(), false);
        }
        if (firstOpenAt != 0) {
            long elapsed = System.nanoTime() - firstOpenAt;
            if (firstExtract == 0) firstExtract = elapsed;
            if (controlsReady) {
                EditorPageHost.traceFirstPaint(firstExtract, elapsed);
                firstOpenAt = 0;
            }
        }
        if (reopenedAt != 0) {
            EditorPageHost.traceExtract(System.nanoTime() - reopenedAt);
            reopenedAt = 0;
            // Defer background registry patches until the first visible frame has been built.
            RegistryBridge.pauseDelivery(driver(), false);
        }
    }
}
