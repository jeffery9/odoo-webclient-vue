import { defineComponent, h, ref, onMounted, getCurrentInstance } from 'vue';
import { Modifier } from '@odoo/sdk';
import { OdooPage } from './OdooPage.js';

export const OdooNotebook = defineComponent({
  name: 'OdooNotebook',
  props: {
    node: { type: Object, required: true },
    renderNode: { type: Function, required: true },
    record: { type: Object, required: true }
  },
  setup(props) {
    const activeIndex = ref(0);
    const isMobile = ref(false);

    if (typeof window !== 'undefined') {
      const media = window.matchMedia('(max-width: 768px)');
      isMobile.value = media.matches;
    }

    if (getCurrentInstance()) {
      onMounted(() => {
        if (typeof window !== 'undefined') {
          const media = window.matchMedia('(max-width: 768px)');
          isMobile.value = media.matches;
          media.addEventListener('change', (e) => {
            isMobile.value = e.matches;
          });
        }
      });
    }

    return () => {
      const allPages = (props.node.children || []).filter((c: any) => c.tag === 'page');
      
      // Filter out invisible pages dynamically based on active record state
      const visiblePages = allPages.filter((page: any) => {
        const spec = {
          attrs: page.attrs?.attrs,
          readonly: page.attrs?.readonly,
          invisible: page.attrs?.invisible,
          required: page.attrs?.required,
          states: page.attrs?.states
        };
        const compiled = Modifier.compile(spec);
        const evaluated = Modifier.evaluate(compiled, props.record as any, {});
        return !evaluated.invisible;
      });

      if (visiblePages.length === 0) return null;

      // Adjust activeIndex if active tab becomes invisible
      if (activeIndex.value >= visiblePages.length) {
        activeIndex.value = 0;
      }

      // Render tab headers
      const headers = visiblePages.map((page: any, index: number) => {
        const isActive = index === activeIndex.value;
        const label = page.attrs?.string || `Tab ${index + 1}`;
        
        return h('li', {
          style: `padding: 10px 16px; cursor: pointer; font-size: 13px; font-weight: 600; border-bottom: 2px solid ${isActive ? '#714B67' : 'transparent'}; color: ${isActive ? '#714B67' : '#64748b'}; margin-right: 8px; transition: all 0.15s; list-style: none;`,
          class: isActive ? 'active' : '',
          onClick: () => { activeIndex.value = index; }
        }, label);
      });

      const activePage = visiblePages[activeIndex.value];
      const activePageContent = activePage
        ? h(OdooPage, { node: activePage, renderNode: props.renderNode })
        : null;

      return h('div', { class: 'o_notebook', style: 'margin-top: 24px; display: flex; flex-direction: column; width: 100%;' }, [
        h('ul', {
          class: ['o_notebook_headers', isMobile.value ? 'o_swiper_tabs' : ''].filter(Boolean).join(' '),
          style: `display: flex; list-style: none; margin: 0; padding: 0; border-bottom: 1px solid #dee2e6; ${isMobile.value ? '' : 'flex-wrap: wrap;'}`
        }, headers),
        h('div', {
          class: 'o_notebook_content',
          style: 'padding: 16px 0; width: 100%; box-sizing: border-box;'
        }, activePageContent || undefined)
      ]);
    };
  }
});
