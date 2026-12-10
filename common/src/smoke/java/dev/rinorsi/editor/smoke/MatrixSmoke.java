package dev.rinorsi.editor.smoke;

import com.google.gson.*;
import dev.oriel.mod.client.OrielScreen;
import dev.rinorsi.editor.*;
import dev.rinorsi.editor.client.EditorClient;
import dev.rinorsi.editor.client.ServerLink;
import dev.rinorsi.editor.client.WorldEditorClient;
import net.minecraft.client.Minecraft;
import net.minecraft.core.BlockPos;
import net.minecraft.world.item.*;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.item.component.CustomData;
import net.minecraft.world.item.component.ItemContainerContents;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.entity.SignBlockEntity;
import net.minecraft.world.phys.EntityHitResult;
import java.io.PrintStream;
import java.util.*;
import java.util.concurrent.*;
import java.nio.file.*;

/** Separate test mod: packaged page -> host apply -> server inventory -> fresh reopen. */
public final class MatrixSmoke {
    public static EditorClient editor;
    private static int phase;
    private static long started = System.nanoTime(), deadline = started + 240_000_000_000L;
    private static boolean finished;
    private static Object proceeded, observed;
    private static CompletableFuture<?> setup;
    private static CompletableFuture<ItemStack> saved;
    private static ItemStack expected;
    private static ItemStack input;
    private static boolean nestedRetest;
    private static boolean items264;
    private static String componentRequestId;
    private static final boolean measureOpens = Boolean.getBoolean("oriel.pageOpenTiming");
    private static int initialIdleTicks, reopenIdleTicks;
    private static PrintStream launchOutput;
    private static volatile boolean enginePrewarmed;
    private static long reopenedAt;
    private static BlockPos signPos;
    private static CompletableFuture<Boolean> savedSign;
    private static long reopenSignAt;
    private static CompletableFuture<Integer> spawnedEntity;
    private static Object reloadDocument;
    private static long editSourcesAt;
    private static CompletableFuture<Void> localeReload;
    private static JsonElement openingGeometry;
    private static long checkGeometryAt;
    private static final JsonObject receipt = new JsonObject();
    private static void open(Minecraft mc) throws Exception {
        mc.hitResult = null;
        var method=EditorClient.class.getDeclaredMethod("open");method.setAccessible(true);method.invoke(editor);
    }
    public static void tick(Minecraft mc) {
        if (finished) { if(mc.level!=null)mc.disconnectWithSavingScreen(); else if(mc.getSingleplayerServer()==null)mc.stop(); return; }
        try {
            if(mc.gui.screen()!=observed){
                observed=mc.gui.screen();
                System.out.println("MATRIX phase="+phase+" screen="+(observed==null?"null":observed.getClass().getName())+" widgets="+(mc.gui.screen()==null?"":mc.gui.screen().children().stream().filter(c->c instanceof net.minecraft.client.gui.components.Button).map(c->((net.minecraft.client.gui.components.Button)c).getMessage().getString()).toList()));
            }
            if(System.nanoTime()>deadline)throw new IllegalStateException("smoke timeout phase="+phase+" screen="+(observed==null?"null":observed.getClass().getName()));
            if(mc.level==null || mc.player==null) {
                if (Boolean.getBoolean("editor.smoke.paper") && mc.gui.screen() instanceof net.minecraft.client.gui.screens.DisconnectedScreen) {
                    throw new IllegalStateException("Paper disconnected before the handshake");
                }
                if(mc.gui.screen()!=null && proceeded!=mc.gui.screen())for(var child:mc.gui.screen().children())if(child instanceof net.minecraft.client.gui.components.Button button) {
                    String label=button.getMessage().getString();
                    if((mc.gui.screen() instanceof net.minecraft.client.gui.screens.ConfirmScreen && label.equals(net.minecraft.network.chat.CommonComponents.GUI_YES.getString())) || label.equals(net.minecraft.network.chat.CommonComponents.GUI_PROCEED.getString()) || label.equals(Component.translatable("selectWorld.backupJoinSkipButton").getString())) { proceeded=mc.gui.screen();button.onPress(null);break; }
                }
                return;
            }
            boolean paper = Boolean.getBoolean("editor.smoke.paper");
            if (paper && phase == 0) {
                if (ServerLink.state() == ServerLink.State.ABSENT) {
                    throw new IllegalStateException("Paper handshake did not complete");
                }
                if (!ServerLink.connected()) return;
                var hello = ServerLink.info();
                if (hello == null || hello.get("protocol").getAsInt() != EditorHandshake.PROTOCOL) {
                    throw new IllegalStateException("Paper handshake protocol mismatch: " + hello);
                }
                receipt.add("hello", hello);
                if (!Boolean.getBoolean("editor.smoke.paperEdit")) {
                    finish(mc, null);
                    return;
                }
                if (mc.gui.screen() != null || editor == null || !mc.player.getMainHandItem().is(Items.DIAMOND_SWORD)) return;
                if (mc.player.isCreative()) throw new IllegalStateException("Paper write probe requires survival mode");
                expected = mc.player.getMainHandItem().copy();
                expected.set(DataComponents.CUSTOM_NAME, Component.literal("Matrix smoke saved"));
                expected.set(DataComponents.DAMAGE, 7);
                open(mc);
                phase = 2;
                deadline = System.nanoTime() + 90_000_000_000L;
                return;
            }
            if(phase==0) {
                if(mc.gui.screen()!=null || editor==null)return;
                //? if <26.3 {
                /*if(org.lwjgl.glfw.GLFW.glfwGetWindowAttrib(mc.getWindow().handle(),org.lwjgl.glfw.GLFW.GLFW_FOCUSED)!=0 || org.lwjgl.glfw.GLFW.glfwGetWindowAttrib(mc.getWindow().handle(),org.lwjgl.glfw.GLFW.GLFW_VISIBLE)!=0)throw new IllegalStateException("window must be hidden and unfocused");
                *///?} else {
                long flags=org.lwjgl.sdl.SDLVideo.SDL_GetWindowFlags(mc.getWindow().handle());
                if((flags&org.lwjgl.sdl.SDLVideo.SDL_WINDOW_HIDDEN)==0 || (flags&org.lwjgl.sdl.SDLVideo.SDL_WINDOW_INPUT_FOCUS)!=0)throw new IllegalStateException("SDL window must be hidden and unfocused");
                //?}
                receipt.addProperty("hidden_unfocused",true);
                if(!dev.rinorsi.editor.platform.ClientPlatform.get().canSend(EditorPackets.Request.TYPE))throw new IllegalStateException("server mod payload channel missing");
                receipt.addProperty("server_mod_channel",true);
                receipt.addProperty("oriel", dev.rinorsi.editor.platform.Platform.get().modVersion("oriel"));
                if (measureOpens && !"0.16.0".equals(receipt.get("oriel").getAsString())) watchEngineWarmup();
                nestedRetest = Files.exists(mc.gameDirectory.toPath().resolve("editor-ui-retest"));
                items264 = Files.exists(mc.gameDirectory.toPath().resolve("editor-items-264"));
                input = items264 ? inlineStack(mc, false) : nestedRetest ? nestedStack(3) : new ItemStack(Items.DIAMOND_SWORD);
                expected = items264 ? inlineStack(mc, true) : nestedRetest ? nestedStack(5) : input.copy();
                if (!nestedRetest && !items264) { expected.set(DataComponents.CUSTOM_NAME, Component.literal("Matrix smoke saved")); expected.set(DataComponents.DAMAGE, 7); }
                setup=mc.getSingleplayerServer().submit(()->{var p=mc.getSingleplayerServer().getPlayerList().getPlayer(mc.player.getUUID());p.setGameMode(GameType.CREATIVE);p.getInventory().setItem(0,input.copy());p.inventoryMenu.broadcastChanges();});
                phase=1;deadline=System.nanoTime()+90_000_000_000L;return;
            }
            if(phase==1) {
                if (measureOpens) {
                    if (mc.gui.screen() != null || dev.oriel.mod.internal.client.McClient.loadingOverlay()) { initialIdleTicks = 0; return; }
                    if (++initialIdleTicks < 120 || !warmupComplete()) return;
                    receipt.addProperty("first_open_idle_ticks", initialIdleTicks);
                    System.out.println("MATRIX first measured open idle_ticks=" + initialIdleTicks);
                }
                if(!setup.isDone()||!mc.player.isCreative())return;setup.join();mc.player.getInventory().setSelectedSlot(0);mc.player.getInventory().setItem(0,input.copy());open(mc);phase=2;return;
            }
            if(phase==2 || phase==6) {
                if(!(mc.gui.screen() instanceof OrielScreen screen)||screen.driver().document()==null||!screen.driver().settled())return;
                if (measureOpens && !checkOpeningGeometry(phase == 2 ? "first" : "second")) return;
                if(phase==6) {
                    if (System.nanoTime() - reopenedAt < 500_000_000L) return;
                    var reopened=StackCodec.decode(eval("oriel.data.stack").getAsJsonObject(),mc.level.registryAccess());
                    if(!ItemStack.matches(expected,reopened))throw new IllegalStateException("fresh reopen mismatch");
                    receipt.addProperty("reopen_equal",true);
                    if (items264) {
                        checkInlineLists(mc, reopened, "reopen");
                        receipt.addProperty("components_264", true);
                    }
                    if (Files.exists(mc.gameDirectory.toPath().resolve("editor-feature-retest"))) featurePanels();
                    if (!nestedRetest) { finish(mc,null); return; }
                    mc.gui.setScreen(null);
                    signPos = mc.player.blockPosition().offset(2, 0, 0);
                    setup = mc.getSingleplayerServer().submit(() -> {
                        var level = mc.getSingleplayerServer().getPlayerList().getPlayer(mc.player.getUUID()).level();
                        level.setBlockAndUpdate(signPos.below(), Blocks.STONE.defaultBlockState());
                        level.setBlockAndUpdate(signPos, Blocks.AIR.defaultBlockState());
                        level.setBlockAndUpdate(signPos, Blocks.OAK_SIGN.defaultBlockState());
                        ((SignBlockEntity) level.getBlockEntity(signPos)).setWaxed(true);
                    });
                    phase = 7;
                    return;
                }
                if (!receipt.has("component_gates")) {
                    boolean wants264 = net.minecraft.SharedConstants.getCurrentVersion().name().equals("26.4");
                    boolean visible = eval("""
                        editorItemFeature('tooltipSplitLines') && editorItemFeature('dispenseBehavior')
                        && !!CIDX.dispense_behavior
                        && CIDX.tooltip_display.schema.f.some(function (f) { return f.k === 'split_lines'; })
                        """).getAsBoolean();
                    boolean hidden = eval("""
                        !editorItemFeature('tooltipSplitLines') && !editorItemFeature('dispenseBehavior')
                        && !CIDX.dispense_behavior
                        && !CIDX.tooltip_display.schema.f.some(function (f) { return f.k === 'split_lines'; })
                        """).getAsBoolean();
                    if (wants264 ? !visible : !hidden) throw new IllegalStateException("Wrong item feature visibility");
                    receipt.addProperty("component_gates", true);
                }
                receipt.addProperty("editor_opened",true);
                if (!receipt.has("creative_combat_checked")) {
                    var categories = eval("""
                        (function () {
                          var facts={}, ready=Reg.live();
                          if (ready) ['minecraft:diamond_sword','minecraft:diamond_pickaxe'].forEach(function (id) {
                            var meta=Reg.itemMeta(id);
                            facts[id]={meta:meta,kind:liveKind(id)};
                            if (!meta || !facts[id].kind) ready=false;
                          });
                          return {ready:ready,facts:facts};
                        })()
                        """).getAsJsonObject();
                    receipt.add("creative_combat_facts", categories.get("facts"));
                    if (!categories.get("ready").getAsBoolean()) return;
                    var facts = categories.getAsJsonObject("facts");
                    var sword = facts.getAsJsonObject("minecraft:diamond_sword");
                    var pickaxe = facts.getAsJsonObject("minecraft:diamond_pickaxe");
                    if (!sword.getAsJsonObject("meta").has("creative_combat") || !"melee".equals(sword.get("kind").getAsString())
                            || pickaxe.getAsJsonObject("meta").has("creative_combat") || !"tool".equals(pickaxe.get("kind").getAsString()))
                        throw new IllegalStateException("Creative combat category mismatch: " + facts);
                    receipt.addProperty("creative_combat_checked", true);
                }
                if (items264) {
                    if (componentEdits(mc)) phase = 3;
                    return;
                }
                if (nestedRetest) {
                    if (!Files.exists(mc.gameDirectory.toPath().resolve("editor-slot-retest"))) {
                        editNestedStack(); phase=3; return;
                    }
                    var ready=eval("(function(){var tab=$('edtab-content') || $('edtab-inside');if(!tab)return false;tab.dispatchEvent(new Event('click'));var card=(UI.page && UI.page.cards || []).find(function(entry){return entry.spec.id==='container';});if(!card)return false;card.el.querySelector('.k-chead').dispatchEvent(new Event('click'));return !!$('detailmain');})()");
                    if (!ready.getAsBoolean()) return;
                    phase = 13;
                    return;
                }
                var wire=StackCodec.snapshot(expected,mc.level.registryAccess(),eval("oriel.data.stack.slot").getAsJsonObject(),"");wire.addProperty("requestId","matrix-smoke");
                eval("var matrixResult=null;oriel.on('patch',function(p){if(p.key==='result')matrixResult=p.value;});oriel.send('apply',"+wire+");true");phase=3;return;
            }
            if (phase == 13) {
                var gesture = eval("""
                    (function () {
                      var card=$('detailmain');
                      var cells=card?card.querySelectorAll('.slot'):[];
                      if (cells.length < 8) return 'no container slots: '+UI.tab+' '+cells.length+' '+document.getElementById('edbody').textContent.slice(0,160);
                      var source=cells[0],target=cells[7],start=source.getBoundingClientRect(),end=target.getBoundingClientRect();
                      if (!start.width || !end.width) return 'layout pending';
                      function pointer(node,type,rect) {
                        var event=new Event(type);
                        event.button=0;event.clientX=rect.left+rect.width/2;event.clientY=rect.top+rect.height/2;
                        node.dispatchEvent(event);
                      }
                      var before=snapOf(Store.doc());
                      pointer(source,'mousedown',start);pointer(document,'mousemove',end);
                      if (!WE_DND.ghost) return 'drag did not start';
                      pointer(document,'mouseup',end);pointer(source,'click',end);
                      var rows=Ctx.get('container');
                      if (KPop.el || WE_DND.ghost || !rows.some(function(row){return row.slot===7 && row.item.count===3;}) || rows.some(function(row){return row.slot===0;})) return 'wrong drop or trailing click';
                      Store.undo();return snapOf(Store.doc())===before?'ok':'drag undo changed typed stack';
                    })()
                    """);
                if ("layout pending".equals(gesture.getAsString())) {
                    if (!receipt.has("slot_layout")) receipt.add("slot_layout",eval("(function(){var slot=$('detailmain').querySelector('.slot'),out=[];while(slot&&slot.getBoundingClientRect){var rect=slot.getBoundingClientRect();out.push([slot.tagName,slot.className,rect.left,rect.top,rect.width,rect.height]);slot=slot.parentNode;}return out;})()"));
                    return;
                }
                if (!"ok".equals(gesture.getAsString())) throw new IllegalStateException("Slot gesture: " + gesture);
                receipt.addProperty("slot_drag_and_undo",true);
                eval("closeModal();true");
                editNestedStack();
                phase = 3;
                return;
            }
            if(phase==3) {
                var result=eval("matrixResult");if(result.isJsonNull())return;
                if(!result.getAsJsonObject().get("status").getAsString().equals("saved"))throw new IllegalStateException("save rejected: "+result);
                if (items264 && !componentRequestId.equals(result.getAsJsonObject().get("requestId").getAsString()))
                    throw new IllegalStateException("Unmatched 26.4 apply receipt: " + result);
                receipt.add("save_receipt",result);
                if (paper) {
                    mc.gui.setScreen(null);
                    phase = 5;
                    return;
                }
                saved=mc.getSingleplayerServer().submit(()->mc.getSingleplayerServer().getPlayerList().getPlayer(mc.player.getUUID()).getInventory().getItem(0).copy());phase=4;return;
            }
            if(phase==4) {
                if(!saved.isDone())return;
                if(!ItemStack.matches(expected,saved.join()))throw new IllegalStateException("server inventory mismatch");
                if (items264) checkInlineLists(mc, saved.join(), "server");
                receipt.addProperty("server_equal",true);mc.gui.setScreen(null);phase=5;return;
            }
            if(phase==5){
                if (measureOpens) {
                    if (++reopenIdleTicks < 20) return;
                    receipt.addProperty("reopen_idle_ticks", reopenIdleTicks);
                    System.out.println("MATRIX second measured open idle_ticks=" + reopenIdleTicks);
                }
                open(mc);reopenedAt=System.nanoTime();phase=6;return;
            }
            if (phase == 7 && setup.isDone()) {
                setup.join(); openSign(); phase = 8; return;
            }
            if (phase == 8 || phase == 11) {
                if (!(mc.gui.screen() instanceof OrielScreen screen) || screen.driver().document() == null || !screen.driver().settled()) return;
                if (phase == 11) {
                    if (!eval("JSON.stringify(weVal('sign','front_text').messages[1]).includes('Smoke sign') && weVal('sign','is_waxed') === false").getAsBoolean()) throw new IllegalStateException("Sign reopen mismatch");
                    receipt.addProperty("sign_reopen_equal", true);
                    mc.gui.setScreen(null);
                    WorldEditorClient.openSelf();
                    phase = 14;
                    return;
                }
                var result = eval("""
                    (function () {
                      if (!weVal('sign','is_waxed')) return 'test sign not waxed';
                      WE.tab = 'view'; weRender();
                      var input = document.querySelector('.we-signdoc .k-rdta');
                      if (!input) return 'no sign input';
                      if (input.value.indexOf('Smoke sign') >= 0) return 'fixture already contains test text';
                      input.value = ['', 'Smoke sign', '', ''].join(String.fromCharCode(10));
                      input.dispatchEvent(new Event('input'));
                      if (!weDirty() || weVal('sign','is_waxed')) return 'sign edit not staged';
                      weApply();
                      return WE.pending ? 'ok' : 'sign request not sent';
                    })()
                    """);
                if (!"ok".equals(result.getAsString())) throw new IllegalStateException("Sign editor: " + result);
                phase = 9;
                return;
            }
            if (phase == 9 && eval("!WE.pending").getAsBoolean()) {
                savedSign = mc.getSingleplayerServer().submit(() -> {
                    var level = mc.getSingleplayerServer().getPlayerList().getPlayer(mc.player.getUUID()).level();
                    var sign = (SignBlockEntity) level.getBlockEntity(signPos);
                    //? if <26.3 {
                    /*return !sign.isWaxed() && sign.getFrontText().getMessage(1, false).getString().equals("Smoke sign")
                        && sign.getBackText().getMessage(1, false).getString().isEmpty();
                    *///?} else {
                    return !sign.isWaxed() && sign.getText(net.minecraft.world.level.block.entity.SignTextSlot.FRONT).getMessages(false).get(1).getString().equals("Smoke sign")
                        && sign.getText(net.minecraft.world.level.block.entity.SignTextSlot.BACK).getMessages(false).get(1).getString().isEmpty();
                    //?}
                });
                phase = 10;
                return;
            }
            if (phase == 10 && savedSign.isDone()) {
                if (!savedSign.join()) throw new IllegalStateException("Sign server text/wax mismatch");
                receipt.addProperty("sign_server_equal", true);
                mc.gui.setScreen(null);
                reopenSignAt = System.nanoTime() + 1_500_000_000L;
                phase = 12;
            }
            if (phase == 12 && System.nanoTime() >= reopenSignAt) {
                openSign(); phase = 11;
            }
            if (phase == 14 || phase == 16) {
                if (!(mc.gui.screen() instanceof OrielScreen screen) || screen.driver().document() == null || !screen.driver().settled()) return;
                if (phase == 16) {
                    if (!eval("weActive() && WE.w.type === 'minecraft:armor_stand' && !!document.querySelector('#edbody .stand-presets')").getAsBoolean())
                        throw new IllegalStateException("Armor stand editor did not render its pose route");
                    receipt.addProperty("entity_panel", true);
                    mc.gui.setScreen(null);
                    open(mc);
                    phase = 17;
                    return;
                }
                if (!eval("wpIs() && WE.w.player.self && !!document.querySelector('#edbody #setting-section-position')").getAsBoolean())
                    throw new IllegalStateException("Player editor did not render its tabs");
                receipt.addProperty("player_panel", true);
                mc.gui.setScreen(null);
                var server = mc.getSingleplayerServer();
                var playerId = mc.player.getUUID();
                spawnedEntity = server.submit(() -> {
                    var player = server.getPlayerList().getPlayer(playerId);
                    var level = player.level();
                    var type = BuiltInRegistries.ENTITY_TYPE.getOptional(Identifier.parse("minecraft:armor_stand")).orElseThrow();
                    var stand = type.create(level, EntitySpawnReason.COMMAND);
                    stand.setPos(player.position().add(1, 0, 0));
                    if (!level.addFreshEntity(stand)) throw new IllegalStateException("Smoke armor stand did not spawn");
                    return stand.getId();
                });
                phase = 15;
                return;
            }
            if (phase == 15 && spawnedEntity.isDone() && !WorldEditorClient.active()) {
                var target = mc.level.getEntity(spawnedEntity.join());
                if (target == null) return;
                mc.hitResult = new EntityHitResult(target);
                var method = WorldEditorClient.class.getDeclaredMethod("open", String.class, JsonObject.class);
                method.setAccessible(true);
                method.invoke(null, "entity", null);
                phase = 16;
            }
            if (phase >= 17 && phase <= 20) {
                if (!(mc.gui.screen() instanceof OrielScreen screen) || screen.driver().document() == null || !screen.driver().settled()) return;
                if (phase == 17) {
                    if (!eval("EditorScripts.feature('history'); smokeCatalog === 'before' && smokeFeature === 'before'").getAsBoolean())
                        throw new IllegalStateException("Editor did not read on-demand scripts from dev-sources");
                    reloadDocument = screen.driver().document();
                    editSourcesAt = System.nanoTime() + 1_000_000_000L;
                    phase = 18;
                    return;
                }
                if (phase == 18 && System.nanoTime() >= editSourcesAt) {
                    var scripts = mc.gameDirectory.toPath().resolve("editor-dev-assets/ui/js");
                    for (var entry : Map.of("i18n-catalogs-en_us.js", "smokeCatalog", "history.js", "smokeFeature").entrySet()) {
                        Files.writeString(scripts.resolve(entry.getKey()), "\n" + entry.getValue() + " = 'after';\n", StandardOpenOption.APPEND);
                    }
                    deadline = System.nanoTime() + 15_000_000_000L;
                    phase = 19;
                    return;
                }
                if (phase == 19 && screen.driver().document() != reloadDocument) {
                    if (!eval("EditorScripts.feature('history'); smokeCatalog === 'after' && smokeFeature === 'after'").getAsBoolean()) return;
                    receipt.addProperty("dev_scripts_reloaded", true);
                    reloadDocument = screen.driver().document();
                    mc.getLanguageManager().setSelected("zh_tw");
                    mc.options.languageCode = "zh_tw";
                    localeReload = mc.reloadResourcePacks();
                    deadline = System.nanoTime() + 45_000_000_000L;
                    phase = 20;
                    return;
                }
                if (phase == 20 && localeReload.isDone() && screen.driver().document() != reloadDocument) {
                    localeReload.join();
                    var locale = eval("({language:I18n.locale, save:I18n.t('cadeditor.ui.common.save'), loaded:!!EditorCatalogs.zh_tw})").getAsJsonObject();
                    if (!"zh_tw".equals(locale.get("language").getAsString()) || !"儲存".equals(locale.get("save").getAsString())
                            || !locale.get("loaded").getAsBoolean())
                        throw new IllegalStateException("Reloaded editor did not switch to the Traditional Chinese catalog: " + locale);
                    receipt.addProperty("locale_reloaded", true);
                    finish(mc, null);
                }
            }
        } catch(Throwable error){error.printStackTrace();finish(mc,error);}
    }
    private static void watchEngineWarmup() {
        launchOutput = System.out;
        System.setOut(new PrintStream(launchOutput, true, launchOutput.charset()) {
            @Override public void println(String line) {
                super.println(line);
                if (line != null && line.startsWith("ORIEL_OPEN stage=engine-prewarm ")) enginePrewarmed = true;
            }
        });
    }

    private static boolean warmupComplete() throws Exception {
        if ("0.16.0".equals(receipt.get("oriel").getAsString())) return true;
        // Verify the shipped 0.17 warmup actually finished before opening CAD Editor.
        if (!orielFlag("ClientWarmup", "layersDone") || !enginePrewarmed) return false;
        if (!orielFlag("render.SdfRenderState", "compiled") || !orielFlag("render.Layers", "compiled")) {
            throw new IllegalStateException("Oriel did not complete GUI pipeline warmup");
        }
        var worker = Class.forName("dev.oriel.mod.internal.client.ClientScriptWarmup");
        if (Boolean.TRUE.equals(staticField(worker, "restart")) || staticField(worker, "active") != null
                || ((Iterator<?>) staticField(worker, "pages")).hasNext()
                || ((Iterator<?>) staticField(worker, "sources")).hasNext()) return false;
        var registered = (Map<?, ?>) staticField(worker, "PAGES");
        if (!(registered.get("cadeditor:ui/index.html") instanceof List<?> extras)
                || !extras.contains("cadeditor:ui/js/i18n-catalogs-en_us.js")) {
            throw new IllegalStateException("CAD Editor page and current language were not registered for precompilation");
        }
        restoreLaunchOutput();
        receipt.addProperty("oriel_warmup_complete", true);
        receipt.addProperty("page_precompile_complete", true);
        return true;
    }

    private static Object staticField(Class<?> owner, String name) throws Exception {
        var field = owner.getDeclaredField(name);
        field.setAccessible(true);
        return field.get(null);
    }

    private static boolean checkOpeningGeometry(String open) throws Exception {
        String key = open + "_layout_stable";
        if (receipt.has(key)) return true;
        var current = eval("""
            (function () {
              var body = $('edbody'), model = document.querySelector('#hero .ed-stage .k-ico'), tip = document.querySelector('#hero .k-scrollbox.tip .ed-tip');
              var nav = $('setting-nav'), cards = body && body.querySelectorAll('.k-card');
              if (!model || !tip || !nav || !cards.length) throw Error('Incomplete opening frame');
              function geometry(node) {
                var r = node.getBoundingClientRect();
                return [r.left, r.top, r.width, r.height].map(Math.round);
              }
              return {body:geometry(body), hero:geometry($('hero')), model:geometry(model), count:cards.length,
                first:geometry(cards[0]), last:geometry(cards[cards.length - 1]), scroll:body.scrollTop};
            })()
            """);
        if (openingGeometry == null) {
            openingGeometry = current;
            checkGeometryAt = System.nanoTime() + 400_000_000L;
            return false;
        }
        if (System.nanoTime() < checkGeometryAt) return false;
        if (!openingGeometry.equals(current)) throw new IllegalStateException("Opening layout shifted: " + openingGeometry + " -> " + current);
        receipt.add(key, current);
        openingGeometry = null;
        return true;
    }

    private static boolean orielFlag(String type, String name) throws Exception {
        var field = Class.forName("dev.oriel.mod.internal.client." + type).getDeclaredField(name);
        field.setAccessible(true);
        return field.getBoolean(null);
    }

    private static void restoreLaunchOutput() {
        if (launchOutput != null) {
            System.setOut(launchOutput);
            launchOutput = null;
        }
    }

    private static boolean componentEdits(Minecraft mc) throws Exception {
        var registries = mc.level.registryAccess();
        var options = eval("Reg.options('dispense_behavior') || null");
        if (options.isJsonNull()) return false;
        String chosen = "minecraft:default_projectile";
        if (options.getAsJsonArray().asList().stream().noneMatch(row -> row.getAsJsonObject().get("v").getAsString().equals(chosen)))
            throw new IllegalStateException("Live DISPENSE_BEHAVIOR list is missing " + chosen);
        var edited = eval("""
            (function () {
              var parent = Store.doc(), row = parent.comps.container[0];
              editNestedStack(row.item, 'Smoke', function (child) {
                var rows = clone(parent.comps.container);
                rows[0].item = child;
                Ctx.setSmart('container', rows, {label:'Smoke'});
              });
              Store.set('custom_name', 'Nested inline saved');
              applyToGame();
              if (NestedItem || Store.doc() !== parent) throw Error('nested inline apply did not return to parent');
              editNestedStack(parent.comps.container[1].item, 'Smoke registry choice', function (child) {
                var rows = clone(parent.comps.container);
                rows[1].item = child;
                Ctx.setSmart('container', rows, {label:'Smoke registry choice'});
              });
              addSetting('dispense_behavior');
              var picker = $('modal');
              if (!picker || Store.doc().comps.dispense_behavior !== undefined) throw Error('registry picker wrote before confirmation');
              picker.querySelector('[data-full="minecraft:default_projectile"]').dispatchEvent(new Event('click'));
              picker.querySelector('.k-btn.pri').dispatchEvent(new Event('click'));
              if (Store.doc().comps.dispense_behavior !== 'minecraft:default_projectile') throw Error('registry picker did not write the selected ID');
              applyToGame();
              if (NestedItem || Store.doc() !== parent) throw Error('nested registry apply did not return to parent');
              Store.set('custom_name', 'Root inline saved');
              CARDS.tooltip().body.querySelectorAll('.k-toggle')[1].dispatchEvent(new Event('click'));
              if (Store.doc().comps.tooltip_display.split_lines !== false) throw Error('tooltip switch did not stage split_lines');
              matrixResult = null;
              oriel.on('patch', function (p) { if (p.key === 'result') matrixResult = p.value; });
              applyToGame();
              if (!EditorBridge.pending) throw Error('root inline apply did not send');
              return EditorBridge.pending.id;
            })()
            """);
        componentRequestId = edited.getAsString();
        receipt.addProperty("frontend_apply_request_id", componentRequestId);
        for (String fixture : List.of(
                "id:'minecraft:ice_ball'",
                "id:'minecraft:potion',components:{'minecraft:potion_contents':{potion:'minecraft:freezing'}}",
                "id:'minecraft:music_disc_flurry'",
                "id:'minecraft:stone',components:{'minecraft:dispense_behavior':[]}")) {
            var stack = ItemStack.CODEC.parse(registries.createSerializationContext(net.minecraft.nbt.NbtOps.INSTANCE),
                    net.minecraft.nbt.TagParser.parseCompoundFully("{" + fixture + ",count:1}")).getOrThrow();
            var snap = StackCodec.snapshot(stack, registries, new JsonObject(), "");
            if (!ItemStack.matches(stack, StackCodec.decode(snap, registries))) throw new IllegalStateException("26.4 fixture round trip: " + fixture);
        }
        receipt.addProperty("dispenser_catalog_size", options.getAsJsonArray().size());
        return true;
    }

    private static ItemStack inlineStack(Minecraft mc, boolean edited) throws Exception {
        var ops = mc.level.registryAccess().createSerializationContext(net.minecraft.nbt.NbtOps.INSTANCE);
        var root = ItemStack.CODEC.parse(ops, net.minecraft.nbt.TagParser.parseCompoundFully("""
            {id:"minecraft:shulker_box",count:1,components:{"minecraft:dispense_behavior":[
              {type:"minecraft:shoot_projectile",offset:[0.0d,0.1d,0.0d],power:1.1f,scale:0.7f,uncertainty:6.0f},
              {type:"minecraft:drop_item"}]}}
            """)).getOrThrow();
        var child = ItemStack.CODEC.parse(ops, net.minecraft.nbt.TagParser.parseCompoundFully("""
            {id:"minecraft:stone",count:3,components:{"minecraft:dispense_behavior":[
              {type:"minecraft:equip_sulfur_cube"},{type:"minecraft:drop_item"}]}}
            """)).getOrThrow();
        if (edited) {
            child.set(DataComponents.CUSTOM_NAME, Component.literal("Nested inline saved"));
            root.set(DataComponents.CUSTOM_NAME, Component.literal("Root inline saved"));
            var draft = StackCodec.snapshot(root, mc.level.registryAccess(), new JsonObject(), "");
            draft.getAsJsonObject("comps").add("tooltip_display", JsonParser.parseString("{\"split_lines\":false}"));
            root = StackCodec.decode(draft, mc.level.registryAccess());
        }
        var registryChild = edited ? ItemStack.CODEC.parse(ops, net.minecraft.nbt.TagParser.parseCompoundFully("""
            {id:"minecraft:stick",count:1,components:{"minecraft:dispense_behavior":"minecraft:default_projectile"}}
            """)).getOrThrow() : new ItemStack(Items.STICK);
        root.set(DataComponents.CONTAINER, ItemContainerContents.fromItems(List.of(child, registryChild)));
        return root;
    }

    private static void checkInlineLists(Minecraft mc, ItemStack actual, String stage) {
        var ops = mc.level.registryAccess().createSerializationContext(net.minecraft.nbt.NbtOps.INSTANCE);
        String section = "minecraft:dispense_behavior";
        var originalTag = (CompoundTag) ItemStack.CODEC.encodeStart(ops, input).getOrThrow();
        var actualTag = (CompoundTag) ItemStack.CODEC.encodeStart(ops, actual).getOrThrow();
        var rootBefore = originalTag.getCompoundOrEmpty("components").getListOrEmpty(section);
        var rootAfter = actualTag.getCompoundOrEmpty("components").getListOrEmpty(section);
        var originalChild = input.get(DataComponents.CONTAINER).copyOne();
        var actualChild = actual.get(DataComponents.CONTAINER).copyOne();
        var childBefore = ((CompoundTag) ItemStack.CODEC.encodeStart(ops, originalChild).getOrThrow()).getCompoundOrEmpty("components").getListOrEmpty(section);
        var childAfter = ((CompoundTag) ItemStack.CODEC.encodeStart(ops, actualChild).getOrThrow()).getCompoundOrEmpty("components").getListOrEmpty(section);
        if (rootBefore.size() != 2 || childBefore.size() != 2 || !rootBefore.equals(rootAfter) || !childBefore.equals(childAfter))
            throw new IllegalStateException(stage + ": typed inline lists changed");
        var registryChild = actual.get(DataComponents.CONTAINER).nonEmptyItemCopyStream().skip(1).findFirst().orElseThrow();
        var registryTag = (CompoundTag) ItemStack.CODEC.encodeStart(ops, registryChild).getOrThrow();
        var id = registryTag.getCompoundOrEmpty("components").getStringOr(section, "");
        if (!id.equals("minecraft:default_projectile")) throw new IllegalStateException(stage + ": registry ID changed");
        receipt.addProperty(stage + "_inline_root", rootAfter.toString());
        receipt.addProperty(stage + "_inline_nested", childAfter.toString());
        receipt.addProperty(stage + "_dispenser_registry_id", id);
    }

    private static void featurePanels() throws Exception {
        var result = eval("""
            (function () {
              function requireNode(selector) { if (!document.querySelector(selector)) throw Error('missing ' + selector); }
              var before = snapOf(Store.doc());
              openAdvanced('snbt');
              requireNode('#edbody textarea');
              UI.cmdFmt = 'tree'; drawTabBody();
              requireNode('#edbody .item-tree');
              openImageArt({get:function () { return []; },set:function () {}});
              requireNode('#modal .ia-form'); closeModal();
              var banner = h('div');
              AUTO_BODY.banner_patterns({body:banner},'banner_patterns',[]);
              if (!banner.querySelector('.bn-prev-item')) throw Error('missing banner preview');
              openHistory({});
              requireNode('#modal'); closeModal();
              openVault({});
              requireNode('#modal'); closeModal();
              if (snapOf(Store.doc()) !== before) throw Error('opening feature panels changed the saved draft');
              return true;
            })()
            """);
        if (!result.getAsBoolean()) throw new IllegalStateException("On-demand panel opening failed");
        receipt.addProperty("feature_panels", true);
    }

    private static void openSign() throws Exception {
        var pos = new JsonObject();
        pos.addProperty("x", signPos.getX()); pos.addProperty("y", signPos.getY()); pos.addProperty("z", signPos.getZ());
        var method = WorldEditorClient.class.getDeclaredMethod("queue", String.class, JsonObject.class);
        method.setAccessible(true);
        method.invoke(null, "block", pos);
    }
    private static ItemStack nestedStack(int count) {
        var tag = new CompoundTag();
        tag.putLong("precise", 9007199254740993L);
        tag.putFloat("special", Float.POSITIVE_INFINITY);
        tag.putByteArray("unknown_bytes", new byte[] {1, -7});
        var diamond = new ItemStack(Items.DIAMOND, count);
        diamond.set(DataComponents.CUSTOM_DATA, CustomData.of(tag));
        var shulker = new ItemStack(Items.SHULKER_BOX);
        shulker.set(DataComponents.CONTAINER, ItemContainerContents.fromItems(List.of(diamond, new ItemStack(Items.STICK, 2))));
        return shulker;
    }
    private static void editNestedStack() throws Exception {
        var result = eval("""
            (function () {
              function count() { return Store.doc().comps.container[0].item.count; }
              function openChild() {
                editNestedStack(Store.doc().comps.container[0].item, 'Smoke', function (next) {
                  var rows = clone(Store.doc().comps.container);
                  rows[0].item = next;
                  Ctx.setSmart('container', rows, {label:'Smoke'});
                });
              }
              if (count() !== 3) return 'initial slot';
              openChild();
              Store.setCount(4);
              finishNestedItem(false);
              if (count() !== 3 || diffDoc(Store.doc()).length) return 'cancel changed parent';
              openChild();
              Store.setCount(5);
              finishNestedItem(true);
              if (count() !== 5 || !diffDoc(Store.doc()).length) return 'commit not staged';
              Store.undo();
              if (count() !== 3) return 'undo';
              Store.redo();
              if (count() !== 5) return 'redo';
              matrixResult = null;
              oriel.on('patch', function (patch) { if (patch.key === 'result') matrixResult = patch.value; });
              applyToGame();
              return EditorBridge.pending ? 'ok' : 'apply not sent';
            })()
            """);
        if (!"ok".equals(result.getAsString())) throw new IllegalStateException("Nested editor: " + result);
        receipt.addProperty("nested_cancel_commit_undo_redo", true);
    }
    private static JsonElement eval(String script)throws Exception {
        Object page=((Optional<?>)Class.forName("dev.oriel.mod.client.OrielAutomation").getMethod("screen").invoke(null)).orElseThrow();
        return (JsonElement)((Optional<?>)page.getClass().getMethod("eval",String.class).invoke(page,script)).orElseThrow();
    }
    private static void finish(Minecraft mc,Throwable error) {
        restoreLaunchOutput();
        receipt.addProperty("status",error==null?"PASSED":"FAILED");receipt.addProperty("minecraft",net.minecraft.SharedConstants.getCurrentVersion().name());receipt.addProperty("phase",phase);
        if(error!=null)receipt.addProperty("error",error.toString());
        try{Files.writeString(mc.gameDirectory.toPath().resolve("matrix-smoke.json"),new GsonBuilder().setPrettyPrinting().create().toJson(receipt));}catch(Exception e){throw new RuntimeException(e);}
        finished=true;
    }
}
