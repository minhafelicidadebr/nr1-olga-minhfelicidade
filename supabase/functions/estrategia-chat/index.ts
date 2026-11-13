// Retired public chat (Edge Function entrypoint). The response logic lives in
// ./retired.ts so `npm test` can execute it without Deno. This file must not
// import a model gateway, persistence or secrets, and must not call any service.
import { handleRetiredPublicChat } from "./retired.ts";

Deno.serve(handleRetiredPublicChat);
