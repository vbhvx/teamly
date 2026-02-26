import { NextRequest } from "next/server";
import { extractTokenFromRequest, validateSessionToken, AuthenticatedUser } from "./session";
import { verifyApiKey, API_KEY_PREFIX } from "./api-keys";
import { UnauthorizedError, ForbiddenError } from "@/server/errors/app-error";

export interface AuthContext {
  user: AuthenticatedUser;
  token: string;
}

/** For account, billing and security endpoints: session only, never API keys. */
export const requireSession = (req: NextRequest) => requireAuth(req, { allowApiKey: false });

/**
 * Validates session token and returns authenticated context.
 * Throws UnauthorizedError if missing or invalid.
 */
export async function requireAuth(
  req: NextRequest,
  opts: { allowApiKey?: boolean } = {}
): Promise<AuthContext> {
  const token = extractTokenFromRequest(req);
  if (!token) {
    throw new UnauthorizedError("Authentication required. Please log in.");
  }

  // API keys (Bearer tly_...) act as their owner on data endpoints. Account and security endpoints refuse them.
  if (token.startsWith(API_KEY_PREFIX)) {
    if (opts.allowApiKey === false) {
      throw new UnauthorizedError("This endpoint requires a signed-in session, not an API key.");
    }
    const keyUser = await verifyApiKey(token);
    if (!keyUser) {
      throw new UnauthorizedError("API key is invalid, revoked, or the account is not active.");
    }
    return { user: keyUser, token };
  }

  // Validate CSRF for cookie-based mutating requests
  const method = req.method.toUpperCase();
  const isMutating = ["POST", "PATCH", "PUT", "DELETE"].includes(method);
  const isCookieAuth = !req.headers.get("authorization") && req.cookies.has("teamly_session");

  if (isMutating && isCookieAuth) {
    const origin = req.headers.get("origin");
    const host = req.headers.get("host");
    const referer = req.headers.get("referer");

    // Modern browsers send Origin or Referer with mutating requests
    if (origin) {
      try {
        const originUrl = new URL(origin);
        if (originUrl.host !== host) {
          throw new ForbiddenError("Cross-site request forgery validation failed");
        }
      } catch {
        throw new ForbiddenError("Invalid origin header");
      }
    } else if (referer) {
      try {
        const refererUrl = new URL(referer);
        if (refererUrl.host !== host) {
          throw new ForbiddenError("Cross-site request forgery validation failed");
        }
      } catch {
        throw new ForbiddenError("Invalid referer header");
      }
    }
  }

  const result = await validateSessionToken(token);
  if (!result) {
    throw new UnauthorizedError("Session has expired or is invalid. Please log in again.");
  }

  return {
    user: result.user,
    token,
  };
}

