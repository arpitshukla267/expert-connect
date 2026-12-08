/** Parse and replace `req.body` / `req.query` with the validated, coerced values (ZodErrors reach the error handler). */
export const body = (schema) => (req, _res, next) => {
  req.body = schema.parse(req.body ?? {});
  next();
};

export const query = (schema) => (req, _res, next) => {
  req.validatedQuery = schema.parse(req.query ?? {});
  next();
};
