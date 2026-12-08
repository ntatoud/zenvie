import {
  HttpApiEndpoint,
  HttpApiGroup,
  HttpApiSchema,
  OpenApi,
} from "effect/http-api";

import { Authenticated } from "#/auth/authenticated.ts";
import { ChangeDisplayName } from "#/auth/change-display-name.ts";
import { User } from "#/auth/current-user.ts";
import { DataExport, DataExportInput } from "#/auth/data-export.ts";
import { DeleteMeInput } from "#/auth/delete-me.ts";
import { documented } from "#/auth/permissions.ts";
import { WrongPassword } from "#/auth/wrong-password.ts";
import {
  HTTP_CONFLICT,
  HTTP_FORBIDDEN,
  HTTP_UNPROCESSABLE_CONTENT,
  HTTP_UNSUPPORTED_MEDIA_TYPE,
} from "#/http-status.ts";
import { FindableByName } from "#/me/findable-by-name.ts";
import { PictureBodyLimit, tooLarge } from "#/profile-pictures/body-limit.ts";
import {
  PictureNotWebp,
  PictureWrongSize,
  ProfilePictureBytes,
  ProfilePictureUrl,
} from "#/profile-pictures/profile-picture.ts";
import { ChangeHandle } from "#/users/change-handle.ts";
import { HandleAlreadyUsed } from "#/users/handle.ts";

export class MeApi extends HttpApiGroup.make("me")
  .add(
    HttpApiEndpoint.get("get", "/me", { success: User })
      .middleware(Authenticated)
      .annotateMerge(
        documented("me:read", "The signed-in User, with their Role.")
      )
  )
  .add(
    HttpApiEndpoint.put("changeDisplayName", "/me/display-name", {
      payload: ChangeDisplayName,
      success: User,
    })
      .middleware(Authenticated)
      .annotateMerge(
        documented(
          "me:update",
          "Changes the signed-in User's display name, under Sign-up's rules, and answers the User. 400 when the name breaks them."
        )
      )
  )
  .add(
    HttpApiEndpoint.put("changeHandle", "/me/handle", {
      error: HandleAlreadyUsed.pipe(HttpApiSchema.status(HTTP_CONFLICT)),
      payload: ChangeHandle,
      success: User,
    })
      .middleware(Authenticated)
      .annotateMerge(
        documented(
          "me:update",
          "Changes the signed-in User's Handle, under Sign-up's rules, and answers the User. The old Handle is free for anyone at once. 400 when the Handle breaks the rules; 409 HandleAlreadyUsed when another User holds it, in any letter case, or it is reserved."
        )
      )
  )
  .add(
    HttpApiEndpoint.get("findableByName", "/me/findable-by-name", {
      success: FindableByName,
    })
      .middleware(Authenticated)
      .annotateMerge(
        documented(
          "me:read",
          "The signed-in User's Let others find me by name, on for a new User."
        )
      )
  )
  .add(
    HttpApiEndpoint.put("setFindableByName", "/me/findable-by-name", {
      payload: FindableByName,
      success: FindableByName,
    })
      .middleware(Authenticated)
      .annotateMerge(
        documented(
          "me:update",
          "Turns the signed-in User's Let others find me by name on or off, and answers it. Off, User search finds them by their exact Handle alone, never by the start of their Handle or display name."
        )
      )
  )
  .add(
    HttpApiEndpoint.put("setPicture", "/me/picture", {
      error: [
        tooLarge,
        PictureNotWebp.pipe(HttpApiSchema.status(HTTP_UNSUPPORTED_MEDIA_TYPE)),
        PictureWrongSize.pipe(HttpApiSchema.status(HTTP_UNPROCESSABLE_CONTENT)),
      ],
      payload: ProfilePictureBytes,
      success: ProfilePictureUrl,
    })
      .middleware(Authenticated)
      .middleware(PictureBodyLimit)
      .annotateMerge(
        documented(
          "me:update",
          "Sets or replaces the signed-in User's Profile picture with the body, a 256×256 WebP of at most 200 KB, and answers its URL. 413 PictureTooLarge, 415 PictureNotWebp (by its first bytes) and 422 PictureWrongSize, changing nothing."
        )
      )
  )
  .add(
    HttpApiEndpoint.delete("removePicture", "/me/picture")
      .middleware(Authenticated)
      .annotateMerge(
        documented(
          "me:update",
          "Removes the signed-in User's Profile picture: its URL answers 404 from then on. Succeeds when there was none."
        )
      )
  )
  .add(
    HttpApiEndpoint.post("export", "/me/export", {
      error: WrongPassword.pipe(HttpApiSchema.status(HTTP_FORBIDDEN)),
      payload: DataExportInput,
      success: DataExport,
    })
      .middleware(Authenticated)
      .annotateMerge(
        documented(
          "me:read",
          "The signed-in User's Data export, as a JSON attachment named `zenvie-export-<handle>-<YYYY-MM-DD>.json`: their details and their Sessions, never a password hash or a token. Takes their password again; the User's Sessions are the same after as before. 403 WrongPassword when the password is not theirs."
        )
      )
  )
  .add(
    HttpApiEndpoint.post("delete", "/me/delete", {
      error: WrongPassword.pipe(HttpApiSchema.status(HTTP_FORBIDDEN)),
      payload: DeleteMeInput,
    })
      .middleware(Authenticated)
      .annotateMerge(
        documented(
          "me:delete",
          "Deletes the signed-in User and everything of theirs, in one transaction: their Friendships (with every Reservation across them, both ways), their Wishlists with their Wishes and the Reservations on them, their Invite link and every Session. Their Handle and email become free. Clears the Session cookie. 403 WrongPassword, changing nothing, when the password is not theirs."
        )
      )
  )
  .annotateMerge(
    OpenApi.annotations({
      description:
        "The signed-in User's own account: reading it, changing their display name, Handle, Profile picture and Let others find me by name, removing it, their Data export, deleting it. Without a Session, every endpoint answers 401.",
    })
  ) {}
