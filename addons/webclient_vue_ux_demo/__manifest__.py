# -*- coding: utf-8 -*-
# Part of Odoo WebClient Vue. See LICENSE file for full copyright and licensing details.
{
    "name": "WebClient Vue UX Demo: Spotlight Tour",
    "summary": "Reference addon: an Element Plus anchored spotlight tour for the Vue Web Client",
    "description": """
WebClient Vue UX Demo: Spotlight Tour
=====================================

Adds a guided spotlight tour to the WebClient Vue interface. Users can start or
replay a step-by-step walkthrough that highlights key areas of the page with a
focused overlay, previous/next controls and clear completion.

This reference application demonstrates how a modern Vue-ecosystem experience
can be added to the Web Client without modifying Odoo core or altering native
web client behavior. It is safe to install and uninstall at any time and is
intended for developers evaluating extension patterns.

Compatible with Odoo 20.0 on the WebClient Vue shell.
""",
    "version": "20.0.1.0.0",
    "category": "Tools",
    "author": "Odoo WebClient Vue",
    "license": "AGPL-3",
    "depends": ["base", "web", "webclient_vue"],
    "data": [
        "views/vue_ux_demo_views.xml",
    ],
    "assets": {
        "webclient_vue.assets_custom": [
            "webclient_vue_ux_demo/static/src/js/spotlight_tour.js",
        ],
    },
    "installable": True,
    "application": False,
}
