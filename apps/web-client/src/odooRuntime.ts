/**
 * Access helpers for the native Odoo Web Client runtime loaded by the addon
 * shell (`webclient_vue.assets_runtime`). Standalone dev mode has no native
 * `odoo.loader`, so every lookup degrades to `null`.
 */

export interface OdooModuleLoader {
  require(name: string): any;
  modules?: Map<string, any>;
}

export function getOdooLoader(host?: any): OdooModuleLoader | null {
  const target = host ?? (typeof window !== 'undefined' ? window : null);
  const loader = target?.odoo?.loader;
  if (loader && typeof loader.require === 'function') {
    return loader as OdooModuleLoader;
  }
  return null;
}

export function requireOdooModule<T = any>(moduleName: string, host?: any): T | null {
  try {
    const loader = getOdooLoader(host);
    if (!loader) return null;
    const loaded = loader.require(moduleName);
    return loaded === undefined || loaded === null ? null : (loaded as T);
  } catch {
    return null;
  }
}

export function readNativeOdooSession(host?: any): Record<string, any> | null {
  const sessionModule = requireOdooModule<{ session?: Record<string, any> }>('@web/session', host);
  const session = sessionModule?.session;
  if (!session || typeof session !== 'object') return null;

  // Native modules move user/currency fields out of `session` at load time:
  // `@web/core/user` owns uid, name, login, context, companies and settings,
  // while `@web/core/currency` owns currencies. Rebuild the Odoo session shape
  // the Vue shell consumes from those native export objects.
  const user = requireOdooModule<{ user?: Record<string, any> }>('@web/core/user', host)?.user;
  if (!user || typeof user !== 'object') return session;

  const allowedCompanies: Record<string, any> = {};
  for (const company of Array.isArray(user.allowedCompanies) ? user.allowedCompanies : []) {
    if (company && typeof company === 'object' && company.id !== undefined) {
      allowedCompanies[String(company.id)] = company;
    }
  }
  const company =
    user.defaultCompany ||
    (Array.isArray(user.activeCompanies) ? user.activeCompanies[0] : null) ||
    user.activeCompany ||
    null;
  const currentCompanyId = company && company.id !== undefined ? company.id : null;
  const userContext =
    user.context && typeof user.context === 'object' ? user.context : {};
  const currencies =
    requireOdooModule<{ currencies?: Record<string, any> }>('@web/core/currency', host)?.currencies || {};

  return {
    ...session,
    uid: user.userId,
    name: user.name,
    username: user.login,
    user_context: userContext,
    currencies,
    user_companies: {
      current_company: currentCompanyId,
      allowed_companies: allowedCompanies,
    },
    ...(currentCompanyId !== null ? { company_id: currentCompanyId } : {}),
    ...(user.homeActionId !== undefined ? { home_action_id: user.homeActionId } : {}),
  };
}
