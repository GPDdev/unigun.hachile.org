import { WorkerEntrypoint } from 'cloudflare:workers';
import { redeemForumTicket } from './forum.js';
export { default } from './index.js';

// Only the Forum Worker binds to this entrypoint. It has no public HTTP route.
export class ForumLogin extends WorkerEntrypoint {
  fetch(request) {
    return redeemForumTicket(request, this.env.DB);
  }
}
