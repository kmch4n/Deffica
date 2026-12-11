// BASE-001: the only message receiver of the Service Worker. Services register their types here.
const DefficaRouter = (() => {
    "use strict";

    const SERVICES = Object.freeze(["duet", "eclass", "base"]);

    const createRouter = () => {
        const registered = new Set();
        const handlers = new Map();

        const register = (service, types, handler) => {
            if (!SERVICES.includes(service)) {
                throw new Error(`Unknown service: ${service}`);
            }
            if (registered.has(service)) {
                throw new Error(`Service already registered: ${service}`);
            }
            const foreign = types.find((type) => !type.startsWith(`${service}:`));
            if (foreign !== undefined) {
                throw new Error(`A ${service} type must start with "${service}:": ${foreign}`);
            }
            registered.add(service);
            types.forEach((type) => handlers.set(type, handler));
        };

        // register() ties each type to the service of its prefix, so an exact lookup is enough.
        // An unknown message gets no reply; true keeps the channel open for an asynchronous one.
        const dispatch = (message, sender, sendResponse) => {
            const handler = handlers.get(message?.type);
            return handler !== undefined && handler(message, sender, sendResponse) === true;
        };

        return Object.freeze({ register, dispatch });
    };

    const router = createRouter();
    const install = (runtime) => runtime.onMessage.addListener(router.dispatch);

    return Object.freeze({ createRouter, register: router.register, dispatch: router.dispatch, install });
})();

globalThis.DefficaRouter = DefficaRouter;
if (typeof module !== "undefined" && module.exports) {
    module.exports = DefficaRouter;
}
