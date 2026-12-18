# 服务端适配与权限

分别构建 Minecraft 26.1.2、26.2、26.3 和 26.4 的 Fabric、NeoForge 和 Paper 目标。服务器与客户端使用相同的 Minecraft 版本。Paper 插件不需要 Oriel。只有使用编辑器界面的玩家需要匹配版本的客户端模组。未验证 ViaVersion 或代理的跨版本转换。

局域网和独立服共用进服检查。仅当服务端使用 Oriel 瘦包、其他模组未声明强制依赖 Oriel、客户端没有任何已知 Oriel 接收通道及 CAD Editor 回复通道时，才跳过 Oriel 的缺失客户端拒绝。保留已安装客户端的协议检查、发包能力检查和全部服务端权限判定。其他模组或代理仍可能对入服有要求。

回归时需要分别在局域网与专用服验证普通客户端能进入并重连、装有匹配版本的玩家能按权限编辑、不兼容的 Oriel 仍收到协议提示。另测含 Oriel 完整版和其他强依赖的服务端，确认原有要求仍生效。

- Fabric / NeoForge：把对应模组放到服务器的 `mods/`，配置为 `config/cadeditor.json`。
- Paper：把对应版本的 `cadeditor-paper-<Minecraft 版本>-<编辑器版本>.jar` 放到 `plugins/`，配置为 `plugins/CADEditor/cadeditor.json`。不要把 Fabric 或 NeoForge 的 jar 放进去。
- 本地单独构建 Paper 26.4 可运行 `./gradlew -PwithPaper --configure-on-demand :paper:26.4:build`。当前使用 Paper 26.4 的 Alpha 开发包。旧版任务仍为 `:paper:26.1:build`、`:paper:26.2:build` 和 `:paper:26.3:build`，其中 `:paper:26.1` 对应 Minecraft 26.1.2。

Fabric 客户端也注册了 `/cadeditor`。若客户端拦截了服务端子命令，可用 `/cadeditor:cadeditor permissions` 查询权限，或用 `/cadeditor:cadeditor history list 1` 查看记录。Paper 控制台可直接执行 `cadeditor history list 1`。

## 默认行为

- `adminLevel` 默认是 2。创造玩家默认仍能改自己的物品（`creativeItemEdit: true`），但创造模式**不再自动允许**读写完整世界数据。需要恢复原有行为的服务器可设 `creativeWorldEdit: true`，也可分别授予 `cadeditor.world.read` 和 `cadeditor.world.edit`。
- 权限节点由服务器判定；Paper 读取 Bukkit 节点，Fabric 在检测到 Fabric Permissions API 时读取其节点，NeoForge 使用 CAD Editor 的默认判定。明确拒绝 `cadeditor.use` 会阻止使用编辑器的服务端功能。已有 JSON 不会被重写；迁移时请用上述三个字段代替旧的 `permissionLevel`、`creativeOnly` 设定。
- `itemRules` 约束没有 `cadeditor.item.bypass` 的编辑写入，包括受限组件和含命令的文本。它不是服务器全局物品过滤器。
- `history.enabled` 默认打开，含世界读取记录；服务器管理员可用 `history.recordReads`、`history.recordItemOpens`、`history.maxRecords`、`history.retentionDays` 管理记录范围和留存。玩家用 `/cade history` 查看有权访问的记录；日志包含操作者和目标，按需限制文件访问。

客户端连接后先检测编辑器通道和协议，再使用服务端功能。服务端未安装时仍可查看客户端已同步的方块和实体数据；有原版权限的库存操作仍受[客户端写回限制](client-only-hotbar.md)约束。

新建物品不绑定现有槽。放入背包时只使用空槽，沿用保险库取出的权限和回执；服务端拒绝或未确认时保留编辑草稿。

## 复现 Paper 联机检查

在回环地址上启动专用测试服，安装对应版本的 Paper 插件并允许测试账号 `MatrixSmoke` 加入。用隔离的全新运行目录启动对应客户端，例如：

```powershell
./gradlew.bat -PmcTest=false "-PeditorSmokeRun=$env:TEMP/cadeditor-paper-smoke" -PeditorSmokePaperPort=35683 :neoforge:26.3:runClient
```

客户端写出 `matrix-smoke.json`，记录握手状态、服务端声明的协议与权限，并退出。测试 26.4 时将任务换为 `:fabric:26.4:runClient` 或 `:neoforge:26.4:runClient`，并连接同版本 Paper。

默认只测握手，不写游戏数据。仅在一次性测试服上加 `-PeditorSmokePaperEdit` 可额外测试物品写回：给测试账号物品编辑权限，让它以生存模式加入，并从控制台给它主手放一把测试用钻石剑。探针修改名称和耐久，等待服务端确认后关闭并重新打开物品页，对照读回结果；不要对真实存档使用这个选项。
