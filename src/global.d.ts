import type { MbvApi } from "../electron/preload";

declare global {
  interface Window {
    mbvApi: MbvApi;
  }
}
