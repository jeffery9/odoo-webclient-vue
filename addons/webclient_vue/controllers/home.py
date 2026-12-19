# -*- coding: utf-8 -*-
# Part of Odoo WebClient Vue. See LICENSE file for full copyright and licensing details.
"""Serve the Vue Web Client shell at Odoo's own Web Client entry points.

Odoo keeps ownership of databases, sessions, authentication, CSRF handling,
menus and ORM endpoints. This controller only swaps the rendered QWeb template
of ``/web`` and ``/odoo`` for the Vue shell and points it at the compiled
bundle stored in ``static/webclient``.
"""
import json
import logging

from odoo.addons.web.controllers import home as web_home
from odoo.http import route
from odoo.tools.misc import file_path

_logger = logging.getLogger(__name__)

SHELL_TEMPLATE = "webclient_vue.webclient_shell"
ASSET_MANIFEST = "webclient_vue/static/webclient/.vite/manifest.json"
ASSET_BASE_URL = "/webclient_vue/static/webclient/"

#: Query parameter selecting the shell implementation for a request.
SHELL_PREFERENCE_PARAM = "webclient"
NATIVE_SHELL_VALUE = "odoo"
VUE_SHELL_VALUE = "vue"
#: Response header exposing which shell served the page.
SHELL_HEADER = "X-WebClient-Shell"


def _asset_url(relative_path):
    """Return a same-origin URL below the module's static bundle root."""
    if not isinstance(relative_path, str):
        return None
    cleaned = relative_path.lstrip("/")
    if not cleaned or ".." in cleaned.split("/"):
        return None
    return ASSET_BASE_URL + cleaned


def _vue_assets():
    """Read the Vite manifest written by ``npm run build:addon``.

    Returns a bounded shape even when the bundle has not been built yet, so a
    missing build degrades to a readable notice instead of a server error.
    """
    try:
        manifest_path = file_path(ASSET_MANIFEST)
        with open(manifest_path, encoding="utf-8") as handle:
            manifest = json.load(handle)
        entry = manifest.get("index.html") if isinstance(manifest, dict) else None
        if not isinstance(entry, dict) or not isinstance(entry.get("file"), str):
            raise ValueError("manifest has no index.html entry")
        js_url = _asset_url(entry["file"])
        if not js_url:
            raise ValueError("manifest entry has no usable JavaScript file")
        css_list = entry.get("css") if isinstance(entry.get("css"), list) else []
        css_urls = [
            url for url in (_asset_url(item) for item in css_list) if url
        ]
        return {
            "js": js_url,
            "css": css_urls,
            "missing": False,
        }
    except Exception as error:  # noqa: BLE001 - a missing build must not break the route
        _logger.warning("WebClient Vue bundle is not available: %s", error)
        return {
            "js": None,
            "css": [],
            "missing": True,
        }


class Home(web_home.Home):
    """Progressive shell takeover on top of Odoo's own Web Client route.

    Odoo keeps routing, sessions and authentication. The Vue shell only
    replaces the rendered page when its bundle is available and the route has
    not been marked for the native shell with ``?webclient=odoo``; otherwise
    Odoo's native Web Client template is returned untouched.
    """

    @route()
    def web_client(self, s_action=None, **kw):
        shell_preference = kw.pop(SHELL_PREFERENCE_PARAM, None)
        response = super().web_client(s_action=s_action, **kw)
        if not getattr(response, "is_qweb", False):
            return response

        assets = _vue_assets()
        if assets["missing"] or shell_preference == NATIVE_SHELL_VALUE:
            # Progressive fallback: no Vue implementation (or the route opted
            # out) means Odoo's native Web Client keeps serving the request.
            if assets["missing"]:
                _logger.warning(
                    "WebClient Vue bundle is unavailable; serving the native Odoo Web Client."
                )
            response.headers[SHELL_HEADER] = NATIVE_SHELL_VALUE
            return response

        qcontext = dict(response.qcontext or {})
        qcontext.update(
            {
                "vue_asset_js": assets["js"],
                "vue_asset_css": assets["css"],
                "color_scheme": qcontext.get("color_scheme") or "light",
            }
        )
        response.qcontext = qcontext
        qcontext["response_template"] = SHELL_TEMPLATE
        response.template = SHELL_TEMPLATE
        # Odoo already sets X-Frame-Options and Cache-Control on /web; keep
        # them and add the nosniff header for the replacement shell.
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers[SHELL_HEADER] = VUE_SHELL_VALUE
        return response
