export {};

declare global {
  interface OdooGlobal {
    __session_info__?: Record<string, any>;
    csrf_token?: string;
    debug?: string;
  }

  interface Window {
    odoo?: OdooGlobal;
  }
}
