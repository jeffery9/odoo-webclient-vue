# -*- coding: utf-8 -*-
# Part of Odoo WebClient Vue. See LICENSE file for full copyright and licensing details.
import json
import re
from unittest.mock import patch

from odoo.tests.common import HttpCase, tagged
from odoo.tools.misc import file_path


@tagged("post_install", "-at_install")
class WebClientVueShellTests(HttpCase):
    """Native Odoo HTTP tests for the Vue Web Client replacement."""

    maxDiff = None

    def _assert_vue_shell(self, html):
        self.assertIn('data-odoo-webclient-vue="1"', html)
        self.assertIn('name="webclient-vue-addon" content="1"', html)
        self.assertIn("window.odooWebclientVue", html)
        self.assertIn("odoo.__session_info__ = ", html)
        self.assertNotIn("odoo.define = function", html)
        self.assertEqual(len(self._extract_runtime_assets(html)), 1, html)
        self.assertIn(
            '<link rel="manifest" href="/web/manifest.webmanifest" crossorigin="use-credentials"/>',
            html,
        )
        self.assertIn(
            '<link rel="apple-touch-icon" href="/web/static/img/odoo-icon-ios.png"/>',
            html,
        )
        self.assertIn('<meta name="theme-color" content="#71639e"/>', html)
        self.assertNotIn("o_webclient_vue_missing", html)
        # Odoo's auto-mounting native Web Client bundle must not be part of the shell.
        self.assertNotIn("web.assets_web.min.js", html)
        self.assertNotIn("web.assets_backend.min.js", html)

    def _extract_runtime_assets(self, html):
        return re.findall(
            r'<script[^>]+src="(/web/assets/[^"]*webclient_vue\.assets_runtime[^"]*)"',
            html,
        )

    def _extract_vue_assets(self, html):
        js_urls = re.findall(
            r'<script[^>]+src="(/webclient_vue/static/webclient/[^"]+\.js)"', html
        )
        css_urls = re.findall(
            r'<link[^>]+href="(/webclient_vue/static/webclient/[^"]+\.css)"', html
        )
        return js_urls, css_urls

    def test_entry_routes_render_vue_shell(self):
        self.authenticate("admin", "admin")
        for path in ("/web", "/odoo", "/odoo/action-67", "/odoo/res.users/2", "/scoped_app/action-67"):
            with self.subTest(path=path):
                response = self.url_open(path)
                self.assertEqual(response.status_code, 200, path)
                self.assertEqual(response.headers.get("X-WebClient-Shell"), "vue", path)
                self.assertEqual(response.headers.get("X-Frame-Options"), "DENY")
                self.assertEqual(response.headers.get("Cache-Control"), "no-store")
                self.assertEqual(response.headers.get("X-Content-Type-Options"), "nosniff")
                self._assert_vue_shell(response.text)
                js_urls, css_urls = self._extract_vue_assets(response.text)
                self.assertEqual(len(js_urls), 1, f"{path}: {js_urls}")
                self.assertGreaterEqual(len(css_urls), 1, f"{path}: {css_urls}")

    def test_shell_reuses_native_odoo_web_runtime_without_auto_boot(self):
        """The shell loads Odoo's native runtime bundle minus the native mount entry."""
        self.authenticate("admin", "admin")
        html = self.url_open("/web").text
        runtime_urls = self._extract_runtime_assets(html)
        self.assertEqual(len(runtime_urls), 1, html)
        response = self.url_open(runtime_urls[0])
        self.assertEqual(response.status_code, 200)
        self.assertIn("javascript", response.headers.get("Content-Type", ""))
        body = response.text
        for module_name in (
            "@odoo/owl",
            "@web/core/registry",
            "@web/env",
            "@web/core/services",
            "@web/core/user",
            "@web/core/currency",
        ):
            self.assertRegex(
                body,
                r"odoo\.define\([\"']" + re.escape(module_name) + r"[\"']",
                f"native runtime module {module_name} missing",
            )
        self.assertNotIn("startWebClient", body)
        self.assertNotIn("mountComponent(Webclient, document.body", body)

    def test_progressive_native_shell_fallback(self):
        """Routes opted into Odoo (or missing a Vue implementation) use the native shell."""
        self.authenticate("admin", "admin")
        for path in ("/web?webclient=odoo", "/odoo/action-87?webclient=odoo"):
            with self.subTest(path=path):
                response = self.url_open(path)
                self.assertEqual(response.status_code, 200, path)
                self.assertEqual(response.headers.get("X-WebClient-Shell"), "odoo", path)
                self.assertNotIn('data-odoo-webclient-vue="1"', response.text)
                self.assertNotIn("window.odooWebclientVue", response.text)
                self.assertNotIn("/webclient_vue/static/webclient/", response.text)
                self.assertIn("web.assets_web", response.text)

        # The default remains the Vue shell, and `webclient=vue` keeps it explicit.
        for path in ("/web", "/web?webclient=vue"):
            with self.subTest(path=path):
                response = self.url_open(path)
                self.assertEqual(response.headers.get("X-WebClient-Shell"), "vue", path)
                self._assert_vue_shell(response.text)

    def test_missing_vue_bundle_falls_back_to_native_shell(self):
        """Without a built Vue bundle the controller keeps Odoo's own Web Client."""
        self.authenticate("admin", "admin")
        with patch(
            "odoo.addons.webclient_vue.controllers.home._vue_assets",
            return_value={"js": None, "css": [], "missing": True},
        ):
            response = self.url_open("/web")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers.get("X-WebClient-Shell"), "odoo")
        self.assertNotIn('data-odoo-webclient-vue="1"', response.text)
        self.assertNotIn("/webclient_vue/static/webclient/", response.text)
        self.assertIn("web.assets_web", response.text)

    def test_unauthenticated_web_redirects_to_login(self):
        response = self.url_open("/web", allow_redirects=False)
        self.assertEqual(response.status_code, 303)
        location = response.headers.get("Location", "")
        self.assertIn("/web/login", location)
        self.assertIn("redirect=", location)

    def test_vue_bundle_matches_manifest_and_is_served(self):
        self.authenticate("admin", "admin")
        html = self.url_open("/web").text
        js_urls, css_urls = self._extract_vue_assets(html)
        self.assertEqual(len(js_urls), 1)
        self.assertGreaterEqual(len(css_urls), 1)

        with open(file_path("webclient_vue/static/webclient/.vite/manifest.json"), encoding="utf-8") as handle:
            manifest = json.load(handle)
        entry = manifest["index.html"]
        self.assertEqual(js_urls[0], "/webclient_vue/static/webclient/" + entry["file"])
        expected_css = ["/webclient_vue/static/webclient/" + item for item in entry.get("css", [])]
        self.assertEqual(css_urls, expected_css)

        js_response = self.url_open(js_urls[0])
        self.assertEqual(js_response.status_code, 200)
        self.assertIn("javascript", js_response.headers.get("Content-Type", ""))
        self.assertGreater(len(js_response.content), 1024)
        for css_url in css_urls:
            css_response = self.url_open(css_url)
            self.assertEqual(css_response.status_code, 200)
            self.assertIn("text/css", css_response.headers.get("Content-Type", ""))
            self.assertGreater(len(css_response.content), 0)

    def test_extension_bundle_is_published_in_shell_head(self):
        self.env["ir.asset"].create({
            "name": "webclient_vue test extension",
            "bundle": "webclient_vue.assets_custom",
            "path": "webclient_vue/static/tests/extension_fixture.js",
        })
        self.authenticate("admin", "admin")
        html = self.url_open("/web").text
        asset_urls = re.findall(r'(/web/assets/[^"]+\.js(?:\?[^"]*)?)', html)
        self.assertTrue(asset_urls, "extension bundle URL missing from /web head")
        extension_url = next(
            (url for url in asset_urls if "webclient_vue.assets_custom" in url), None
        )
        self.assertIsNotNone(extension_url, f"no webclient_vue.assets_custom asset in {asset_urls}")
        runtime_url = self._extract_runtime_assets(html)[0]
        self.assertLess(
            html.find(runtime_url),
            html.find(extension_url),
            "native runtime must load before the custom extension bundle",
        )
        response = self.url_open(extension_url)
        self.assertEqual(response.status_code, 200)
        self.assertIn("__odooWebclientVueExtensionProbe", response.text)

    def test_embedded_session_info_and_vue_rpc_endpoints(self):
        self.authenticate("admin", "admin")
        html = self.url_open("/web").text
        match = re.search(r"odoo\.__session_info__ = (\{.*?\});", html)
        self.assertIsNotNone(match, "session info script missing from /web")
        session_info = json.loads(match.group(1))
        admin = self.env.ref("base.user_admin")
        self.assertEqual(session_info.get("uid"), admin.id)
        self.assertEqual(session_info.get("db"), self.env.cr.dbname)
        self.assertIn("user_context", session_info)
        self.assertIn("user_companies", session_info)

        menus_response = self.url_open("/web/webclient/load_menus")
        self.assertEqual(menus_response.status_code, 200)
        menus = menus_response.json()
        self.assertIn("root", menus)
        self.assertIn("children", menus["root"])

        action = self.env.ref("base.action_res_users")
        headers = {"Content-Type": "application/json"}
        action_response = self.url_open(
            "/web/action/load",
            data=json.dumps({
                "jsonrpc": "2.0",
                "method": "call",
                "params": {"action_id": action.id},
            }),
            headers=headers,
        )
        self.assertEqual(action_response.status_code, 200)
        action_result = action_response.json().get("result", {})
        self.assertEqual(action_result.get("res_model"), "res.users")
        self.assertEqual(action_result.get("type"), "ir.actions.act_window")

        call_response = self.url_open(
            "/web/dataset/call_kw",
            data=json.dumps({
                "jsonrpc": "2.0",
                "method": "call",
                "params": {
                    "model": "res.users",
                    "method": "search_count",
                    "args": [[["id", "=", admin.id]]],
                    "kwargs": {},
                },
            }),
            headers=headers,
        )
        self.assertEqual(call_response.status_code, 200)
        self.assertEqual(call_response.json().get("result"), 1)
