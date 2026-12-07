import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/_app/friends/$handle")({
  beforeLoad: ({ context: { currentUser }, params: { handle } }) => {
    if (handle.toLowerCase() === currentUser.handle) {
      redirect({ replace: true, throw: true, to: "/" });
    }
  },
});
