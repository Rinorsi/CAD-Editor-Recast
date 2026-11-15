# 可选整理版界面

默认使用整理版。设置 → 界面 → 界面布局，可在“原版”和“整理版”之间切换。
切换不自动应用到游戏，保留当前物品、typed NBT、撤销历史与世界编辑草稿。

整理版独立放在 common/src/main/resources/assets/cadeditor/ui/js/experimental/settings-layout/：

- settings.js：同页分组、搜索和添加。
- adapter.js：可选页面适配和切换入口。关闭时调用保留的原版函数。
- layout.css：整理版专用样式。

原版 screens.js、worldedit.js、pages.js、kit.js、app.js 和 editor.css 保留整理前源码。
接入只有 index.html 的两段明确标记，以及 EditorPrefs.java 对布尔偏好
experimentalSettingsLayout 的校验；默认 true（整理版），选原版时存为 false。翻译沿用项目统一语言包。

彻底移除前先查看范围：

    python tools/remove-settings-layout.py

完整移除：

    python tools/remove-settings-layout.py --apply

移除工具核对专用文件的哈希、接入标记和专用翻译；发现其他修改就停止。
它清掉模块、开关、翻译、专用检查与自身，不用 git reset，不覆盖其他工作。
共享翻译目录由现有脚本重新生成。移除后需要重新构建，才会改变后续生成的模组包。
它不操作已安装模组、存档或玩家配置；旧配置中单个偏好键会被原版忽略。

当前仅本地修改：未安装、未启动游戏、未推送。原版/整理版源码快照与审阅截图
位于被忽略的 reports/ui-settings-review/，移除工具不删除这些本地审阅备份。
