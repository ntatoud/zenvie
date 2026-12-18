# Glossary

## User

A person with credentials who can sign in. Identified by their email address, which is unique among Users regardless of letter case, found by their Handle, and shown by their display name, which need not be unique. Someone who views a shared wishlist without signing in is not a User. A User can delete themselves after confirming their password: their Friendships end, their Wishlists are deleted, the notes of the Secret Wishes they added are erased, their Handle becomes free and every one of their Sessions ends.

_Avoid_: account, member, customer, subject

_French_: utilisateur·rice

## Data export

A file a User downloads, at any time, holding what the app keeps about them: their details and Sessions, their Wishlists with their Wishes, Circles, Friends, pending Friend requests, Invite link, the Reservations they made with the Contributions to them, the Contributions they made and the Secret Wishes they added. It never holds what the app hides from them, such as Reservations, Contributions or Secret Wishes on their own Wishlists. A User asks for one by confirming their password.

_Avoid_: archive, backup, takeout, download

_French_: export des données

## Handle

The unique name a User picks at Sign-up so others can find them, shown with an `@` (`@alice`). Three to twenty characters: a letter first, then letters, digits or underscores. Stored lowercase, so it is unique regardless of letter case. A few words that would pass for the app itself, such as `admin` or `support`, are never available. A User can change their Handle at any time to one that is free; the old one becomes free for anyone at once. A Friend's Wishlist opens at `/friends/<handle>`.

_Avoid_: username, nickname, pseudo

_French_: identifiant

## Profile picture

The square picture a User uploads to be recognised by, shown wherever their display name is, to anyone who can see that name. Optional: a User adds it, changes it or removes it from their account at any time, never at Sign-up. It goes when its User deletes themselves.

_Avoid_: avatar, photo

_French_: photo de profil

## Session

The period during which a signed-in User is recognised on a device, from sign-in until sign-out, expiry or revocation.

_French_: session

## Sign-up

Creating a new User with an email, a display name, a Handle and a password. Open to anyone. A successful Sign-up also signs the User in.

_Avoid_: registration, register

_French_: inscription, s'inscrire

## Welcome email

The email a User receives once, right after their Sign-up, in the Language of that Sign-up. It greets them by display name, reminds them of their Handle and links to the app. A Sign-up stands even when it cannot be sent.

_Avoid_: confirmation email, verification email

_French_: email de bienvenue

## Tour

A short walk through what the app offers, slide by slide, offered to a User right after their Sign-up. They can skip it at any slide; nothing records whether they took it.

_Avoid_: onboarding, tutorial, walkthrough

_French_: visite guidée

## Sign-in

Starting a Session by proving who you are with your email and password. Emails are compared without regard to letter case.

_Avoid_: login, log in

_French_: connexion, se connecter

## Password reset

Choosing a new password without knowing the current one, offered from Sign-in. Someone gives an email; if it belongs to a User, that User receives a Reset email. The answer is the same whether or not a User has that email, and at most five Reset emails go to one email per hour. Setting a new password through the link ends every Session the User has, then signs them in on that device.

_Avoid_: password recovery, forgot password

_French_: réinitialisation du mot de passe

## Reset email

The email holding the link of a Password reset, in the Language of the request. The link works once, for one hour, and stops working as soon as a newer Reset email is sent or the password changes.

_Avoid_: recovery email, forgot-password email

_French_: email de réinitialisation

## Sign-out

Ending the Session on the current device only. Sessions on the User's other devices stay active. It also erases what that device kept of the app's data, in every open tab; so does another User signing in there.

_Avoid_: logout, log out

_French_: déconnexion, se déconnecter

## Admin

The Role of a User who may manage the app: its Users, for instance by listing them, and its Feature flags. An Admin can do everything any other User can. Being an Admin grants nothing on another User's wishlists: who may see or change a wishlist depends on its owner and who it is shared with. Sign-up never makes an Admin.

_Avoid_: administrator, superuser

_French_: admin

## Permission

The right to perform one kind of action on one kind of thing, such as listing Users. Every User holds the default Permissions; a Role adds more. A Permission is about a kind of action, never one particular thing: holding the Permission to change wishlists still lets a User change only the wishlists they own or that are shared with them.

_Avoid_: right, privilege, scope, grant

_French_: permission

## Role

A named set of Permissions a User holds on top of the default ones. A User has at most one Role; a User without one holds only the default Permissions. Admin is the only Role.

_Avoid_: group, profile, "user" as a Role

_French_: rôle

## Wishlist

A named list of Wishes that one User owns. A User can own several Wishlists. It may carry an event date, for information only: once the date has passed the Wishlist is past, and stays as it was until its Owner deletes it.

_French_: wishlist (feminine: une wishlist)

## Owner

The User who owns a Wishlist. The Owner never sees whether a Wish on their Wishlist is reserved, or by whom.

_French_: propriétaire

## Wish

One thing on a Wishlist that its Owner would like to receive: a title, and optionally a link, a price, a Wish picture and a note. Its Owner adds it, or a Friend does as a Secret Wish. The note is the words of whoever added the Wish; no one else can write one.

_Avoid_: item, gift, product

_French_: envie

## Wish picture

The picture that shows what a Wish is, seen by whoever can see the Wish. Optional: whoever adds the Wish uploads it, or gives the address of a picture on the web, which the app copies so it never changes or disappears with its source. It goes with its Wish.

_Avoid_: image, photo, thumbnail

_French_: photo de l'envie

## Secret Wish

A Wish a Friend adds to an Owner's Wishlist because the Owner wants it without having listed it. The Owner never learns it exists; the Friends who see the Wishlist see it and who added it. The Friend who adds it either reserves it at once or leaves it for another Friend to reserve, and only they can change or delete it. It is deleted when their Friendship with the Owner ends.

_Avoid_: hidden wish, suggestion, hint

_French_: envie secrète

## Reservation

A User's claim that they will give a particular Wish. A Wish has at most one Reservation. Only the User who made it can cancel it. It may carry one comment from the User who made it, such as who is sharing the cost. Its User may open it to sharing, when making it or later, so that other Friends add Contributions; closing it keeps those already made. The Owner's Friends see each Reservation, its comment and who made it; the Owner never does. Making or cancelling one needs a connection: the app never sets one aside to send later.

_Avoid_: booking, claim, purchase

_French_: réservation, réserver

## Contribution

A Friend's share in another User's Reservation open to sharing: at most one per Friend and Reservation, never on their own, with an optional amount in the Wishlist's currency and an optional comment. Only the Friend who made it changes or withdraws it; cancelling the Reservation cancels it. The User who reserved the Wish and the other Friends who see it see each Contribution; the Owner never does. It records intent only: no payment passes through the app. Making, changing or withdrawing one needs a connection.

_Avoid_: share, pledge, payment, participation

_French_: participation, participer

## Friend

A User with whom another User shares a two-way Friendship: each sees the other's Wishlists whose Audience includes them. Either of them can end it, which cancels the Reservations and Contributions each made on the other's Wishlists. Only Friends of an Owner see that Owner's Wishlists.

_Avoid_: contact, follower, connection

_French_: ami·e

## Audience

Who among an Owner's Friends sees one of their Wishlists: all Friends, only the Owner, or some, chosen as Circles and individual Friends. A Friend outside it cannot tell the Wishlist exists; a Friend inside it is told when it is not shared with all Friends. Losing sight of a Wishlist never cancels a Reservation on it.

_Avoid_: visibility, privacy, sharing

_French_: audience

## Circle

A named set of an Owner's Friends, used to choose the Audience of their Wishlists. A Friend can be in several Circles or none, and never learns which Circles they are in.

_Avoid_: group, list, close friends

_French_: cercle

## Invite link

A User's personal, unguessable address that makes whoever accepts it their Friend. It can be sent to many people and used by all of them; when its User regenerates it, the previous one stops working and existing Friendships stay.

_Avoid_: share link, referral link

_French_: lien d'invitation

## Friend request

A User's ask to become another User's Friend, sent from User search. Until it is answered, each sees only the other's display name, Handle and Profile picture. The recipient accepts it, which makes them Friends, or declines it silently: it leaves their list, and the requester still sees it pending until they cancel it, so they cannot ask again. There is at most one between two Users, either way, and it never expires. When each asks the other, or one accepts the other's Invite link, they become Friends at once and the request ends; so does it when either User is deleted.

_Avoid_: invitation, follow request, pending friend

_French_: demande d'ami·e

## User search

How a signed-in User finds other Users by name: what they type, three characters at least, matches the start of a Handle or of any word of a display name, regardless of letter case and accents. It answers at most twenty Users, an exact Handle first, then those who share the most Friends with the searcher, never saying how many; the searcher never appears. A User who turns off Let others find me by name, an Account setting on by default, is found by their exact Handle alone. A Friend found opens their Wishlists; anyone else is sent a Friend request, or answered.

_Avoid_: user lookup, directory, find friends

_French_: recherche

## Archive

What the Owner does to a Wish they received, already have, or no longer want, giving one of those three as the reason: it leaves the Wishlist for the Owner's history, keeps its Reservation, and can be restored. Friends no longer see it; the User who reserved it and those who contribute to that Reservation see it with the reason. Unlike deleting a Wish, which the Owner never sees again and which leaves them only a Notification that the Owner removed it.

_Avoid_: soft delete, hide

_French_: archiver

## Notification

A message the app leaves for one User, inside the app, about something another User did that concerns them: a change to a Wish they reserved or contribute to, a Reservation or Contribution cancelled for them, a Contribution added to or withdrawn from their Reservation, a Wishlist shared with them, a new Friend. It is unread until its User reads it, and lasts until they delete it, ninety days pass, or they can no longer see what it is about. It never tells an Owner anything about Reservations or Contributions on their own Wishlists, and never tells anyone which Audience or Circle they were put in.

_Avoid_: alert, notice, activity, feed item

_French_: notification

## Language

The language the app speaks to whoever is using it: English or French. It is chosen per device, starts from the browser's language and falls back to English, and anyone can change it, signed in or not.

_Avoid_: locale

_French_: langue

## Feature flag

A named switch an Admin turns on or off, for every User at once, that shows or hides one part of the app. While it is off, that part does not exist for anyone.

_Avoid_: toggle, switch, feature toggle, experiment

_French_: fonctionnalité

## Release flag

A Feature flag over a feature still being built or tried out. It lives only until the feature is released to everyone, then it is removed.

_Avoid_: experiment, beta flag

_French_: fonctionnalité bêta

## Operational flag

A Feature flag the app keeps, which an Admin switches whenever the occasion calls for it: a Christmas theme, a maintenance banner, pausing Sign-up.

_Avoid_: seasonal flag, kill switch, setting

_French_: fonctionnalité situationnelle
