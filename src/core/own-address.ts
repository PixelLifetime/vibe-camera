/**
 * This app talks only to the address it came from. The tracker is a large library made by others, so its worker gets a
 * network of its own: any request to another address fails before it leaves the phone. Import this before the library.
 */
const own = self.fetch.bind(self);
self.fetch = (what: RequestInfo | URL, init?: RequestInit) => {
  const u = new URL(what instanceof Request ? what.url : String(what), self.location.href);
  return u.origin === self.location.origin || u.protocol === 'blob:' || u.protocol === 'data:' ? own(what as RequestInfo, init) : Promise.reject(new TypeError('Other addresses are off: ' + u.host));
};
export {};
