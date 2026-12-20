// Browser stand-in for node:crypto, used only by the local preview (npm run preview:mock).
export const randomUUID = () => crypto.randomUUID();
export const randomInt = (max: number) => crypto.getRandomValues(new Uint32Array(1))[0] % max;
