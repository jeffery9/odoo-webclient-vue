#!/usr/bin/env python3
"""Static checks for the WebClient Vue Odoo addon.

Runs without an Odoo server: validates the manifest shape, Python syntax, XML
well-formedness, shell template hooks and (when built) the Vite manifest
referenced by the shell controller.
"""
import ast
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ADDON = ROOT / "addons" / "webclient_vue"
errors = []


def check(condition, message):
    if not condition:
        errors.append(message)


manifest = ast.literal_eval((ADDON / "__manifest__.py").read_text(encoding="utf-8"))
check(manifest.get("name") == "WebClient Vue", "manifest name")
check(manifest.get("installable") is True, "manifest installable")
check(manifest.get("version", "").startswith("20.0."), "manifest version targets Odoo 20")
check({"base", "web", "bus"} <= set(manifest.get("depends", [])), "manifest depends on base/web/bus")
check("views/webclient_shell.xml" in manifest.get("data", []), "manifest data lists shell template")
assets = manifest.get("assets", {})
check(assets.get("webclient_vue.assets_custom") == [], "custom asset channel")
runtime_assets = assets.get("webclient_vue.assets_runtime", [])
check(isinstance(runtime_assets, list), "runtime asset bundle declared")
if isinstance(runtime_assets, list):
    check(("include", "web.assets_web") in runtime_assets, "runtime bundle includes web.assets_web")
    check(
        ("remove", "web/static/src/main.js") in runtime_assets,
        "runtime bundle removes native main.js auto-boot",
    )
    check(
        ("remove", "web/static/src/start.js") in runtime_assets,
        "runtime bundle removes native start.js auto-boot",
    )

for relative in (
    "__init__.py",
    "controllers/__init__.py",
    "controllers/home.py",
):
    path = ADDON / relative
    check(path.exists(), f"missing {relative}")
    if path.exists():
        try:
            ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        except SyntaxError as error:
            errors.append(f"syntax error in {relative}: {error}")

controller = (ADDON / "controllers" / "home.py").read_text(encoding="utf-8")
for needle in (
    "SHELL_TEMPLATE = \"webclient_vue.webclient_shell\"",
    "class Home(web_home.Home)",
    "def web_client",
    "response.template = SHELL_TEMPLATE",
    "_vue_assets",
    "X-Frame-Options",
    "Cache-Control",
    "SHELL_PREFERENCE_PARAM = \"webclient\"",
    "NATIVE_SHELL_VALUE = \"odoo\"",
    "SHELL_HEADER = \"X-WebClient-Shell\"",
    "assets[\"missing\"]",
):
    check(needle in controller, f"controller missing {needle}")

template_path = ADDON / "views" / "webclient_shell.xml"
check(template_path.exists(), "missing shell template")
if template_path.exists():
    try:
        tree = ET.parse(template_path)
    except ET.ParseError as error:
        errors.append(f"shell template is not well-formed XML: {error}")
    else:
        xml = template_path.read_text(encoding="utf-8")
        root = tree.getroot()
        template = root.find(".//template[@id='webclient_shell']")
        check(template is not None, "template id webclient_shell missing")
        for needle in (
            't-call="web.layout"',
            "body_classname.f=",
            'id="app"',
            'meta name="webclient-vue-addon"',
            'odoo.__session_info__',
            "odooWebclientVue",
            't-call-assets="webclient_vue.assets_runtime"',
            't-call-assets="webclient_vue.assets_custom"',
            "vue_asset_js",
            "vue_asset_css",
        ):
            check(needle in xml, f"shell template missing {needle}")
        check("odoo.define = function" not in xml, "shell template still ships an odoo.define shim")
        runtime_at = xml.find('t-call-assets="webclient_vue.assets_runtime"')
        custom_at = xml.find('t-call-assets="webclient_vue.assets_custom"')
        module_at = xml.find('type="module"')
        check(
            -1 < runtime_at < custom_at < module_at,
            "native runtime must load before custom assets and the Vue module",
        )

manifest_path = ADDON / "static" / "webclient" / ".vite" / "manifest.json"
if manifest_path.exists():
    vite = json.loads(manifest_path.read_text(encoding="utf-8"))
    entry = vite.get("index.html") or {}
    js_file = entry.get("file")
    check(isinstance(js_file, str), "vite manifest has no JS entry")
    if isinstance(js_file, str):
        check((ADDON / "static" / "webclient" / js_file).exists(), f"missing built JS {js_file}")
    for css_file in entry.get("css", []):
        check((ADDON / "static" / "webclient" / css_file).exists(), f"missing built CSS {css_file}")
    print(f"addon bundle: {js_file} + {len(entry.get('css', []))} css file(s)")
else:
    print("addon bundle not built yet (run `npm run build:addon` before deploying)")

if errors:
    print("ADDON CHECK FAILED")
    for error in errors:
        print(" -", error)
    sys.exit(1)

print("ADDON CHECK OK")
