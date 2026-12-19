# -*- coding: utf-8 -*-
# Part of Odoo WebClient Vue. See LICENSE file for full copyright and licensing details.
{
    "name": "WebClient Vue",
    "summary": "Vue 3 replacement shell for the Odoo Web Client",
    "description": """
WebClient Vue
=============

Progressively takes over Odoo's Web Client entry points with a Vue 3
single-page shell.

Odoo keeps its controllers, session, authentication, ORM endpoints and
``web.layout``. The Vue shell only handles the routes, client actions, view
types and shell surfaces it implements; anything it has not implemented is
served by Odoo's native Web Client (``?webclient=odoo``). The compiled Vue
bundle is served from this module's ``static`` directory, so installing the
addon is enough to deploy the client.

The module does not patch Odoo core files. Uninstalling it restores the native
Odoo Web Client immediately.
""",
    "version": "20.0.1.0.0",
    "category": "Tools",
    "author": "Odoo WebClient Vue",
    "license": "AGPL-3",
    "depends": ["base", "web", "bus"],
    "data": [
        "views/webclient_shell.xml",
    ],
    "assets": {
        # Native Odoo Web Client runtime bundle: OWL, core registry, env,
        # services, QWeb compiler, ORM plugin, view/field classes and the
        # extensions installed by other addons. The native auto-mount entry
        # points are removed so the Vue shell remains the only mounted shell
        # while depending on Odoo's runtime modules with their real identities.
        "webclient_vue.assets_runtime": [
            ("include", "web.assets_web"),
            ("remove", "web/static/src/main.js"),
            ("remove", "web/static/src/start.js"),
        ],
        # Publication channel for Vue-side client extensions shipped by other
        # addons. The Vue shell is served as static assets; scripts added to
        # this bundle execute through Odoo's real module loader and can call
        # ``window.odooWebclientVue`` to register fields, actions, views,
        # widgets and bus/action handlers.
        "webclient_vue.assets_custom": [],
    },
    "installable": True,
    "application": False,
}
