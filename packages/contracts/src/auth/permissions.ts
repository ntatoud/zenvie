import { Context, Schema } from "effect";
import { OpenApi } from "effect/http-api";

/** A Role a User may hold, beside none. Admin is the only one (ADR 0003). */
export const Role = Schema.Literal("admin");

/** The Permissions every User holds, with or without a Role. */
export const DEFAULT_PERMISSIONS = [
  "me:read",
  "me:update",
  "me:delete",
  "wishlists:read",
  "wishlists:create",
  "wishlists:update",
  "wishlists:delete",
  "friends:list",
  "friends:read",
  "friends:add",
  "friends:remove",
  "friend-wishlists:read",
  "circles:read",
  "circles:create",
  "circles:update",
  "circles:delete",
  "invite-link:read",
  "invite-link:regenerate",
  "wishes:read",
  "wishes:create",
  "wishes:update",
  "wishes:delete",
  "wishes:archive",
  "reservations:read",
  "reservations:create",
  "reservations:update",
  "reservations:delete",
  "secret-wishes:create",
  "secret-wishes:update",
  "secret-wishes:delete",
  "feedback:send",
  "notifications:read",
  "notifications:update",
  "notifications:delete",
] as const;

/** What each Role adds to the default Permissions. */
export const ROLE_PERMISSIONS = {
  admin: ["users:list", "feature-flags:update"],
} as const satisfies Record<typeof Role.Type, readonly string[]>;

/** The right to one kind of action on one kind of thing: `resource:action`. */
export const Permission = Schema.Literals([
  ...DEFAULT_PERMISSIONS,
  ...ROLE_PERMISSIONS.admin,
]);

/**
 * The Permissions of a User with `role`: the default ones, plus those of the
 * Role. The server checks them on every endpoint; the web app derives the same
 * set to guard pages.
 */
export const permissionsOf = (
  role: typeof Role.Type | null
): ReadonlySet<typeof Permission.Type> =>
  new Set<typeof Permission.Type>([
    ...DEFAULT_PERMISSIONS,
    ...(role === null ? [] : ROLE_PERMISSIONS[role]),
  ]);

/**
 * The Permission an endpoint behind `Authenticated` requires, declared with
 * `.annotate(RequiredPermission, "wishlists:read")`. Every such endpoint
 * declares exactly one; endpoints that need no Session declare none.
 */
export class RequiredPermission extends Context.Service<
  RequiredPermission,
  typeof Permission.Type
>()("@zenvie/contracts/auth/RequiredPermission") {}

/** The annotations declaring an endpoint's Permission and OpenAPI description. */
export const documented = (
  permission: typeof Permission.Type,
  description: string
) =>
  Context.merge(
    Context.make(RequiredPermission, permission),
    OpenApi.annotations({ description })
  );
