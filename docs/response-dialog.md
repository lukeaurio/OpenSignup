# Customize the response dialog

Workspace owners and admins can open a signup's **Settings**, then choose
**Customize response dialog**.

Set instructions, a label for the note, and an example answer. For a
potluck, use **Dish name**; for a party, use **Guest's name**. The live preview
updates as you type. Choose **Save** to apply it to new sign-ups at the existing
shared link. **Undo changes** restores the last saved values. Clear a setting
and save to restore its default. Turn on **Require notes** to make people
type an answer before signing up. Notes stay optional by default.

The example is a placeholder, not a prefilled answer. A participant must type
their own response. Instructions allow 500 characters, the label 80, and the
example 200. Custom text is shown as written, without translation or HTML.

Name, email, capacity, slot fields, edit pages, emails and exports keep their
existing behavior. Answers use the existing note field and appear as **Notes**
in **Responses**. A guest's name does not reserve an extra spot. A slot with
no capacity limit does not ask for a quantity; each submission takes one spot.

REST create/update settings accept `responseDialog` with optional
`instructions`, `notesLabel` and `notesPlaceholder` strings and a
`notesRequired` boolean. An update replaces
this small object, not individual nested keys; `null` restores defaults.
Owner/admin permissions apply through REST and the AI connector too. No database
migration is needed to customize the dialog.

## Share response notes

In the signup's **Settings**, workspace owners and admins can turn on **Share
response notes** and choose **Save**. It is off by default. When enabled, people
can choose to share their note when they sign up. The box starts unchecked.
Notes no one chose to share stay private, including notes left before this
feature was enabled.

After signing up, close the dialog to see **Shared notes** under the slots.
People with a confirmed spot can see those notes when the signup recognizes
their browser. The list shows only the text people wrote, not their names or
email addresses from the form. Don't include private details in a shared note.

Turning the setting off hides shared notes. Turning it back on shows the notes
people already chose to share, as long as they still have a confirmed spot.
Changing a note makes it private again. The signup page shows at most 500
shared notes; organizers can see all their responses in **Responses**.

The setting is `settings.shareResponseNotes` over REST and in the AI
connector's `update_signup`. Participant sign-up requests can send
`shareNote: true` to share the note if the setting is on.

## Show responses on the invitation

In the signup's **Settings**, enable **Show response table on the invitation**
and choose **Save**. People may choose to show their name and comment publicly
when signing up. By default the box starts unchecked, and signing up does not
require it. Anyone with the link can see responses participants share. The
tables do not include the email field.
If you set a note label in **Customize response dialog**, the table uses it
instead of **Comments**. For example, use **Name of dish / Allergens**.

This setting is off by default and is available to workspace owners and admins.
While it is on, the table replaces the member-only note list. Turning it off
hides the tables.

For a potluck, also enable **Use as a shared menu** and save. New participants
see, before they confirm, that anyone with the link can read their name and
comment. Confirming shares those fields without a separate checkbox. To show
earlier private responses too, enable **Include earlier private responses**.
Review the earlier names and comments and let participants know before saving.
Anyone with the link, including people it is forwarded to, can see those
responses. The email field is not shown, but the name and comment are displayed
as entered.

The override covers active responses already made when you enable it. It
does not change their saved sharing choice. Turning it off or turning off
menu mode removes responses shown only by the override. Turning off menu
mode also restores the checkbox for new sign-ups. Participants can unshare
from their edit link by saving with the sharing box unchecked. Copies start
with menu mode and the override off.
Changing a name or comment, or moving to another slot, makes that response
private unless the participant explicitly agrees again. Public display consent
is separate from sharing a note with confirmed participants.

The public signup API exposes `settings.showResponseTable` and
`settings.responseDialog`. Sign-up and edit requests can send
`publicDisplayConsent: true` to opt in while the table is enabled. Missing
consent never opts a response in. An edit can send `false` to withdraw it.
Workspace owners and admins can set `settings.responseTableMenuMode` and
update `settings.responseTableIncludeEarlier` over the organizer REST API.
The latter requires the response table and menu mode to be on. The server
records the cutoff; the API does not accept a caller-supplied cutoff.

When upgrading to migration `0018`, stop traffic to every old web instance
before reopening invitations. Older app versions do not check consent, even
after the migration. Do not roll back to an older app with the table enabled.
