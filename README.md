# <img src="gallery/brand.svg" alt="" width="42" height="42"> fufubean

用 **[bead-patterns](skills/bead-patterns/SKILL.md)** 让 Codex 把照片、像素画或文字想法做成可以照着拼的 MARD 图纸。每格标色号，每五格加粗，图纸底部列出各色用量和总粒数。

想直接挑一张来拼？[打开作品库](https://kashimiya.github.io/fufubean/) · [系列套装](https://kashimiya.github.io/fufubean/#scope=sets) · [历史版本](https://kashimiya.github.io/fufubean/#scope=history) · [图纸比对](https://kashimiya.github.io/fufubean/#compare)

## 安装 Skill

需要 Codex、Python 和可用的中文字体。在终端中克隆仓库，进入目录并安装 Pillow 和 NumPy。

```sh
git clone https://github.com/Kashimiya/fufubean.git
cd fufubean
python -m pip install -r requirements.txt
```

**Windows** 在 PowerShell 中运行下面的脚本，将 Skill 链接到 Codex 的技能目录。已有同名安装时，脚本会检查目标并保留原有文件。

```powershell
.\install-skill.ps1
```

**macOS / Linux** 可在仓库根目录创建符号链接。若系统使用 `python3`，请把上面的 `python` 换成 `python3`。

```sh
skills_dir="${CODEX_HOME:-$HOME/.codex}/skills"
mkdir -p "$skills_dir"
ln -s "$PWD/skills/bead-patterns" "$skills_dir/bead-patterns"
```

保留仓库目录，重新打开 Codex 会话，输入 `$bead-patterns` 即可使用。只想单独安装时，也可以把整个 [`skills/bead-patterns`](skills/bead-patterns/) 目录复制到 Codex 的 `skills` 目录。

## 做第一张图纸

附上原图或参考图纸，试试下面任一句。

- **图片转图纸**　`$bead-patterns 把这张猫咪照片做成 40×40 格，最多 12 色，保留白色胡须，背景留空。`
- **沿用参考排布**　`$bead-patterns 按第一张图纸的头身比和眼位，把衣服换成第二张图的水手服。`
- **从文字开始**　`$bead-patterns 设计一只抱着草莓的小兔子钥匙扣，32×32 格，8 色以内。`

默认使用 MARD 221 社区参考色板。导出前会检查色号、用量和单件连通性。空格不放豆，H1 透明豆和 H2 白豆分开计数。小脸浅肤优先用 G18，G1 实拼偏黄。参阅[预览色卡](gallery/mard-221.png)和[校色依据](skills/bead-patterns/references/palettes.md)。实物颜色请核对色卡，打印前请确认底板钉距。

**定稿前请核对图纸作者和制图模型。** 作者可用笔名。两项信息会出现在作品库、图纸页眉和 PNG 文件信息中。高清图纸的页边还写有可读取的像素暗水印，标注作者、模型与制作工具。详见[署名与水印核验](skills/bead-patterns/references/commands.md#署名与水印)。署名不代表已经获得原作或图纸的转载许可。

[命令行用法与矩阵格式](skills/bead-patterns/references/commands.md) · [制图规则](skills/bead-patterns/references/rules.md) · [色板说明](skills/bead-patterns/references/palettes.md)

**直接转图请注明素材来源。** 照片、截图、头像、鼠标指针等直接转格或仅做少量修改时，Skill 会询问尚未明确的出处。确实无法确认时写「不明来源」。保留原动作构图的明显改编建议注明，只参考人设并重新构图时可选。请保留已有署名与原许可。详见[素材来源与转图](skills/bead-patterns/references/commands.md#素材来源与转图)。

## 作品库

[在线使用](https://kashimiya.github.io/fufubean/) 或 [下载完整仓库 ZIP](https://github.com/Kashimiya/fufubean/archive/refs/heads/main.zip)，解压后双击 `index.html`。浏览图纸无需安装 Python。

按角色、系列、格数或色号搜索，点「开始拼豆」逐色高亮并记录进度。收藏多款后可合并用豆清单、导出 CSV。收藏和进度保存在当前浏览器。

点首页小剧场的列表按钮可以选集，点角色可以打开对应图纸。冬日特辑可直接观看 [Arcaea《五个人，一片回忆》](https://kashimiya.github.io/fufubean/#show=arcaea) 和 [Cytus II《留给你的一拍》](https://kashimiya.github.io/fufubean/#show=cytus2)。关闭场景动效时，按重播可以单独播放一遍。

点击版本号可查看发布时间、改动说明和对应公开记录，逐格对照并下载喜欢的版本。[试试 Kobaryo 水手服的版本记录](https://kashimiya.github.io/fufubean/#art=kobaryo-32-sailor-outline-glasses-v19&editions=1)。图纸比对在浏览器本机运行，支持色号矩阵和图片，结果仅供人工复核。

<details>
<summary>维护自己的作品库</summary>

草稿放在 `work/`，私人参考放在 `private-inputs/`，两者都由 Git 忽略。每一正式版单独保存在 `library/finished/<id>/`，按[版本与归档说明](skills/bead-patterns/references/commands.md#图纸版本与发布)记录变更并保留旧版。

手动修改索引后运行下列命令，刷新目录并核对格位、用量、下载文件和离线包。

```sh
python skills/bead-patterns/scripts/build_gallery.py
python -m unittest discover -s tests
```

新套装在 `build_gallery.py` 的 `SETS` 中登记。更换工坊头像时，修改 `build_workshop_icon.py` 中的 `MASCOT` 作品 ID 并运行该脚本，统一生成导航头像和标签页图标。

**活动装扮与开场剧目**　在 [gallery/events.js](gallery/events.js) 的 `calendar` 中为每期活动设置独立的 `id`、起止日期 `from` 和 `through`、主题 `theme` 和开场组 `openingGroup`。日期按北京时间计算，包含首尾两天。多个活动重叠时取第一项。活动自动展示的主题不写入个人偏好。活动期间手动选过的主题会保留到下次活动。

剧目定稿后，在 [gallery/theater.js](gallery/theater.js) 的 `scripts` 注册独立的 `id`、演出函数、角色与标题，并设置对应的 `group`。匹配活动的剧目默认等概率开场。活动还可用 `openings` 按剧目 ID 指定权重，0 表示不参与开场。无活动或没有符合条件的剧目时从全体随机。重播、下一幕和后续轮播保留原有顺序。可用 `node --test tests/events.test.cjs` 检查日期、偏好和抽取规则。

</details>

## 许可

**代码与 Skill** 采用 [MIT 许可](LICENSE)，允许商业使用和闭源二次开发，分发时请保留原许可及版权声明。使用工具独立创作的图纸由作者自行决定授权方式。

**作品库图纸** 自 2026 年 12 月 21 日起按各版标注授权。采用[图纸使用公约](PATTERN-LICENSE.md)的图纸可免费非商业拼制。转载须事先取得图纸作者同意，标注原作者和 fufubean 的 `bead-patterns` Skill。捧花小猫沿用 MIT。商业项目使用代码时请另行核对图纸、图标、角色及素材的权利，详见[第三方资料与权利说明](THIRD_PARTY_NOTICES.md)。
