# 版本发布

## 维护原则

- 在公开源码分支开发。分支命名使用 `feat/`、`fix/` 或 `docs/`。每个正式版本使用一个带说明的标签。已发版的标签和附件永不覆盖，修订时递增版本号。
- 日常迭代只提交可复现构建所需的源码、资产、测试和许可。游戏 HTML、发布 ZIP、批量截图、验收缓存、原始地理采集档案、带有本地路径的母版留在仓库外。不要将未脱敏的私人历史合并进公开分支。
- 每轮美术改动先将母版、源纹理和处理脚本独立归档并记录哈希。新增素材需复核许可和署名。离线分发包含原始数据或衍生库时单独列出授权范围。文件扫描只能提供线索，无法替代人工核对。
- 旧版原始提交与公开树对应关系见 [版本溯源](../../VERSIONS.md)。本地已有 `v5.0.0`，故公开版命名为 `coast-v5.0.0`。仅运行包可直接启动，GitHub 自动生成的源码归档需要构建。

## GitHub 上打包和发布

[打开 APEX releases](https://github.com/kbob3687-hub/APEX--/actions/workflows/release.yml)，在 `main` 选择 Run workflow。推送和拉取请求只运行检查。公开仓库的运行日志和候选包可能被其他人读取，提交前先检查许可和个人信息。

1. 选择 `prepare`，填写新的 tag、地图、标题和介绍。脚本安装锁定的依赖、测试、离线试驾、生成截图并打包。此步不会创建标签或 Release。候选包 `candidate-版本号` 保留一天。
2. 下载候选包，复核 `notes.md`、两张实机图、许可、校验文件和解压后的实际游戏。确认可公开后，从该次运行网址的末尾复制数字 ID。
3. 再次选择 Run workflow，选 `publish`。填写相同的 tag 和上一步的 run_id。发布任务只接受本仓库这个工作流从同一个 main 提交生成的成功候选包。若 main 变更或候选过期，重新准备和审核。成功后保留小型清单和复验记录 30 天。
4. 将回验通过的 `manifest.json` 按 tag 加入 [catalog.json](catalog.json)，只提交清单并更新 [版本溯源](../../VERSIONS.md)。此后可以选择 `verify`，只填 tag 即可独立复验。新版本加入目录前可使用下文的本地命令和保留的清单复验。

公开前在本地执行 `python tools/release/preflight.py`。工具逐提交检查光影版公开快照之后的新增和修改文件，拦截构建成品、私有母版、过大的新文件（≥ 50 MiB）、个人路径和非匿名 Git 邮箱。已推送的敏感数据无法靠事后运行 CI 保护。先做本地复核，再推送。

## 本地准备

使用 Python 3.12、Node.js 22 或 24、Git、Chrome、已登录目标仓库的 GitHub CLI。在可信的干净检出目录执行。Windows 可将 `python` 替换为 `py -3.12`。

```sh
python -m pip install -r tools/release/requirements.txt
python tools/release/checks.py
python tools/release/ship.py prepare v5.2.0 --game fuji --title "世界旅行 · 示例" --description "替换为本次版本介绍"
```

以上版本号仅为示例。`--game coast` 构建海岸。脚本从当前提交提取输入，在独立的临时目录安装锁定依赖、执行测试、构建和离线试驾，捕获两幅 1280×720 图片。游戏放入固定顺序和固定时间戳的 ZIP，外部校验表同时覆盖 ZIP 和两张截图。包内另有逐文件清单。预期输出在 `release-out/<版本>/`，可用 `--out` 指定其他盘。

## 审核与发布

逐项检查 `notes.md`、图片、许可、包内文件和 `manifest.json`。确认公开提交没有个人数据和构建产物，并已推送至公开 main，且本地 HEAD 和远端 main 都是该提交。命令固定指向 [APEX 仓库](https://github.com/kbob3687-hub/APEX--)。分叉后须先修改仓库标识。

```sh
python tools/release/ship.py publish v5.2.0
python tools/release/ship.py verify v5.2.0
```

`publish` 仅在显式运行时执行。创建附注标签，先建草稿，上传四项附件并比对 GitHub SHA-256，全部通过后才公开。若网络中断，使用原目录再次执行相同命令，已验证的附件将跳过。遇到不同标签指针、不同的现有附件或上传残留会停止，留给维护者检查。

发布命令会自动回下载，第二条命令可随时单独复验。回验包括远端标签、文件哈希、ZIP CRC、包内清单、许可文件、断网启动、加速与摄影画面变化。测试直接打开 HTML，未模拟 Windows 文件管理器。脚本只回收自己新建的临时目录。成功后保留小型的 `manifest.json`、`notes.md` 和 `verified.json`。最后一个文件记录上次成功的时间、入口哈希、浏览器和复用了多少已下载的数据。检查本次命令的退出状态以区分之前的记录。确认已有独立备份后再决定是否清理大文件。

已收录版本可从全新检出复验。以下命令在临时目录下载附件，运行结束后只在 `release-out` 保留清单和结果。

```sh
python tools/release/ship.py verify coast-v5.0.0
python tools/release/ship.py verify v5.1.1
```


## 弱网回验

保留审核通过的 ZIP 且可用 curl 时，工具会从公开直链分段回下载。每段 2 MiB，最多并行三段，失败的分段单独重试，逐段及整包校验后才允许解压。如果本地只剩清单或未安装 curl，使用 GitHub CLI 全量下载。运行 `python tools/release/checks.py` 可执行离线自检。

网络慢时可在第一次 `publish` 和后续 `verify` 命令上追加 `--keep-check`。该选项保留当前版本的 `recheck` 目录，已有文件必须是同一成品的正确前缀。中断后再次执行带此选项的 `verify` 可以从验证过的前缀继续。已有完整文件将直接复核，若要全新回下载请省略该选项。默认不保留临时目录。
