import { createCsrfMiddleware, createStart } from '@tanstack/react-start';
import { errorMappingMiddleware, errorStatusFnMiddleware } from '@/server/middleware/error-mapping';
import { loggingFnMiddleware, loggingRequestMiddleware } from '@/server/middleware/logging';

const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === 'serverFn',
});

export const startInstance = createStart(() => ({
  requestMiddleware: [loggingRequestMiddleware, csrfMiddleware, errorMappingMiddleware],
  // Logging inside the error middleware, so it logs the error before that turns it into a message for the browser.
  functionMiddleware: [errorStatusFnMiddleware, loggingFnMiddleware],
}));
