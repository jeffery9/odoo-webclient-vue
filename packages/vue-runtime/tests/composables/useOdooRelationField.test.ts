import { describe, it, expect, vi } from 'vitest';
import { useOdooRelationField } from '../../src/composables/useOdooRelationField.js';

describe('useOdooRelationField Composable', () => {
    it('performs debounced asynchronous name_search', async () => {
        vi.useFakeTimers();
        const mockCall = vi.fn(() => Promise.resolve([[1, 'Partner 1']]));
        const mockRecord = {
            get: vi.fn(() => [1, 'Partner 1']),
            set: vi.fn(),
            isReadonly: vi.fn(() => false),
            isRequired: vi.fn(() => false),
            isInvisible: vi.fn(() => false),
            evalContextWith: vi.fn(() => ({})),
            evalDomainOf: vi.fn(() => []),
            errors: {},
            model: {
                fields: { partner_id: { relation: 'res.partner', string: 'Partner' } },
                sdk: { rpc: { call: mockCall } }
            }
        } as any;

        const props = { record: mockRecord, name: 'partner_id' };
        const { search, suggestions, isLoading } = useOdooRelationField(props);

        search('Query');
        expect(isLoading.value).toBe(true);

        // Fast-forward debounce timer
        vi.advanceTimersByTime(250);

        await Promise.resolve(); // flush async microtasks
        expect(mockCall).toHaveBeenCalledWith('name_search', expect.objectContaining({
            model: 'res.partner',
            name: 'Query'
        }));
        expect(suggestions.value).toEqual([{ id: 1, display_name: 'Partner 1' }]);
        vi.useRealTimers();
    });

    it('uses record.rpcClient with Odoo RPCClient signature for real RecordProxy records', async () => {
        vi.useFakeTimers();
        const client = {
            call: vi.fn((model: string, method: string, args: any[], kwargs: any) => {
                if (method === 'name_search') return Promise.resolve([[7, 'Belgium']]);
                return Promise.resolve([]);
            })
        };
        const mockRecord = {
            get: vi.fn(() => [7, 'Belgium']),
            set: vi.fn(),
            isReadonly: vi.fn(() => false),
            isRequired: vi.fn(() => false),
            isInvisible: vi.fn(() => false),
            errors: {},
            rpcClient: client,
            model: 'res.partner'
        } as any;

        const props = { record: mockRecord, name: 'country_id', relation: 'res.country' };
        const { search, suggestions } = useOdooRelationField(props);

        search('Bel');
        vi.advanceTimersByTime(250);
        await Promise.resolve();
        await Promise.resolve();

        expect(client.call).toHaveBeenCalledWith('res.country', 'name_search', [], expect.objectContaining({
            name: 'Bel',
            limit: 8
        }));
        expect(suggestions.value).toEqual([{ id: 7, display_name: 'Belgium' }]);
        vi.useRealTimers();
    });
});
