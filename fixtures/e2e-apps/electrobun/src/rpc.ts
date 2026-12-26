import type { RPCSchema } from 'electrobun/view';

export type FixtureRPC = {
  bun: RPCSchema<{
    requests: Record<never, never>;
    messages: {
      openTransientWindow: Record<string, never>;
      closeTransientWindow: Record<string, never>;
    };
  }>;
  webview: RPCSchema<{
    requests: Record<never, never>;
    messages: Record<never, never>;
  }>;
};
