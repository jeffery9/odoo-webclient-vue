import { describe, test, expect } from 'vitest';
import { h, ref } from 'vue';
import { OdooChatter } from '../../src/components/OdooChatter.js';
import { OdooChatterFollowers } from '../../src/components/OdooChatterFollowers.js';
import { OdooChatterActivities } from '../../src/components/OdooChatterActivities.js';
import { OdooChatterMessageList } from '../../src/components/OdooChatterMessageList.js';
import { OdooChatterComposer } from '../../src/components/OdooChatterComposer.js';
import { RecordProxy } from '@odoo/sdk';

describe('OdooChatter Widget Suite', () => {
  test('should render OdooChatter, support followers toggle, schedule activities, segmented filters, and search queries', () => {
    const record = new RecordProxy('res.partner', { id: 1, name: 'John Doe' });
    const instance = OdooChatter as any;

    const initialMessages = [
      {
        id: 1,
        author: 'System',
        avatar: 'S',
        time: '1小时前',
        body: '阶段变更：草稿 → 已确认',
        isNote: true,
        isTracking: true
      },
      {
        id: 2,
        author: 'Mitchell Admin',
        avatar: 'M',
        time: '3小时前',
        body: '我们已经通过 Shopify 确认了首笔款项。可以准备发货。',
        isNote: false,
        isTracking: false
      },
      {
        id: 3,
        author: 'System',
        avatar: 'S',
        time: '5小时前',
        body: '预期收益：50,000 → 75,000',
        isNote: true,
        isTracking: true
      }
    ];

    const renderFn = instance.setup({ 
      record, 
      isMobile: false, 
      isOpen: true,
      initialMessages 
    }, {});
    let vnode = renderFn();

    expect(vnode.type).toBe('div');
    expect(vnode.props.class).toBe('oe_chatter');

    // Section 1: Followers Sub-Component Boundaries & Props Verification
    let followersNode = vnode.children[1];
    expect(followersNode.type).toBe(OdooChatterFollowers);
    expect(followersNode.props.isFollowed).toBe(false);

    // Trigger toggle action and re-render
    followersNode.props.onToggle();
    vnode = renderFn();
    followersNode = vnode.children[1];
    expect(followersNode.props.isFollowed).toBe(true);

    // Section 2: Activities Sub-Component Boundaries & Scheduling Verification
    let activitiesNode = vnode.children[2];
    expect(activitiesNode.type).toBe(OdooChatterActivities);
    expect(activitiesNode.props.activities.length).toBe(0);

    // Trigger scheduling action
    activitiesNode.props.onAdd({ type: 'call', summary: '拨打跟进电话' });
    vnode = renderFn();
    activitiesNode = vnode.children[2];
    expect(activitiesNode.props.activities.length).toBe(1);
    expect(activitiesNode.props.activities[0].summary).toBe('拨打跟进电话');

    // Section 3: Message List Sub-Component Boundaries & Dynamic Props Sync
    let messageListNode = vnode.children[3];
    expect(messageListNode.type).toBe(OdooChatterMessageList);
    expect(messageListNode.props.messages.length).toBe(3);

    // Trigger segmentation group filter change
    messageListNode.props.onGroupChange('discussions');
    vnode = renderFn();
    messageListNode = vnode.children[3];
    expect(messageListNode.props.activeGroup).toBe('discussions');

    // Trigger query text search
    messageListNode.props.onSearch('Shopify');
    vnode = renderFn();
    messageListNode = vnode.children[3];
    expect(messageListNode.props.searchQuery).toBe('Shopify');

    // Section 4: Composer Sub-Component Boundaries & Messaging submission Verification
    let composerNode = vnode.children[4];
    expect(composerNode.type).toBe(OdooChatterComposer);

    // Reset list and submit a new message
    messageListNode.props.onGroupChange('all');
    messageListNode.props.onSearch('');
    vnode = renderFn();

    composerNode.props.onSubmit({ text: 'Hello Composition', isNote: false });
    vnode = renderFn();
    messageListNode = vnode.children[3];
    
    // Message count should now be 4, with our custom message unshifted to index 0
    expect(messageListNode.props.messages.length).toBe(4);
    expect(messageListNode.props.messages[0].body).toBe('Hello Composition');
    expect(messageListNode.props.messages[0].author).toBe('Administrator');
  });
});
