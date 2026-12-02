# Customize the response dialog

Workspace owners and admins can open a signup's **Settings**, then choose
**Customize response dialog**.

Set instructions, a label for the optional note, and an example answer. For a
potluck, use **Dish name**; for a party, use **Guest's name**. The live preview
updates as you type. Choose **Save** to apply it to new sign-ups at the existing
shared link. **Undo changes** restores the last saved values. Clear a setting
and save to restore its default.

The example is a placeholder, not a prefilled answer. A participant must type
their own response. Instructions allow 500 characters, the label 80, and the
example 200. Custom text is shown as written, without translation or HTML.

Only the initial response dialog changes. Name, email, capacity, slot fields,
edit pages, emails and exports keep their existing behavior. Answers use the
existing optional note and appear as **Notes** in **Responses**. A guest's name
does not reserve an extra spot; participants must select the correct spot count.

REST create/update settings accept `responseDialog` with optional
`instructions`, `notesLabel` and `notesPlaceholder` strings. An update replaces
this small object, not individual nested keys; `null` restores defaults.
Owner/admin permissions apply through REST and the AI connector too. No database
migration is needed.
