# 操作说明

以下命令从工作仓库根目录执行，`python`须为已安装Pillow与numpy的解释器。脚本也可用绝对路径运行；资源相对脚本定位，不依赖当前目录。全局 `--palette`、`--overrides`、`--font` 参数放在子命令**之前**。中文字体自动寻找Windows微软雅黑、Linux Noto Sans CJK或macOS苹方；没有时需传入自有字体，不悄悄生成方框字。

## 公开仓库与本地草稿

公开索引启用 final_only，仅接受已确认且有权发布的版本。将下方转换结果保存在 work/，试作归档用 --library work/library/index.json。公开作品的每个版本各用一个 ID 和目录，保留之前已公开且未撤回的版本。公开索引不接收本地试作。

## 署名与水印

图纸矩阵顶层用 `author` 记录可公开的图纸作者署名，用 `model` 记录实际制图模型。多人或多模型可用顿号分隔，也可写明分工。确实未使用模型时填写“纯手工”。作者限 48 个字符，模型限 80 个字符，均为单行文本。请勿填写账号密码、私人路径或其他不宜公开的信息。

`convert`、`sample-grid` 和 `render` 支持 `--author` 与 `--model`。本次显式参数优先，其次使用矩阵里的值。只有作者缺失时才读取本机默认值。初稿可暂缺，正式渲染前必须补全。渲染成功后，新指定的署名会写回输入矩阵文件，格子保持原样。空白模板免填署名。

如需设置本机默认作者，在本机 Skill 所在仓库创建被 Git 忽略的 `library/preferences.local.json`，内容为 `{"schema":"bead-local-preferences/v1","default_author":"你的公开笔名"}`。独立分发时不要携带此文件。未配置时，由使用者填写自己的署名。

高清 PNG 的页眉显示作者和模型，页尾标注工具。PNG 文件信息中有 `Author`、`Model`、`Software` 等字段。页边留白还保存 6 份像素暗水印，包含作者、模型、fufubean 的 `bead-patterns` Skill 标识、作品 ID、矩阵摘要和草图状态。预览图仅写入文件信息，保留全部原色。

下面第一条命令读取暗水印，第二条同时对照原始矩阵。导出后请执行第二条并打开图片核对可见署名。

```sh
python skills/bead-patterns/scripts/bead.py read-mark work/my-pattern-v1/pattern.png
python skills/bead-patterns/scripts/bead.py read-mark work/my-pattern-v1/pattern.png --pattern work/my-pattern-v1/pattern.json
```

完整定稿应返回 `copies=6`、`metadata=match`，指定矩阵时还应有 `pattern_matches=true`。只去掉 PNG 文字信息可读到 `metadata=absent`。转成 JPEG、平台压缩、缩放或裁掉页边可能令水印失效。水印不加密，可能被伪造。它只能辅助核对来源，不能证明权属、核验每个图像像素或代替转载授权。

## 素材来源与转图

在矩阵顶层填写 `source_kind`、`source_credit` 和可选的 `source_url`。对应命令行参数是 `--source-kind`、`--source-credit`、`--source-url`，适用于 `convert`、`sample-grid` 和 `render`。不要把私有的 `brief.sources`、文件路径、图片哈希或 Git 提交号当作公开署名。

| 创作方式 | 标注规则 |
| --- | --- |
| `direct` 直接转图、逐格复刻或轻微调整 | 必填。先问用户来源，确实不知道时填写「不明来源」。转换、采样默认此类，手工复刻及光标等文件同样适用 |
| `adapted` 有明显重绘或改编，保留原动作或构图 | 建议标注，尽可能给出作品名、创作者与原链接 |
| `inspired` 只借用人设，动作及构图重新创作 | 可选，保留已有署名和许可要求 |

来源写简短、可公开的单行文字，例如「网络头像」或「DJMAX 光标，由 B 站用户 Ttic3 分享」。公开链接只用 HTTP 或 HTTPS。原作作者、分享者、图纸作者各自注明。缺来源可以保存待核对的矩阵和草图，直接转图须补齐来源才能正式导出和归档。交付时检查图纸页脚、PNG 信息和暗水印。更新已发布图纸的印刷内容时另发补丁版，保持旧文件不变。

## 图片转图纸

```powershell
python skills/bead-patterns/scripts/bead.py convert input.png --size 40 --max-colors 8 --outline none --title "我的图纸" --id my-pattern-v1 --author "图纸作者笔名" --model "实际制图模型" --source-credit "本人拍摄" --out work/my-pattern-v1/pattern.json
python skills/bead-patterns/scripts/bead.py validate work/my-pattern-v1/pattern.json --report work/my-pattern-v1/report.json
python skills/bead-patterns/scripts/bead.py render work/my-pattern-v1/pattern.json --out work/my-pattern-v1/pattern.png --preview work/my-pattern-v1/preview.png
```

`convert`总会保存可修改矩阵和初稿检查结果，返回成功表示转换完成，不表示适合交付；其中 `passed` 是机器检查结果，`validate` 不通过则退出码2。`render`只在检查通过时输出最终图。`render --draft`可生成显著标有“草图”的图片；非法色号或破损矩阵连草图也拒绝。

常用转换参数：

| 参数 | 含义 |
| --- | --- |
| `--padding 4` | `convert` 在描边外每边留出的空格数，至少 1 格。默认约画布边长的 10%，40 格画布默认 4 格 |
| `--pixel-art` | 已有像素画最近邻采样，保留硬边 |
| `--alpha-threshold 128` | 1–255；低于阈值留空 |
| `--outline dark --outline-code H6` | 在原形外侧空格增加一格四邻接描边，预留一圈空间，计入预算 |
| `--outline none` | 不新增描边；不自动去掉原图中已有线条 |
| `--allow-codes H2,H6,E18,B25` | 限定可用色号，可用于用户现有豆子库存 |
| `--crop X Y W H` | 原图像素坐标裁剪，左上为0；不含图例或截图界面 |
| `--remove-bg "#FFFFFF" --bg-tolerance 16` | 仅从边缘去掉相近底色，先人工确认不侵蚀白色主体 |
| `--keep-largest` | 显式删除最大四邻接组件之外的格子，记录删除数；只用于确认是背景残渣的情形 |

普通图片缩小后仍需重整色块与五官；工具不自动完成角色语义、背景分割或姿势迁移。

## 画布与图案尺寸

`n` 和 `--size` 通常指整张方格画布。校验报告的 `footprint.width`、`height` 是含描边、道具和所有实放豆的外接矩形宽高。`footprint.margins` 的 `left`、`right`、`top`、`bottom` 是四边的整列、整行空格数。透明豆和白豆也计入图案，只有 `null` 才留空。空白模板的 `footprint` 为 `null`。

新图建议每侧预留约一成，描边也放在预留范围以内。例如画布 40×40 格、图案 30×32 格，左右各留 5 格，上下各留 4 格。触边触发 GRID-02 错误。两侧相差超过 1 格触发 GRID-03 提示。格线外加白边无法解决顶格。

已有色号矩阵可用以下命令另存本地修订稿。选用新 ID 和未占用的输出路径。

```powershell
python skills/bead-patterns/scripts/bead.py reframe work/original/pattern.json --size 40 --id figure-40-layout-v1 --out work/figure-40/pattern.json
python skills/bead-patterns/scripts/bead.py validate work/figure-40/pattern.json --report work/figure-40/report.json
python skills/bead-patterns/scripts/bead.py render work/figure-40/pattern.json --out work/figure-40/pattern.png --preview work/figure-40/preview.png
```

`reframe` 只平移全部占格，保留内部空格与每颗豆的色号。余数留在右侧或下侧。尺寸不足时命令给出最小画布并停止。新稿用 `layout_contract.center_reference` 将参考矩阵放到同一画布，默认锁住全部色号和空格。必须保留参考文件。另存稿不继承旧发布日期。公开版本换格数时沿用原 `work_id`，在确认后用 `--previous` 和 `--bump major` 建立新版，保留旧版。

## 矩阵格式

```json
{
  "schema": "bead-pattern/v1",
  "id": "tiny-v1",
  "title": "小图示例",
  "author": "图纸作者笔名",
  "model": "实际制图模型",
  "n": 5,
  "palette": {"id":"mard-221-community","version":"1.0.0"},
  "max_colors": 3,
  "outline": "none",
  "piece_mode": "single",
  "grid": [
    [null,null,null,null,null],
    [null,null,"H6",null,null],
    [null,"H6","H2","H6",null],
    [null,null,"E18",null,null],
    [null,null,null,null,null]
  ]
}
```

`grid[行][列]`从左到右、从上到下。JSON数组索引从0开始；检查报告坐标和布局契约从1开始。ID用稳定的主题与版本，例如`bouquet-cat-40-v1`。不同矩阵不可用同ID覆盖历史。`piece_mode:separate`仅用于明确独立多件，并要求非空的 `separate_pieces_reason`。

本模板的格数为1–300；高分辨率导出限制总像素，避免产生难以打开的巨图。默认56px/格，`render --cell 40`可降低大图尺寸，最低36。导出不会改变图纸的n×n格数。

## 参考图纸采样与锁定

```powershell
python skills/bead-patterns/scripts/bead.py sample-grid reference.png --size 40 --box 100 200 1600 1600 --mask occupied.json --max-colors 12 --out work/reference/pattern.json
```

`--box`是网格外边界的原图像素 `[左,上,宽,高]`，不是主体边界；`occupied.json`为n×n布尔矩阵，白豆true、空格false。每格至少6像素，色号必须可辨；此命令只采样主色，不识别文字，不自动推断白色占格。输出标记需要人工复核。

新图的可选布局契约：

```json
{
  "layout_contract": {
    "reference_pattern": "../reference/pattern.json",
    "editable_regions": [[9,2,24,10]],
    "locked_cells": [[14,13],[14,27],[17,20]]
  }
}
```

可改矩形为从1开始的 `[列,行,宽,高]`，例如发型区；矩形以外必须保持参考图**占格轮廓**。空的可改区锁住所有占格。`locked_cells`为从1开始的 `[行,列]`，保留参考色号，即使在可改区也不能修改。五官位置需要改色但不能移动时，人工保持位置并只锁确实需保留的格子，别错误锁死必须变的肤色。合同只检查明确写下的内容，不证明视觉风格完全一致。

局部修订按 REV-01 使用上一版的 `reference_pattern` 和本轮的 `editable_regions`，并在同一 `layout_contract` 中加入 `"lock_outside_colors": true`。这样区外每格的色号与空格都必须和底稿一致，任何差异都会阻止正式导出。多处独立修改可分别列出紧凑矩形。

## 图纸版本与发布

图纸的版本号采用语义化版本的三段数字格式。2026 年 12 月 21 日起，当时在架的每款图纸以 `1.0.0` 为基准。此后新作品首次正式发布也从 `1.0.0` 开始。按整数比较各段，`1.10.0` 比 `1.9.0` 新。只为正式版递增，草稿号单独记录在 `design_revision`。编号前已核实的公开稿用当时的稿号和 Git 记录，不杜撰正式版本号。

| 改动 | 示例 | 从 1.2.3 升级 |
| --- | --- | --- |
| PATCH 修订 | 纠正错字、漏豆、误标色号或清单错误，保持原设计 | 1.2.4 |
| MINOR 兼容改进 | 在相同格数和主体布局下优化配色、线条或局部造型 | 1.3.0 |
| MAJOR 重大改版 | 主体重绘、格数或色板更换，旧进度无法直接沿用 | 2.0.0 |

不同尺寸、不同服装若并列提供，可作为独立作品分别从 1.0.0 开始。同款各版共用 `work_id`，每版的 `id` 唯一，收藏与拼制进度按该 ID 分开。旧路径的 `-v19` 等后缀保留用于兼容老链接。每次发布保存 `version`、`released_on`、`changes` 和 `previous_id`（首次发布除外）。`source_commit` 和 `source_date` 用于指向已经存在的原始公开记录。

本库接受已获公开授权的图纸。先与图纸作者核实[图纸公约](../../../PATTERN-LICENSE.md)、模型、署名和公开范围。取得同意后，在独立目录完成下方操作。独立使用 Skill 制作的其他图纸无需采用公约。首次发布示例沿用前面创建的矩阵，实际发布前将 `work/my-pattern-v1/pattern.json` 中的私人信息清理干净并复制到下列目录。

```sh
python skills/bead-patterns/scripts/bead.py render library/finished/my-pattern-v1/pattern.json --adopt-terms --out library/finished/my-pattern-v1/pattern.png --preview library/finished/my-pattern-v1/preview.png
```

下次修改时，另存新矩阵并将 `id` 改成 `my-pattern-v1.0.1`，核对作者和本轮模型。以下命令从上一正式版计算版本、继承 `work_id` 并记录改动，实际发布日默认采用北京时间，可用 `--release-date YYYY-MM-DD` 明确指定。

```sh
python skills/bead-patterns/scripts/bead.py render library/finished/my-pattern-v1.0.1/pattern.json --previous library/finished/my-pattern-v1/pattern.json --bump patch --changes "修正右脚鞋底的一颗漏豆" --adopt-terms --out library/finished/my-pattern-v1.0.1/pattern.png --preview library/finished/my-pattern-v1.0.1/preview.png
python skills/bead-patterns/scripts/bead.py record library/finished/my-pattern-v1.0.1/pattern.json --chart library/finished/my-pattern-v1.0.1/pattern.png --preview library/finished/my-pattern-v1.0.1/preview.png --library library/index.json --feedback accepted
```

首次发布时也要执行下方对应的 `record` 命令，再发布下一版。新版的 `--bump` 可选 `major`、`minor`、`patch`，必须基于最新正式版本。不要覆盖已发布文件或复用版本号。每版都需保留同意记录，公开变更说明中不要写入私人来源和内部反馈。

## 模板、色板与归档

需要整张高清 PNG 为正方形时，在矩阵顶层设置 `"chart_aspect": "1:1"` 后运行 `render`。每格仍为正方形，底部用豆清单按纸宽分栏。

```powershell
python skills/bead-patterns/scripts/bead.py template --size 52 --out templates/blank-52.png
python skills/bead-patterns/scripts/bead.py palette-chart --out palettes/mard-221-reference.png
python skills/bead-patterns/scripts/bead.py record library/finished/my-pattern-v1/pattern.json --chart library/finished/my-pattern-v1/pattern.png --preview library/finished/my-pattern-v1/preview.png --library library/index.json --feedback accepted
```

`record`验证矩阵、图纸与预览的对应关系，文件须位于该工作仓库内。索引仅存相对路径与元数据，不复制用户原图。通过校验的无草图标识 PNG 才能作为最终图归档。默认反馈为 `unreviewed`，用户指定暂存旧稿时记为 `saved`，作品库显示「已暂存」。用户认可定稿后记为 `accepted`，要求返工记为 `needs-revision`，决定不收录记为 `not-selected`。不收录的版本留作历史，从当前图集、预览和交付包中撤下。只更新反馈时可直接编辑索引的对应条目。改动矩阵时使用新版本 ID。

完整校验输出内的 `passed` 仅指机器检查，`manual_checks` 仍需执行。人工看图的结论存入矩阵 `review_notes` 与案例记录中。

校色用同一份 bead.load_palette() 结果生成预览、色卡、图纸和清单。MARD 报告的 display_profile 标识显示修订，materials 列出已知用途或材质。COLOR-04 标出 G1 的数量。FACE-01 的 cells 给出从 1 起的 [行,列]，只定位相邻的 F16，其他阴影按实物人工检查。手工放置 H1 透明豆时照常记录色号。

遇到 `FUSE-02` 时，查看该警告的 `regions`。每处列出 `size` 和 `cells`，坐标为从 1 开始的 `[行,列]`。脚本只定位封闭空区，保留原矩阵。按[封闭小孔与 H1](fusing.md#封闭小孔与-h1)逐处处理后再次运行 `validate`。

## 作品库页面

图纸的五格线用深芯浅边绘制。用豆表按粒数降序，同量按色号的字母与数字排序。在旧矩阵中先核实并补齐作者和制图模型，再在仓库根目录运行 `python skills/bead-patterns/scripts/reprint_gallery.py` 重排版。脚本从原色号矩阵渲染，把新版下载图放在 `library/prints/` 并更新索引中的 `print_chart`。旧版预览缺少对应署名时一并生成 `print_preview`。原版 PNG、历史审阅记录和作品版本号保留不变。已打包的套装需要另行同步包中图纸，内容不匹配的套装会从作品页隐藏。

完整解压作品库，双击 `index.html` 即可搜索、查看各色用量并下载原始 PNG。下载名带作品名、格数和版本。历史版本可以单独浏览。页面不需要账号或网络。

在带作品页的仓库中，`record` 和通过 `bead.write_json` 保存索引的反馈流程会刷新目录。手工编辑 `library/index.json` 后，可从仓库根目录运行第一条命令。第二条同时导出收藏用的完整作品库和仅含已确认定稿的作品库。

```powershell
python skills/bead-patterns/scripts/build_gallery.py
python skills/bead-patterns/scripts/build_gallery.py --archive ../bead-pattern-gallery.zip --approved-archive ../bead-pattern-gallery-approved.zip
```

完整包包含当前版本及已公开且未撤回的历史版本。定稿包每款只选一张已确认的当前图纸。未公开的试作或暂存文件不会进入这两个包。发布前请核对当前数量、变更说明、历史下载和套装中的 PNG。

两个包都只带浏览页面、图标、显示和下载所需的数据、原始高清图纸及许可文件。私藏参考图、制作笔记、源矩阵和本机路径均不打包。Windows 工作仓库自带 `install-gallery-shortcut.ps1`，可为本机桌面建立指向首页的工坊快捷方式，移动仓库后可再运行一次。

撤回时，在索引中将对应版本的 `gallery_visibility` 设为 `archive-only`。需要撤回整款时，处理同一 `work_id` 的每条记录。重新生成目录、套装和发布包，并从实际部署目录移出旧版文件、旧下载数据及受影响的旧压缩包，避免原链接继续可下载。保留原始授权和修改记录在本地。公开 Git 历史和他人已保存的副本可能无法收回。

作品库的「图纸比对」只在浏览器本机运行，候选限公开版本。支持色号矩阵、高清 PNG 与格纸区域截图，外部软件的图纸请裁到方格边界并填写每边格数。以原图和输入图占格并集为分母，比较同色占格、轮廓重合及换色后对应的色块分布，尝试旋转、左右镜像与留白对齐。可下载逐格差异和来源记录。图片采色、留空方式和对齐可能有误差，应结合原始矩阵、创作过程和原作资料人工核对，不能仅凭相似度认定权属或抄袭。

部署时把所选包的内容放在静态站点根目录或项目子目录，保留文件结构即可。公开站点可放在 GitHub Pages。想保留私人访问时可选择有登录保护的托管，并将保护范围设为全站，包括 PNG 文件。后续用新包同步站点。生成压缩包本身不会上传或发布文件。
