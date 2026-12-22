"""Attribution shared by the renderer, archive and offline catalogue.

The pixel mark is a redundant label with a checksum, not proof of authorship.
It does not require the PNG text chunks, a server, a key, or any user account.
"""
import hashlib
import json
from pathlib import Path
import re
import struct
import unicodedata
from urllib.parse import urlsplit
import zlib

import numpy as np
from PIL import Image

SKILL = "bead-patterns"
SOFTWARE = "fufubean · bead-patterns"
MARK_VERSION = "fufubean-mark/v1"
HEADER = struct.Struct(">4sHI")  # identifier, payload length, CRC32
MAGIC = b"FFB1"
STRIP = (640, 16)
LOCAL_PREFERENCES = Path(__file__).resolve().parents[3] / "library/preferences.local.json"
FIELDS = {"author": ("图纸作者", 48), "model": ("制图模型", 80)}
SOURCE_KINDS = ("direct", "adapted", "inspired")
SOURCE_FIELDS = {"source_kind": "SourceKind", "source_credit": "Source", "source_url": "SourceURL"}


def matrix_hash(pattern):
    """A credit change must not alter the identity of the original grid."""
    value = {"grid": pattern["grid"], "palette": pattern["palette"]}
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def validate_field(key, value):
    label, limit = ("素材来源", 80) if key == "source_credit" else FIELDS[key]
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"请填写{label}（--{key}）。")
    value = value.strip()
    if (len(value) > limit or any(unicodedata.category(ch) in ("Cc", "Cs", "Zl", "Zp")
                                 or ch in "\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069"
                                 for ch in value)):
        raise ValueError(f"{label}须为不超过 {limit} 字的单行文本。")
    if not any(not unicodedata.category(ch).startswith(("C", "Z")) for ch in value):
        raise ValueError(f"请填写可见的{label}。")
    if value.casefold() in ("未知", "待填", "待填写", "未填写", "unknown", "tbd", "null", "n/a"):
        raise ValueError(f"定稿前请确认{label}，不要填写占位符。")
    return value


def source_fields(pattern, *, draft=False):
    """Export only deliberate public credit, never the private brief or input path."""
    kind = pattern.get("source_kind")
    mode = (pattern.get("brief") or {}).get("mode") or pattern.get("mode")
    if kind is None and mode in ("image", "sample-grid", "cursor", "cur", "ani"):
        kind = "direct"
    if kind is not None and kind not in SOURCE_KINDS:
        raise ValueError("素材类型须为 direct、adapted 或 inspired。")
    result = {"source_kind": kind} if kind else {}
    value, url = pattern.get("source_credit"), pattern.get("source_url")
    if not value:
        if url or (kind == "direct" and not draft):
            raise ValueError("请先询问用户素材来源并填写 --source-credit。用户确实不清楚时填“不明来源”。")
        return result
    credit = validate_field("source_credit", value)
    if (credit in ("用户供图", "用户提供", "原图", "未知来源") or
            re.search(r"(?i)(?:[a-z]:[\\/]|\\|file:|^/|^\.\.?/|\.(?:png|jpe?g|gif|webp|cur|ani)$)", credit)):
        raise ValueError("请填写可公开的素材来源，不要用供图说明、文件名或本机路径。")
    result["source_credit"] = credit
    if url is not None:
        if not isinstance(url, str) or len(url)>300 or re.search(r"[\s\\\x00-\x1f\x7f]", url):
            raise ValueError("请填写不超过 300 字的公开来源链接。")
        parts = urlsplit(url)
        if parts.scheme not in ("https", "http") or not parts.hostname or parts.username is not None:
            raise ValueError("素材链接须为公开的 HTTP 或 HTTPS 地址。")
        result["source_url"] = url
    return result


def local_author():
    """Only the checkout's ignored preferences may supply a personal default."""
    if not LOCAL_PREFERENCES.exists():
        return None
    data = json.loads(LOCAL_PREFERENCES.read_text(encoding="utf-8-sig"))
    if data.get("schema") != "bead-local-preferences/v1":
        raise ValueError("本机署名配置格式不正确。")
    return validate_field("author", data["default_author"]) if "default_author" in data else None


def apply(pattern, *, author=None, model=None):
    """CLI input takes precedence over stored fields, then local preferences."""
    if author is None and "author" not in pattern:
        author = local_author()
    for key, value in (("author", author), ("model", model)):
        if value is not None:
            pattern[key] = validate_field(key, value)


def required(pattern):
    missing = [f"{label}（--{key}）" for key, (label, _) in FIELDS.items() if not pattern.get(key)]
    if missing:
        raise ValueError("请填写" + "、".join(missing) + "。手工制作未用模型时，明确填写“纯手工”。")
    return {key: validate_field(key, pattern[key]) for key in FIELDS}


def metadata(pattern):
    info = required(pattern)
    release = {SOURCE_FIELDS[k]: v for k,v in source_fields(pattern, draft=True).items()}
    if isinstance(pattern.get("version"), str):
        release["Version"] = pattern["version"]
    for src, dest in (("work_id","WorkID"),("design_revision","DesignRevision"),
                      ("released_on","ReleaseDate"),("pattern_license","PatternLicense")):
        if pattern.get(src):
            release[dest] = str(pattern[src])
    return {"Author": info["author"], "Model": info["model"], "Software": SOFTWARE,
            "skill": SKILL, "author": info["author"], "model": info["model"], **release}


def mark(pattern, matrix_sha256, draft=False):
    release = {k: pattern[k] for k in ("work_id", "version", "released_on", "design_revision", "pattern_license")
               if pattern.get(k) is not None and not (k == "version" and type(pattern[k]) is int)}
    return {"schema": MARK_VERSION, **required(pattern), **source_fields(pattern, draft=draft), "skill": SKILL,
            "software": SOFTWARE, "pattern_id": pattern["id"],
            "matrix_sha256": matrix_sha256, "draft": bool(draft), **release}


def _boxes(size):
    w, h = size
    a, b = STRIP
    if w < 2*a+24 or h < a+2*b+24:
        raise ValueError("图片尺寸不足，无法定位 fufubean 图纸暗水印。")
    for x in (12, w-a-12):
        for y in (10, h-b-10):
            yield (x, y, x+a, y+b)
    y = (h-a)//2
    for x in (10, w-b-10):
        yield (x, y, x+b, y+a)


def embed(image, payload):
    """One bit in blue, only in the sheet margins, never on the bead grid."""
    if image.mode != "RGB":
        raise ValueError("暗水印需要 RGB 图纸。")
    data = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode("utf-8")
    if (len(data) + HEADER.size) * 8 > STRIP[0] * STRIP[1]:
        raise ValueError("署名和作品 ID 过长，无法写入暗水印。")
    packet = HEADER.pack(MAGIC, len(data), zlib.crc32(data)) + data
    bits = np.unpackbits(np.frombuffer(packet, dtype=np.uint8))
    for box in _boxes(image.size):
        pixels = np.array(image.crop(box))
        blue = pixels.reshape(-1, 3)[:len(bits), 2]
        blue[:] = (blue & 254) | bits
        image.paste(Image.fromarray(pixels), box)


def read_mark(image):
    recovered = []
    for box in _boxes(image.size):
        blue = np.asarray(image.crop(box).convert("RGB"))[:, :, 2]
        packet = np.packbits(blue & 1).tobytes()
        magic, size, checksum = HEADER.unpack_from(packet)
        data = packet[HEADER.size:HEADER.size + size]
        if magic != MAGIC or len(data) != size or zlib.crc32(data) != checksum:
            continue
        try:
            obj = json.loads(data)
            if (not isinstance(obj, dict) or obj.get("schema") != MARK_VERSION
                    or obj.get("software") != SOFTWARE or obj.get("skill") != SKILL
                    or not isinstance(obj.get("draft"), bool)
                    or not isinstance(obj.get("pattern_id"), str)
                    or not isinstance(obj.get("matrix_sha256"), str)):
                continue
            required(obj)
        except (ValueError, RecursionError):
            continue
        recovered.append(obj)
    if not recovered:
        raise ValueError("未读到完整的 fufubean 像素暗水印。请使用未裁剪、未缩放的原始 PNG。")
    if any(obj != recovered[0] for obj in recovered[1:]):
        raise ValueError("暗水印的多个副本不一致，不能确认署名。")
    payload = recovered[0]
    expected = {**metadata(payload), "pattern_id": payload["pattern_id"],
                "matrix_sha256": payload["matrix_sha256"], "draft": str(payload["draft"]).lower()}
    present = {k: image.info[k] for k in expected if k in image.info}
    status = ("conflict" if any(expected[k] != v for k, v in present.items()) else
              "match" if present == expected else "incomplete" if present else "absent")
    return {"watermark": payload, "copies": len(recovered), "metadata": status}


def check_chart(image, pattern, matrix_sha256):
    report = read_mark(image)
    if (report["metadata"] != "match" or report["copies"] != len(list(_boxes(image.size))) or
            report["watermark"] != mark(pattern, matrix_sha256)):
        raise ValueError(f'{pattern["id"]} 的图纸署名、模型、矩阵或暗水印不一致，请从确认版矩阵重新导出。')


def check_preview(image, pattern, matrix_sha256):
    for key, value in {**metadata(pattern), "matrix_sha256": matrix_sha256}.items():
        if image.info.get(key) != value:
            raise ValueError(f'{pattern["id"]} 的预览图署名、模型或矩阵不一致，请重新导出。')
