/*
 * Part of Odoo WebClient Vue. See LICENSE file for full copyright and licensing details.
 *
 * Reference addon: an Element Plus ElTour spotlight walkthrough registered
 * through the host `window.odooWebclientVue` bridge. The file is served in
 * `webclient_vue.assets_custom` and executes as an Odoo module through the
 * real native loader loaded by `webclient_vue.assets_runtime`. Because the
 * Vue bridge is installed later by the Vue bundle, it queues through the
 * inline `window.odooWebclientVue` bootstrap and registers after
 * `WEB_CLIENT_READY`.
 */
(function () {
    'use strict';

    var bridge = window.odooWebclientVue;
    if (!bridge || typeof bridge.onBusEvent !== 'function') {
        return;
    }

    var ACTION_TAG = 'webclient_vue_ux_demo.spotlight_tour';
    var registered = false;

    function installSpotlightTour() {
        var api = window.odooWebclientVue;
        if (registered || !api || !api.vue || typeof api.registerAction !== 'function') {
            return;
        }
        registered = true;

        var Vue = api.vue;
        var defineComponent = Vue.defineComponent;
        var h = Vue.h;
        var ref = Vue.ref;
        var onMounted = Vue.onMounted;
        var onBeforeUnmount = Vue.onBeforeUnmount;
        var resolveComponent = Vue.resolveComponent;

        var CARD = {
            background: '#ffffff',
            border: '1px solid #e6e0e9',
            borderRadius: '14px',
            padding: '20px',
            boxShadow: '0 1px 3px rgba(15, 23, 42, 0.06)'
        };

        var TOUR_STEPS = [
            {
                key: 'hero',
                selector: '[data-tour="hero"]',
                title: 'A Vue-ecosystem UX Odoo does not ship',
                description:
                    'Element Plus ElTour draws a mask over the page, cuts a spotlight around an anchored target ' +
                    'and walks through steps with previous / next / close controls. Odoo\'s web client has no ' +
                    'user-invokable spotlight tour component like this.',
                placement: 'bottom'
            },
            {
                key: 'overview',
                selector: '[data-tour="overview"]',
                title: '1. Anchored, replayable tour',
                description:
                    'Each step points at a live DOM target. The tour starts automatically when this action opens, ' +
                    'and the Replay button restarts it from the first step without reloading the page.',
                placement: 'bottom'
            },
            {
                key: 'bridge',
                selector: '[data-tour="bridge"]',
                title: '2. Host-shared Vue runtime',
                description:
                    'This addon ships plain JavaScript only. After the shell emits WEB_CLIENT_READY, the script ' +
                    'builds its component from window.odooWebclientVue.vue (h, defineComponent, ref, resolveComponent) ' +
                    'and reuses the host Vue instance plus globally registered Element Plus components.',
                placement: 'bottom'
            },
            {
                key: 'registration',
                selector: '[data-tour="registration"]',
                title: '3. Wired as a standard client action',
                description:
                    'The XML data creates ir.actions.client tag webclient_vue_ux_demo.spotlight_tour and a menu entry. ' +
                    'The host renders the registered Vue component; no Odoo core file or OWL component is replaced.',
                placement: 'bottom'
            }
        ];

        var SpotlightTour = defineComponent({
            name: 'VueUxSpotlightTour',
            setup: function () {
                var visible = ref(false);
                var current = ref(0);
                var startTimer = null;

                var startTour = function () {
                    current.value = 0;
                    visible.value = true;
                };

                onMounted(function () {
                    // Let the action mount paint once before measuring targets.
                    startTimer = window.setTimeout(startTour, 300);
                });

                onBeforeUnmount(function () {
                    if (startTimer !== null) {
                        window.clearTimeout(startTimer);
                        startTimer = null;
                    }
                });

                var steps = TOUR_STEPS.map(function (step) {
                    return {
                        key: step.key,
                        target: function () {
                            return document.querySelector(step.selector);
                        },
                        title: step.title,
                        description: step.description,
                        placement: step.placement
                    };
                });

                return function render() {
                    var ElTour = resolveComponent('ElTour');
                    var ElTourStep = resolveComponent('ElTourStep');
                    var ElButton = resolveComponent('ElButton');
                    var ElTag = resolveComponent('ElTag');

                    var featureCard = function (attr, tagText, tagType, title, body) {
                        return h('div', { 'data-tour': attr, style: CARD }, [
                            h(ElTag, { type: tagType, effect: 'light', round: true }, function () { return tagText; }),
                            h('h2', { style: 'margin: 12px 0 8px; font-size: 18px; color: #1e293b;' }, title),
                            h('p', { style: 'margin: 0; font-size: 13px; line-height: 1.65; color: #475569;' }, body)
                        ]);
                    };

                    return h('div', {
                        class: 'o_vue_ux_demo',
                        style: 'height: 100%; overflow: auto; background: #f6f4f7; padding: 24px; box-sizing: border-box;'
                    }, [
                        h('div', {
                            style: 'max-width: 1040px; margin: 0 auto; display: flex; flex-direction: column; gap: 18px;'
                        }, [
                            h('section', {
                                'data-tour': 'hero',
                                style: [CARD, 'background: linear-gradient(135deg, #ffffff 0%, #f7f2fa 100%);'].join(' ')
                            }, [
                                h('div', { style: 'margin-bottom: 12px;' }, [
                                    h(ElTag, { type: 'primary', effect: 'light', round: true }, function () {
                                        return 'Element Plus · ElTour';
                                    })
                                ]),
                                h('h1', { style: 'margin: 0 0 10px; font-size: 26px; color: #312a3b;' }, 'Vue Spotlight Tour'),
                                h('p', {
                                    style: 'margin: 0 0 18px; max-width: 760px; font-size: 14px; line-height: 1.7; color: #475569;'
                                }, 'An anchored, masked, step-by-step walkthrough rendered by a Vue component contributed ' +
                                    'through the Vue shell extension bridge. The UX comes from the Vue ecosystem ' +
                                    '(Element Plus ElTour) and is absent from the native Odoo web client.'),
                                h('div', { style: 'display: flex; align-items: center; gap: 12px; flex-wrap: wrap;' }, [
                                    h(ElButton, { type: 'primary', size: 'large', onClick: startTour }, function () {
                                        return 'Start the spotlight tour';
                                    }),
                                    h('span', { style: 'font-size: 12px; color: #64748b;' },
                                        'Plain-JS addon · webclient_vue.assets_custom · no Odoo core changes')
                                ])
                            ]),
                            h('div', {
                                style: 'display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px;'
                            }, [
                                featureCard(
                                    'overview',
                                    '1 · Vue-only UX',
                                    'success',
                                    'Anchored spotlight walkthrough',
                                    'ElTour highlights live DOM targets with a transparent mask cutout, arrow, placement and ' +
                                        'previous/next/close controls. Replay restarts it instantly inside the same action.'
                                ),
                                featureCard(
                                    'bridge',
                                    '2 · Host-shared runtime',
                                    'warning',
                                    'No second Vue instance',
                                    'The addon script waits for WEB_CLIENT_READY, then builds its component from ' +
                                        'window.odooWebclientVue.vue and resolves the globally registered Element Plus ' +
                                        'components via resolveComponent.'
                                ),
                                featureCard(
                                    'registration',
                                    '3 · Standard Odoo action',
                                    'primary',
                                    'Menu → ir.actions.client',
                                    'The XML record uses tag webclient_vue_ux_demo.spotlight_tour. Selecting the Vue UX ' +
                                        'menu opens it through the normal ActionManager pipeline; uninstalling removes it.'
                                )
                            ]),
                            h('div', {
                                'data-tour': 'replay',
                                style: [CARD, 'display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;'].join(' ')
                            }, [
                                h('div', [
                                    h('h3', { style: 'margin: 0 0 6px; font-size: 15px; color: #1e293b;' }, 'Why this is a Vue-ecosystem UX'),
                                    h('p', { style: 'margin: 0; font-size: 13px; color: #64748b; line-height: 1.6;' },
                                        'Guided spotlight tours, live-replay onboarding and declarative step content are ' +
                                        'first-class in the Vue component ecosystem, but the native Odoo web client exposes ' +
                                        'no equivalent user-facing component for addon authors.')
                                ]),
                                h(ElButton, { onClick: startTour }, function () { return 'Replay tour'; })
                            ])
                        ]),
                        h(ElTour, {
                            modelValue: visible.value,
                            current: current.value,
                            'onUpdate:modelValue': function (value) { visible.value = Boolean(value); },
                            'onUpdate:current': function (value) { current.value = Number(value) || 0; },
                            onClose: function () { visible.value = false; },
                            onFinish: function () { visible.value = false; },
                            type: 'primary',
                            showClose: true,
                            zIndex: 3000,
                            mask: { color: 'rgba(15, 23, 42, 0.62)' },
                            gap: { offset: 8, radius: 12 }
                        }, {
                            default: function () {
                                return steps.map(function (step) {
                                    return h(ElTourStep, {
                                        key: step.key,
                                        target: step.target,
                                        title: step.title,
                                        description: step.description,
                                        placement: step.placement
                                    });
                                });
                            }
                        })
                    ]);
                };
            }
        });

        api.registerAction(ACTION_TAG, SpotlightTour, { sequence: 40 });
    }

    // The asset bundle loads before the Vue shell bundle, so queue a bus
    // listener; the bridge installs the real API and replays this handler
    // when the shell emits WEB_CLIENT_READY after menus are loaded.
    bridge.onBusEvent('WEB_CLIENT_READY', installSpotlightTour);
})();
