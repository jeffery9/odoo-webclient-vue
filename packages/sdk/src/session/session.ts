import { RPCClient } from '../rpc/client.js';

export interface SessionState {
  uid: number | null;
  name: string | null;
  db: string | null;
  companyId: number | null;
  userCompanies: Record<number, any>;
  currencies: Record<number, any>;
  userContext: Record<string, any>;
  csrfToken: string | null;
}

export class SessionManager {
  private client: RPCClient;
  private _uid: number | null = null;
  private _name: string | null = null;
  private _db: string | null = null;
  private _companyId: number | null = null;
  private _userCompanies: Record<number, any> = {};
  private _currencies: Record<number, any> = {};
  private _userContext: Record<string, any> = {};
  private _csrfToken: string | null = null;

  constructor(client: RPCClient) {
    this.client = client;
  }

  get isAuthenticated(): boolean {
    return this.isValidUid(this._uid);
  }

  private isValidUid(value: any): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
  }

  private normalizeUid(value: any): number | null {
    if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
      value = Number(value.trim());
    }
    return this.isValidUid(value) ? value : null;
  }

  private isPlainRecord(value: any): value is Record<string, any> {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  get uid(): number | null {
    return this._uid;
  }

  get name(): string | null {
    return this._name;
  }

  get db(): string | null {
    return this._db;
  }

  get companyId(): number | null {
    return this._companyId;
  }

  get userCompanies(): Record<number, any> {
    return this._userCompanies;
  }

  get currencies(): Record<number, any> {
    return this._currencies;
  }

  get userContext(): Record<string, any> {
    return this._userContext;
  }

  get csrfToken(): string | null {
    return this._csrfToken;
  }

  async login(db: string, login: string, password: string): Promise<any> {
    const result = await this.client.request('/web/session/authenticate', {
      db,
      login,
      password
    });

    const uid = this.isPlainRecord(result) ? this.normalizeUid(result.uid) : null;
    if (uid === null) {
      this.clearState();
      throw new Error('Login response did not include a valid user id.');
    }

    this._uid = uid;
    this._name = typeof result.name === 'string' ? result.name : null;
    this._db = typeof result.db === 'string' ? result.db : null;
    this._companyId = this.normalizeUid(result.company_id);
    this._userCompanies = this.isPlainRecord(result.user_companies?.allowed_companies)
      ? result.user_companies.allowed_companies : {};
    this._currencies = this.isPlainRecord(result.currencies) ? result.currencies : {};
    this._userContext = this.isPlainRecord(result.user_context) ? result.user_context : {};
    this._csrfToken = typeof result.csrf_token === 'string' ? result.csrf_token : null;

    // Propagate the CSRF token to the RPCClient for subsequent POST requests
    this.client.setCSRFToken(this._csrfToken);

    return result;
  }

  async logout(): Promise<void> {
    try {
      await this.client.request('/web/session/destroy', {});
    } catch (e) {
      console.warn('Failed to call session destroy on server', e);
    } finally {
      this.clearState();
    }
  }

  setSessionState(state: Partial<SessionState>): void {
    if (!this.isPlainRecord(state)) return;
    if (state.uid !== undefined) this._uid = this.normalizeUid(state.uid);
    if (state.name !== undefined) this._name = typeof state.name === 'string' ? state.name : null;
    if (state.db !== undefined) this._db = typeof state.db === 'string' ? state.db : null;
    if (state.companyId !== undefined) this._companyId = this.normalizeUid(state.companyId);
    if (state.userCompanies !== undefined) {
      this._userCompanies = this.isPlainRecord(state.userCompanies) ? state.userCompanies : {};
    }
    if (state.currencies !== undefined) {
      this._currencies = this.isPlainRecord(state.currencies) ? state.currencies : {};
    }
    if (state.userContext !== undefined) {
      this._userContext = this.isPlainRecord(state.userContext) ? state.userContext : {};
    }
    if (state.csrfToken !== undefined) {
      this._csrfToken = typeof state.csrfToken === 'string' ? state.csrfToken : null;
      this.client.setCSRFToken(this._csrfToken);
    }
  }

  private clearState(): void {
    this._uid = null;
    this._name = null;
    this._db = null;
    this._companyId = null;
    this._userCompanies = {};
    this._currencies = {};
    this._userContext = {};
    this._csrfToken = null;
    this.client.setCSRFToken(null);
  }
}
