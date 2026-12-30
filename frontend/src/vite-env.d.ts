/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CHAIN_A_CHAIN_ID?: string;
  readonly VITE_CHAIN_A_NAME?: string;
  readonly VITE_CHAIN_A_SHORT_NAME?: string;
  readonly VITE_CHAIN_A_RPC_URL?: string;
  readonly VITE_CHAIN_A_EXPLORER_URL?: string;
  readonly VITE_CHAIN_A_NATIVE_SYMBOL?: string;
  readonly VITE_CHAIN_A_LOCK_BRIDGE_ADDRESS?: string;
  readonly VITE_CHAIN_A_TOKEN_ADDRESS?: string;

  readonly VITE_CHAIN_B_CHAIN_ID?: string;
  readonly VITE_CHAIN_B_NAME?: string;
  readonly VITE_CHAIN_B_SHORT_NAME?: string;
  readonly VITE_CHAIN_B_RPC_URL?: string;
  readonly VITE_CHAIN_B_EXPLORER_URL?: string;
  readonly VITE_CHAIN_B_NATIVE_SYMBOL?: string;
  readonly VITE_CHAIN_B_MINT_BRIDGE_ADDRESS?: string;
  readonly VITE_CHAIN_B_WRAPPED_TOKEN_ADDRESS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
