export {};

declare global {
  interface OdooGlobal {
    __session_info__?: Record<string, any>;
    csrf_token?: string;
    debug?: string;
    loader?: {
      require(name: string): any;
      modules?: Map<string, any>;
    };
    define?: (...args: any[]) => void;
    webclientVue?: any;
  }

  interface Window {
    odoo?: OdooGlobal;
  }
}
