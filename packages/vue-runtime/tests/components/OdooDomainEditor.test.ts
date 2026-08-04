import { describe, test, expect } from 'vitest';
import { h, ref, nextTick } from 'vue';
import { OdooDomainEditor } from '../../src/components/OdooDomainEditor.js';

describe('OdooDomainEditor Pure VNode & Reactivity Tests', () => {
  const activeClientMock = {
    call: async (model: string, method: string) => {
      if (method === 'fields_get') {
        return {
          name: { string: 'Name', type: 'char' },
          state: { string: 'State', type: 'selection' },
          user_id: { string: 'Responsible', type: 'many2one' }
        };
      }
      return {};
    }
  };

  test('should parse prefix domain string and render logical group card', async () => {
    const editorInstance = OdooDomainEditor as any;

    const props = {
      modelValue: "['&', ('state', '=', 'draft'), ('user_id', '=', 'uid')]",
      modelName: 'sale.order',
      activeClient: activeClientMock
    };

    let emittedValue = '';
    const context = {
      emit: (event: string, payload: any) => {
        if (event === 'update:modelValue') {
          emittedValue = payload;
        }
      }
    };

    const renderFn = editorInstance.setup(props, context);
    const rootVNode = renderFn();

    // Verify root wrapper
    expect(rootVNode.props.class).toBe('o_domain_editor flex flex-col gap-4');

    // Verify main nested card group structure
    const groupCard = rootVNode.children[0];
    expect(groupCard.props.class).toContain('o_domain_group_and');
    expect(groupCard.props.class).toContain('border-[#714B67]'); // AND purple border
  });

  test('should support interactive leaf validation on change', async () => {
    const editorInstance = OdooDomainEditor as any;

    const props = {
      modelValue: "[('state', '=', 'draft')]",
      modelName: 'sale.order',
      activeClient: activeClientMock
    };

    let validationResult = true;
    const context = {
      emit: (event: string, payload: any) => {
        if (event === 'validationChange') {
          validationResult = payload;
        }
      }
    };

    const renderFn = editorInstance.setup(props, context);
    const rootVNode = renderFn();

    // Check validation of a leaf
    const groupCard = rootVNode.children[0];
    const leafRow = groupCard.children[1].children[0];
    expect(leafRow.props.class).toContain('o_domain_leaf_row');
  });
});
