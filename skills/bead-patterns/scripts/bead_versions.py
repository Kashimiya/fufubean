"""Stable work IDs and immutable public editions. Draft numbers are independent."""
from datetime import date, datetime, timedelta, timezone
import re

FIRST = "1.0.0"
TERMS = "fufubean-patterns-1.0"
EFFECTIVE_ON = "2026-12-21"
FIELDS = ("work_id", "version", "released_on", "changes", "pattern_license",
          "previous_id", "design_revision", "legacy", "source_commit", "source_date")
BUMP = ("major", "minor", "patch")
VERSION = re.compile(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)")
SUFFIX = re.compile(r"-v([0-9]+(?:\.[0-9]+\.[0-9]+|[a-z])?)$")


def family(identifier):
    return SUFFIX.sub("", identifier)


def parse(value):
    if not isinstance(value, str) or not VERSION.fullmatch(value):
        raise ValueError("正式版本须为 MAJOR.MINOR.PATCH 三个非负整数，不能带 v 或前导零。")
    return tuple(int(part) for part in value.split("."))


def bump(value, kind):
    parts = list(parse(value))
    if kind not in BUMP:
        raise ValueError("请选择 major、minor 或 patch。")
    i = BUMP.index(kind)
    parts[i] += 1
    return ".".join(str(v if j <= i else 0) for j, v in enumerate(parts))


def fields(pattern):
    return {k: pattern[k] for k in FIELDS if k in pattern}


def label(pattern):
    if pattern.get("legacy"):
        return f'编号前公开稿 · 第 {pattern["design_revision"]} 稿'
    return "v" + pattern.get("version", FIRST)


def key(pattern):
    if pattern.get("legacy"):
        return (0, pattern["released_on"], int(pattern["design_revision"]))
    return (1, *parse(pattern["version"]))


def apply(pattern, *, previous=None, change=None, changes=None, adopt=False, released_on=None):
    """Prepare a release on a new matrix only. Existing release dates survive reprints."""
    if pattern.get("legacy") and previous is None:
        validate(pattern, public=True)
        return
    if previous is not None:
        if not change or not changes or not changes.strip():
            raise ValueError("从上一版升级需要 --bump 和 --changes。")
        if pattern["id"] == previous["id"]:
            raise ValueError("新版须使用独立 ID，不能覆盖上一版。")
        if previous.get("legacy"):
            raise ValueError("请以上一正式版本做升级基准。")
        for field in FIELDS:
            pattern.pop(field, None)
        pattern.update(work_id=previous["work_id"], previous_id=previous["id"],
                       version=bump(previous["version"], change))
    elif change:
        raise ValueError("升级版本需要指定 --previous。")
    if type(pattern.get("version")) is int:
        pattern.setdefault("design_revision", str(pattern.pop("version")))
    pattern.setdefault("version", FIRST)
    pattern.setdefault("work_id", family(pattern["id"]))
    if changes is not None:
        pattern["changes"] = changes.strip()
    if adopt:
        pattern["pattern_license"] = TERMS
        pattern.setdefault("released_on", datetime.now(timezone(timedelta(hours=8))).date().isoformat())
        if not previous:
            pattern.setdefault("changes", "首次发布。")
    if released_on is not None:
        pattern["released_on"] = released_on
    validate(pattern, public=adopt)


def validate(p, public=False):
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", p.get("work_id", "")):
        raise ValueError("缺少有效的稳定作品 ID（work_id）。")
    if p.get("legacy"):
        if p.get("version") is not None or not re.fullmatch(r"[1-9]\d*", str(p.get("design_revision", ""))):
            raise ValueError("编号前公开稿须保留原稿号，不可补造正式版本。")
        if not p.get("source_commit") or p.get("source_date") != p.get("released_on"):
            raise ValueError("旧稿缺少原始公开记录。")
    else:
        parse(p.get("version"))
    for k in ("released_on", "source_date"):
        if k in p:
            try:
                if date.fromisoformat(p[k]).isoformat() != p[k]:
                    raise ValueError
            except (ValueError, TypeError):
                raise ValueError("日期须采用 YYYY-MM-DD 格式。") from None
    if "source_commit" in p and not re.fullmatch(r"[a-f0-9]{40}", p["source_commit"]):
        raise ValueError("原始提交标识无效。")
    if "source_date" in p and "released_on" in p and p["source_date"] > p["released_on"]:
        raise ValueError("来源日期晚于本版日期。")
    if public:
        if p.get("pattern_license") not in (TERMS,"MIT"):
            raise ValueError("公开入库前须经作者同意采用图纸公约，确认后用 --adopt-terms 重新渲染。")
        if not p.get("released_on") or not str(p.get("changes") or "").strip():
            raise ValueError("正式版本须记录发布日期和变更说明。")
        if not p.get("legacy") and p["released_on"] < EFFECTIVE_ON:
            raise ValueError("正式版本的发布日期不能早于公约生效日。")
        if p.get("legacy") and p["released_on"] >= EFFECTIVE_ON:
            raise ValueError("编号前公开稿的原始发布日期应早于公约生效日。")


def check_next(entry, siblings):
    """Guard the release chain at write time, including numeric 1.10 > 1.9."""
    if entry.get("legacy"):
        raise ValueError("历史导入只接受核实过的原始公开记录，不能用 record 伪造。")
    prior = [r for r in siblings if r.get("work_id") == entry["work_id"] and not r.get("legacy")]
    if not prior:
        if entry["version"] != FIRST or entry.get("previous_id"):
            raise ValueError("首次公开必须从 1.0.0 开始。")
        return
    prev = max(prior, key=key)
    if entry.get("previous_id") != prev["id"]:
        raise ValueError("须指定同一作品最新正式版为上一版。")
    if entry["version"] not in {bump(prev["version"], kind) for kind in BUMP}:
        raise ValueError("新版本必须按 major / minor / patch 递增一档。")
    if entry["released_on"] < prev["released_on"]:
        raise ValueError("新版日期不能早于上一版。")
    if (entry["n"] != prev["n"] or entry["palette"] != prev["palette"]) and parse(entry["version"])[0] == parse(prev["version"])[0]:
        raise ValueError("同一作品改变格数或色板，须升级主版本。")


def public_entry(entry):
    if withdrawn(entry) or entry.get("feedback") in ("saved","not-selected","needs-revision"):
        return False
    return (entry.get("feedback") == "accepted" or entry.get("example") is True
            or (entry.get("production_status") == "published" and entry.get("feedback") == "unreviewed"))


def withdrawn(entry):
    return (entry.get("gallery_visibility") == "archive-only" or bool(entry.get("withdrawn"))
            or entry.get("production_status") == "withdrawn")
