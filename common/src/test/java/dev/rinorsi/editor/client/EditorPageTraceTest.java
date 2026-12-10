package dev.rinorsi.editor.client;

import com.google.gson.JsonParser;
import java.util.ArrayList;
import java.util.concurrent.atomic.AtomicLong;

public final class EditorPageTraceTest {
    public static void main(String[] args) throws Exception { run(); EditorUiLogTest.run(); }
    static void run() {
        var now = new AtomicLong();
        var messages = new ArrayList<String>();
        var levels = new ArrayList<EditorUiLog.Level>();
        var log = new EditorUiLog(now::get, (level, message) -> { levels.add(level); messages.add(message); });
        var trace = new EditorPageTrace(log, now::get);
        for (String value : new String[]{"null", "[]", "{}", "{\"phase\":7}", "{\"phase\":\"other\"}", "{\"phase\":\"first_frame_callback\"}"}) trace.accept(JsonParser.parseString(value));
        log.drain(); check(messages.isEmpty(), "invalid or premature marker ignored");
        now.set(50_000_000); trace.accept(JsonParser.parseString("{\"phase\":\"scripts_start\"}"));
        trace.recordNanos("java.item_snapshot", 1_500_000);
        for (int i = 0; i < 11; i++) {
            trace.accept(JsonParser.parseString("{\"phase\":\"work\",\"stage\":\"fixture." + i + "\",\"state\":\"begin\"}"));
            trace.accept(JsonParser.parseString("{\"phase\":\"work\",\"stage\":\"fixture." + i + "\",\"state\":\"end\",\"elapsedMs\":2}"));
        }
        trace.accept(JsonParser.parseString("{\"phase\":\"work\",\"stage\":\"item.render\",\"state\":\"begin\"}"));
        check(trace.lastStage().contains("item.render"), "recovery can read active work without logging it");
        now.set(100_000_000); trace.accept(JsonParser.parseString("{\"phase\":\"boot\"}"));
        log.drain(); check(messages.isEmpty(), "boot and work wait for the callback before logging");
        now.set(300_000_000); trace.accept(JsonParser.parseString("{\"phase\":\"first_frame_callback\"}"));
        check(messages.isEmpty(), "no synchronous log sink on render thread");
        log.drain();
        String summary = messages.getFirst();
        check(levels.getFirst() == EditorUiLog.Level.WARN && summary.contains("slow=true"), "slow load warn");
        check(summary.contains("scripts_start_ms=50.00 boot_ms=100.00 first_frame_callback_ms=300.00"), "monotonic phase measurements");
        check(summary.contains("java.item_snapshot=1.50"), "includes Java timing");
        for (int i = 0; i < 11; i++) check(summary.contains("fixture." + i + "=2.00"), "includes work stage " + i);
        trace.accept(JsonParser.parseString("{\"phase\":\"boot\"}"));
        trace.accept(JsonParser.parseString("{\"phase\":\"first_frame_callback\"}"));
        trace.finish("closed");
        log.drain(); check(messages.size() == 1, "one summary per document");
        var reloaded = new EditorPageTrace(log, now::get);
        now.set(350_000_000); reloaded.accept(JsonParser.parseString("{\"phase\":\"boot\",\"load_ms\":0}"));
        now.set(360_000_000); reloaded.accept(JsonParser.parseString("{\"phase\":\"first_frame_callback\"}"));
        log.drain(); check(messages.getLast().contains("boot_ms=50.00 first_frame_callback_ms=60.00 slow=false stages_ms={}"), "warm reload starts fresh and retains the callback");
        new EditorPageTrace(log, now::get).finish("closed");
        log.drain(); check(messages.getLast().contains("status=closed") && messages.getLast().contains("first_frame_callback_ms=unavailable"), "partial loads are marked");
        log.close();
        System.out.println("PASS EditorPageTrace: malformed/order/duplicate/reload/host-clock/slow-warning/asynchronous-sink");
    }
    private static void check(boolean ok, String label) { if (!ok) throw new AssertionError(label); }
}
