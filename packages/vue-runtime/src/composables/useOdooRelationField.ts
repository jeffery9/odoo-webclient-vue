import { ref, computed, inject, watch } from 'vue';
import { useOdooField, OdooFieldProps } from './useOdooField.js';

export interface OdooRelationFieldProps extends OdooFieldProps {
    context?: Record<string, any>;
}

export function useOdooRelationField(props: OdooRelationFieldProps) {
    const baseField = useOdooField(props);
    const { value, isReadonly } = baseField;

    const suggestions = ref<{ id: number; display_name: string }[]>([]);
    const isLoading = ref(false);
    const relationModel = computed(() => baseField.fieldMeta.value.relation);

    const resolveNameAsync = async (idVal: number) => {
        if (!relationModel.value) return;
        try {
            const records = await props.record.model.sdk.rpc.call('name_get', {
                model: relationModel.value,
                args: [idVal],
                context: props.record.evalContextWith ? props.record.evalContextWith(props.context) : {}
            });
            if (records && records.length > 0) {
                const [resolvedId, resolvedName] = records[0];
                const existing = suggestions.value.find(s => s.id === resolvedId);
                if (existing) {
                    existing.display_name = resolvedName;
                } else {
                    suggestions.value.push({ id: resolvedId, display_name: resolvedName });
                }
                // Keep the array representation sync'ed
                value.value = [resolvedId, resolvedName];
            }
        } catch (err) {
            console.error(`Name resolution failed for ID ${idVal} in ${props.name}:`, err);
        }
    };

    const initializeSuggestions = () => {
        const val = value.value;
        if (Array.isArray(val)) {
            const [valId, valName] = val;
            if (valId && !suggestions.value.some(s => s.id === valId)) {
                suggestions.value = [{ id: valId, display_name: valName || `Record ${valId}` }];
            }
        } else if (typeof val === 'number') {
            if (!suggestions.value.some(s => s.id === val)) {
                suggestions.value = [{ id: val, display_name: `Loading Record ${val}...` }];
                resolveNameAsync(val);
            }
        }
    };

    // Watch for record value modifications to sync dropdown choices
    watch(value, () => {
        initializeSuggestions();
    }, { immediate: true });

    let searchDebounceTimeout: any = null;
    const search = (query: string) => {
        if (isReadonly.value || !relationModel.value) return;
        isLoading.value = true;
        clearTimeout(searchDebounceTimeout);

        searchDebounceTimeout = setTimeout(async () => {
            try {
                const evalContext = props.record.evalContextWith ? props.record.evalContextWith(props.context) : {};
                const evalDomain = props.record.evalDomainOf ? props.record.evalDomainOf(props.name) : [];

                const records = await props.record.model.sdk.rpc.call('name_search', {
                    model: relationModel.value,
                    name: query,
                    args: evalDomain,
                    context: evalContext,
                    limit: 8
                });
                suggestions.value = records.map(([id, name]: [number, string]) => ({ id, display_name: name }));
            } catch (err) {
                console.error(`Name search failed for ${props.name}:`, err);
                suggestions.value = [];
            } finally {
                isLoading.value = false;
            }
        }, 250);
    };

    const select = (id: number, displayName: string) => {
        value.value = [id, displayName];
    };

    const actionManager = inject('actionManager', null) as any;
    const openRelationForm = (id?: number) => {
        if (!actionManager || !relationModel.value) return;
        actionManager.doAction({
            type: 'ir.actions.act_window',
            res_model: relationModel.value,
            res_id: id,
            views: [[false, 'form']],
            target: 'new'
        });
    };

    return {
        ...baseField,
        suggestions,
        isLoading,
        relationModel,
        search,
        select,
        openRelationForm
    };
}
