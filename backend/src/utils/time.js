export const nowSec = () => Math.floor(Date.now() / 1000);
export const toSec = (date) => (date ? Math.floor(new Date(date).getTime() / 1000) : 0);
