package dev.rinorsi.editor.client;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import dev.rinorsi.editor.client.RenderProfile.DeviceType;
import org.junit.jupiter.api.Test;

class RenderProfileTest {
    private static final long MB = 1024L * 1024;

    @Test
    void distinguishesActiveAdaptersAndOperatingSystems() {
        var rtx = RenderProfile.classify(
                "Windows 11", "Vulkan", "NVIDIA", "GeForce RTX 4060 Laptop GPU", DeviceType.DISCRETE);
        assertEquals(RenderProfile.Graphics.RTX, rtx.graphics());
        assertEquals(2, rtx.pageLimit(2048 * MB, 900 * MB));
        var apu = RenderProfile.classify(
                "Windows 10", "VULKAN", "Advanced Micro Devices, Inc.", "Radeon", DeviceType.INTEGRATED);
        assertEquals(RenderProfile.Graphics.AMD, apu.graphics());
        assertEquals(2, apu.pageLimit(4096 * MB, 900 * MB));
        var amd = RenderProfile.classify("Windows 11", "Vulkan", "AMD", "Radeon RX", DeviceType.DISCRETE);
        assertEquals(2, amd.pageLimit(4096 * MB, 900 * MB));
        var linux = RenderProfile.classify("Linux", "Vulkan", "AMD", "RADV", DeviceType.DISCRETE);
        assertEquals(RenderProfile.Host.LINUX, linux.host());
        assertEquals(1, linux.pageLimit(4096 * MB, 900 * MB));
        var intel = RenderProfile.classify("Windows 11", "Vulkan", "Intel", "UHD Graphics", DeviceType.INTEGRATED);
        assertEquals(RenderProfile.Graphics.INTEL, intel.graphics());
        assertEquals(2, intel.pageLimit(2048 * MB, 900 * MB));
    }

    @Test
    void doesNotExpandOnUnknownOrSoftwareRenderers() {
        for (var type : new DeviceType[] {DeviceType.CPU, DeviceType.VIRTUAL, DeviceType.OTHER}) {
            var device = RenderProfile.classify("Windows 11", "Vulkan", "NVIDIA", "RTX", type);
            assertEquals(1, device.pageLimit(4096 * MB, 3000 * MB));
        }
        assertEquals(
                RenderProfile.Host.OTHER,
                RenderProfile.classify("Darwin", "Vulkan", "AMD", "", DeviceType.DISCRETE)
                        .host());
        var gl = RenderProfile.classify("Windows 11", "OpenGL", "NVIDIA", "RTX", DeviceType.DISCRETE);
        assertFalse(gl.vulkan());
        assertEquals(1, gl.pageLimit(4096 * MB, 1000 * MB));
        assertEquals(
                1,
                RenderProfile.classify("Windows 11", "Vulkan", "", "", DeviceType.DISCRETE)
                        .pageLimit(4096 * MB, 999 * MB));
    }

    @Test
    void limitsRetainedStateByHeapHeadroom() {
        var profile = RenderProfile.classify("Windows 11", "Vulkan", "NVIDIA", "RTX", DeviceType.DISCRETE);
        assertEquals(0, profile.pageLimit(2048 * MB, 127 * MB));
        assertEquals(1, profile.pageLimit(2048 * MB, 255 * MB));
        assertEquals(2, profile.pageLimit(1024 * MB, 256 * MB));
        assertEquals(2, profile.pageLimit(8192 * MB, 4096 * MB));
        assertEquals(1, profile.pageLimit(768 * MB, 670 * MB));
    }
}
