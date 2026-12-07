import type { User } from "@zenvie/contracts/auth/current-user";
import { permissionsOf } from "@zenvie/contracts/auth/permissions";
import type { Permission } from "@zenvie/contracts/auth/permissions";

/**
 * Whether `user` holds `permission`, from their Role (ADR 0003). No declared
 * Permission refuses, even an Admin. A `beforeLoad` or a component calls it.
 */
export const hasPermission = (
  user: typeof User.Type,
  permission: typeof Permission.Type | undefined
) => permission !== undefined && permissionsOf(user.role).has(permission);
