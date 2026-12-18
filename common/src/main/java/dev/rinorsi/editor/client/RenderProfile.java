package dev.rinorsi.editor.client;

import com.mojang.blaze3d.systems.RenderSystem;
import java.util.Locale;
import org.slf4j.LoggerFactory;

/** Policy for editor documents. Minecraft owns all driver objects and presentation. */
record RenderProfile(Host host, boolean vulkan, Graphics graphics, DeviceType type) {
    enum DeviceType { DISCRETE, INTEGRATED, CPU, VIRTUAL, OTHER }

    enum Host {
        WINDOWS,
        LINUX,
        OTHER
    }

    enum Graphics {
        RTX,
        NVIDIA,
        AMD,
        INTEL,
        OTHER
    }

    private static final long MIB = 1024L * 1024;

    static RenderProfile detect() {
        // Called on the game client after the renderer has initialized. On a hybrid
        // laptop this is the adapter rendering the game, regardless of display wiring.
        var os = System.getProperty("os.name", "");
        RenderProfile profile = classify(os, "", "", "", DeviceType.OTHER);
        //? if >=26.4 {
        /*var device = RenderSystem.tryGetDevice();
        if (device != null) {
            var info = device.getDeviceInfo();
            DeviceType type;
            try { type = DeviceType.valueOf(info.type().name()); }
            catch (IllegalArgumentException unknown) { type = DeviceType.OTHER; }
            profile = classify(os, info.backendName(), info.vendorName(), info.name(), type);
        }
        *///?}
        LoggerFactory.getLogger(RenderProfile.class)
                .info(
                        "CAD Editor renderer: platform={} vulkan={} gpu={} type={} itemPages={}",
                        profile.host,
                        profile.vulkan,
                        profile.graphics,
                        profile.type,
                        profile.pageLimit());
        return profile;
    }

    static RenderProfile classify(String os, String backend, String vendor, String name, DeviceType type) {
        String platform = os.toLowerCase(Locale.ROOT);
        Host host =
                platform.startsWith("windows") ? Host.WINDOWS : platform.startsWith("linux") ? Host.LINUX : Host.OTHER;
        String model = (vendor + " " + name).toLowerCase(Locale.ROOT);
        Graphics graphics;
        if (model.contains("nvidia") || model.contains("geforce")) {
            graphics = model.contains("rtx") ? Graphics.RTX : Graphics.NVIDIA;
        } else if (model.contains("amd") || model.contains("advanced micro devices") || model.contains("radeon")) {
            graphics = Graphics.AMD;
        } else if (model.contains("intel")) {
            graphics = Graphics.INTEL;
        } else {
            graphics = Graphics.OTHER;
        }
        return new RenderProfile(host, "Vulkan".equalsIgnoreCase(backend), graphics, type);
    }

    int pageLimit() {
        Runtime runtime = Runtime.getRuntime();
        long max = runtime.maxMemory();
        return pageLimit(max, max - (runtime.totalMemory() - runtime.freeMemory()));
    }

    // The visible document counts towards the limit. These bounds are deliberately
    // small: an Oriel document owns a script context, DOM, layout and preview state.
    int pageLimit(long maxHeap, long headroom) {
        if (headroom < 128 * MIB) return 0;
        // Only expand the working set on the tested platform. A discrete GPU or a
        // particular model name does not imply spare memory for another document.
        if (!vulkan
                || host != Host.WINDOWS
                || graphics == Graphics.OTHER
                || (type != DeviceType.DISCRETE && type != DeviceType.INTEGRATED)
                || maxHeap < 1024 * MIB
                || headroom < 256 * MIB) return 1;
        return 2;
    }
}
