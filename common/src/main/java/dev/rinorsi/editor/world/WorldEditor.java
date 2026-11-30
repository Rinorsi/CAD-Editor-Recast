package dev.rinorsi.editor.world;

import dev.rinorsi.editor.EditorI18n;

import dev.rinorsi.editor.platform.Platform;
import com.google.gson.*;
import dev.rinorsi.editor.*;
import java.util.function.Supplier;
import net.minecraft.server.level.ServerPlayer;
import org.slf4j.LoggerFactory;

/** Additive router on the existing request/reply packet; all mutation runs on server thread. */
public final class WorldEditor {
    private static final WorldEditSessions SESSIONS = new WorldEditSessions();
    private static final org.slf4j.Logger LOG = LoggerFactory.getLogger("WorldEditor");
    private WorldEditor() {}
    public static void initialize() {
        Platform.get().onDisconnect(player -> PlayerExtendedEditor.remove(player.getUUID()));
        Platform.get().onServerStopped(server -> PlayerExtendedEditor.clear());
        Platform.get().onServerStarting(server -> PlayerExtendedEditor.clear());
        Platform.get().onDisconnect(player -> SESSIONS.remove(player.getUUID()));
        Platform.get().onServerStopped(server -> SESSIONS.clear());
        Platform.get().onServerStarting(server -> SESSIONS.clear());
    }
    public static boolean route(ServerPlayer player, JsonObject request, Supplier<EditorPolicy> policy) {
        return route(player,request,policy,reply->send(player,reply));
    }
    /** Same authoritative route with a transport sink for dedicated-server protocol probes. */
    public static boolean route(ServerPlayer player, JsonObject request, Supplier<EditorPolicy> policy,java.util.function.Consumer<JsonObject> replySink) {
        if (PlayerExtendedEditor.route(player,request,policy,replySink)) return true;
        if (!request.has("slot") || !request.get("slot").isJsonObject()) return false;
        var slot = request.getAsJsonObject("slot");
        if (!slot.has("kind") || !slot.get("kind").isJsonPrimitive()) return false;
        String kind = slot.get("kind").getAsString();
        if (!kind.equals("block") && !kind.equals("entity")) return false;
        String id = ""; String op = "";
        try {
            id = StackCodec.string(request, "requestId"); if (id.length() > 80) throw new IllegalArgumentException(EditorI18n.tr("cadeditor.message.playerextendededitor.7a2ee1fdbd"));
            op = StackCodec.string(request, "op");
            if (op.equals("close")) { SESSIONS.close(player.getUUID(), slot); return true; }
            if(kind.equals("entity")&&slot.has("player")&&slot.get("player").getAsString().equals("offline")){
                OfflinePlayerWorld.route(player,request,policy.get(),SESSIONS,replySink);return true;
            }
            boolean mutation=op.equals("apply")||op.equals("undo");
            var currentPolicy = policy.get();
            boolean playerTarget = kind.equals("entity") && slot.has("player");
            currentPolicy.require(player, playerTarget ? dev.rinorsi.editor.EditorPermission.PLAYER_EDIT
                    : op.equals("open") ? dev.rinorsi.editor.EditorPermission.WORLD_READ
                    : dev.rinorsi.editor.EditorPermission.WORLD_EDIT, "not_allowed");
            if (mutation) SESSIONS.rateLimit(player.getUUID());
            var active=mutation?SESSIONS.require(player.getUUID(),slot,StackCodec.string(request,"revision")):null;
            if(mutation)SESSIONS.requireDoubleChestPresent(player.getUUID(),slot,player.level());
            var target = WorldTarget.resolve(player, slot,active==null || request.has("riding")?null:active.openingPosition);
            if (op.equals("open")) {
                SESSIONS.rateLimit(player.getUUID());
                var canonical = target.canonicalSlot(); if(target.entity instanceof ServerPlayer){canonical.addProperty("self",target.entity==player);canonical.addProperty("player",target.entity==player?"self":"online");} var current = target.sessionData();
                var snapshot = target.snapshot(canonical, false,current); // size checked before replacing session
                var reply = result("opened", id); reply.add("world", snapshot); checkSize(reply);
                var opened=SESSIONS.open(player.getUUID(), canonical, current,target.entity!=null && !(target.entity instanceof net.minecraft.world.entity.player.Player)?target.entity.position():null);snapshot.addProperty("revision",opened.revision);replySink.accept(reply); return true;
            }
            if (!op.equals("apply") && !op.equals("undo")) EditorSessions.fail("invalid_request", EditorI18n.tr("cadeditor.message.worldeditor.d48029939c"));
            if (request.has("views_snbt") && (!request.has("views") || target.entity != null))
                EditorSessions.fail("invalid_request", EditorI18n.tr("cadeditor.message.worldeditor.f2320c767b"));
            if(target.entity instanceof ServerPlayer && (request.has("snbt")||request.has("container")||request.has("views")||request.has("block_state")||request.has("block_type")||request.has("riding")))
                EditorSessions.fail("protected_field",EditorI18n.tr("cadeditor.message.worldeditor.e8707a4539"));
            var beforeSession = target.sessionData(); var before = target.entity!=null?EntitySessionData.data(beforeSession):BlockSessionData.data(beforeSession);
            var state = SESSIONS.require(player.getUUID(), slot, StackCodec.string(request, "revision"), beforeSession);
            if (request.has("vault_template")) request = dev.rinorsi.editor.vault.VaultTemplateApply.expand(target, state, request);
            if(target.entity instanceof ServerPlayer && request.has("riding"))EditorSessions.fail("protected_field",EditorI18n.tr("cadeditor.message.worldeditor.69c2de3688"));
            if (request.has("riding")) {
                if (target.entity == null || !op.equals("apply") || request.has("snbt") || request.has("entity") || request.has("container") || request.has("views") || request.has("block_state") || request.has("block_type"))
                    EditorSessions.fail("invalid_request",EditorI18n.tr("cadeditor.message.worldeditor.3e91ade730"));
                final String replyId=id;
                EntityRiding.apply(player,target.entity,StackCodec.object(request,"riding"),passenger->{
                    var preview=result("saved",replyId);preview.add("world",EntityRiding.previewAddition(target.snapshot(state.slot,false),passenger,target.level.registryAccess()));checkSize(preview);
                });
                var after=target.sessionData();var world=target.snapshot(state.slot,false,after);var reply=result("saved",id);reply.add("world",world);checkSize(reply);
                state.saved(beforeSession,after,true);world.addProperty("revision",state.revision);
                LOG.info("[CAD-Editor-World] audit player={} op=riding target={} before={} after={}",player.getUUID(),slot,WorldNbt.revision(beforeSession),WorldNbt.revision(state.baseline));
                replySink.accept(reply);return true;
            }
            if (target.entity == null && request.has("entity")) EditorSessions.fail("invalid_request",EditorI18n.tr("cadeditor.message.worldeditor.c0d44d6772"));
            if(target.entity!=null&&(request.has("block_state")||request.has("views")||request.has("container")||request.has("block_type")))EditorSessions.fail("invalid_request",EditorI18n.tr("cadeditor.message.worldeditor.0feeb1a7ed"));
            if(request.has("updateNeighbors")&&(!request.get("updateNeighbors").isJsonPrimitive()||!request.getAsJsonPrimitive("updateNeighbors").isBoolean()))EditorSessions.fail("invalid_request",EditorI18n.tr("cadeditor.message.worldeditor.8d3b2b7009"));
            boolean updateNeighbors=!request.has("updateNeighbors")||request.get("updateNeighbors").getAsBoolean();
            var plan=WorldMergePlan.prepare(target,state.baseline,op.equals("undo")?state.preimage():null,request);
            var prepared=plan.nbt();
            WorldNbt.protect(before, prepared, target.entity != null);
            target.checkCommandPrivileges(player,prepared);
            dev.rinorsi.editor.ItemRules.check(player, before, prepared);
            plan=target.withSessionReturn(plan);prepared=plan.nbt();
            // Loaders that silently ignore unknown/invalid values must not report a successful edit.
            if (prepared.toString().length() > WorldNbt.MAX_SNBT) EditorSessions.fail("payload_too_large", EditorI18n.tr("cadeditor.message.worldeditor.13cb0da854"));
            var preview = result("saved",id); preview.add("world",DoubleChestEdit.preview(target,plan,state.slot,!op.equals("undo"))); checkSize(preview);
            final String replyId=id;final boolean undoing=op.equals("undo");
            var capturedAfter=new net.minecraft.nbt.CompoundTag[1];var capturedReply=new JsonObject[1];var capturedWorld=new JsonObject[1];
            // Keep an independent expectation: a mod loader may mutate the input tag while loading.
            var genericExpected=GenericSchema.hasEdits(request)?prepared.copy():null;
            DoubleChestEdit.write(target,plan,updateNeighbors,()->{
                capturedAfter[0]=target.sessionData();
                if(genericExpected!=null)GenericSchema.requireRetained(genericExpected,target.entity!=null?EntitySessionData.data(capturedAfter[0]):BlockSessionData.data(capturedAfter[0]));
                capturedWorld[0]=target.snapshot(state.slot,!undoing,capturedAfter[0]);capturedReply[0]=result("saved",replyId);capturedReply[0].add("world",capturedWorld[0]);checkSize(capturedReply[0]);
            });
            var after=capturedAfter[0];var world=capturedWorld[0];var reply=capturedReply[0];
            state.saved(beforeSession,after,op.equals("undo"));world.addProperty("revision",state.revision);
            LOG.info("[CAD-Editor-World] audit player={} op={} target={} before={} after={}", player.getUUID(), op, slot, WorldNbt.revision(beforeSession), WorldNbt.revision(state.baseline));
            if(target.returnPosition()!=null)LOG.info("[CAD-Editor-World] entity_return player={} target={} from={} to={}",player.getUUID(),slot,before.get("Pos"),target.returnPosition());
            replySink.accept(reply);
        } catch (RuntimeException e) {
            if (!(e instanceof IllegalArgumentException)) dev.rinorsi.editor.EditorDiagnostics.failure("world.request", "op=" + op + " request=" + id, e);
            String code = e instanceof WorldEditError error?error.code:e instanceof WorldMerge.Conflict ? "target_changed" : e instanceof EditorSessions.Failure f ? f.code : e instanceof dev.rinorsi.editor.vault.VaultStore.Failure f ? f.code : "invalid_request";
            LOG.warn("[CAD-Editor-World] denied player={} op={} request={} code={} target={} reason={}", player.getUUID(), op, id, code, slot, e.getMessage());
            var reply = result("rejected", id); reply.addProperty("code", code); String reason = e.getMessage() == null ? EditorI18n.tr("cadeditor.message.worldeditor.ca5fd19405") : e.getMessage();
            reply.addProperty("reason", reason.substring(0, Math.min(1200, reason.length())));WorldEditError.annotate(reply,e);replySink.accept(reply);
        }
        return true;
    }
    private static JsonObject result(String status, String id) { var r = new JsonObject(); r.addProperty("status", status); r.addProperty("requestId", id); return r; }
    private static void checkSize(JsonObject json) { WorldWire.encode(json); }
    private static void send(ServerPlayer player, JsonObject reply) { Platform.get().send(player, new EditorPackets.Reply(WorldWire.encode(reply))); }
}
