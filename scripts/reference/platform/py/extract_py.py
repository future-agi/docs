"""Static Python API extractor for one distribution (griffe, no imports).

Usage (run with -I):  extract_py.py <config.json> <out.json>

Config keys: root (search path), top (import root, "fi"), include (module
prefixes to keep, default [top]), exclude (module-path fragments to drop),
pkgId (e.g. "python:futureagi"), sourcePrefix (repo-relative prefix of root).
Output: {modules, symbols, diagnostics} in the reference model shape (no
schemaVersion/source/package; the Node wrapper adds those).
"""
import json
import os
import re
import sys

import logging

import griffe

logging.disable(logging.CRITICAL)

cfg = json.load(open(sys.argv[1]))
ROOT = cfg["root"]
REAL_ROOT = os.path.realpath(ROOT)
TOP = cfg.get("top", "fi")
PKG = cfg["pkgId"]  # python:<slug>
PREFIX = cfg.get("sourcePrefix", "").strip("/")
EXCLUDE = cfg.get("exclude", ["tests", "test", "generated", "examples"])
INCLUDE = cfg.get("include") or [TOP]
STRIP = int(cfg.get("strip", 1))

loader_mods = []
for inc in INCLUDE:
    loader_mods.append(griffe.load(inc, search_paths=[ROOT], submodules=True, allow_inspection=False))

diagnostics = []


def starts_with_include(path):
    return any(path == i or path.startswith(i + ".") for i in INCLUDE)


def public_name(n):
    return not n.startswith("_")


def seg_excluded(path):
    parts = path.split(".")
    return any(p in EXCLUDE or p.startswith("test_") for p in parts)


def is_public_module(mod):
    parts = mod.path.split(".")
    return not any(p.startswith("_") for p in parts) and not seg_excluded(mod.path)


def walk_modules(mod):
    yield mod
    for m in mod.modules.values():
        if m.is_alias:
            continue
        yield from walk_modules(m)


def src_ref(o):
    f = getattr(o, "filepath", None)
    if f is None:
        return None
    try:
        rel = os.path.relpath(os.path.realpath(str(f)), REAL_ROOT).replace("\\", "/")
    except Exception:
        return None
    if rel.startswith(".."):
        return None  # outside the checkout (installed dependency): never expose a local path
    path = (PREFIX + "/" + rel).lstrip("/")
    r = {"path": path}
    if o.lineno:
        r["line"] = o.lineno
    if o.endlineno:
        r["endLine"] = o.endlineno
    return r


# ---------- type text with refs (target paths resolved after the symbol table is known) ----------
pending_refs = []  # (typetext dict, ref dict, canonical_path)


def expr_text(expr):
    """Return a TypeText dict for a griffe annotation expression (or str/None)."""
    if expr is None:
        return None
    if isinstance(expr, str):
        return {"text": expr}
    text = ""
    refs = []
    try:
        for e in expr.iterate(flat=True):
            if isinstance(e, str):
                text += e
            else:
                s = e.name if hasattr(e, "name") and e.__class__.__name__ == "ExprName" else str(e)
                start = len(text)
                text += s
                if e.__class__.__name__ == "ExprName":
                    cp = getattr(e, "canonical_path", None) or s
                    refs.append({"start": start, "end": len(text), "_cp": cp, "_name": s})
    except Exception:
        text = str(expr)
        refs = []
    tt = {"text": text}
    if refs:
        tt["refs"] = refs
        pending_refs.append(tt)
    return tt


def default_text(v):
    if v is None:
        return None
    s = str(v)
    return s if len(s) <= 200 else s[:199] + "…"


# ---------- docstrings ----------
def parse_doc(obj):
    """Returns (doc dict or None, param docs, returns doc, raises list)."""
    ds = obj.docstring
    if ds is None or not ds.value.strip():
        return None, {}, None, []
    pdocs, rdoc, raises = {}, None, []
    body = ds.value.strip()
    try:
        secs = ds.parse("auto")
        texts = []
        for s in secs:
            k = s.kind.value if hasattr(s.kind, "value") else str(s.kind)
            if k == "text":
                texts.append(s.value)
            elif k == "parameters":
                for p in s.value:
                    pdocs[p.name] = p.description
            elif k == "returns":
                rdoc = "\n\n".join(r.description for r in s.value if r.description) or None
            elif k == "raises":
                for r in s.value:
                    raises.append((r.annotation, r.description))
        if texts:
            body = "\n\n".join(t.strip() for t in texts if t.strip()) or body
    except Exception:
        pass
    return mk_doc(body), pdocs, rdoc, raises


def first_sentence(text):
    flat = re.sub(r"```[\s\S]*?```", " ", text)
    flat = re.sub(r"`([^`]*)`", r"\1", flat)
    flat = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", flat)
    flat = re.sub(r"\s+", " ", flat).strip()
    if not flat:
        return None
    m = re.match(r"^(.+?[.!?])(\s|$)", flat)
    s = (m.group(1) if m else flat).strip()
    return s if len(s) <= 240 else s[:239].rstrip() + "…"


def mk_doc(md):
    md = (md or "").strip()
    if not md:
        return None
    d = {"markdown": md}
    fs = first_sentence(md)
    if fs:
        d["summary"] = fs
    return d


# ---------- signatures ----------
def build_signature(fn, name, drop_first=False):
    doc, pdocs, rdoc, raises = parse_doc(fn)
    params = []
    text = ""
    refs = []
    pend = []
    text += name + "("
    first = True
    plist = list(fn.parameters)
    if drop_first and plist and plist[0].name in ("self", "cls"):
        plist = plist[1:]
    kw_marker = False
    for p in plist:
        kind = p.kind.value if hasattr(p.kind, "value") else str(p.kind)
        if not first:
            text += ", "
        first = False
        prefix = {"var-positional": "*", "var-keyword": "**"}.get(kind, "")
        text += prefix + p.name
        pm = {"name": p.name}
        if p.annotation is not None:
            ann = expr_text(p.annotation)
            text += ": "
            off = len(text)
            text += ann["text"]
            for r in ann.get("refs", []):
                refs.append({"start": r["start"] + off, "end": r["end"] + off, "_cp": r["_cp"], "_name": r["_name"]})
            pm["type"] = ann
        if p.default is not None:
            dv = default_text(p.default)
            text += (" = " if p.annotation is not None else "=") + dv
            pm["default"] = dv
            pm["optional"] = True
        if kind == "var-positional":
            pm["rest"] = True
        if kind == "keyword-only":
            pm["keywordOnly"] = True
        if kind == "positional-only":
            pm["positionalOnly"] = True
        d = mk_doc(pdocs.get(p.name))
        if d:
            pm["doc"] = d
        params.append(pm)
    text += ")"
    sig = {"parameters": params}
    ret = fn.returns
    if ret is not None:
        rt = expr_text(ret)
        text += " -> "
        off = len(text)
        text += rt["text"]
        for r in rt.get("refs", []):
            refs.append({"start": r["start"] + off, "end": r["end"] + off, "_cp": r["_cp"], "_name": r["_name"]})
        sig["returns"] = {"type": rt}
        if rdoc:
            sig["returns"]["doc"] = mk_doc(rdoc)
    elif rdoc:
        sig["returns"] = {"doc": mk_doc(rdoc)}
    if raises:
        sig["throws"] = []
        for ann, desc in raises:
            t = {}
            if ann is not None:
                t["type"] = expr_text(ann)
            dd = mk_doc(desc)
            if dd:
                t["doc"] = dd
            sig["throws"].append(t)
    labels = getattr(fn, "labels", set()) or set()
    if "async" in labels or fn.__class__.__name__ == "Function" and getattr(fn, "is_async", False):
        sig["async"] = True
    tt = {"text": text}
    if refs:
        tt["refs"] = refs
        pending_refs.append(tt)
    sig["text"] = tt
    return sig, doc


# ---------- symbol table ----------
symbols = {}  # canonical object path -> symbol dict
sym_by_cp = {}
modules = {}
exports_of = {}  # object path -> list of (modpath, name)


def mod_slug(mod):
    parts = mod.path.split(".")[STRIP:]
    return "/".join(parts) if parts else "index"


def classify_class(c):
    bases = [str(b) for b in c.bases]
    decos = [str(d.value) if hasattr(d, "value") else str(d) for d in c.decorators]
    if any("Exception" in b or "Error" in b for b in bases):
        return "exception"
    if any("Protocol" in b for b in bases):
        return "protocol"
    if any("TypedDict" in b for b in bases):
        return "typed-dict"
    if any("dataclass" in d for d in decos):
        return "dataclass"
    if any("BaseModel" in b for b in bases):
        return "pydantic-model"
    if any(b.split(".")[-1] in ("Enum", "IntEnum", "StrEnum", "Flag") or b.endswith("(str, Enum)") for b in bases):
        return "enum"
    return "class"


def mk_member_func(fn, cls=None):
    labels = getattr(fn, "labels", set()) or set()
    kind = "method"
    if "classmethod" in labels:
        kind = "classmethod"
    elif "staticmethod" in labels:
        kind = "staticmethod"
    drop = kind != "staticmethod"
    sig, doc = build_signature(fn, fn.name, drop_first=drop)
    m = {"name": fn.name, "kind": kind, "anchor": fn.name, "signatures": [sig]}
    if kind == "staticmethod":
        m["static"] = True
    if doc:
        m["doc"] = doc
    s = src_ref(fn)
    if s:
        m["source"] = s
    return m


def build_class(c, modid):
    kind = classify_class(c)
    doc, *_ = parse_doc(c)
    sym = {"name": c.name, "kind": kind, "module": modid}
    if doc:
        sym["doc"] = doc
    if c.bases:
        sym["extends"] = [expr_text(b) for b in c.bases]
    members = []
    seen = set()
    init = c.members.get("__init__")
    if init is not None and init.is_function:
        sig, _ = build_signature(init, c.name, drop_first=True)
        sym["signatures"] = [sig]
        if not doc:
            idoc, *_ = parse_doc(init)
            if idoc:
                sym["doc"] = idoc
    for name, m in c.members.items():
        if m.is_alias:
            continue
        if name.startswith("_") and name != "__call__":
            continue
        if name in seen:
            continue
        seen.add(name)
        if m.is_function:
            members.append(mk_member_func(m, c))
        elif m.is_attribute:
            mm = {"name": name, "kind": "enum-member" if kind == "enum" else "attribute", "anchor": name}
            if m.annotation is not None:
                mm["type"] = expr_text(m.annotation)
            if m.value is not None:
                mm["default"] = default_text(m.value)
            d, *_ = parse_doc(m)
            if d:
                mm["doc"] = d
            members.append(mm)
        elif m.is_class:
            continue
    if members:
        sym["members"] = members
    return sym


def build_function(f, modid):
    sig, doc = build_signature(f, f.name)
    sym = {"name": f.name, "kind": "module-function", "module": modid, "signatures": [sig]}
    if doc:
        sym["doc"] = doc
    return sym


def build_attribute(a, modid):
    sym = {"name": a.name, "kind": "attribute", "module": modid}
    if a.annotation is not None:
        sym["type"] = expr_text(a.annotation)
    elif a.value is not None:
        sym["type"] = {"text": default_text(a.value)}
    d, *_ = parse_doc(a)
    if d:
        sym["doc"] = d
    return sym


def resolve(obj):
    seen = 0
    while obj.is_alias and seen < 10:
        try:
            obj = obj.final_target
        except BaseException:
            return None
        seen += 1
    return None if obj.is_alias else obj


all_mods = []
for top in loader_mods:
    for m in walk_modules(top):
        if is_public_module(m):
            all_mods.append(m)

all_mods = [m for m in all_mods if starts_with_include(m.path)]
all_mods.sort(key=lambda m: m.path)

for mod in all_mods:
    modid = f"{PKG}/{mod_slug(mod)}"
    entry = {"id": modid, "slug": mod_slug(mod), "importPath": mod.path}
    d, *_ = parse_doc(mod)
    if d:
        entry["doc"] = d
        entry["summary"] = d.get("summary")
    modules[modid] = (entry, mod)

for modid, (entry, mod) in modules.items():
    names = []
    if mod.exports:
        names = [str(n) if not hasattr(n, "name") else n.name for n in mod.exports]
    else:
        names = []
        for n, m in mod.members.items():
            if not public_name(n):
                continue
            if m.is_alias:
                # Re-export: only from an __init__ and only of something inside this distribution.
                tp = getattr(m, "target_path", "") or ""
                if not (mod.is_init_module and starts_with_include(tp)):
                    continue
                names.append(n)
                continue
            if m.is_attribute and not (m.annotation is not None or m.docstring is not None or n.isupper()):
                continue
            names.append(n)
    for n in names:
        m = mod.members.get(n)
        if m is None:
            continue
        t = resolve(m)
        if t is None or t.is_alias or t.is_module:
            continue
        key = t.path
        exports_of.setdefault(key, []).append((mod.path, n, t))

# canonical module per target: a non-root module first, then the one nearest to the declaration
def common_prefix(a, b):
    n = 0
    for x, y in zip(a.split("."), b.split(".")):
        if x != y:
            break
        n += 1
    return n


def is_root(modpath):
    return modpath.count(".") < STRIP


for key, lst in exports_of.items():
    t = lst[0][2]
    pick = sorted(lst, key=lambda x: (is_root(x[0]), -common_prefix(x[0], t.module.path), x[0], x[1]))[0]
    modpath, name, t = pick
    modid = f"{PKG}/{mod_slug(modules[next(i for i, (e, mm) in modules.items() if mm.path == modpath)][1])}"
    if t.is_class:
        s = build_class(t, modid)
    elif t.is_function:
        s = build_function(t, modid)
    elif t.is_attribute:
        s = build_attribute(t, modid)
    else:
        continue
    s["importPaths"] = sorted({f"from {mp} import {nm}" for mp, nm, _ in lst}, key=lambda x: (len(x), x))
    src = src_ref(t)
    if src:
        s["source"] = src
    symbols[key] = s
    sym_by_cp[key] = s
    for mp, nm, _ in lst:
        sym_by_cp.setdefault(f"{mp}.{nm}", s)

# slugs and ids
by_mod = {}
for s in symbols.values():
    by_mod.setdefault(s["module"], []).append(s)
KR = ["class", "exception", "dataclass", "pydantic-model", "protocol", "typed-dict", "enum", "module-function", "attribute"]
for modid, lst in by_mod.items():
    reserved = {e["slug"].split("/")[-1].lower() for e, mm in modules.values() if e["slug"].startswith(modules[modid][0]["slug"] + "/")}
    used = set(reserved)
    lst.sort(key=lambda s: (KR.index(s["kind"]) if s["kind"] in KR else 99, s["name"]))
    for s in lst:
        slug = s["name"]
        if slug.lower() in used:
            slug = f"{s['name']}-{s['kind']}"
            n = 2
            while slug.lower() in used:
                slug = f"{s['name']}-{s['kind']}-{n}"
                n += 1
        used.add(slug.lower())
        s["slug"] = slug
        s["id"] = f"{modid}/{slug}"

# resolve refs
def finish_ref(r):
    cp = r.pop("_cp")
    nm = r.pop("_name")
    tgt = sym_by_cp.get(cp)
    if tgt is not None:
        r["target"] = tgt["id"]
    else:
        pkg = cp.split(".")[0]
        if "." not in cp or pkg in ("typing", "builtins", "typing_extensions", "types", "collections", "__future__"):
            r["_drop"] = True  # builtins and typing plumbing are noise as links
        else:
            r["external"] = {"package": pkg, "name": nm}

for tt in pending_refs:
    for r in tt["refs"]:
        if "_cp" in r:
            finish_ref(r)
    tt["refs"] = [r for r in tt["refs"] if not r.pop("_drop", False)]
    if not tt["refs"]:
        del tt["refs"]

out_modules = []
for modid, (entry, mod) in modules.items():
    out_modules.append({k: v for k, v in entry.items() if v is not None})
sym_list = sorted(symbols.values(), key=lambda s: s["id"])
for s in sym_list:
    # members: de-dup anchors
    seen = {}
    for m in s.get("members", []):
        n = seen.get(m["anchor"], 0)
        seen[m["anchor"]] = n + 1
        if n:
            m["anchor"] = f"{m['anchor']}-{n + 1}"
    if not s.get("doc"):
        diagnostics.append({"code": "undocumented", "message": "no docstring", "symbol": s["id"]})

meta = {}
if cfg.get("pyproject"):
    import tomllib

    try:
        data = tomllib.load(open(cfg["pyproject"], "rb"))
        proj = data.get("project") or data.get("tool", {}).get("poetry") or {}
        meta = {k: proj.get(k) for k in ("name", "version", "description") if isinstance(proj.get(k), str)}
    except Exception as exc:  # reported, not fatal
        diagnostics.append({"code": "pyproject-unreadable", "message": str(exc)})
json.dump({"meta": meta, "modules": out_modules, "symbols": sym_list, "diagnostics": diagnostics}, open(sys.argv[2], "w"))
