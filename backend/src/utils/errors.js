export class AppError extends Error {
  constructor(status, message, code) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

export function assert(condition, message, status = 400) {
  if (!condition) throw new AppError(status, message);
}

export const isDuplicateKey = (err) => err?.code === 11000;
