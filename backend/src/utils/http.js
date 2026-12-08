/** Wrap an async route handler so rejected promises reach the error middleware. */
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** The frontend expects every success body as `{ data }`. */
export const send = (res, data, status = 200) => res.status(status).json({ data });
