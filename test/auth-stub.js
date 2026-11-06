// Alleen voor tests: vervangt @freebuff/auth door een voorspelbare identiteit.
export function createFreebuffAuth() {
  return {
    wrap(handler) {
      return handler
    },
    async getUser(request) {
      const sub = request.headers.get('x-test-user')
      return sub ? { sub, name: sub } : null
    },
  }
}

export function isSameOriginRequest(request, origin) {
  const header = request.headers.get('origin')
  if (!header) return true
  return header === origin
}
