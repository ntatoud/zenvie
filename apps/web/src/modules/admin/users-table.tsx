import type { UserListItem } from "@zenvie/contracts/users/user-list-item";
import { m } from "@zenvie/i18n/messages";
import { Skeleton } from "@zenvie/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@zenvie/ui/table";

import { api } from "#/lib/api.ts";
import { ListSkeleton } from "#/modules/app/list-skeleton.tsx";
import { QueryStates } from "#/modules/app/query-states.tsx";
import type { QueryMessages } from "#/modules/app/query-states.tsx";
import { UserMark } from "#/modules/app/user-mark.tsx";

const MESSAGES = {
  loadFailed: m.admin_users_load_failed,
  loading: m.admin_users_loading,
  refreshFailed: m.admin_users_refresh_failed,
} satisfies QueryMessages;

const SKELETON_ROWS = [0, 1, 2] as const;

const UsersSkeleton = () => (
  <ListSkeleton
    leading={<li className="h-12" />}
    rowClassName="flex h-12 items-center px-4"
    rows={SKELETON_ROWS}
  >
    <Skeleton className="h-4 w-1/2" />
  </ListSkeleton>
);

const Rows = ({
  users,
}: {
  readonly users: readonly (typeof UserListItem.Type)[];
}) => (
  <TableContainer className="bg-card rounded-2xl border">
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{m.admin_users_name()}</TableHead>
          <TableHead>{m.auth_handle_label()}</TableHead>
          <TableHead>{m.auth_email_label()}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.map((user) => (
          <TableRow key={user.id}>
            <TableCell>
              <span className="flex items-center gap-3">
                <UserMark pictureUrl={null} size="sm" userId={user.id} />
                {user.displayName}
              </span>
            </TableCell>
            <TableCell className="text-muted-foreground">
              {m.common_handle({ handle: user.handle })}
            </TableCell>
            <TableCell className="text-muted-foreground">
              {user.email}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </TableContainer>
);

export const UsersTable = () => (
  <QueryStates
    messages={MESSAGES}
    options={api.users.list.queryOptions()}
    skeleton={<UsersSkeleton />}
  >
    {(users) => <Rows users={users} />}
  </QueryStates>
);
