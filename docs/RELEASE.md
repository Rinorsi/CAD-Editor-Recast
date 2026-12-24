# 发版清单

当前版本：<!-- editor-version -->0.102.0-dev.1<!-- /editor-version -->。唯一版本定义为根目录 `gradle.properties` 的 `version`；元数据 `${version}` 由 Gradle 展开。新的文档版本引用使用上述标记；历史版本、验收回执、已发布更新日志保持原样。

当前版本的玩家改动见[更新日志](../CHANGELOG.md)，Paper 安装与权限迁移见[服务端配置](SERVER.md)。本地验收包不代表正式发布。

1. 改版本：大批功能更新交付时推进版本；用户明确指定保持版本时优先遵守。当前修订见页首，原包原样补发无需升版。执行 `pwsh -File tools/bump-version.ps1 -Version <新版本> -DryRun`，审阅后去掉 `-DryRun`。同步 README、docs 当前版本标记、CHANGELOG 未发布章节、元数据模板。补全中文玩家更新日志，删掉开发中占位描述。
2. 全部功能合并后统一验收：`pwsh -File tools/accept-all.ps1 -Full`（PowerShell 7）；八个客户端目标运行 `tools/smoke-matrix.ps1 -UiRetest`，默认列表不含 Fabric 26.1，显式传入该目标可补齐。按[服务端适配](SERVER.md)分别留存三个 Paper 版本的握手、保存和重开回读，另验命令权限允许与拒绝。保留失败、重试和最终证据；效果测试的 SKIP 不是通过。可选内存采样：`pwsh -File tools/live-test/run.ps1 -Driver memory -MemoryMinutes 3 -EvidenceRoot <新的独立目录>`。
3. 打包：`pwsh -File tools/build-all.ps1`，等待共享 Gradle 锁，不结束别人的进程。构建开始时会打印本轮日志目录，可直接读 Gradle 的输出和错误；失败回执附原始退出码。输出 `../Oriel-UI-Workspace/dist/editor-<版本>-<日期>/`，八个目标 jar 平铺同一目录，附 CHANGELOG.md、README.md 与 SHA256SUMS.txt。
4. 发行目录运行 `sha256sum -c SHA256SUMS.txt`（Git Bash / Linux），确认恰好八项全部通过；检查 metadata 版本、UI、平台 services 与测试代码隔离。图标/作者/链接元数据与 docs/branding 一致。
5. 提交并审核，确认 CI 八目标 build/check（含 codecVerification）和 REVIEW 通过，玩家日志与已验收功能一致。
6. 有发布授权的维护者创建并推送 `v<版本>` tag。tag 必须与 gradle.properties 一致；工作流从同一 tag 重建八个 jar，发布 GitHub Release 与 SHA256SUMS.txt。本地脚本不会主动 push。

## CI 的 Oriel 依赖

当前源码依赖 Oriel UI 0.17.0 瘦包。CI 默认固定至 `b78a199ec07faa88e66242a353c662f4e3493d99`，直接构建八个目标。Windows 本地检出依赖时保留仓库原始换行，避免自动转换 CRLF 导致核心哈希不匹配。
2026-11-12 已核对 `Rinorsi/Oriel-UI` 为公开仓库，默认来源无需额外配置 `ORIEL_READ_TOKEN`。同步源码不代表云端八目标 CI 已通过，仍须查看对应提交的构建与检查结果。
文末已有验收记录属于历史包，不代表新的提交已通过云端构建或已发布。

CI 检出公开的 `Rinorsi/Oriel-UI` 并构建前置。仓库变量 `ORIEL_REPOSITORY`、`ORIEL_REF` 可指定维护者确认的来源；所选提交必须提供当前依赖的 0.17.0 API 和对应八目标瘦包。只有改用私有来源时才需要 `ORIEL_READ_TOKEN`（目标仓库只读权限）；外部 PR 无法读取 secret 时由维护者在可信环境复验。发行 JAR 内嵌 Oriel 解决的是玩家安装依赖，不能替代新 CI 运行器所需的构建输入。

本地准备依赖时，在该提交的 Oriel UI 仓库运行下面的命令。CAD Editor 的 Gradle 和开发启动器会从 Maven Local 解析八套 `dev.oriel:oriel-<loader>-<mc>:0.17.0`。

```bash
./gradlew -Poriel_slim \
  :fabric:26.1:publishToMavenLocal :fabric:26.2:publishToMavenLocal \
  :fabric:26.3:publishToMavenLocal :fabric:26.4:publishToMavenLocal \
  :neoforge:26.1:publishToMavenLocal :neoforge:26.2:publishToMavenLocal \
  :neoforge:26.3:publishToMavenLocal :neoforge:26.4:publishToMavenLocal
```

## GT 分支移植范围

对照 `4ebfc74`，当前分支按功能移植基础属性读取重试、实时战斗分类、等待分类时的中性预览、偏好写入重试和独立诊断。跨版本的键位、图集和声音访问仍沿用现有平台适配，不切换成仅用于 Fabric 分支的访问方式。

不采用默认 100% 不透明度与全屏特效，保留暗色、60% 与局部磨砂。未引入全局重发队列或 `diag_batch`：设置重试只保留用户最新值，其他回执、失败日志与首屏计时维持各自的发送和处理时序。这些是移植取舍，不表示全部运行验收已通过。

## Modrinth 草稿上传

0.101.2 的公开发布入口为 GitHub Actions 的 Build and release。在 main 手动运行并将 modrinth_release 填为 0.101.2，才会在本次八个模组和四个 Paper 构建及 REVIEW 通过后发布。留空只构建。发布使用 docs/releases/0.101.2-modrinth.md 中的双语日志，先上传草稿，逐个下载检查 SHA-256 与 SHA-512，全部匹配后才逐个设为 Release 并公开。若中断，先查看 modrinth-0.101.2-receipts 中的回执和远端状态，避免重复上传。保留同批 12 个构建包和完整草稿回执时可用 tools/modrinth-batch.py 的 --resume 配合 --apply 继续。下方旧流程仍仅创建草稿。

目标为原 CAD Editor 项目：`MJW1h2CF`（https://modrinth.com/mod/cad-editor），新建的 Recast 项目 `kR9FVdqy` 暂停使用，不删除。GitHub 继续使用 Rinorsi/CAD-Editor-Recast。

- 本地预检：`python tools/modrinth-draft.py --artifact-dir <八包目录>`，不联网写入。
- GitHub REVIEW：非 tag 的 Build and release 在八目标通过后下载同次构建的 JAR，执行同一预检。该步骤不读取 Modrinth 令牌、不上传。
- 本地直传：`pwsh -File tools/upload-modrinth-draft.ps1 -ArtifactDir <八包目录>`。从环境读取 MODRINTH_TOKEN / MODRINTH；缺少时隐藏输入，不保存令牌。
- 复用 Actions Secret：`pwsh -File tools/upload-modrinth-draft.ps1 -GitHub`。上传当前提交已成功通过 Build and release 的八目标 CI 产物；它不上传本机目录。支持现有 MODRINTH 和 MODRINTH_TOKEN Secret，无须读取或复制秘密值。

两条上传路径共用同一 Python API 脚本，只创建 status=draft 的版本，逐个读回验证项目、加载器、游戏版本和 SHA512。目标账号必须是 Rinorsi。发现同名公开版本或不同文件时，整批在写入前停止；上传中断后重跑会识别已完成的同文件草稿。脚本不修改旧版、不改项目状态、不公开版本、不提交审核、不创建 tag。查看：https://modrinth.com/mod/cad-editor/settings/versions 。

介绍预览为 [modrinth-description.md](modrinth-description.md)，采用作者定稿的英文版。已公开项目的介绍没有独立草稿；上传脚本不会修改公开介绍，须在作者检查预览后另行替换。源码与问题链接迁移同样应作为明确的页面更新操作。

本地回执在 logs/modrinth/draft-upload.json；Actions 上传同名回执 artifact，记录每个草稿的链接与文件哈希。首次使用至少需要 USER_READ、PROJECT_READ、VERSION_READ、VERSION_CREATE 等相应权限；真实权限仍以平台返回为准。

## 其他发行入口

原有 tag 工作流仍创建 GitHub Release；其 Modrinth 公开上传已关闭，避免草稿检查流程被绕过。Gradle publishMods 对 Modrinth 仅保留 publishDryRun 预览，真实上传使用上面的草稿脚本。CurseForge 未配置项目 ID 时仍跳过；其旧有可选上传不变。

Oriel 默认已内嵌，不要求玩家另装或配置 Oriel 平台项目 ID。只有外部依赖发行模式需要相应的 Oriel 项目 ID。

## 内存报告

`-Driver memory` 复用隐藏、无焦点客户端、独立世界与原有锁。默认 3 分钟，`-MemoryMinutes` 可调，`-MemoryIntervalSeconds` 默认 5 秒。仅对确认归属的客户端 PID 读取 JVM `GC.heap_info`（不主动 GC），记录 used heap 首值、峰值、末值、线性趋势及原始样本。

增长同时超过 `-MemoryGrowthPercent 30` 与 `-MemoryGrowthMB 200` 时标 WARNING。报告为证据目录 `memory-report.json` / `memory-report.md`；中断或诊断失败记 ERROR。短时采样受 GC 周期影响，不能证明没有泄漏；独立可选，不默默延长全量验收。


## Oriel 内嵌发行与开发热更新

当前 <!-- editor-version -->0.102.0-dev.1<!-- /editor-version --> 默认使用 Jar-in-Jar 内嵌修复版 Oriel 0.17.0 瘦包。依赖范围为同 minor（低于0.18），保留库 mod id 及第三方声明。不内嵌完整版、模板、showcase 或开发探针。玩家无需另装 Oriel；Fabric API 仍需安装。

开发环境继续使用官方热更新：Gradle runClient 配置 oriel.sourceRoot 指向 common；直接运行发行 jar 做开发，使用实例自己的 config/oriel/dev-sources.properties。开发路径和配置不放进发行目录。Java 库更新仍需重启。

构建外部依赖版使用 -PorielEmbedded=false；构建模式切换已在同一输出目录核验嵌套清单清除/恢复。平台必需下载声明随模式变化，模组内部的 Oriel 必需依赖始终保留。CI 固定 Oriel 源码提交并只发布瘦包到 MavenLocal。

历史 0.99.5 包曾通过六目标构建/check及159个自定义JavaExec检查；其 Fabric26.1.2 内嵌包实际验证了无Oriel房主/旁观者的背包11项、集成服混合保存及发行jar开发覆盖热更新。上述记录不覆盖后来同版本号下的 NBT、注册表、比例和 Oriel 0.13 改动；新包必须按 SHA256 关联自己的构建与实机报告。其余五目标不以构建结果冒称实机通过。完整前轮自身字段26项属于0.99.4/Oriel0.11，不转记为新包覆盖。
