import { NextFunction, Request, Response } from "express";

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any> | any
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

(asyncHandler as any).default = asyncHandler;
(asyncHandler as any).asyncHandler = asyncHandler;

export default asyncHandler;

if (typeof module !== "undefined" && module.exports) {
  module.exports = asyncHandler;
  module.exports.asyncHandler = asyncHandler;
  module.exports.default = asyncHandler;
}
