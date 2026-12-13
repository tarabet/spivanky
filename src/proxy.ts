import { type NextRequest, NextResponse } from "next/server";
import { ADMIN_REALM, isAdminAuthorized } from "@/lib/adminAuth";

// Asks for the admin password on /admin pages. The admin Server Actions check it
// again themselves, because an action can be called without going through /admin.
export function proxy(request: NextRequest) {
  if (isAdminAuthorized(request.headers.get("authorization"))) return NextResponse.next();
  return new NextResponse("Password required", {
    status: 401,
    headers: { "WWW-Authenticate": `Basic realm="${ADMIN_REALM}", charset="UTF-8"` },
  });
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
